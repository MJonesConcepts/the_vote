import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { createServer } from 'http';
import config from './config/index.js';
import prisma from './config/database.js';
import routes from './routes/index.js';
import { notFound, errorHandler } from './middleware/errorHandler.js';
import { socketService } from './services/socket.service.js';
import { startCronJobs } from './utils/cron.js';
import { ensureSuperuser, ensureSuperuserFollowsAll } from './utils/superuser.js';

// Create Express app
const app = express();
const server = createServer(app);

// Initialize Socket.IO
socketService.initialize(server);

// Security middleware
app.use(helmet());

// CORS - Support multiple origins
const allowedOrigins = process.env.ALLOWED_ORIGINS
  ? process.env.ALLOWED_ORIGINS.split(',').map(origin => origin.trim())
  : [config.frontendUrl];

app.use(cors({
  origin: (origin, callback) => {
    // Allow requests with no origin (like mobile apps or curl requests)
    if (!origin) return callback(null, true);
    
    if (allowedOrigins.includes(origin)) {
      callback(null, true);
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
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Request logging in development
if (config.nodeEnv === 'development') {
  app.use((req, res, next) => {
    console.log(`${req.method} ${req.path}`);
    next();
  });
}

// API routes
app.use(`/api/${config.apiVersion}`, routes);

// Root route
app.get('/', (req, res) => {
  res.json({
    name: 'The Vote API',
    version: config.apiVersion,
    status: 'running',
    docs: `/api/${config.apiVersion}/docs`,
  });
});

// Health check endpoint
app.get('/health', async (req, res) => {
  try {
    // Check database connection
    await prisma.$queryRaw`SELECT 1`;
    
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
    server.listen(config.port, () => {
      console.log(`
╔══════════════════════════════════════════════╗
║                                              ║
║     🗳️  The Vote API Server                  ║
║                                              ║
║     Environment: ${config.nodeEnv.padEnd(25)}║
║     Port: ${String(config.port).padEnd(32)}║
║     API Version: ${config.apiVersion.padEnd(25)}║
║                                              ║
║     Ready to accept connections!             ║
║                                              ║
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
