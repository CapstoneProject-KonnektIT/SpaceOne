
/**
 * rateLimitMiddleware.js
 *
 * Simple in-memory rate limiter built without external dependencies.
 *
 * Two pre-configured limiters are exported:
 *
 *  • generalLimiter  – applied globally to all API routes.
 *                      100 requests / 15 minutes per IP.
 *
 *  • authLimiter     – applied only to auth endpoints (login, register).
 *                      10 requests / 15 minutes per IP to slow brute-force
 *                      credential attacks.
 *
 * NOTE: This in-memory implementation is intentionally simple and suitable
 * for a single-process server.  For multi-instance / clustered deployments,
 * replace the in-process store with a shared Redis-backed store (e.g. via
 * the `rate-limiter-flexible` package).
 */

const WINDOW_MS  = 15 * 60 * 1000; // 15 minutes in milliseconds

/**
 * Create a rate-limit middleware factory.
 *
 * @param {object} options
 * @param {number} options.windowMs   – Time window in milliseconds.
 * @param {number} options.max        – Maximum requests per window per IP.
 * @param {string} [options.message]  – Custom error message sent to the client.
 * @returns {Function} Express middleware
 */
const createRateLimiter = ({
    windowMs = WINDOW_MS,
    max = 100,
    message = 'Too many requests. Please try again later.',
} = {}) => {
    // Map<ip, { count, resetAt }>
    const store = new Map();

    // Periodically purge expired entries to prevent unbounded memory growth.
    const cleanupInterval = setInterval(() => {
        const now = Date.now();

        for (const [key, record] of store.entries()) {
            if (now >= record.resetAt) {
                store.delete(key);
            }
        }
    }, windowMs);

    // Allow the Node.js process to exit even if this interval is still active.
    if (cleanupInterval.unref) {
        cleanupInterval.unref();
    }

    return (req, res, next) => {
        // Use the IP address forwarded by a trusted proxy, or fall back to
        // the socket's remote address.
        const ip  = req.ip || req.socket?.remoteAddress || 'unknown';
        const now = Date.now();

        let record = store.get(ip);

        if (!record || now >= record.resetAt) {
            // Start a fresh window for this IP.
            record = { count: 0, resetAt: now + windowMs };
            store.set(ip, record);
        }

        record.count += 1;

        // Set informational headers so clients can back off gracefully.
        res.set('X-RateLimit-Limit',     String(max));
        res.set('X-RateLimit-Remaining', String(Math.max(0, max - record.count)));
        res.set('X-RateLimit-Reset',     String(Math.ceil(record.resetAt / 1000)));

        if (record.count > max) {
            res.set('Retry-After', String(Math.ceil((record.resetAt - now) / 1000)));

            return res.status(429).json({
                success: false,
                message,
            });
        }

        return next();
    };
};

/**
 * General-purpose limiter: 100 req / 15 min per IP.
 * Apply to all API routes in app.js.
 */
const generalLimiter = createRateLimiter({
    windowMs: WINDOW_MS,
    max: 100,
    message: 'Too many requests from this IP. Please try again after 15 minutes.',
});

/**
 * Strict limiter for authentication endpoints: 10 req / 15 min per IP.
 * Apply individually to POST /api/users/register and POST /api/users/login.
 */
const authLimiter = createRateLimiter({
    windowMs: WINDOW_MS,
    max: 10,
    message:
        'Too many authentication attempts from this IP. Please try again after 15 minutes.',
});

module.exports = {
    generalLimiter,
    authLimiter,
    createRateLimiter, // exported so callers can tune their own limiters
};
