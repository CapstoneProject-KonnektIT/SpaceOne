
/**
 * requestLoggerMiddleware.js
 *
 * Lightweight HTTP request / response logger.
 *
 * Logs every incoming request and its final response status so that
 * developers can trace API traffic without installing a heavy third-party
 * logger.  In production the output can be piped to a log aggregator.
 *
 * Log format (single line per request):
 *   [SpaceOne] METHOD /path → STATUS_CODE (Xms)
 */

/**
 * Pad a string to a fixed width so columns line up in the terminal.
 */
const pad = (str, width) => String(str).padEnd(width);

/**
 * Return a colour-coded status code string for local development readability.
 * Falls back to plain text in environments where ANSI codes would be noise.
 */
const colorStatus = (status) => {
    if (process.env.NODE_ENV === 'production') {
        return String(status);
    }

    if (status >= 500) return `\x1b[31m${status}\x1b[0m`; // red
    if (status >= 400) return `\x1b[33m${status}\x1b[0m`; // yellow
    if (status >= 300) return `\x1b[36m${status}\x1b[0m`; // cyan
    return `\x1b[32m${status}\x1b[0m`;                    // green
};

/**
 * requestLogger middleware.
 *
 * Hooks into the response `finish` event so the actual final status code
 * is captured, not an intermediate value.
 */
const requestLogger = (req, res, next) => {
    const start = Date.now();

    res.on('finish', () => {
        const duration = Date.now() - start;
        const method   = pad(req.method, 7);
        const url      = req.originalUrl || req.url;
        const status   = colorStatus(res.statusCode);

        console.log(
            `[SpaceOne] ${method} ${url} → ${status} (${duration}ms)`
        );
    });

    return next();
};

module.exports = requestLogger;
