import dotenv from 'dotenv';

dotenv.config();
import type { Secret, SignOptions } from "jsonwebtoken";

// Validate critical environment variables in production
if (process.env.NODE_ENV === 'production') {
  const requiredEnvVars = [
    'DATABASE_URL',
    'JWT_SECRET',
    'JWT_REFRESH_SECRET',
    'REDIS_URL',
  ];

  const missingEnvVars = requiredEnvVars.filter(
    (envVar) => !process.env[envVar] || process.env[envVar]?.includes('your-super-secret')
  );

  if (missingEnvVars.length > 0) {
    throw new Error(
      `Missing or invalid required environment variables in production: ${missingEnvVars.join(', ')}`
    );
  }
}

export const config = {
  // Server
  nodeEnv: process.env.NODE_ENV || 'development',
  host: process.env.HOST || '0.0.0.0',
  port: parseInt(process.env.PORT || '3001', 10),
  apiVersion: process.env.API_VERSION || 'v1',

  // Database
  databaseUrl: process.env.DATABASE_URL || '',

  // Redis
  redisUrl: process.env.REDIS_URL || 'redis://localhost:6379',
  redisEnabled:
    (process.env.REDIS_DISABLED || '').toLowerCase() !== 'true' &&
    (process.env.REDIS_URL || '').toLowerCase() !== 'disabled',

  // JWT
  jwt: {
    secret: (process.env.JWT_SECRET || "your-super-secret-jwt-key") as Secret,
    refreshSecret: (process.env.JWT_REFRESH_SECRET || "your-super-secret-refresh-key") as Secret,

    // jsonwebtoken types expect: SignOptions["expiresIn"]
    expiresIn: (process.env.JWT_EXPIRES_IN || "15m") as SignOptions["expiresIn"],
    refreshExpiresIn: (process.env.JWT_REFRESH_EXPIRES_IN || "7d") as SignOptions["expiresIn"],
  },

  // Cloudinary
  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME || '',
    apiKey: process.env.CLOUDINARY_API_KEY || '',
    apiSecret: process.env.CLOUDINARY_API_SECRET || '',
  },

  // Email
  resendApiKey: process.env.RESEND_API_KEY || '',
  email: {
    from: process.env.EMAIL_FROM || 'noreply@iswi.co.za',
    debugVerificationLinks: (process.env.EMAIL_DEBUG_VERIFICATION_LINKS || '').toLowerCase() === 'true',
  },

  // Push Notifications
  vapid: {
    publicKey: process.env.VAPID_PUBLIC_KEY || '',
    privateKey: process.env.VAPID_PRIVATE_KEY || '',
  },

  // Rate Limiting
  rateLimit: {
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '900000', 10),
    maxRequests: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || '3000', 10),
  },

  // Voting System
  voting: {
    primerYayThreshold: parseInt(process.env.PRIMER_YAY_THRESHOLD || '10', 10),
    propositionVotingPeriodDays: parseInt(process.env.PROPOSITION_VOTING_PERIOD_DAYS || '42', 10),
  },

  // CORS
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:3000',

  // ZKID
  zkid: {
    enabled: (process.env.ZKID_ENABLED || '').toLowerCase() === 'true',
    enrollmentRequired: (process.env.ZKID_ENROLLMENT_REQUIRED || '').toLowerCase() === 'true',
    allowPasswordFallback: (process.env.ZKID_ALLOW_PASSWORD_FALLBACK || '').toLowerCase() === 'true',
    allowPlaceholderProofs:
      (process.env.ZKID_ALLOW_PLACEHOLDER_PROOFS || '').toLowerCase() === 'true' ||
      ((process.env.ZKID_ALLOW_PLACEHOLDER_PROOFS || '') === '' && (process.env.NODE_ENV || 'development') !== 'production'),
    sessionTtlSeconds: parseInt(process.env.ZKID_SESSION_TTL_SECONDS || '900', 10),
    proof: {
      groth16VerificationKeyFile: process.env.ZKID_GROTH16_VERIFICATION_KEY_FILE || '',
      enrollmentGroth16VerificationKeyFile:
        process.env.ZKID_ENROLLMENT_GROTH16_VERIFICATION_KEY_FILE || process.env.ZKID_GROTH16_VERIFICATION_KEY_FILE || '',
      sessionGroth16VerificationKeyFile:
        process.env.ZKID_SESSION_GROTH16_VERIFICATION_KEY_FILE || process.env.ZKID_GROTH16_VERIFICATION_KEY_FILE || '',
      groth16VerificationKeyId: process.env.ZKID_GROTH16_VERIFICATION_KEY_ID || '',
    },
    playIntegrity: {
      packageName: process.env.ZKID_PLAY_INTEGRITY_PACKAGE_NAME || 'co.iswi_linc.app',
      requiredDeviceVerdict: process.env.ZKID_PLAY_INTEGRITY_REQUIRED_DEVICE_VERDICT || 'MEETS_DEVICE_INTEGRITY',
      allowedAppVerdicts: (process.env.ZKID_PLAY_INTEGRITY_ALLOWED_APP_VERDICTS || 'PLAY_RECOGNIZED')
        .split(',')
        .map((verdict) => verdict.trim())
        .filter(Boolean),
      allowedCertificateDigests: (process.env.ZKID_PLAY_INTEGRITY_ALLOWED_CERTIFICATE_DIGESTS || '')
        .split(',')
        .map((digest) => digest.trim())
        .filter(Boolean),
      credentialsJson: process.env.ZKID_PLAY_INTEGRITY_CREDENTIALS_JSON || '',
      credentialsFile: process.env.ZKID_PLAY_INTEGRITY_CREDENTIALS_FILE || process.env.GOOGLE_APPLICATION_CREDENTIALS || '',
    },
  },

  // Stories
  storyExpirationHours: 24,

  // Pagination defaults
  pagination: {
    defaultLimit: 20,
    maxLimit: 100,
  },

  // Superuser / Admin
  superuser: {
    email: process.env.SUPERUSER_EMAIL || '',
    username: process.env.SUPERUSER_USERNAME || '',
    password: process.env.SUPERUSER_PASSWORD || '',
    displayName: process.env.SUPERUSER_DISPLAY_NAME || 'Superuser',
    standardAvatar: process.env.SUPERUSER_STANDARD_AVATAR || '',
    sponsoredAvatar: process.env.SUPERUSER_SPONSORED_AVATAR || '',
  },

  // Matrix (Element Call / Synapse)
  matrix: {
    baseUrl: process.env.MATRIX_BASE_URL || 'https://matrix.iswi.co.za',
    userSecret: process.env.MATRIX_USER_SECRET || '',
    deviceName: process.env.MATRIX_DEVICE_NAME || 'Iswi Memos',
    rtcUrl: process.env.MATRIX_RTC_URL || 'https://rtc.iswi.co.za',
    rtcAuthUrl: process.env.MATRIX_RTC_AUTH_URL || '',
  },
};

export default config;
