/**
 * Unified Coding Activity Calendar Aggregation Utility
 *
 * Aggregates genuine timestamped submission records for:
 *  1. Codeforces (from official `user.status` records)
 *  2. SpaceOne Coding Arena (from internal `CodingSubmission` records)
 *
 * Guarantees:
 * - Zero fabricated or simulated activity.
 * - Strict separation between accepted vs unsuccessful/failed attempts.
 * - Missing/null verdicts are never counted as accepted.
 * - Repeated attempts on the same problem count as separate submissions but only 1 unique solved problem.
 * - Uses submission timestamps (`creationTimeSeconds` / `createdAt`), never synchronization time.
 * - Timezone-consistent `YYYY-MM-DD` grouping via IANA time zones (`Intl.DateTimeFormat`).
 */

const { PROVENANCE } = require('./provenance');

const DAY_MS = 24 * 60 * 60 * 1000;

const normalizeTimeZone = (rawTz) => {
  const candidate = String(rawTz || '').trim();
  if (!candidate) return 'UTC';
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: candidate });
    return candidate;
  } catch {
    return 'UTC';
  }
};

const formatDateInTimeZone = (dateInput, timeZone = 'UTC') => {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '';
  const tz = normalizeTimeZone(timeZone);
  // en-CA formats deterministically as YYYY-MM-DD
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(d);
};

const parseYmdToUtcDate = (ymd) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ymd || '').trim());
  if (!m) return null;
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
};

const formatUtcDateToYmd = (utcDate) => {
  const y = utcDate.getUTCFullYear();
  const m = String(utcDate.getUTCMonth() + 1).padStart(2, '0');
  const d = String(utcDate.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const resolveCalendarWindow = (year = null, timeZone = 'UTC', referenceNow = new Date()) => {
  const tz = normalizeTimeZone(timeZone);
  const numericYear =
    year !== null && year !== undefined && String(year).trim() !== '' && String(year).toLowerCase() !== 'last'
      ? Number(year)
      : null;

  if (numericYear && Number.isInteger(numericYear)) {
    return {
      selectedYear: numericYear,
      timeZone: tz,
      startDateStr: `${numericYear}-01-01`,
      endDateStr: `${numericYear}-12-31`,
      // Expand DB query bounds by +/- 14h to cover UTC offsets safely before filtering on dateStr
      queryStartUtc: new Date(Date.UTC(numericYear, 0, 1, 0, 0, 0) - 16 * 60 * 60 * 1000),
      queryEndUtc: new Date(Date.UTC(numericYear, 11, 31, 23, 59, 59, 999) + 16 * 60 * 60 * 1000)
    };
  }

  const endDateStr = formatDateInTimeZone(referenceNow, tz);
  const endUtc = parseYmdToUtcDate(endDateStr);
  const rawStartUtc = new Date(endUtc.getTime() - 364 * DAY_MS);
  // Align rolling window start to Sunday so weekday rows line up identically with GitHub's calendar
  const startUtc = new Date(rawStartUtc.getTime() - rawStartUtc.getUTCDay() * DAY_MS);
  const startDateStr = formatUtcDateToYmd(startUtc);

  return {
    selectedYear: 'last',
    timeZone: tz,
    startDateStr,
    endDateStr,
    queryStartUtc: new Date(startUtc.getTime() - 16 * 60 * 60 * 1000),
    queryEndUtc: new Date(referenceNow.getTime() + DAY_MS)
  };
};

const computeIntensityLevel = (count, maxCount) => {
  const num = Number(count) || 0;
  if (num <= 0 || maxCount <= 0) return 0;
  const ratio = num / maxCount;
  if (ratio <= 0.25) return 1;
  if (ratio <= 0.5) return 2;
  if (ratio <= 0.75) return 3;
  return 4;
};

const buildWeeksGrid = ({ startDateStr, endDateStr, dailyMap = new Map() }) => {
  const startUtc = parseYmdToUtcDate(startDateStr);
  const endUtc = parseYmdToUtcDate(endDateStr);
  if (!startUtc || !endUtc || startUtc > endUtc) return [];

  let maxTotal = 0;
  for (const entry of dailyMap.values()) {
    if (entry.total > maxTotal) maxTotal = entry.total;
  }

  const weeks = [];
  let currentWeek = null;

  for (let ts = startUtc.getTime(); ts <= endUtc.getTime(); ts += DAY_MS) {
    const curDate = new Date(ts);
    const dateStr = formatUtcDateToYmd(curDate);
    const weekday = curDate.getUTCDay();

    if (!currentWeek || weekday === 0) {
      currentWeek = {
        firstDay: dateStr,
        contributionDays: []
      };
      weeks.push(currentWeek);
    }

    const bucket = dailyMap.get(dateStr);
    const total = bucket ? bucket.total : 0;
    const accepted = bucket ? bucket.accepted : 0;
    const unsuccessful = bucket ? bucket.unsuccessful : 0;

    currentWeek.contributionDays.push({
      date: dateStr,
      weekday,
      total,
      accepted,
      unsuccessful,
      uniqueAttempted: bucket ? bucket.attemptedKeys.size : 0,
      uniqueSolved: bucket ? bucket.solvedKeys.size : 0,
      level: computeIntensityLevel(total, maxTotal),
      submissions: bucket ? bucket.submissions : []
    });
  }

  return weeks;
};

const computePracticeConsistencyMetrics = (dailyMap = new Map(), referenceNow = new Date(), timeZone = 'UTC') => {
  const todayStr = formatDateInTimeZone(referenceNow, timeZone);
  const todayUtc = parseYmdToUtcDate(todayStr);
  const recent30Cutoff = todayUtc ? formatUtcDateToYmd(new Date(todayUtc.getTime() - 29 * DAY_MS)) : '';
  const prior30Cutoff = todayUtc ? formatUtcDateToYmd(new Date(todayUtc.getTime() - 59 * DAY_MS)) : '';

  const activeDatesSorted = [];
  let totalSubmissions = 0;
  let acceptedSubmissions = 0;
  let recent30DaySubmissions = 0;
  let recent30DayAccepted = 0;
  let recent30DayActiveDays = 0;
  let prior30DaySubmissions = 0;
  let prior30DayAccepted = 0;

  for (const [dateStr, bucket] of dailyMap.entries()) {
    totalSubmissions += bucket.total;
    acceptedSubmissions += bucket.accepted;
    if (bucket.total > 0) {
      activeDatesSorted.push(dateStr);
    }
    if (recent30Cutoff && dateStr >= recent30Cutoff && dateStr <= todayStr) {
      recent30DaySubmissions += bucket.total;
      recent30DayAccepted += bucket.accepted;
      if (bucket.total > 0) recent30DayActiveDays += 1;
    } else if (prior30Cutoff && dateStr >= prior30Cutoff && dateStr < recent30Cutoff) {
      prior30DaySubmissions += bucket.total;
      prior30DayAccepted += bucket.accepted;
    }
  }

  activeDatesSorted.sort();
  let longestStreakDays = 0;
  let runningStreak = 0;
  let prevTs = null;

  for (const ds of activeDatesSorted) {
    const curTs = parseYmdToUtcDate(ds)?.getTime();
    if (!Number.isFinite(curTs)) continue;
    if (prevTs !== null && curTs - prevTs === DAY_MS) {
      runningStreak += 1;
    } else {
      runningStreak = 1;
    }
    if (runningStreak > longestStreakDays) {
      longestStreakDays = runningStreak;
    }
    prevTs = curTs;
  }

  return {
    activeDays: activeDatesSorted.length,
    longestStreakDays,
    recent30DaySubmissions,
    recent30DayAccepted,
    recent30DayActiveDays,
    prior30DaySubmissions,
    prior30DayAccepted,
    acceptanceRatePercent:
      totalSubmissions > 0 ? Number(((acceptedSubmissions / totalSubmissions) * 100).toFixed(1)) : 0
  };
};

const buildCodeforcesUrls = (sub = {}) => {
  const contestId = Number(sub.contestId);
  const index = sub.problem?.index ? String(sub.problem.index).trim() : '';
  const submissionId = Number(sub.id);

  if (!Number.isInteger(contestId) || contestId <= 0 || !index) {
    return { problemUrl: null, submissionUrl: null };
  }

  const base =
    contestId >= 100000
      ? `https://codeforces.com/gym/${contestId}`
      : `https://codeforces.com/contest/${contestId}`;

  return {
    problemUrl: `${base}/problem/${encodeURIComponent(index)}`,
    submissionUrl: Number.isInteger(submissionId) && submissionId > 0 ? `${base}/submission/${submissionId}` : null
  };
};

const buildCodeforcesCalendarFromSubmissions = ({
  handle = '',
  submissions = [],
  year = null,
  timeZone = 'UTC',
  maxSampleSize = 2000,
  referenceNow = new Date()
} = {}) => {
  const tz = normalizeTimeZone(timeZone);
  const window = resolveCalendarWindow(year, tz, referenceNow);
  const currentYear = Number(formatDateInTimeZone(referenceNow, tz).slice(0, 4)) || referenceNow.getUTCFullYear();

  const yearSet = new Set();
  const dailyMap = new Map();
  const allPeriodMap = new Map();
  const periodAttemptedKeys = new Set();
  const periodSolvedKeys = new Set();
  let periodTotal = 0;
  let periodAccepted = 0;
  let periodUnsuccessful = 0;

  for (const sub of Array.isArray(submissions) ? submissions : []) {
    if (!sub || !Number.isFinite(Number(sub.creationTimeSeconds))) continue;
    const submittedDate = new Date(Number(sub.creationTimeSeconds) * 1000);
    const dateStr = formatDateInTimeZone(submittedDate, tz);
    if (!dateStr) continue;

    const subYear = Number(dateStr.slice(0, 4));
    if (Number.isInteger(subYear) && subYear >= 2008 && subYear <= currentYear) {
      yearSet.add(subYear);
    }

    const rawVerdict = sub.verdict ? String(sub.verdict).trim().toUpperCase() : 'UNKNOWN';
    const isAccepted = rawVerdict === 'OK';
    const problemKey = sub.problem
      ? `${sub.problem.contestId || sub.problem.problemsetName || 'ps'}-${sub.problem.index || '0'}-${sub.problem.name || ''}`
      : `sub-${sub.id || 'unknown'}`;

    if (!allPeriodMap.has(dateStr)) {
      allPeriodMap.set(dateStr, {
        total: 0,
        accepted: 0,
        unsuccessful: 0,
        attemptedKeys: new Set(),
        solvedKeys: new Set(),
        submissions: []
      });
    }
    const allBucket = allPeriodMap.get(dateStr);
    allBucket.total += 1;
    if (isAccepted) allBucket.accepted += 1;
    else allBucket.unsuccessful += 1;

    if (dateStr < window.startDateStr || dateStr > window.endDateStr) continue;

    if (!dailyMap.has(dateStr)) {
      dailyMap.set(dateStr, {
        total: 0,
        accepted: 0,
        unsuccessful: 0,
        attemptedKeys: new Set(),
        solvedKeys: new Set(),
        submissions: []
      });
    }
    const dayBucket = dailyMap.get(dateStr);

    dayBucket.total += 1;
    dayBucket.attemptedKeys.add(problemKey);
    periodAttemptedKeys.add(problemKey);
    periodTotal += 1;

    if (isAccepted) {
      dayBucket.accepted += 1;
      dayBucket.solvedKeys.add(problemKey);
      periodSolvedKeys.add(problemKey);
      periodAccepted += 1;
    } else {
      dayBucket.unsuccessful += 1;
      periodUnsuccessful += 1;
    }

    const { problemUrl, submissionUrl } = buildCodeforcesUrls(sub);
    dayBucket.submissions.push({
      id: String(sub.id || `${dateStr}-${dayBucket.submissions.length}`),
      contestId: Number.isInteger(Number(sub.contestId)) ? Number(sub.contestId) : null,
      problemIndex: sub.problem?.index ? String(sub.problem.index) : '',
      problemName: sub.problem?.name ? String(sub.problem.name) : 'Untitled Problem',
      rating: Number.isFinite(Number(sub.problem?.rating)) ? Number(sub.problem.rating) : null,
      tags: Array.isArray(sub.problem?.tags) ? sub.problem.tags.slice(0, 8) : [],
      verdict: rawVerdict,
      isAccepted,
      language: sub.programmingLanguage ? String(sub.programmingLanguage) : 'Unknown',
      submittedAt: submittedDate.toISOString(),
      problemUrl,
      submissionUrl
    });
  }

  for (const bucket of dailyMap.values()) {
    bucket.submissions.sort((a, b) => new Date(b.submittedAt) - new Date(a.submittedAt));
  }

  const availableYears = Array.from(yearSet).sort((a, b) => b - a);
  if (availableYears.length === 0) {
    availableYears.push(currentYear);
  }

  const sampledCount = Array.isArray(submissions) ? submissions.length : 0;

  return {
    status: 'AVAILABLE',
    platform: 'codeforces',
    handle,
    selectedYear: window.selectedYear,
    timeZone: tz,
    availableYears,
    historyComplete: sampledCount < maxSampleSize,
    sampledSubmissionCount: sampledCount,
    summary: {
      totalSubmissions: periodTotal,
      acceptedSubmissions: periodAccepted,
      unsuccessfulSubmissions: periodUnsuccessful,
      uniqueAttemptedCount: periodAttemptedKeys.size,
      uniqueSolvedCount: periodSolvedKeys.size
    },
    consistency: computePracticeConsistencyMetrics(
      window.selectedYear === 'last' ? dailyMap : allPeriodMap,
      referenceNow,
      tz
    ),
    weeks: buildWeeksGrid({
      startDateStr: window.startDateStr,
      endDateStr: window.endDateStr,
      dailyMap
    }),
    source: 'Codeforces Public API',
    provenance: PROVENANCE.OFFICIAL_API,
    fetchedAt: new Date().toISOString()
  };
};

const buildSpaceOneCalendarFromSubmissions = ({
  submissions = [],
  problemsById = new Map(),
  year = null,
  timeZone = 'UTC',
  availableYears = [],
  referenceNow = new Date()
} = {}) => {
  const tz = normalizeTimeZone(timeZone);
  const window = resolveCalendarWindow(year, tz, referenceNow);
  const currentYear = Number(formatDateInTimeZone(referenceNow, tz).slice(0, 4)) || referenceNow.getUTCFullYear();

  const yearSet = new Set(Array.isArray(availableYears) ? availableYears.filter(Number.isInteger) : []);
  const dailyMap = new Map();
  const periodAttemptedIds = new Set();
  const periodSolvedIds = new Set();
  const solvedByDifficulty = { EASY: 0, MEDIUM: 0, HARD: 0 };
  const topicMap = new Map();

  let periodTotal = 0;
  let periodAccepted = 0;
  let periodFailed = 0;

  for (const sub of Array.isArray(submissions) ? submissions : []) {
    if (!sub || !sub.createdAt) continue;
    const submittedDate = new Date(sub.createdAt);
    const dateStr = formatDateInTimeZone(submittedDate, tz);
    if (!dateStr) continue;

    const subYear = Number(dateStr.slice(0, 4));
    if (Number.isInteger(subYear) && subYear >= 2020 && subYear <= currentYear) {
      yearSet.add(subYear);
    }

    if (dateStr < window.startDateStr || dateStr > window.endDateStr) continue;

    const problemId = String(sub.problemId?._id || sub.problemId || '');
    if (!problemId) continue;
    const problem =
      problemsById instanceof Map
        ? problemsById.get(problemId)
        : typeof sub.problemId === 'object'
          ? sub.problemId
          : null;

    const verdict = sub.verdict ? String(sub.verdict).trim().toUpperCase() : 'UNKNOWN';
    const isAccepted = verdict === 'ACCEPTED';
    const difficulty = ['EASY', 'MEDIUM', 'HARD'].includes(String(problem?.difficulty || '').toUpperCase())
      ? String(problem.difficulty).toUpperCase()
      : 'UNKNOWN';
    const topics = Array.isArray(problem?.tags) ? problem.tags.slice(0, 8) : [];

    if (!dailyMap.has(dateStr)) {
      dailyMap.set(dateStr, {
        total: 0,
        accepted: 0,
        unsuccessful: 0,
        attemptedKeys: new Set(),
        solvedKeys: new Set(),
        submissions: []
      });
    }
    const dayBucket = dailyMap.get(dateStr);

    dayBucket.total += 1;
    dayBucket.attemptedKeys.add(problemId);
    periodAttemptedIds.add(problemId);
    periodTotal += 1;

    if (isAccepted) {
      dayBucket.accepted += 1;
      dayBucket.solvedKeys.add(problemId);
      if (!periodSolvedIds.has(problemId)) {
        periodSolvedIds.add(problemId);
        if (solvedByDifficulty[difficulty] !== undefined) {
          solvedByDifficulty[difficulty] += 1;
        }
      }
      periodAccepted += 1;
    } else {
      dayBucket.unsuccessful += 1;
      periodFailed += 1;
    }

    for (const rawTopic of topics) {
      const cleanTopic = String(rawTopic || '').trim();
      if (!cleanTopic) continue;
      if (!topicMap.has(cleanTopic)) {
        topicMap.set(cleanTopic, {
          topic: cleanTopic,
          submissions: 0,
          accepted: 0,
          solvedIds: new Set()
        });
      }
      const t = topicMap.get(cleanTopic);
      t.submissions += 1;
      if (isAccepted) {
        t.accepted += 1;
        t.solvedIds.add(problemId);
      }
    }

    const slugOrId = problem?.slug ? encodeURIComponent(problem.slug) : encodeURIComponent(problemId);

    // Expose ONLY safe public fields (never testCases, referenceSolutions, code, or execution internals)
    dayBucket.submissions.push({
      id: String(sub._id || `${dateStr}-${dayBucket.submissions.length}`),
      problemId,
      problemTitle: problem?.title ? String(problem.title) : 'Coding Arena Problem',
      problemSlug: problem?.slug ? String(problem.slug) : null,
      difficulty,
      topics,
      verdict,
      isAccepted,
      language: sub.language ? String(sub.language) : 'Unknown',
      submittedAt: submittedDate.toISOString(),
      problemUrl: `/coding/problems/${slugOrId}`
    });
  }

  for (const bucket of dailyMap.values()) {
    bucket.submissions.sort((a, b) => new Date(b.submittedAt) - new Date(a.submittedAt));
  }

  const resolvedYears = Array.from(yearSet).sort((a, b) => b - a);
  if (resolvedYears.length === 0) {
    resolvedYears.push(currentYear);
  }

  const topicActivity = Array.from(topicMap.values())
    .map((t) => ({
      topic: t.topic,
      submissions: t.submissions,
      accepted: t.accepted,
      uniqueSolved: t.solvedIds.size
    }))
    .sort((a, b) => b.submissions - a.submissions || b.uniqueSolved - a.uniqueSolved)
    .slice(0, 12);

  return {
    status: 'AVAILABLE',
    platform: 'spaceone',
    selectedYear: window.selectedYear,
    timeZone: tz,
    availableYears: resolvedYears,
    summary: {
      totalSubmissions: periodTotal,
      acceptedSubmissions: periodAccepted,
      failedSubmissions: periodFailed,
      uniqueAttemptedCount: periodAttemptedIds.size,
      uniqueSolvedCount: periodSolvedIds.size,
      solvedByDifficulty,
      topicActivity
    },
    consistency: computePracticeConsistencyMetrics(dailyMap, referenceNow, tz),
    weeks: buildWeeksGrid({
      startDateStr: window.startDateStr,
      endDateStr: window.endDateStr,
      dailyMap
    }),
    source: 'SpaceOne Coding Arena Database',
    provenance: PROVENANCE.SPACEONE_INTERNAL,
    fetchedAt: new Date().toISOString()
  };
};

module.exports = {
  normalizeTimeZone,
  formatDateInTimeZone,
  resolveCalendarWindow,
  computeIntensityLevel,
  buildWeeksGrid,
  computePracticeConsistencyMetrics,
  buildCodeforcesCalendarFromSubmissions,
  buildSpaceOneCalendarFromSubmissions
};
