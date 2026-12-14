/**
 * HTTP and Socket.IO server entry point with MongoDB connection bootstrap.
 */
require('dotenv').config();
const http = require('http');
const jwt = require('jsonwebtoken');
const { Server } = require('socket.io');
const app = require('./app');
const connectDB = require('./config/db');
const logger = require('./utils/logger');

const PORT = process.env.PORT || 5000;

const startServer = async () => {
  if (!process.env.MONGODB_URI) {
    console.error('FATAL: MONGODB_URI is not set');
    process.exit(1);
  }
  if (!process.env.JWT_SECRET) {
    console.error('FATAL: JWT_SECRET is not set');
    process.exit(1);
  }

  await connectDB();
  const server = http.createServer(app);

  const { isOriginAllowed } = require('./config/cors');

  const io = new Server(server, {
    path: '/socket.io',
    cors: {
      origin: (origin, callback) => {
        if (isOriginAllowed(origin)) {
          callback(null, true);
        } else {
          callback(new Error(`Origin ${origin} not allowed by CORS`));
        }
      },
      credentials: true,
      methods: ['GET', 'POST'],
    },
  });

  io.use((socket, next) => {
    try {
      const token =
        socket.handshake.auth?.token ||
        (socket.handshake.headers?.authorization || '').replace(/^Bearer\s+/i, '');
      if (!token) return next(new Error('Unauthorized'));
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      if (!decoded?.id) return next(new Error('Unauthorized'));
      socket.userId = decoded.id.toString();
      return next();
    } catch {
      return next(new Error('Unauthorized'));
    }
  });

  io.on('connection', (socket) => {
    socket.join(`user:${socket.userId}`);
    logger.info('socket_connected', { userId: socket.userId });
  });

  io.engine.on('connection_error', (err) => {
    logger.warn('socket_engine_error', { code: err.code, message: err.message });
  });

  app.set('io', io);
  global.io = io;

  server.keepAliveTimeout = 65000;
  server.headersTimeout = 66000;

  server.listen(PORT, () => {
    logger.info('server_listen', { port: PORT, env: process.env.NODE_ENV || 'development' });
  });

  const shutdown = () => {
    logger.info('server_shutdown', {});
    io.close(() => {
      server.close(async () => {
        try {
          const mongoose = require('mongoose');
          if (mongoose.connection.readyState !== 0) {
            await mongoose.connection.close(false);
          }
        } catch {}
        process.exit(0);
      });
    });
    setTimeout(() => process.exit(1), 10000).unref();
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
  process.on('unhandledRejection', (err) => {
    logger.error('unhandled_rejection', { message: err?.message || String(err) });
  });
};

startServer().catch((err) => {
  console.error('Failed to start:', err.message);
  process.exit(1);
});
