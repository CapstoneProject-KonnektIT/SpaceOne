
/**
 * app.js
 *
 * Express application setup for SpaceOne.
 *
 * Layer order (top → bottom):
 *   1. Security / CORS
 *   2. Request parsing
 *   3. Request logger
 *   4. General rate limiter
 *   5. API routes
 *   6. 404 handler
 *   7. Global error handler
 */

const express = require('express');
const cors    = require('cors');

// ── Middleware ────────────────────────────────────────────────────────────────
const requestLogger          = require('./middleware/requestLoggerMiddleware');
const { generalLimiter }     = require('./middleware/rateLimitMiddleware');
const { notFoundHandler, errorHandler } = require('./middleware/errorMiddleware');

// ── Routes ────────────────────────────────────────────────────────────────────
const userRoutes                        = require('./routes/userRoutes');
const tenantRoutes                      = require('./routes/tenantRoutes');
const userTenantRoutes                  = require('./routes/userTenantRoutes');
const documentTypeRoutes                = require('./routes/documentTypeRoutes');
const tenantDocumentRoutes              = require('./routes/tenantDocumentRoutes');
const documentVerificationHistoryRoutes = require('./routes/documentVerificationHistoryRoutes');
const customFieldRoutes                 = require('./routes/customFieldRoutes');
const customFieldValueRoutes            = require('./routes/customFieldValueRoutes');

// ─────────────────────────────────────────────────────────────────────────────

const app = express();

// 1. CORS – allow the configured frontend origin to send credentialed requests.
app.use(
    cors({
        origin: process.env.CLIENT_URL || 'http://localhost:5173',
        credentials: true,
    })
);

// 2. Body parsers.
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// 3. HTTP request logger.
app.use(requestLogger);

// 4. General rate limiter – 100 req / 15 min per IP across all API routes.
app.use('/api', generalLimiter);

// ── Health check (unauthenticated, not rate-limited) ─────────────────────────
app.get('/api/health', (req, res) => {
    res.status(200).json({
        success: true,
        message: 'SpaceOne API is running',
        timestamp: new Date().toISOString(),
    });
});

// 5. API routes.
app.use('/api/users',                 userRoutes);
app.use('/api/tenants',               tenantRoutes);
app.use('/api/memberships',           userTenantRoutes);
app.use('/api/document-types',        documentTypeRoutes);
app.use('/api/tenant-documents',      tenantDocumentRoutes);
app.use('/api/verification-history',  documentVerificationHistoryRoutes);
app.use('/api/custom-fields',         customFieldRoutes);
app.use('/api/custom-field-values',   customFieldValueRoutes);

// 6. 404 – must come after all valid routes.
app.use(notFoundHandler);

// 7. Global error handler – must be last (four-argument signature).
app.use(errorHandler);

module.exports = app;
