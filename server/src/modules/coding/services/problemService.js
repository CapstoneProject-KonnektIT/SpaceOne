const mongoose = require('mongoose');
const identityFacade = require('../../identity');
const {
  INSTITUTION_ROLES,
  normalizeInstitutionRole,
  isPlatformAdminRole
} = require('../../rbac/roles');
const { Problem, Submission } = require('../models');
const {
  SUPPORTED_LANGUAGES,
  resolveLanguage,
  createHttpError
} = require('../config/codingConfig');
const {
  MIN_SUBMISSION_TESTS,
  MAX_SUBMISSION_TESTS,
  MAX_CODE_BYTES,
  MAX_INPUT_BYTES
} = require('./codeExecutionService');
const {
  formatPublicProblemDTO,
  formatAuthorProblemDTO
} = require('./judgingService');

const MIN_SAMPLE_CASES = 1;
const MAX_SAMPLE_CASES = 3;
const VALID_DIFFICULTIES = new Set(['EASY', 'MEDIUM', 'HARD']);
const VALID_SCOPES = new Set(['GLOBAL', 'INSTITUTION']);

const generateSlug = (title) => {
  const base = String(title || 'problem')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 80);
  const suffix = Math.floor(1000 + Math.random() * 9000);
  return `${base || 'problem'}-${suffix}`;
};

const findProblemQuery = (idOrSlug) => {
  if (mongoose.Types.ObjectId.isValid(idOrSlug) && String(new mongoose.Types.ObjectId(idOrSlug)) === String(idOrSlug)) {
    return { _id: idOrSlug };
  }
  return { slug: String(idOrSlug).trim().toLowerCase() };
};

const normalizeLanguagesAndStarter = (supportedLanguages, starterCode = {}) => {
  const langs = Array.isArray(supportedLanguages) && supportedLanguages.length > 0
    ? supportedLanguages
    : ['python', 'javascript', 'cpp', 'java'];

  const normalizedLangs = [];
  for (const rawLang of langs) {
    const resolved = resolveLanguage(rawLang);
    if (!resolved) {
      throw createHttpError(
        400,
        `Unsupported language "${rawLang}". Allowed: ${Object.keys(SUPPORTED_LANGUAGES).join(', ')}`,
        'UNSUPPORTED_LANGUAGE'
      );
    }
    if (!normalizedLangs.includes(resolved.key)) {
      normalizedLangs.push(resolved.key);
    }
  }

  const normalizedStarter = {};
  for (const langKey of normalizedLangs) {
    const customStarter =
      starterCode && typeof starterCode[langKey] === 'string' && starterCode[langKey].trim().length > 0
        ? starterCode[langKey]
        : SUPPORTED_LANGUAGES[langKey].defaultStarter;
    normalizedStarter[langKey] = customStarter;
  }

  return { normalizedLangs, normalizedStarter };
};

const sanitizeSampleCases = (sampleCases = []) => {
  if (!Array.isArray(sampleCases)) {
    throw createHttpError(400, 'sampleCases must be an array', 'INVALID_SAMPLE_CASES');
  }
  if (sampleCases.length > MAX_SAMPLE_CASES) {
    throw createHttpError(
      400,
      `sampleCases cannot exceed ${MAX_SAMPLE_CASES} examples`,
      'INVALID_SAMPLE_CASES'
    );
  }
  return sampleCases.map((sc, idx) => {
    if (!sc || typeof sc !== 'object' || typeof sc.expectedOutput !== 'string') {
      throw createHttpError(
        400,
        `sampleCases[${idx}] requires string expectedOutput`,
        'INVALID_SAMPLE_CASES'
      );
    }
    return {
      input: typeof sc.input === 'string' ? sc.input : '',
      expectedOutput: sc.expectedOutput,
      explanation: typeof sc.explanation === 'string' ? sc.explanation : ''
    };
  });
};

const sanitizeTestCases = (testCases = []) => {
  if (!Array.isArray(testCases)) {
    throw createHttpError(400, 'testCases must be an array', 'INVALID_TEST_CASES');
  }
  if (testCases.length > MAX_SUBMISSION_TESTS) {
    throw createHttpError(
      400,
      `Single-batch MVP supports at most ${MAX_SUBMISSION_TESTS} judging testCases per problem`,
      'INVALID_TEST_CASES'
    );
  }
  return testCases.map((tc, idx) => {
    if (!tc || typeof tc !== 'object' || typeof tc.expectedOutput !== 'string') {
      throw createHttpError(
        400,
        `testCases[${idx}] requires string expectedOutput`,
        'INVALID_TEST_CASES'
      );
    }
    const input = typeof tc.input === 'string' ? tc.input : '';
    if (
      Buffer.byteLength(input, 'utf8') > MAX_INPUT_BYTES ||
      Buffer.byteLength(tc.expectedOutput, 'utf8') > MAX_INPUT_BYTES
    ) {
      throw createHttpError(
        400,
        `testCases[${idx}] exceeds 100 KB input/output size limit`,
        'INVALID_TEST_CASES'
      );
    }
    return {
      input,
      expectedOutput: tc.expectedOutput,
      hidden: typeof tc.hidden === 'boolean' ? tc.hidden : true,
      weight: Number.isInteger(tc.weight) && tc.weight >= 1 ? tc.weight : 1
    };
  });
};

const sanitizeReferenceSolutions = (referenceSolutions = {}) => {
  if (!referenceSolutions || typeof referenceSolutions !== 'object' || Array.isArray(referenceSolutions)) {
    throw createHttpError(400, 'referenceSolutions must be a language map object', 'INVALID_REFERENCE_SOLUTIONS');
  }
  const normalized = {};
  for (const [rawLang, rawCode] of Object.entries(referenceSolutions)) {
    const resolved = resolveLanguage(rawLang);
    if (!resolved) {
      throw createHttpError(
        400,
        `Unsupported reference solution language "${rawLang}". Allowed: ${Object.keys(SUPPORTED_LANGUAGES).join(', ')}`,
        'UNSUPPORTED_LANGUAGE'
      );
    }
    if (typeof rawCode !== 'string' || rawCode.trim().length === 0) {
      throw createHttpError(
        400,
        `referenceSolutions.${resolved.key} must be a non-empty string`,
        'INVALID_REFERENCE_SOLUTIONS'
      );
    }
    if (Buffer.byteLength(rawCode, 'utf8') > MAX_CODE_BYTES) {
      throw createHttpError(
        400,
        `referenceSolutions.${resolved.key} exceeds 100 KB code size limit`,
        'INVALID_REFERENCE_SOLUTIONS'
      );
    }
    normalized[resolved.key] = rawCode;
  }
  return normalized;
};

const checkProblemManagePermission = async (problem, user, action = 'edit') => {
  if (!user) {
    throw createHttpError(401, 'Authentication required', 'AUTH_REQUIRED');
  }
  if (isPlatformAdminRole(user.platformRole)) {
    return true;
  }

  if (problem.scope === 'GLOBAL') {
    throw createHttpError(
      403,
      `Only PLATFORM_ADMIN can ${action} global coding problems`,
      'FORBIDDEN'
    );
  }

  const instId = problem.institutionId?._id || problem.institutionId;
  const membership = await identityFacade.getActiveMembership(user._id, instId);
  if (!membership) {
    throw createHttpError(
      403,
      'You are not an active member of this problem\'s institution',
      'FORBIDDEN'
    );
  }

  const canonicalMemberRole = normalizeInstitutionRole(membership.role);
  if (canonicalMemberRole === INSTITUTION_ROLES.INSTITUTION_ADMIN) {
    return true;
  }

  if (action === 'publish' || action === 'archive') {
    throw createHttpError(
      403,
      `Only INSTITUTION_ADMIN or PLATFORM_ADMIN can ${action} institution problems`,
      'FORBIDDEN'
    );
  }

  // action === 'edit' or 'view_author'
  const isCreator = String(problem.createdBy?._id || problem.createdBy) === String(user._id);
  if (canonicalMemberRole === INSTITUTION_ROLES.INSTITUTION_TEACHER && isCreator) {
    if (action === 'edit' && problem.status !== 'DRAFT') {
      throw createHttpError(
        403,
        'Teachers can only edit their institution problems while in DRAFT status',
        'FORBIDDEN'
      );
    }
    return true;
  }

  throw createHttpError(403, 'Not authorized to manage this coding problem', 'FORBIDDEN');
};

/**
 * Creates a coding problem in DRAFT status.
 */
const createProblem = async (data, user, institutionHeaderId = null) => {
  if (!user) {
    throw createHttpError(401, 'Authentication required', 'AUTH_REQUIRED');
  }

  const scope = data.scope ? String(data.scope).trim().toUpperCase() : 'GLOBAL';
  if (!VALID_SCOPES.has(scope)) {
    throw createHttpError(400, 'scope must be GLOBAL or INSTITUTION', 'INVALID_SCOPE');
  }

  let targetInstitutionId = null;
  if (scope === 'GLOBAL') {
    if (!isPlatformAdminRole(user.platformRole)) {
      throw createHttpError(
        403,
        'Only PLATFORM_ADMIN can create global coding problems',
        'FORBIDDEN'
      );
    }
  } else {
    targetInstitutionId = data.institutionId || institutionHeaderId;
    if (!targetInstitutionId || !mongoose.Types.ObjectId.isValid(targetInstitutionId)) {
      throw createHttpError(
        400,
        'Valid institutionId is required for INSTITUTION-scoped problems',
        'MISSING_INSTITUTION_ID'
      );
    }
    if (!isPlatformAdminRole(user.platformRole)) {
      const membership = await identityFacade.getActiveMembership(user._id, targetInstitutionId);
      const memberRole = membership ? normalizeInstitutionRole(membership.role) : null;
      if (
        !membership ||
        ![INSTITUTION_ROLES.INSTITUTION_TEACHER, INSTITUTION_ROLES.INSTITUTION_ADMIN].includes(
          memberRole
        )
      ) {
        throw createHttpError(
          403,
          'Only active TEACHER or INSTITUTION_ADMIN members can create institution problems',
          'FORBIDDEN'
        );
      }
    }
  }

  if (!data.title || typeof data.title !== 'string' || data.title.trim().length < 3) {
    throw createHttpError(400, 'Problem title must be at least 3 characters', 'INVALID_TITLE');
  }

  const difficulty = data.difficulty ? String(data.difficulty).trim().toUpperCase() : 'EASY';
  if (!VALID_DIFFICULTIES.has(difficulty)) {
    throw createHttpError(400, 'difficulty must be EASY, MEDIUM, or HARD', 'INVALID_DIFFICULTY');
  }

  const checker = data.checker || 'trim';
  if (checker !== 'trim' && checker !== 'exact') {
    throw createHttpError(400, 'checker must be "trim" or "exact"', 'INVALID_CHECKER');
  }

  const timeLimitSeconds = data.timeLimitSeconds !== undefined ? Number(data.timeLimitSeconds) : 2;
  if (!Number.isInteger(timeLimitSeconds) || timeLimitSeconds < 1 || timeLimitSeconds > 30) {
    throw createHttpError(400, 'timeLimitSeconds must be an integer between 1 and 30', 'INVALID_TIME_LIMIT');
  }

  const memoryLimitMb = data.memoryLimitMb !== undefined ? Number(data.memoryLimitMb) : 256;
  if (!Number.isInteger(memoryLimitMb) || memoryLimitMb < 64 || memoryLimitMb > 512) {
    throw createHttpError(400, 'memoryLimitMb must be an integer between 64 and 512', 'INVALID_MEMORY_LIMIT');
  }

  const { normalizedLangs, normalizedStarter } = normalizeLanguagesAndStarter(
    data.supportedLanguages,
    data.starterCode
  );
  const sampleCases = data.sampleCases ? sanitizeSampleCases(data.sampleCases) : [];
  const testCases = data.testCases ? sanitizeTestCases(data.testCases) : [];
  const referenceSolutions = data.referenceSolutions
    ? sanitizeReferenceSolutions(data.referenceSolutions)
    : {};
  const sourceAttribution =
    typeof data.sourceAttribution === 'string' ? data.sourceAttribution.trim().slice(0, 300) : '';

  const problem = await Problem.create({
    title: data.title.trim(),
    slug: generateSlug(data.title),
    description: typeof data.description === 'string' ? data.description : '',
    inputFormat: typeof data.inputFormat === 'string' ? data.inputFormat : '',
    outputFormat: typeof data.outputFormat === 'string' ? data.outputFormat : '',
    constraints: typeof data.constraints === 'string' ? data.constraints : '',
    difficulty,
    tags: Array.isArray(data.tags)
      ? data.tags.map((t) => String(t).trim().toLowerCase()).filter(Boolean)
      : [],
    scope,
    institutionId: targetInstitutionId,
    status: 'DRAFT', // Strictly enforced default lifecycle state
    checker,
    timeLimitSeconds,
    memoryLimitMb,
    supportedLanguages: normalizedLangs,
    starterCode: normalizedStarter,
    sampleCases,
    testCases,
    referenceSolutions,
    sourceAttribution,
    createdBy: user._id
  });

  const fullDoc = await Problem.findById(problem._id).select('+testCases +referenceSolutions');
  return formatAuthorProblemDTO(fullDoc);
};

/**
 * Updates an existing problem (excluding status transitions, which use publish/archive).
 */
const updateProblem = async (idOrSlug, updates, user) => {
  const problem = await Problem.findOne(findProblemQuery(idOrSlug)).select(
    '+testCases +referenceSolutions'
  );
  if (!problem) {
    throw createHttpError(404, 'Coding problem not found', 'PROBLEM_NOT_FOUND');
  }

  await checkProblemManagePermission(problem, user, 'edit');

  if (updates.title !== undefined) {
    if (typeof updates.title !== 'string' || updates.title.trim().length < 3) {
      throw createHttpError(400, 'Problem title must be at least 3 characters', 'INVALID_TITLE');
    }
    problem.title = updates.title.trim();
  }
  if (updates.description !== undefined) problem.description = String(updates.description);
  if (updates.inputFormat !== undefined) problem.inputFormat = String(updates.inputFormat);
  if (updates.outputFormat !== undefined) problem.outputFormat = String(updates.outputFormat);
  if (updates.constraints !== undefined) problem.constraints = String(updates.constraints);

  if (updates.difficulty !== undefined) {
    const diff = String(updates.difficulty).trim().toUpperCase();
    if (!VALID_DIFFICULTIES.has(diff)) {
      throw createHttpError(400, 'difficulty must be EASY, MEDIUM, or HARD', 'INVALID_DIFFICULTY');
    }
    problem.difficulty = diff;
  }

  if (updates.tags !== undefined && Array.isArray(updates.tags)) {
    problem.tags = updates.tags.map((t) => String(t).trim().toLowerCase()).filter(Boolean);
  }

  if (updates.checker !== undefined) {
    if (updates.checker !== 'trim' && updates.checker !== 'exact') {
      throw createHttpError(400, 'checker must be "trim" or "exact"', 'INVALID_CHECKER');
    }
    problem.checker = updates.checker;
  }

  if (updates.timeLimitSeconds !== undefined) {
    const tl = Number(updates.timeLimitSeconds);
    if (!Number.isInteger(tl) || tl < 1 || tl > 30) {
      throw createHttpError(400, 'timeLimitSeconds must be 1..30', 'INVALID_TIME_LIMIT');
    }
    problem.timeLimitSeconds = tl;
  }

  if (updates.memoryLimitMb !== undefined) {
    const mem = Number(updates.memoryLimitMb);
    if (!Number.isInteger(mem) || mem < 64 || mem > 512) {
      throw createHttpError(400, 'memoryLimitMb must be 64..512', 'INVALID_MEMORY_LIMIT');
    }
    problem.memoryLimitMb = mem;
  }

  if (updates.supportedLanguages !== undefined || updates.starterCode !== undefined) {
    const { normalizedLangs, normalizedStarter } = normalizeLanguagesAndStarter(
      updates.supportedLanguages ?? problem.supportedLanguages,
      updates.starterCode ?? problem.starterCode
    );
    problem.supportedLanguages = normalizedLangs;
    problem.starterCode = normalizedStarter;
    problem.markModified('starterCode');
  }

  if (updates.sampleCases !== undefined) {
    problem.sampleCases = sanitizeSampleCases(updates.sampleCases);
  }

  if (updates.testCases !== undefined) {
    problem.testCases = sanitizeTestCases(updates.testCases);
  }

  if (updates.referenceSolutions !== undefined) {
    problem.referenceSolutions = sanitizeReferenceSolutions(updates.referenceSolutions);
    problem.markModified('referenceSolutions');
  }

  if (updates.sourceAttribution !== undefined) {
    problem.sourceAttribution = String(updates.sourceAttribution).trim().slice(0, 300);
  }

  await problem.save();
  return formatAuthorProblemDTO(problem);
};

/**
 * Validates the complete publish checklist and transitions DRAFT -> PUBLISHED.
 */
const publishProblem = async (idOrSlug, user) => {
  const problem = await Problem.findOne(findProblemQuery(idOrSlug)).select('+testCases');
  if (!problem) {
    throw createHttpError(404, 'Coding problem not found', 'PROBLEM_NOT_FOUND');
  }

  await checkProblemManagePermission(problem, user, 'publish');

  if (problem.status !== 'DRAFT') {
    throw createHttpError(
      400,
      `Only DRAFT problems can be published (current status: ${problem.status})`,
      'INVALID_STATUS_TRANSITION'
    );
  }

  const missingFields = [];
  if (!problem.title || !problem.title.trim()) missingFields.push('title');
  if (!problem.description || !problem.description.trim()) missingFields.push('description');
  if (!problem.inputFormat || !problem.inputFormat.trim()) missingFields.push('inputFormat');
  if (!problem.outputFormat || !problem.outputFormat.trim()) missingFields.push('outputFormat');
  if (!problem.constraints || !problem.constraints.trim()) missingFields.push('constraints');

  if (missingFields.length > 0) {
    throw createHttpError(
      400,
      `Cannot publish problem: missing required fields [${missingFields.join(', ')}]`,
      'PUBLISH_VALIDATION_FAILED'
    );
  }

  if (!VALID_DIFFICULTIES.has(problem.difficulty)) {
    throw createHttpError(400, 'Cannot publish problem: invalid difficulty', 'PUBLISH_VALIDATION_FAILED');
  }

  if (
    !Array.isArray(problem.sampleCases) ||
    problem.sampleCases.length < MIN_SAMPLE_CASES ||
    problem.sampleCases.length > MAX_SAMPLE_CASES
  ) {
    throw createHttpError(
      400,
      `Cannot publish problem: sampleCases must contain ${MIN_SAMPLE_CASES} to ${MAX_SAMPLE_CASES} public examples`,
      'PUBLISH_VALIDATION_FAILED'
    );
  }

  if (
    !Array.isArray(problem.testCases) ||
    problem.testCases.length < MIN_SUBMISSION_TESTS ||
    problem.testCases.length > MAX_SUBMISSION_TESTS
  ) {
    throw createHttpError(
      400,
      `Cannot publish problem: testCases must contain ${MIN_SUBMISSION_TESTS} to ${MAX_SUBMISSION_TESTS} judging tests`,
      'PUBLISH_VALIDATION_FAILED'
    );
  }

  if (!Array.isArray(problem.supportedLanguages) || problem.supportedLanguages.length === 0) {
    throw createHttpError(
      400,
      'Cannot publish problem: at least 1 supported language is required',
      'PUBLISH_VALIDATION_FAILED'
    );
  }

  for (const lang of problem.supportedLanguages) {
    if (
      !SUPPORTED_LANGUAGES[lang] ||
      !problem.starterCode ||
      typeof problem.starterCode[lang] !== 'string' ||
      problem.starterCode[lang].trim().length === 0
    ) {
      throw createHttpError(
        400,
        `Cannot publish problem: missing starterCode for language "${lang}"`,
        'PUBLISH_VALIDATION_FAILED'
      );
    }
  }

  problem.status = 'PUBLISHED';
  problem.publishedBy = user._id;
  problem.publishedAt = new Date();
  await problem.save();

  return formatPublicProblemDTO(problem);
};

const archiveProblem = async (idOrSlug, user) => {
  const problem = await Problem.findOne(findProblemQuery(idOrSlug));
  if (!problem) {
    throw createHttpError(404, 'Coding problem not found', 'PROBLEM_NOT_FOUND');
  }

  await checkProblemManagePermission(problem, user, 'archive');

  problem.status = 'ARCHIVED';
  await problem.save();
  return formatPublicProblemDTO(problem);
};

/**
 * Lists problems respecting multi-tenant visibility and status rules.
 * Public responses NEVER include problem.testCases.
 */
const listProblems = async (query = {}, user = null, institutionHeaderId = null) => {
  const filter = {};
  const isPlatformAdmin = Boolean(user && isPlatformAdminRole(user.platformRole));

  if (query.difficulty) {
    const diff = String(query.difficulty).trim().toUpperCase();
    if (VALID_DIFFICULTIES.has(diff)) {
      filter.difficulty = diff;
    }
  }

  if (query.tag) {
    filter.tags = String(query.tag).trim().toLowerCase();
  }

  if (query.q && String(query.q).trim()) {
    const escaped = String(query.q).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, 'i');
    filter.$and = filter.$and || [];
    filter.$and.push({
      $or: [{ title: regex }, { description: regex }, { tags: regex }]
    });
  }

  // Scope + status visibility
  let activeMemberships = [];
  if (user && user._id && !isPlatformAdmin) {
    const allMemberships = await identityFacade.listMemberships(user._id);
    activeMemberships = allMemberships.filter((m) => m.status === 'ACTIVE' && m.institution);
  }
  const memberInstIds = activeMemberships.map((m) => m.institution.id);
  const managerInstIds = activeMemberships
    .filter((m) => ['TEACHER', 'INSTITUTION_ADMIN'].includes(m.role))
    .map((m) => m.institution.id);

  const requestedStatus = query.status ? String(query.status).trim().toUpperCase() : null;
  const requestedScope = query.scope ? String(query.scope).trim().toUpperCase() : null;
  const requestedInstId = query.institutionId || institutionHeaderId || null;

  if (requestedStatus && requestedStatus !== 'PUBLISHED') {
    if (!user) {
      throw createHttpError(401, 'Authentication required to view non-published problems', 'AUTH_REQUIRED');
    }
    if (isPlatformAdmin) {
      filter.status = requestedStatus;
      if (requestedScope) filter.scope = requestedScope;
      if (requestedInstId) filter.institutionId = requestedInstId;
    } else if (managerInstIds.length > 0) {
      filter.status = requestedStatus;
      filter.scope = 'INSTITUTION';
      if (requestedInstId) {
        if (!managerInstIds.includes(String(requestedInstId))) {
          throw createHttpError(403, 'Not authorized to view drafts for this institution', 'FORBIDDEN');
        }
        filter.institutionId = requestedInstId;
      } else {
        filter.institutionId = { $in: managerInstIds };
      }
    } else {
      throw createHttpError(403, 'Not authorized to view non-published coding problems', 'FORBIDDEN');
    }
  } else {
    filter.status = 'PUBLISHED';
    if (requestedScope === 'GLOBAL') {
      filter.scope = 'GLOBAL';
    } else if (requestedScope === 'INSTITUTION') {
      if (!user) {
        throw createHttpError(401, 'Authentication required for institution problems', 'AUTH_REQUIRED');
      }
      filter.scope = 'INSTITUTION';
      if (requestedInstId) {
        if (!isPlatformAdmin && !memberInstIds.includes(String(requestedInstId))) {
          throw createHttpError(
            403,
            'You must be an active member of this institution to browse its problems',
            'FORBIDDEN'
          );
        }
        filter.institutionId = requestedInstId;
      } else if (!isPlatformAdmin) {
        filter.institutionId = { $in: memberInstIds };
      }
    } else if (!isPlatformAdmin) {
      filter.$and = filter.$and || [];
      filter.$and.push({
        $or: [
          { scope: 'GLOBAL' },
          { scope: 'INSTITUTION', institutionId: { $in: memberInstIds } }
        ]
      });
    }
  }

  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || 20, 1), 100);
  const skip = (page - 1) * limit;

  const [problems, total] = await Promise.all([
    Problem.find(filter)
      .populate('createdBy', 'name')
      .populate('institutionId', 'name slug')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Problem.countDocuments(filter)
  ]);

  let solvedSet = new Set();
  if (user && user._id && problems.length > 0) {
    const pIds = problems.map((pr) => pr._id);
    const solvedIds = await Submission.distinct('problemId', {
      userId: user._id,
      problemId: { $in: pIds },
      verdict: 'ACCEPTED'
    });
    solvedSet = new Set(solvedIds.map((id) => String(id)));
  }

  return {
    problems: problems.map((pr) =>
      formatPublicProblemDTO(pr, {
        solvedByMe: user ? solvedSet.has(String(pr._id)) : undefined
      })
    ),
    meta: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit) || 1
    }
  };
};

const verifyProblemReadAccess = async (problem, user) => {
  const isPlatformAdmin = Boolean(user && isPlatformAdminRole(user.platformRole));

  if (problem.scope === 'INSTITUTION') {
    if (!user) {
      throw createHttpError(401, 'Authentication required to access institution problem', 'AUTH_REQUIRED');
    }
    if (!isPlatformAdmin) {
      const instId = problem.institutionId?._id || problem.institutionId;
      const membership = await identityFacade.getActiveMembership(user._id, instId);
      if (!membership) {
        throw createHttpError(
          403,
          'You must be an active member of this institution to access this problem',
          'FORBIDDEN'
        );
      }
      if (problem.status !== 'PUBLISHED') {
        const isCreator = String(problem.createdBy?._id || problem.createdBy) === String(user._id);
        const canViewDraft =
          membership.role === 'INSTITUTION_ADMIN' ||
          (membership.role === 'TEACHER' && isCreator);
        if (!canViewDraft) {
          throw createHttpError(404, 'Coding problem not found', 'PROBLEM_NOT_FOUND');
        }
      }
    }
  } else if (problem.status !== 'PUBLISHED' && !isPlatformAdmin) {
    throw createHttpError(404, 'Coding problem not found', 'PROBLEM_NOT_FOUND');
  }
};

const getProblemPublicDetail = async (idOrSlug, user = null) => {
  const problem = await Problem.findOne(findProblemQuery(idOrSlug))
    .populate('createdBy', 'name')
    .populate('institutionId', 'name slug')
    .lean();

  if (!problem) {
    throw createHttpError(404, 'Coding problem not found', 'PROBLEM_NOT_FOUND');
  }

  await verifyProblemReadAccess(problem, user);

  let solvedByMe;
  if (user && user._id) {
    const accepted = await Submission.exists({
      userId: user._id,
      problemId: problem._id,
      verdict: 'ACCEPTED'
    });
    solvedByMe = Boolean(accepted);
  }

  return formatPublicProblemDTO(problem, { solvedByMe });
};

const getProblemAuthorDetail = async (idOrSlug, user) => {
  const problem = await Problem.findOne(findProblemQuery(idOrSlug))
    .select('+testCases +referenceSolutions')
    .populate('createdBy', 'name')
    .populate('institutionId', 'name slug')
    .lean();

  if (!problem) {
    throw createHttpError(404, 'Coding problem not found', 'PROBLEM_NOT_FOUND');
  }

  await checkProblemManagePermission(problem, user, 'view_author');
  return formatAuthorProblemDTO(problem);
};

/**
 * Internal helper for submissionService & custom-run: verifies PUBLISHED + access,
 * and loads server-only testCases when includeTests === true.
 */
const loadExecutableProblem = async (idOrSlug, user, { includeTests = false } = {}) => {
  let query = Problem.findOne(findProblemQuery(idOrSlug));
  if (includeTests) {
    query = query.select('+testCases');
  }
  const problem = await query.lean();

  if (!problem) {
    throw createHttpError(404, 'Coding problem not found', 'PROBLEM_NOT_FOUND');
  }
  if (problem.status !== 'PUBLISHED') {
    throw createHttpError(
      400,
      'Code execution and submissions are only available on PUBLISHED problems',
      'PROBLEM_NOT_PUBLISHED'
    );
  }

  await verifyProblemReadAccess(problem, user);
  return problem;
};

module.exports = {
  createProblem,
  updateProblem,
  publishProblem,
  archiveProblem,
  listProblems,
  getProblemPublicDetail,
  getProblemAuthorDetail,
  loadExecutableProblem
};
