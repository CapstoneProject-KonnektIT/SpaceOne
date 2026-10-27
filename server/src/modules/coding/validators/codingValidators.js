const validateCreateProblem = (req, res, next) => {
  const { title, scope } = req.body || {};
  if (!title || typeof title !== 'string' || title.trim().length < 3) {
    return res.status(400).json({
      success: false,
      message: 'Problem title is required and must be at least 3 characters'
    });
  }
  if (scope !== undefined) {
    const normalizedScope = String(scope).trim().toUpperCase();
    if (normalizedScope !== 'GLOBAL' && normalizedScope !== 'INSTITUTION') {
      return res.status(400).json({
        success: false,
        message: 'scope must be GLOBAL or INSTITUTION'
      });
    }
  }
  return next();
};

const validateRunCode = (req, res, next) => {
  const { language, code, input } = req.body || {};
  if (!language || typeof language !== 'string') {
    return res.status(400).json({
      success: false,
      message: 'language is required'
    });
  }
  if (!code || typeof code !== 'string' || code.trim().length === 0) {
    return res.status(400).json({
      success: false,
      message: 'code must be a non-empty string'
    });
  }
  if (input !== undefined && typeof input !== 'string') {
    return res.status(400).json({
      success: false,
      message: 'input must be a string'
    });
  }
  return next();
};

const validateSubmitCode = (req, res, next) => {
  const { problemId, language, code } = req.body || {};
  if (!problemId || typeof problemId !== 'string') {
    return res.status(400).json({
      success: false,
      message: 'problemId is required'
    });
  }
  if (!language || typeof language !== 'string') {
    return res.status(400).json({
      success: false,
      message: 'language is required'
    });
  }
  if (!code || typeof code !== 'string' || code.trim().length === 0) {
    return res.status(400).json({
      success: false,
      message: 'code must be a non-empty string'
    });
  }
  return next();
};

const validateAdminSettle = (req, res, next) => {
  const { billedRuns, dispatched } = req.body || {};
  if (!Number.isInteger(billedRuns) || billedRuns < 0 || billedRuns > 8) {
    return res.status(400).json({
      success: false,
      message: 'billedRuns must be an integer between 0 and 8'
    });
  }
  if (typeof dispatched !== 'boolean') {
    return res.status(400).json({
      success: false,
      message: 'dispatched must be a boolean'
    });
  }
  if (!dispatched && billedRuns !== 0) {
    return res.status(400).json({
      success: false,
      message: 'Undispatched reservation cannot have non-zero billedRuns'
    });
  }
  return next();
};

module.exports = {
  validateCreateProblem,
  validateRunCode,
  validateSubmitCode,
  validateAdminSettle
};
