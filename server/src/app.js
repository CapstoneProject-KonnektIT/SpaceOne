const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');

const authRoutes = require('./routes/authRoutes');
const userRoutes = require('./routes/userRoutes');
const institutionRoutes = require('./routes/institutionRoutes');
const { institutionContext } = require('./middleware/institutionContext');
const { router: learningRouter } = require('./modules/learning');
const { router: codingRouter } = require('./modules/coding');

// Tenant Document Verification & Custom Field Routes
const tenantRoutes = require('./routes/tenantRoutes');
const userTenantRoutes = require('./routes/userTenantRoutes');
const documentTypeRoutes = require('./routes/documentTypeRoutes');
const tenantDocumentRoutes = require('./routes/tenantDocumentRoutes');
const documentVerificationHistoryRoutes = require('./routes/documentVerificationHistoryRoutes');
const customFieldRoutes = require('./routes/customFieldRoutes');
const customFieldValueRoutes = require('./routes/customFieldValueRoutes');
const requestLogger = require('./middleware/requestLoggerMiddleware');

const app = express();

// Middleware
app.use(
  cors({
    origin: process.env.CLIENT_URL || 'http://localhost:5173',
    credentials: true
  })
);
app.use(cookieParser());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

if (process.env.NODE_ENV !== 'test') {
  app.use(requestLogger);
}

// Global Institution Context Resolver
app.use(institutionContext);

// Health Check Endpoint
app.get('/api/health', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'SpaceOne API is running'
  });
});

// v1 API Routes (Per SpaceOne Engineering Blueprint)
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/users', userRoutes);
app.use('/api/v1/institutions', institutionRoutes);
app.use('/api/v1/coding', codingRouter);
app.use('/api/v1', learningRouter);
app.use('/api/v1/tenants', tenantRoutes);
app.use('/api/v1/memberships', userTenantRoutes);
app.use('/api/v1/document-types', documentTypeRoutes);
app.use('/api/v1/tenant-documents', tenantDocumentRoutes);
app.use('/api/v1/verification-history', documentVerificationHistoryRoutes);
app.use('/api/v1/custom-fields', customFieldRoutes);
app.use('/api/v1/custom-field-values', customFieldValueRoutes);

// Backward-compatible alias mounts
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/institutions', institutionRoutes);
app.use('/api/coding', codingRouter);
app.use('/api', learningRouter);
app.use('/api/tenants', tenantRoutes);
app.use('/api/memberships', userTenantRoutes);
app.use('/api/document-types', documentTypeRoutes);
app.use('/api/tenant-documents', tenantDocumentRoutes);
app.use('/api/verification-history', documentVerificationHistoryRoutes);
app.use('/api/custom-fields', customFieldRoutes);
app.use('/api/custom-field-values', customFieldValueRoutes);

// 404 Handler
app.use((req, res, next) => {
  res.status(404).json({
    success: false,
    message: `Route ${req.originalUrl} not found`
  });
});

// Global Error Handler
app.use((err, req, res, next) => {
  // Handle Mongoose duplicate key error (11000)
  if (err.code === 11000) {
    const field = Object.keys(err.keyValue || {})[0] || 'field';
    return res.status(409).json({
      success: false,
      message: `A record with this ${field} already exists.`
    });
  }

  // Handle Mongoose ValidationError
  if (err.name === 'ValidationError') {
    const messages = Object.values(err.errors).map((e) => e.message);
    return res.status(400).json({
      success: false,
      message: messages.join('. ')
    });
  }

  // Handle CastError (invalid ObjectId)
  if (err.name === 'CastError') {
    return res.status(400).json({
      success: false,
      message: `Invalid ID format: ${err.value}`
    });
  }

  const statusCode = err.statusCode || err.status || 500;
  if (statusCode === 500 && process.env.NODE_ENV !== 'test') {
    console.error('[SpaceOne Server Error]', err.stack || err.message);
  }

  res.status(statusCode).json({
    success: false,
    ...(err.code ? { code: err.code } : {}),
    message: err.message || 'Internal Server Error'
  });
});

module.exports = app;
