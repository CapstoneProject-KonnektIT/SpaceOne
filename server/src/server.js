const dotenv = require('dotenv');
const path = require('path');

// Load environment variables from root or server directory
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config();

// Validate critical environment variables in production
if (process.env.NODE_ENV === 'production') {
  const requiredEnv = ['JWT_ACCESS_SECRET', 'MONGODB_URI'];
  const missing = requiredEnv.filter((key) => !process.env[key]);
  if (missing.length > 0) {
    console.error(`[SpaceOne Fatal Error] Missing required production environment variables: ${missing.join(', ')}`);
    process.exit(1);
  }
}

const mongoose = require('mongoose');
const app = require('./app');
const connectDB = require('./config/database');
const { initializeCodingModule } = require('./modules/coding');
const emailService = require('./modules/identity/services/emailService');

const PORT = process.env.PORT || 5000;

let serverInstance = null;

const bootstrapServer = async () => {
  await connectDB();

  if (mongoose.connection.readyState === 1) {
    try {
      const readiness = await initializeCodingModule();
      console.log(
        `[SpaceOne Coding] Initialized (topology=${readiness.topology}, executionReady=${readiness.executionReady})`
      );
    } catch (err) {
      console.error(`[SpaceOne Coding Fatal Error] ${err.message}`);
      process.exit(1);
    }
  } else if (process.env.NODE_ENV === 'production') {
    console.error('[SpaceOne Fatal Error] MongoDB connection required in production');
    process.exit(1);
  }

  serverInstance = app.listen(PORT, () => {
    console.log(`[SpaceOne Server] Running in ${process.env.NODE_ENV || 'development'} mode on port ${PORT}`);
    console.log(`[SpaceOne Server] Health check available at http://localhost:${PORT}/api/health`);
  });

  if (process.env.NODE_ENV !== 'test') {
    if (emailService.isSmtpConfigured()) {
      emailService
        .verifySmtpConnection()
        .then(() => {
          const cfg = emailService.getSmtpConfig();
          console.log(
            `[SpaceOne Email] SMTP verification service ready (${cfg.host}:${cfg.port}, from=${cfg.fromEmail})`
          );
        })
        .catch((err) => {
          console.warn(`[SpaceOne Email] SMTP configured but unreachable: ${err.message}`);
        });
    } else {
      console.warn('[SpaceOne Email] SMTP is not configured; email verification delivery disabled.');
    }
  }

  return serverInstance;
};

bootstrapServer();

// Handle unhandled promise rejections
process.on('unhandledRejection', (err) => {
  console.error('[SpaceOne Server] Unhandled Rejection:', err.message);
});

module.exports = app;
