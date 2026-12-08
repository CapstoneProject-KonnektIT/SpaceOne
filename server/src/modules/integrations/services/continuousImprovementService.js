/**
 * Continuous Improvement & Event Aggregation Service
 *
 * Subscribes to profile syncs, coding arena submissions, course completions,
 * and Career Passport edits using configurable thresholds and deduplication
 * so expensive AI reanalysis is never triggered on every single submission.
 */

const { onActivity } = require('../../../events');

const DEFAULT_SUBMISSION_THRESHOLD = 5;
const REANALYSIS_COOLDOWN_MS = 10 * 60 * 1000;

const userTracker = new Map();
let registered = false;

const getSubmissionThreshold = () => {
  const configured = Number(process.env.SKILL_REANALYSIS_SUBMISSION_THRESHOLD);
  return Number.isFinite(configured) && configured >= 1 ? configured : DEFAULT_SUBMISSION_THRESHOLD;
};

const getOrInitState = (userId) => {
  const key = String(userId);
  if (!userTracker.has(key)) {
    userTracker.set(key, {
      submissionsSinceLastAnalysis: 0,
      pendingReasons: new Set(),
      lastEventAt: null,
      lastAnalyzedAt: null
    });
  }
  return userTracker.get(key);
};

const recordEvent = (userId, reason, { immediate = true } = {}) => {
  if (!userId) return;
  const state = getOrInitState(userId);
  state.lastEventAt = new Date();
  if (immediate) {
    state.pendingReasons.add(reason);
  }
};

const handleSubmissionEvent = (userId) => {
  if (!userId) return;
  const state = getOrInitState(userId);
  state.submissionsSinceLastAnalysis += 1;
  state.lastEventAt = new Date();
  if (state.submissionsSinceLastAnalysis >= getSubmissionThreshold()) {
    state.pendingReasons.add('CODING_ARENA_MILESTONE');
  }
};

const getReanalysisStatus = (userId) => {
  const state = getOrInitState(userId);
  const reasons = Array.from(state.pendingReasons);
  const withinCooldown =
    state.lastAnalyzedAt && Date.now() - state.lastAnalyzedAt.getTime() < REANALYSIS_COOLDOWN_MS;

  return {
    recommended: reasons.length > 0 && !withinCooldown,
    reasons,
    submissionsSinceLastAnalysis: state.submissionsSinceLastAnalysis,
    submissionThreshold: getSubmissionThreshold(),
    lastEventAt: state.lastEventAt,
    lastAnalyzedAt: state.lastAnalyzedAt,
    withinCooldown: Boolean(withinCooldown)
  };
};

const markAnalysisCompleted = (userId) => {
  if (!userId) return;
  const state = getOrInitState(userId);
  state.submissionsSinceLastAnalysis = 0;
  state.pendingReasons.clear();
  state.lastAnalyzedAt = new Date();
};

const resetContinuousTrackerForTests = () => {
  userTracker.clear();
};

const registerContinuousImprovementSubscribers = () => {
  if (registered) return;
  registered = true;

  onActivity('integrations.profile.synced', (payload = {}) => {
    recordEvent(payload.userId, `PROFILE_SYNCED:${String(payload.provider || '').toUpperCase()}`);
  });

  onActivity('learning.course.completed', (payload = {}) => {
    recordEvent(payload.userId, 'COURSE_COMPLETED');
  });

  onActivity('passport.professional_profile.updated', (payload = {}) => {
    recordEvent(payload.userId, 'PROFESSIONAL_PROFILE_UPDATED');
  });

  onActivity('coding.submission.completed', (payload = {}) => {
    handleSubmissionEvent(payload.userId);
  });
};

registerContinuousImprovementSubscribers();

module.exports = {
  getReanalysisStatus,
  markAnalysisCompleted,
  recordEvent,
  handleSubmissionEvent,
  resetContinuousTrackerForTests,
  registerContinuousImprovementSubscribers
};
