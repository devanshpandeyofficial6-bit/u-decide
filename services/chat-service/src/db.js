const mongoose = require('mongoose');
const { logger } = require('./platform/logger');

async function connect() {
  const uri = process.env.MONGO_URI || 'mongodb://localhost:27017/chat_db';
  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: Number(process.env.MONGO_CONNECT_TIMEOUT_MS || 5000),
    socketTimeoutMS: Number(process.env.MONGO_SOCKET_TIMEOUT_MS || 10000),
    maxPoolSize: Number(process.env.MONGO_POOL_MAX || 20),
  });
  logger.info('mongo_connected', { db: mongoose.connection.name });
}

async function ping() {
  if (mongoose.connection.readyState !== 1) return false;
  await mongoose.connection.db.admin().ping();
  return true;
}

async function disconnect() {
  await mongoose.disconnect();
}

module.exports = { connect, ping, disconnect };
