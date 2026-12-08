const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');

const authRoutes = require('./routes/authRoutes');
const userRoutes = require('./routes/userRoutes');
const profileCodingPlatformRoutes = require('./modules/identity/routes/profileCodingPlatformRoutes');
const institutionRoutes = require('./routes/institutionRoutes');
const { institutionContext } = require('./middleware/institutionContext');
const { router: learningRouter } = require('./modules/learning');
const { router: codingRouter } = require('./modules/coding');
const { router: notificationRouter } = require('./modules/notifications');
const {
  router: recruitmentRouter,
  adminRouter: adminRecruitmentRouter
} = require('./modules/recruitment');
const { router: aiRouter } = require('./modules/ai');
const { router: integrationsRouter } = require('./modules/integrations');
const { router: communityRouter } = require('./modules/community');
const { router: hackathonRouter } = require('./modules/hackathons');
require('./modules/rbac/auditService');
const adminRoutes = require('./modules/rbac/routes/adminRoutes');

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

const resolveAllowedCorsOrigins = () => {
  const rawValues = [process.env.FRONTEND_URL, process.env.CLIENT_URL]
    .filter(Boolean)
    .flatMap((value) => String(value).split(','))
    .map((entry) => entry.trim())
    .filter(Boolean);

  const origins = new Set();
  for (const entry of rawValues) {
    try {
      origins.add(new URL(entry).origin);
    } catch {
      origins.add(entry.replace(/\/+$/, ''));
    }
  }

  if (origins.size === 0 && process.env.NODE_ENV !== 'production') {
    origins.add('http://localhost:5173');
  }

  return origins;
};

// Middleware
app.use(
  cors({
    origin(origin, callback) {
      if (!origin) {
        return callback(null, true);
      }
      const allowedOrigins = resolveAllowedCorsOrigins();
      let normalized = origin.replace(/\/+$/, '');
      try {
        normalized = new URL(origin).origin;
      } catch {
        // Keep trimmed origin string when not a full URL
      }
      if (allowedOrigins.has(normalized)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true
  })
);
app.use(cookieParser());
app.use('/api/v1/recruitment/resumes/upload', express.json({ limit: '6mb' }));
app.use('/api/recruitment/resumes/upload', express.json({ limit: '6mb' }));
app.use('/api/v1/users/me/avatar', express.json({ limit: '4mb' }));
app.use('/api/users/me/avatar', express.json({ limit: '4mb' }));
app.use('/api/v1/tenant-documents/upload', express.json({ limit: '6mb' }));
app.use('/api/tenant-documents/upload', express.json({ limit: '6mb' }));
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
app.use('/api/v1/profile', profileCodingPlatformRoutes);
app.use('/api/v1/institutions', institutionRoutes);
app.use('/api/v1/admin/recruitment', adminRecruitmentRouter);
app.use('/api/v1/admin', adminRoutes);
app.use('/api/v1/notifications', notificationRouter);
app.use('/api/v1/coding', codingRouter);
app.use('/api/v1/recruitment', recruitmentRouter);
app.use('/api/v1/ai', aiRouter);
app.use('/api/v1/integrations', integrationsRouter);
app.use('/api/v1/community', communityRouter);
app.use('/api/v1/hackathons', hackathonRouter);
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
app.use('/api/profile', profileCodingPlatformRoutes);
app.use('/api/institutions', institutionRoutes);
app.use('/api/admin/recruitment', adminRecruitmentRouter);
app.use('/api/admin', adminRoutes);
app.use('/api/notifications', notificationRouter);
app.use('/api/coding', codingRouter);
app.use('/api/recruitment', recruitmentRouter);
app.use('/api/ai', aiRouter);
app.use('/api/integrations', integrationsRouter);
app.use('/api/community', communityRouter);
app.use('/api/hackathons', hackathonRouter);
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

  if (typeof err.retryAfterSeconds === 'number') {
    res.set('Retry-After', String(err.retryAfterSeconds));
  }

  res.status(statusCode).json({
    success: false,
    ...(err.code ? { code: err.code } : {}),
    ...(err.retryAfterSeconds !== undefined ? { retryAfterSeconds: err.retryAfterSeconds } : {}),
    ...(err.attemptsRemaining !== undefined ? { attemptsRemaining: err.attemptsRemaining } : {}),
    message: err.message || 'Internal Server Error'
  });
});

module.exports = app;
