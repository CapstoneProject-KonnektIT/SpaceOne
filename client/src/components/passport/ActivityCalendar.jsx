import { useEffect, useId, useMemo, useState } from 'react';
import { AlertCircle, Calendar, RefreshCw, X } from 'lucide-react';
import { buildCalendarMonthLabels } from '../../utils/githubCalendar';
import '../../styles/githubCalendar.css';

const WEEKDAY_LABELS = [
  { index: 0, text: '' },
  { index: 1, text: 'Mon' },
  { index: 2, text: '' },
  { index: 3, text: 'Wed' },
  { index: 4, text: '' },
  { index: 5, text: 'Fri' },
  { index: 6, text: '' }
];

const WEEK_COLUMN_STEP_PX = 14; // 11px cell + 3px column gap

const ActivityCalendar = ({
  variant = 'github',
  testId = 'activity-calendar',
  heading = 'Activity Calendar',
  subSummary = null,
  weeks = [],
  availableYears = [],
  selectedYear = 'last',
  onSelectYear,
  filters = [],
  activeFilter = 'all',
  onSelectFilter,
  onRefresh,
  loading = false,
  refreshing = false,
  errorMsg = '',
  emptyNote = '',
  historyNotice = '',
  footerLeft = '',
  footerRight = '',
  getCellLevel,
  getCellCount,
  getCellTooltip,
  selectedDate = null,
  onSelectDate = null,
  renderSelectedDayDetails = null
}) => {
  const [activeTooltip, setActiveTooltip] = useState(null);
  const tooltipId = useId();

  useEffect(() => {
    if (!activeTooltip) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        setActiveTooltip(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTooltip]);

  const monthLabels = useMemo(() => buildCalendarMonthLabels(weeks), [weeks]);

  const selectedDay = useMemo(() => {
    if (!selectedDate || !Array.isArray(weeks)) return null;
    for (const w of weeks) {
      const found = (w?.contributionDays || []).find((d) => d.date === selectedDate);
      if (found) return found;
    }
    return null;
  }, [selectedDate, weeks]);

  const showTooltipForTarget = (targetEl, day) => {
    if (!targetEl || !day) return;
    const rect = targetEl.getBoundingClientRect();
    setActiveTooltip({
      date: day.date,
      text: getCellTooltip(day),
      left: rect.left + rect.width / 2,
      top: rect.top
    });
  };

  return (
    <div className={`so-gh-cal so-gh-cal--${variant}`} data-testid={testId}>
      <div className="so-gh-cal-header">
        <div className="so-gh-cal-heading">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <Calendar size={14} style={{ color: 'var(--color-text-secondary)' }} />
            <p className="so-gh-cal-total">{heading}</p>
          </div>
          {subSummary}
        </div>

        <div className="so-gh-cal-controls">
          {filters.length > 0 && (
            <div className="so-gh-cal-filters" role="group" aria-label="Activity filter">
              {filters.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  className={`so-gh-cal-year-btn ${activeFilter === f.id ? 'is-active' : ''}`}
                  onClick={() => onSelectFilter?.(f.id)}
                  disabled={loading}
                >
                  {f.label}
                </button>
              ))}
            </div>
          )}

          <div className="so-gh-cal-years" role="group" aria-label="Calendar period">
            <button
              type="button"
              className={`so-gh-cal-year-btn ${selectedYear === 'last' ? 'is-active' : ''}`}
              onClick={() => {
                setActiveTooltip(null);
                onSelectYear?.('last');
              }}
              disabled={loading || refreshing}
            >
              Last 12m
            </button>
            {availableYears.slice(0, 6).map((yr) => (
              <button
                key={yr}
                type="button"
                className={`so-gh-cal-year-btn ${String(selectedYear) === String(yr) ? 'is-active' : ''}`}
                onClick={() => {
                  setActiveTooltip(null);
                  onSelectYear?.(String(yr));
                }}
                disabled={loading || refreshing}
              >
                {yr}
              </button>
            ))}
          </div>

          {onRefresh && (
            <button
              type="button"
              className="btn btn-outline btn-sm so-gh-cal-refresh-btn"
              onClick={() => {
                setActiveTooltip(null);
                onRefresh();
              }}
              disabled={loading || refreshing}
              aria-label={`Refresh ${variant} activity`}
            >
              <RefreshCw size={12} className={refreshing ? 'spin' : undefined} />
              <span>{refreshing ? 'Refreshing...' : 'Refresh'}</span>
            </button>
          )}
        </div>
      </div>

      {errorMsg && (
        <div
          className="alert-error"
          role="alert"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.6rem',
            flexWrap: 'wrap',
            fontSize: '0.8rem',
            padding: '0.5rem 0.7rem'
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
            <AlertCircle size={14} />
            <span>{errorMsg}</span>
          </span>
          {onRefresh && (
            <button type="button" className="btn btn-outline btn-sm" onClick={onRefresh} disabled={refreshing}>
              Retry
            </button>
          )}
        </div>
      )}

      {loading && weeks.length === 0 ? (
        <div className="so-gh-cal-skeleton" aria-label={`Loading ${variant} calendar`} />
      ) : weeks.length > 0 ? (
        <div
          className="so-gh-cal-scroll"
          onScroll={() => setActiveTooltip(null)}
          onMouseLeave={() => setActiveTooltip(null)}
        >
          <div className="so-gh-cal-grid-wrap">
            <div className="so-gh-cal-months" aria-hidden="true">
              {monthLabels.map((m) => (
                <span
                  key={`${m.label}-${m.weekIndex}`}
                  className="so-gh-cal-month-label"
                  style={{ left: `${m.weekIndex * WEEK_COLUMN_STEP_PX}px` }}
                >
                  {m.label}
                </span>
              ))}
            </div>

            <div className="so-gh-cal-body">
              <div className="so-gh-cal-weekdays" aria-hidden="true">
                {WEEKDAY_LABELS.map((wd) => (
                  <span key={wd.index} className="so-gh-cal-weekday">
                    {wd.text}
                  </span>
                ))}
              </div>

              <div className="so-gh-cal-weeks" role="grid" aria-label={heading}>
                {weeks.map((week, wIdx) => {
                  const days = Array.isArray(week?.contributionDays) ? week.contributionDays : [];
                  const dayByWeekday = new Map(days.map((d) => [d.weekday, d]));

                  return (
                    <div key={week.firstDay || `w-${wIdx}`} className="so-gh-cal-week" role="row">
                      {Array.from({ length: 7 }, (_, weekdayIdx) => {
                        const day = dayByWeekday.get(weekdayIdx);
                        if (!day) {
                          return (
                            <span
                              key={`empty-${wIdx}-${weekdayIdx}`}
                              className="so-gh-cal-cell-placeholder"
                              aria-hidden="true"
                            />
                          );
                        }
                        const level = getCellLevel(day);
                        const count = getCellCount ? getCellCount(day) : 0;
                        const label = getCellTooltip(day);
                        const isTooltipActive = activeTooltip?.date === day.date;
                        const isSelected = Boolean(selectedDate && selectedDate === day.date);

                        return (
                          <button
                            key={day.date || `d-${wIdx}-${weekdayIdx}`}
                            type="button"
                            className={`so-gh-cal-cell ${isSelected ? 'is-selected' : ''}`}
                            data-level={level}
                            data-date={day.date}
                            data-count={count}
                            aria-label={label}
                            aria-pressed={onSelectDate ? isSelected : undefined}
                            aria-describedby={isTooltipActive ? tooltipId : undefined}
                            onMouseEnter={(e) => showTooltipForTarget(e.currentTarget, day)}
                            onFocus={(e) => showTooltipForTarget(e.currentTarget, day)}
                            onBlur={() => setActiveTooltip(null)}
                            onClick={
                              onSelectDate
                                ? () => onSelectDate(isSelected ? null : day.date)
                                : undefined
                            }
                          />
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      ) : !errorMsg ? (
        <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--color-text-secondary)' }}>
          No calendar entries were returned for this period.
        </p>
      ) : null}

      {selectedDay && renderSelectedDayDetails && (
        <div className="so-gh-cal-details" data-testid={`${variant}-day-details`}>
          <div className="so-gh-cal-details-head">
            <strong style={{ fontSize: '0.84rem', color: 'var(--color-text-primary)' }}>
              {getCellTooltip(selectedDay)}
            </strong>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => onSelectDate?.(null)}
              aria-label="Close daily activity details"
              style={{ padding: '0.15rem 0.4rem' }}
            >
              <X size={13} />
              <span>Close</span>
            </button>
          </div>
          {renderSelectedDayDetails(selectedDay)}
        </div>
      )}

      {emptyNote && !errorMsg && (
        <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--color-text-muted)' }}>
          {emptyNote}
        </p>
      )}

      {historyNotice && !errorMsg && (
        <p style={{ margin: 0, fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
          {historyNotice}
        </p>
      )}

      {(footerLeft || footerRight) && (
        <div className="so-gh-cal-footer">
          <span>{footerLeft}</span>
          <span>{footerRight}</span>
        </div>
      )}

      {activeTooltip && (
        <div
          id={tooltipId}
          role="tooltip"
          className="so-gh-cal-tooltip"
          style={{ left: `${activeTooltip.left}px`, top: `${activeTooltip.top}px` }}
        >
          {activeTooltip.text}
        </div>
      )}
    </div>
  );
};

export default ActivityCalendar;
