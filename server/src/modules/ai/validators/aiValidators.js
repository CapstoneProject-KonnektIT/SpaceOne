const { body, query, param, validationResult } = (() => {
  // SpaceOne uses explicit lightweight validation helpers rather than external express-validator dependency
  return {};
})();

const mongoose = require('mongoose');
const { createHttpError } = require('../services/aiPermissionService');

const requireNonEmptyString = (val, fieldName, { min = 1, max = 4000 } = {}) => {
  if (typeof val !== 'string' || val.trim().length < min) {
    throw createHttpError(`${fieldName} must be at least ${min} characters`, 400, 'VALIDATION_ERROR');
  }
  return val.trim().slice(0, max);
};

const validateOptionalObjectId = (val, fieldName) => {
  if (val === undefined || val === null || val === '') return null;
  if (!mongoose.isValidObjectId(val)) {
    throw createHttpError(`Invalid ${fieldName}`, 400, 'VALIDATION_ERROR');
  }
  return String(val);
};

module.exports = {
  requireNonEmptyString,
  validateOptionalObjectId
};
