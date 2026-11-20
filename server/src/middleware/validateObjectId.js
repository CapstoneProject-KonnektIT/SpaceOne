
/**
 * validateObjectId.js
 *
 * Express middleware factory that validates one or more route-parameter names
 * as valid MongoDB ObjectIds before the request reaches the controller.
 *
 * Usage in a route file:
 *
 *   const { validateObjectId } = require('../middleware/validateObjectId');
 *
 *   // Single param
 *   router.get('/:id', validateObjectId('id'), controller.getById);
 *
 *   // Multiple params validated in one step
 *   router.get('/:tenantId/members/:memberId',
 *     validateObjectId('tenantId', 'memberId'),
 *     controller.getMember
 *   );
 */

const mongoose = require('mongoose');

/**
 * Returns Express middleware that validates each named route param as a
 * syntactically valid MongoDB ObjectId.
 *
 * @param {...string} paramNames – One or more `req.params` keys to check.
 * @returns {Function} Express middleware
 */
const validateObjectId = (...paramNames) => (req, res, next) => {
    for (const param of paramNames) {
        const value = req.params[param];

        if (!value) {
            return res.status(400).json({
                success: false,
                message: `Route parameter '${param}' is required`,
            });
        }

        if (!mongoose.isValidObjectId(value)) {
            return res.status(400).json({
                success: false,
                message: `Invalid ID format for '${param}'`,
            });
        }
    }

    return next();
};

module.exports = { validateObjectId };
