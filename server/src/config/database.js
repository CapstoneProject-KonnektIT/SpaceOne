const mongoose = require('mongoose');

const connectDB = async () => {
  try {
    const mongoURI = process.env.MONGODB_URI || 'mongodb://localhost:27017/spaceone';
    const conn = await mongoose.connect(mongoURI);
    console.log(`[SpaceOne DB] MongoDB Connected: ${conn.connection.host}`);
  } catch (error) {
    console.error(`[SpaceOne DB Error] ${error.message}`);
    // Do not exit process in development if MongoDB isn't running locally yet,
    // but log the connection failure clearly.
  }
};

module.exports = connectDB;
