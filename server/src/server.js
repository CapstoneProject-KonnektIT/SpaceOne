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

const app = require('./app');
const connectDB = require('./config/database');

const PORT = process.env.PORT || 5000;

// Connect to Database
connectDB();

// Start Server
const server = app.listen(PORT, () => {
  console.log(`[SpaceOne Server] Running in ${process.env.NODE_ENV || 'development'} mode on port ${PORT}`);
  console.log(`[SpaceOne Server] Health check available at http://localhost:${PORT}/api/health`);
});

// Handle unhandled promise rejections
process.on('unhandledRejection', (err) => {
  console.error('[SpaceOne Server] Unhandled Rejection:', err.message);
});

module.exports = server;
