
/**
 * errorMiddleware.js
 *
 * Centralised Express error-handling middleware.
 *
 * All errors propagated via next(err) land here.  Operational errors that
 * carry a numeric `statusCode` property (set by createError() helpers
 * throughout the codebase) are forwarded to the client as-is.  Unexpected
 * errors (database failures, programming mistakes, etc.) are logged in full
 * and answered with a generic 500 so internal details never reach the client.
 */

// Known Mongoose / MongoDB error code for unique-index violations.
const MONGO_DUPLICATE_KEY = 11000;

/**
 * Determine whether this is a Mongoose CastError caused by an invalid
 * ObjectId so we can convert it to a 400 instead of a 500.
 */
const isMongooseCastError = (err) =>
    err.name === 'CastError' && err.kind === 'ObjectId';

/**
 * Convert a raw Mongoose / MongoDB driver error into a friendly operational
 * error with the appropriate HTTP status code.
 *
 * Returns null when the error is not a recognisable Mongoose error.
 */
const normalizeMongooseError = (err) => {
    if (isMongooseCastError(err)) {
        const e = new Error('Invalid resource ID format');
        e.statusCode = 400;
        return e;
    }

    if (err.code === MONGO_DUPLICATE_KEY) {
        // The model-level duplicate handling in services catches most cases,
        // but this acts as a safety net.
        const e = new Error('A record with that value already exists');
        e.statusCode = 409;
        return e;
    }

    if (err.name === 'ValidationError') {
        // Flatten Mongoose validation messages into one readable string.
        const messages = Object.values(err.errors)
            .map((e) => e.message)
            .join('; ');

        const e = new Error(messages);
        e.statusCode = 422;
        return e;
    }

    return null;
};

/**
 * Global error handler.
 *
 * Must be registered as the LAST middleware in app.js (after all routes).
 * Express identifies error-handling middleware by its four-argument signature.
 */
// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, next) => {
    // Attempt to convert Mongoose-specific errors first.
    const normalised = normalizeMongooseError(err);
    const target = normalised || err;

    const statusCode =
        typeof target.statusCode === 'number' &&
        target.statusCode >= 100 &&
        target.statusCode < 600
            ? target.statusCode
            : 500;

    const isServerError = statusCode >= 500;

    if (isServerError) {
        // Log the full stack for unexpected errors; never expose it to clients.
        console.error('[SpaceOne] Unhandled error:', err.stack || err);
    }

    return res.status(statusCode).json({
        success: false,
        message: isServerError
            ? 'An unexpected error occurred. Please try again later.'
            : target.message,
        // Include a code hint in development to aid debugging.
        ...(process.env.NODE_ENV !== 'production' &&
            isServerError && { debug: err.message }),
    });
};

/**
 * 404 handler.
 *
 * Register this BEFORE the errorHandler but AFTER all valid routes so that
 * any unmatched request is answered with a tidy 404.
 */
const notFoundHandler = (req, res, next) => {
    const err = new Error(`Route ${req.method} ${req.originalUrl} not found`);
    err.statusCode = 404;
    return next(err);
};

module.exports = {
    errorHandler,
    notFoundHandler,
};
