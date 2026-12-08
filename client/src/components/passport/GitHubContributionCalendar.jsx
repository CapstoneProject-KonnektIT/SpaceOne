import { useCallback, useEffect, useState } from 'react';
import { integrationsAPI } from '../../services/api';
import {
  formatCalendarHeading,
  formatContributionTooltip,
  mapContributionLevelToIntensity
} from '../../utils/githubCalendar';
import ActivityCalendar from './ActivityCalendar';

const GitHubContributionCalendar = ({ username, initialCalendar = null }) => {
  const hasUsableInitial = Boolean(
    initialCalendar &&
      initialCalendar.status === 'AVAILABLE' &&
      Array.isArray(initialCalendar.weeks)
  );

  const [selectedYear, setSelectedYear] = useState('last');
  const [calendar, setCalendar] = useState(() => (hasUsableInitial ? initialCalendar : null));
  const [loading, setLoading] = useState(() => Boolean(username && !hasUsableInitial));
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState(() =>
    initialCalendar?.status === 'UNAVAILABLE' ? initialCalendar.error || '' : ''
  );

  const fetchCalendarData = useCallback(
    async ({ year = 'last', refresh = false } = {}) => {
      if (!username) return;
      if (refresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setErrorMsg('');

      try {
        const res = await integrationsAPI.getGitHubContributions({
          year,
          ...(refresh ? { refresh: 'true' } : {})
        });
        const nextCal = res?.data?.calendar || null;
        if (nextCal?.status === 'UNAVAILABLE') {
          setErrorMsg(nextCal.error || 'GitHub contribution history is temporarily unavailable.');
        } else {
          setCalendar(nextCal);
        }
      } catch (err) {
        setErrorMsg(err.message || 'Unable to load GitHub contribution calendar.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [username]
  );

  useEffect(() => {
    if (!username || hasUsableInitial) return undefined;
    let active = true;
    integrationsAPI
      .getGitHubContributions({ year: 'last' })
      .then((res) => {
        if (!active) return;
        const nextCal = res?.data?.calendar || null;
        if (nextCal?.status === 'UNAVAILABLE') {
          setErrorMsg(nextCal.error || 'GitHub contribution history is temporarily unavailable.');
        } else {
          setCalendar(nextCal);
          setErrorMsg('');
        }
      })
      .catch((err) => {
        if (!active) return;
        setErrorMsg(err.message || 'Unable to load GitHub contribution calendar.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [username, hasUsableInitial]);

  const handleSelectYear = (yearValue) => {
    if (yearValue === selectedYear && !errorMsg) return;
    setSelectedYear(yearValue);
    fetchCalendarData({ year: yearValue, refresh: false });
  };

  const handleManualRefresh = () => {
    fetchCalendarData({ year: selectedYear, refresh: true });
  };

  const categories = calendar?.categories || null;
  const heading = calendar
    ? formatCalendarHeading(calendar.totalContributions || 0, selectedYear)
    : 'GitHub Contribution Activity';

  return (
    <ActivityCalendar
      variant="github"
      testId="github-contribution-calendar"
      heading={heading}
      subSummary={
        categories ? (
          <div className="so-gh-cal-categories" aria-label="GitHub contribution breakdown by activity type">
            <span>{categories.commits ?? 0} commits</span>
            <span>•</span>
            <span>{categories.pullRequests ?? 0} pull requests</span>
            <span>•</span>
            <span>{categories.issues ?? 0} issues</span>
            <span>•</span>
            <span>{categories.reviews ?? 0} code reviews</span>
          </div>
        ) : null
      }
      weeks={Array.isArray(calendar?.weeks) ? calendar.weeks : []}
      availableYears={Array.isArray(calendar?.availableYears) ? calendar.availableYears : []}
      selectedYear={selectedYear}
      onSelectYear={handleSelectYear}
      onRefresh={handleManualRefresh}
      loading={loading}
      refreshing={refreshing}
      errorMsg={errorMsg}
      emptyNote={
        calendar && calendar.totalContributions === 0
          ? 'Zero recorded GitHub contributions for this period.'
          : ''
      }
      footerLeft="GitHub development activity (separate from competitive programming submissions)"
      footerRight={calendar ? `Source: ${calendar.source || 'GitHub GraphQL API'}` : ''}
      getCellLevel={(day) => mapContributionLevelToIntensity(day.level ?? day.rawLevel, day.count)}
      getCellCount={(day) => day.count ?? 0}
      getCellTooltip={(day) => formatContributionTooltip(day)}
    />
  );
};

export default GitHubContributionCalendar;
