const mongoose = require('mongoose');

/**
 * Safely masks database credentials from URI string for logging.
 */
const maskMongoURI = (uri) => {
  if (!uri || typeof uri !== 'string') return 'undefined';
  return uri.replace(/\/\/[^:]+:[^@]+@/, '//***:***@');
};

const connectDB = async () => {
  const mongoURI = process.env.MONGODB_URI || 'mongodb://localhost:27017/spaceone';
  const maskedURI = maskMongoURI(mongoURI);

  // Warn if unreplaced template placeholders remain
  if (mongoURI.includes('<password>') || mongoURI.includes('<username>')) {
    console.warn(
      `[SpaceOne DB Warning] MONGODB_URI contains placeholder text ('<password>' or '<username>'). ` +
      `Please replace these with your actual MongoDB Atlas database user credentials.`
    );
  }

  try {
    const conn = await mongoose.connect(mongoURI, {
      serverSelectionTimeoutMS: 10000 // 10-second timeout for responsive feedback
    });
    console.log(`[SpaceOne DB] MongoDB Connected to cluster: ${conn.connection.host}`);
  } catch (error) {
    console.error(`[SpaceOne DB Error] Failed to connect to ${maskedURI}: ${error.message}`);

    // Atlas-specific diagnostic guidance
    if (mongoURI.includes('mongodb+srv://') || mongoURI.includes('.mongodb.net')) {
      if (error.message.includes('Authentication failed') || error.message.includes('bad auth')) {
        console.error(
          '[SpaceOne DB Atlas Tip] Authentication Failed: Verify your database username and password in .env. ' +
          'Note: If your password contains special characters like @, #, $, or %, they must be URL-encoded (e.g. @ -> %40).'
        );
      } else if (
        error.message.includes('Could not connect to any servers') ||
        error.message.includes('ECONNREFUSED') ||
        error.message.includes('ETIMEDOUT') ||
        error.message.includes('querySrv')
      ) {
        console.error(
          '[SpaceOne DB Atlas Tip] Network / Whitelist Check: In MongoDB Atlas, go to "Network Access" -> click "Add IP Address" ' +
          '-> select "Allow Access From Anywhere" (0.0.0.0/0) or add your current public IP address.'
        );
      }
    }
  }
};

mongoose.connection.on('disconnected', () => {
  console.warn('[SpaceOne DB] MongoDB connection disconnected.');
});

mongoose.connection.on('reconnected', () => {
  console.log('[SpaceOne DB] MongoDB connection re-established.');
});

module.exports = connectDB;
