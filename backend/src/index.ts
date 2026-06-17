import express from 'express';
import cors from 'cors';
import passport from 'passport';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { createServer as createHttpServer } from 'http';
import { createServer as createHttpsServer } from 'https';
import fs from 'fs';
import config from './config/index.js';
import prisma from './config/database.js';
import routes from './routes/index.js';
import { notFound, errorHandler } from './middleware/errorHandler.js';
import { socketService } from './services/socket.service.js';
import { startCronJobs } from './utils/cron.js';
import { ensureSuperuser, ensureSuperuserFollowsAll } from './utils/superuser.js';

// Create Express app
const app = express();

// Required when running behind a reverse proxy (nginx/Cloudflare/etc).
// express-rate-limit will otherwise throw when it sees X-Forwarded-For.
// "1" is correct for a single trusted hop in front of Node.
app.set('trust proxy', 1);
const sslKeyPath = process.env.SSL_KEY_PATH?.toString().trim();
const sslCertPath = process.env.SSL_CERT_PATH?.toString().trim();
const useHttps = Boolean(sslKeyPath && sslCertPath);

const server = useHttps
  ? createHttpsServer(
      {
        key: fs.readFileSync(sslKeyPath!, 'utf8'),
        cert: fs.readFileSync(sslCertPath!, 'utf8'),
      },
      app
    )
  : createHttpServer(app);

// Initialize Socket.IO
socketService.initialize(server);

// Security middleware
app.use(helmet());
app.use(passport.initialize());

// CORS - Support multiple origins
const allowedOrigins = process.env.ALLOWED_ORIGINS
  ? process.env.ALLOWED_ORIGINS.split(',').map(origin => origin.trim())
  : [config.frontendUrl];

const isPrivateHost = (hostname: string) => {
  if (['localhost', '127.0.0.1', '::1'].includes(hostname)) return true;
  if (/^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(hostname)) return true;
  if (/^192\.168\.\d{1,3}\.\d{1,3}$/.test(hostname)) return true;
  const match = hostname.match(/^172\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/);
  if (match) {
    const second = Number(match[1]);
    if (second >= 16 && second <= 31) return true;
  }
  return false;
};

app.use(cors({
  origin: (origin, callback) => {
    // Allow requests with no origin (like mobile apps or curl requests)
    if (!origin) return callback(null, true);

    if (allowedOrigins.includes(origin)) {
      callback(null, true);
      return;
    }

    if (config.nodeEnv === 'development') {
      try {
        const { hostname } = new URL(origin);
        if (isPrivateHost(hostname)) {
          callback(null, true);
          return;
        }
      } catch {
        // fall through to deny
      }
    } else {
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));

// Rate limiting
const limiter = rateLimit({
  windowMs: config.rateLimit.windowMs,
  max:
    config.nodeEnv === 'development'
      ? Math.max(config.rateLimit.maxRequests, 1000)
      : config.rateLimit.maxRequests,
  message: {
    success: false,
    message: 'Too many requests, please try again later.',
  },
  standardHeaders: true,
  legacyHeaders: false,
});
app.use('/api/', limiter);

// Body parsing
app.use(express.json({ limit: '25mb' }));
app.use(express.urlencoded({ extended: true, limit: '25mb' }));

// Request logging in development
if (config.nodeEnv === 'development') {
  app.use((req, res, next) => {
    console.log(`${req.method} ${req.path}`);
    next();
  });
}

const blockchainProxyUrl = (
  process.env.BLOCKCHAIN_PUBLIC_PROXY_URL ||
  process.env.BLOCKCHAIN_URL ||
  'http://localhost:4444'
).replace(/\/+$/, '');

app.all('/blockchain/*', async (req, res, next) => {
  try {
    const { 0: upstreamPath = '' } = req.params as { 0?: string };
    const upstream = new URL(`${blockchainProxyUrl}/${upstreamPath}`);
    const queryStart = req.originalUrl.indexOf('?');
    if (queryStart >= 0) {
      upstream.search = req.originalUrl.slice(queryStart);
    }

    const upstreamRes = await fetch(upstream, {
      method: req.method,
      headers: {
        accept: req.get('accept') || 'application/json',
        'content-type': req.get('content-type') || 'application/json',
      },
      body: req.method === 'GET' || req.method === 'HEAD'
        ? undefined
        : JSON.stringify(req.body ?? {}),
    });

    res.status(upstreamRes.status);
    upstreamRes.headers.forEach((value, key) => {
      if (!['connection', 'content-encoding', 'transfer-encoding'].includes(key.toLowerCase())) {
        res.setHeader(key, value);
      }
    });

    const body = Buffer.from(await upstreamRes.arrayBuffer());
    res.send(body);
  } catch (error) {
    next(error);
  }
});

// API routes
app.use(`/api/${config.apiVersion}`, routes);

// Root route
app.get('/', (req, res) => {
  res.json({
    name: 'Iswi API',
    version: config.apiVersion,
    status: 'running',
    docs: `/api/${config.apiVersion}/docs`,
  });
});

// Health check endpoint
app.get('/health', async (req, res) => {
  try {
    // Prisma MongoDB does not support $queryRaw. Use a cheap read to verify DB connectivity.
    // This works even if the collection is empty.
    await prisma.user.findFirst({ select: { id: true } });
    
    res.json({
      status: 'healthy',
      timestamp: new Date().toISOString(),
      services: {
        database: 'connected',
        redis: 'connected', // TODO: Add actual Redis health check
      },
      uptime: process.uptime(),
    });
  } catch (error) {
    res.status(503).json({
      status: 'unhealthy',
      timestamp: new Date().toISOString(),
      services: {
        database: 'disconnected',
        redis: 'unknown',
      },
      error: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

// Error handling
app.use(notFound);
app.use(errorHandler);

// Graceful shutdown
const gracefulShutdown = async () => {
  console.log('\nShutting down gracefully...');
  
  try {
    await prisma.$disconnect();
    console.log('Database disconnected');
    process.exit(0);
  } catch (error) {
    console.error('Error during shutdown:', error);
    process.exit(1);
  }
};

process.on('SIGTERM', gracefulShutdown);
process.on('SIGINT', gracefulShutdown);

// Start server
const startServer = async () => {
  try {
    // Test database connection
    await prisma.$connect();
    console.log('✅ Database connected');

    // Start cron jobs
    startCronJobs();

    // Ensure superuser exists and follows everyone
    const superuser = await ensureSuperuser();
    if (superuser) {
      await ensureSuperuserFollowsAll();
    }

    // Start HTTP server
    server.listen(config.port, config.host, () => {
      const BLUE = '\x1b[34m';
      const CYAN = '\x1b[36m';
      const GREEN = '\x1b[32m';
      const RESET = '\x1b[0m';
      const innerWidth = 46;

      const padLine = (text: string) => text.padEnd(innerWidth, ' ');
      const line = (text: string) => `║${padLine(text)}║`;
      const colorize = (text: string, color: string) => `${color}${text}${RESET}`;

      const titleText = 'ISWI API SERVER';
      const ballotText = '[x]';
      const titleRaw = padLine(`     ${ballotText}  ${titleText}`);
      const titleColored = titleRaw
        .replace(ballotText, colorize(ballotText, CYAN))
        .replace(titleText, colorize(titleText, BLUE));

      const readyText = 'Ready to accept connections!';
      const readyRaw = padLine(`     ${readyText}`);
      const readyColored = readyRaw.replace(readyText, colorize(readyText, GREEN));

      console.log(`
╔══════════════════════════════════════════════╗
${line('')}
║${titleColored}║
${line('')}
${line(`     Environment: ${config.nodeEnv}`)}
${line(`     Host: ${config.host}`)}
${line(`     Port: ${String(config.port)}`)}
${line(`     API Version: ${config.apiVersion}`)}
${line('')}
║${readyColored}║
${line('')}
╚══════════════════════════════════════════════╝
      `);
    });
  } catch (error) {
    console.error('❌ Failed to start server:', error);
    process.exit(1);
  }
};

startServer();

export default app;
