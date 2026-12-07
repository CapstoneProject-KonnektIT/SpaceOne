/**
 * Pure formatting and mapping utilities for SpaceOne's GitHub Contribution Calendar.
 * Preserves exact GitHub API dates (UTC-safe YYYY-MM-DD parsing) and quartile levels.
 */

const MONTH_SHORT_NAMES = Object.freeze([
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec'
]);

const INTENSITY_BY_ENUM = Object.freeze({
  NONE: 0,
  FIRST_QUARTILE: 1,
  SECOND_QUARTILE: 2,
  THIRD_QUARTILE: 3,
  FOURTH_QUARTILE: 4
});

export const mapContributionLevelToIntensity = (rawLevel, count = 0) => {
  if (Number(count) <= 0) return 0;
  if (typeof rawLevel === 'number' && rawLevel >= 1 && rawLevel <= 4) {
    return rawLevel;
  }
  const key = String(rawLevel || '').trim().toUpperCase();
  if (Object.prototype.hasOwnProperty.call(INTENSITY_BY_ENUM, key)) {
    return INTENSITY_BY_ENUM[key];
  }
  return 1;
};

export const parseIsoDateParts = (isoDate = '') => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(isoDate || '').trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
};

export const formatContributionDate = (isoDate = '') => {
  const parts = parseIsoDateParts(isoDate);
  if (!parts) return String(isoDate || '');
  return `${MONTH_SHORT_NAMES[parts.month - 1]} ${parts.day}, ${parts.year}`;
};

export const formatContributionTooltip = (day = {}) => {
  const count = Number(day.count ?? day.contributionCount) || 0;
  const dateLabel = formatContributionDate(day.date);
  if (count === 0) {
    return dateLabel ? `No GitHub contributions on ${dateLabel}` : 'No GitHub contributions';
  }
  const noun = count === 1 ? 'GitHub contribution' : 'GitHub contributions';
  return dateLabel ? `${count} ${noun} on ${dateLabel}` : `${count} ${noun}`;
};

export const formatCalendarHeading = (totalContributions = 0, selectedYear = 'last') => {
  const count = Number(totalContributions) || 0;
  const formattedCount = count.toLocaleString('en-US');
  const noun = count === 1 ? 'GitHub contribution' : 'GitHub contributions';
  if (!selectedYear || selectedYear === 'last') {
    return `${formattedCount} ${noun} in the last year`;
  }
  return `${formattedCount} ${noun} in ${selectedYear}`;
};

/**
 * Computes month tick positions aligned to the week columns of GitHub's calendar grid.
 * Avoids crowded duplicate/adjacent labels on narrow leading weeks.
 */
export const buildCalendarMonthLabels = (weeks = []) => {
  if (!Array.isArray(weeks) || weeks.length === 0) return [];

  const labels = [];
  let lastMonth = null;
  let lastWeekIdx = -4;

  weeks.forEach((week, weekIdx) => {
    const days = Array.isArray(week?.contributionDays) ? week.contributionDays : [];
    const anchorDate =
      days.find((d) => parseIsoDateParts(d?.date)?.day <= 7)?.date ||
      week?.firstDay ||
      days[0]?.date ||
      '';
    const parts = parseIsoDateParts(anchorDate);
    if (!parts) return;

    const monthKey = `${parts.year}-${parts.month}`;
    if (monthKey !== lastMonth && weekIdx - lastWeekIdx >= 3) {
      labels.push({
        label: MONTH_SHORT_NAMES[parts.month - 1],
        weekIndex: weekIdx
      });
      lastMonth = monthKey;
      lastWeekIdx = weekIdx;
    }
  });

  return labels;
};

export const computeDynamicIntensity = (count, maxCount) => {
  const num = Number(count) || 0;
  if (num <= 0 || !maxCount || maxCount <= 0) return 0;
  const ratio = num / maxCount;
  if (ratio <= 0.25) return 1;
  if (ratio <= 0.5) return 2;
  if (ratio <= 0.75) return 3;
  return 4;
};

export const filterSubmissionDay = (day = {}, filterMode = 'all', platform = 'codeforces') => {
  const allSubs = Array.isArray(day.submissions) ? day.submissions : [];
  const total = Number(day.total) || 0;
  const accepted = Number(day.accepted) || 0;
  const unsuccessful = Number(day.unsuccessful) || Math.max(0, total - accepted);

  if (filterMode === 'accepted') {
    return {
      count: accepted,
      submissions: allSubs.filter((s) => Boolean(s.isAccepted))
    };
  }
  if (filterMode === 'unsuccessful' || filterMode === 'failed') {
    return {
      count: unsuccessful,
      submissions: allSubs.filter((s) => !s.isAccepted)
    };
  }
  return {
    count: total,
    submissions: allSubs,
    platform
  };
};

export const formatSubmissionTooltip = (day = {}, platform = 'codeforces') => {
  const dateLabel = formatContributionDate(day.date) || day.date || '';
  const total = Number(day.total) || 0;
  const accepted = Number(day.accepted) || 0;
  const unsuccessful = Number(day.unsuccessful) || Math.max(0, total - accepted);
  const failLabel = platform === 'spaceone' ? 'failed' : 'unsuccessful';

  if (total === 0) {
    return `${dateLabel}: No submissions`;
  }
  const noun = total === 1 ? 'submission' : 'submissions';
  return `${dateLabel}: ${total} ${noun} (${accepted} accepted, ${unsuccessful} ${failLabel})`;
};

export const formatSubmissionHeading = (totalSubmissions = 0, selectedYear = 'last', label = 'submissions') => {
  const count = Number(totalSubmissions) || 0;
  const formatted = count.toLocaleString('en-US');
  const suffix = !selectedYear || selectedYear === 'last' ? 'in the last year' : `in ${selectedYear}`;
  return `${formatted} ${label} ${suffix}`;
};

export const formatSubmissionTime = (isoTimestamp) => {
  if (!isoTimestamp) return '';
  const d = new Date(isoTimestamp);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
};

export const formatVerdictLabel = (verdict = '') => {
  const v = String(verdict || 'UNKNOWN').trim().toUpperCase();
  if (v === 'OK' || v === 'ACCEPTED') return 'Accepted';
  return v
    .split('_')
    .filter(Boolean)
    .map((w) => w.charAt(0) + w.slice(1).toLowerCase())
    .join(' ');
};

