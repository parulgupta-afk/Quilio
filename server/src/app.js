/**
 * Express application setup with security middleware, CORS, and API route mounting.
 */
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const cookieParser = require('cookie-parser');
const rateLimit = require('express-rate-limit');

const { corsOptions } = require('./config/cors');

const app = express();

// Trust first reverse-proxy hop (Render/Vercel) so express-rate-limit sees real client IPs
app.set('trust proxy', 1);

app.use(
  helmet({
    // Allow Google Identity Services popup / postMessage in dev
    crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
  })
);
app.use(cors(corsOptions));
app.options('*', cors(corsOptions));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(cookieParser());
app.use(morgan(process.env.NODE_ENV === 'production' ? 'short' : 'dev'));

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 200,
  message: 'Too many requests from this IP, please try again later.',
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => req.path === '/health',
});
app.use('/api', limiter);

// Stricter limit for auth endpoints (brute-force resistance)
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: { message: 'Too many auth attempts. Try again later.', code: 'RATE_LIMIT' },
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => req.path === '/me',
});
app.use('/api/auth', authLimiter);

app.get('/api/health', (req, res) => {
  const mongoose = require('mongoose');
  const dbState = mongoose.connection.readyState;
  // 0=disconnected 1=connected 2=connecting 3=disconnecting
  const dbLabels = { 0: 'disconnected', 1: 'connected', 2: 'connecting', 3: 'disconnecting' };
  const dbOk = dbState === 1;
  res.status(dbOk ? 200 : 503).json({
    status: dbOk ? 'ok' : 'degraded',
    message: dbOk ? 'Quilio API is running' : 'API up but MongoDB is not connected',
    database: dbLabels[dbState] || String(dbState),
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/auth', require('./routes/auth'));
app.use('/api/users', require('./routes/users'));
app.use('/api/posts', require('./routes/posts'));
app.use('/api/social', require('./routes/social'));
app.use('/api/upload', require('./routes/upload'));
app.use('/api/search', require('./routes/search'));
app.use('/api/ai', require('./routes/ai'));
app.use('/api/learn', require('./routes/learn'));
app.use('/api/recommend', require('./routes/recommend'));
app.use('/api/notifications', require('./routes/notifications'));

app.use((req, res) => {
  res.status(404).json({ message: 'Route not found' });
});

app.use((err, req, res, next) => {
  console.error(err.stack || err.message);
  const status =
    err.code === 'LIMIT_FILE_SIZE' ||
    err.name === 'MulterError' ||
    err.name === 'CastError' ||
    err.name === 'ValidationError'
      ? 400
      : (err.statusCode || err.status || 500);
  const isProd = process.env.NODE_ENV === 'production';
  res.status(status).json({
    message: status === 500 && isProd ? 'Internal Server Error' : (err.message || 'Internal Server Error'),
    code: err.code || (status === 500 ? 'SERVER_ERROR' : undefined),
  });
});

module.exports = app;
