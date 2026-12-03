const codingRoutes = require('./routes/codingRoutes');
const { Problem, Submission } = require('./models');
const { getUserCodingStats } = require('./services/submissionService');
const { formatPublicProblemDTO } = require('./services/judgingService');
const {
  initializeCodingModule,
  getModuleReadiness,
  sweepQuota,
  verifyLedgerConservation
} = require('./services/quotaService');

/**
 * Public Facade API for Module 3 (Coding & Competitive Programming)
 * Consumed by Modules 4-6 (Hackathons, Leaderboards, Gamification/XP) without direct model coupling.
 */
const getProblemSummary = async (problemId) => {
  const problem = await Problem.findById(problemId).lean();
  if (!problem || problem.status !== 'PUBLISHED') return null;
  const dto = formatPublicProblemDTO(problem);
  return {
    id: dto.id,
    title: dto.title,
    slug: dto.slug,
    difficulty: dto.difficulty,
    scope: dto.scope,
    institutionId: dto.institutionId,
    stats: dto.stats
  };
};

const hasSolvedProblem = async (userId, problemId) => {
  const solved = await Submission.exists({
    userId,
    problemId,
    verdict: 'ACCEPTED'
  });
  return Boolean(solved);
};

module.exports = {
  router: codingRoutes,
  initializeCodingModule,
  getModuleReadiness,
  sweepQuota,
  verifyLedgerConservation,
  getProblemSummary,
  hasSolvedProblem,
  getUserCodingStats
};
