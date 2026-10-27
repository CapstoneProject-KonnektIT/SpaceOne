import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { codingAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';

const CodingProgressPage = () => {
  const { user } = useAuth();
  const isPlatformAdmin = user?.platformRole === 'PLATFORM_ADMIN';

  const [progress, setProgress] = useState(null);
  const [submissions, setSubmissions] = useState([]);
  const [quotaInfo, setQuotaInfo] = useState(null);
  const [uncertainList, setUncertainList] = useState([]);
  const [discrepancies, setDiscrepancies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshTick, setRefreshTick] = useState(0);
  const [message, setMessage] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let mounted = true;
    const loadData = async () => {
      try {
        const calls = [
          codingAPI.getMyProgress(),
          codingAPI.listMySubmissions({ limit: 25 })
        ];
        if (isPlatformAdmin) {
          calls.push(
            codingAPI.getAdminQuota(),
            codingAPI.listAdminReservations({ status: 'UNCERTAIN' }),
            codingAPI.listAdminDiscrepancies({ status: 'OPEN' })
          );
        }

        const results = await Promise.allSettled(calls);
        if (!mounted) return;

        if (results[0].status === 'fulfilled' && results[0].value?.success) {
          setProgress(results[0].value.data);
        }
        if (results[1].status === 'fulfilled' && results[1].value?.success) {
          setSubmissions(results[1].value.data.submissions || []);
        }
        if (isPlatformAdmin) {
          if (results[2]?.status === 'fulfilled' && results[2].value?.success) {
            setQuotaInfo(results[2].value.data);
          }
          if (results[3]?.status === 'fulfilled' && results[3].value?.success) {
            setUncertainList(results[3].value.data.reservations || []);
          }
          if (results[4]?.status === 'fulfilled' && results[4].value?.success) {
            setDiscrepancies(results[4].value.data.discrepancies || []);
          }
        }
      } catch (err) {
        if (mounted) {
          setError(err.message || 'Failed to load coding analytics');
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    };

    loadData();
    return () => {
      mounted = false;
    };
  }, [isPlatformAdmin, refreshTick]);

  const handleRunSweep = async () => {
    try {
      setMessage(null);
      setError(null);
      const res = await codingAPI.triggerQuotaSweep();
      const rep = res.data?.report || {};
      setMessage(
        `Sweep completed: scanned ${rep.scannedEntries || 0}, settled ${rep.settled || 0}, purged ${rep.purged || 0}.`
      );
      setRefreshTick((t) => t + 1);
    } catch (err) {
      setError(err.message || 'Quota sweep failed');
    }
  };

  const handleAdminSettle = async (reservation, billedRuns, dispatched) => {
    try {
      setMessage(null);
      setError(null);
      await codingAPI.adminSettleReservation(reservation.reservationId, {
        month: reservation.month,
        billedRuns,
        dispatched,
        resolveConflict: Boolean(reservation.conflict)
      });
      setMessage(`Settled reservation ${reservation.reservationId} (billedRuns=${billedRuns}).`);
      setRefreshTick((t) => t + 1);
    } catch (err) {
      setError(err.message || 'Admin settlement failed');
    }
  };

  if (loading) {
    return <div className="coding-page-shell"><div className="coding-empty-card">Loading progress...</div></div>;
  }

  return (
    <div className="coding-page-shell">
      <header className="coding-page-header">
        <div>
          <Link to="/coding" className="coding-back-link">← Coding Gym</Link>
          <h1 className="page-title">Coding Progress & Submissions</h1>
          <p className="page-subtitle">
            Deduplicated problem mastery, submission history, and execution quota health.
          </p>
        </div>
      </header>

      {error && <div className="coding-alert coding-alert-error">{error}</div>}
      {message && <div className="coding-alert coding-alert-success">{message}</div>}

      {progress && (
        <section className="coding-summary-strip">
          <div className="coding-stat-box">
            <span className="coding-stat-num">{progress.totalSolved}</span>
            <span className="coding-stat-lbl">Unique Solved</span>
          </div>
          <div className="coding-stat-box">
            <span className="coding-stat-num coding-txt-easy">
              {progress.solvedByDifficulty?.EASY || 0}
            </span>
            <span className="coding-stat-lbl">Easy Solved</span>
          </div>
          <div className="coding-stat-box">
            <span className="coding-stat-num coding-txt-medium">
              {progress.solvedByDifficulty?.MEDIUM || 0}
            </span>
            <span className="coding-stat-lbl">Medium Solved</span>
          </div>
          <div className="coding-stat-box">
            <span className="coding-stat-num coding-txt-hard">
              {progress.solvedByDifficulty?.HARD || 0}
            </span>
            <span className="coding-stat-lbl">Hard Solved</span>
          </div>
          <div className="coding-stat-box">
            <span className="coding-stat-num">{progress.totalSubmissions}</span>
            <span className="coding-stat-lbl">Total Submissions</span>
          </div>
        </section>
      )}

      <section className="coding-table-card">
        <h3 className="coding-section-heading">Recent Submissions</h3>
        {submissions.length === 0 ? (
          <p className="coding-muted-note">You haven&apos;t submitted any solutions yet.</p>
        ) : (
          <table className="coding-problems-table">
            <thead>
              <tr>
                <th>Problem</th>
                <th>Verdict</th>
                <th>Language</th>
                <th>Passed</th>
                <th>Max Time</th>
                <th>Submitted At</th>
              </tr>
            </thead>
            <tbody>
              {submissions.map((sub) => (
                <tr key={sub.id}>
                  <td>
                    {sub.problem?.slug ? (
                      <Link to={`/coding/problems/${sub.problem.slug}`} className="coding-problem-link">
                        {sub.problem.title}
                      </Link>
                    ) : (
                      sub.problemId
                    )}
                  </td>
                  <td>
                    <span className="coding-verdict-pill">{sub.verdict}</span>
                  </td>
                  <td>{sub.language}</td>
                  <td>
                    {sub.passedCount}/{sub.totalCount}
                  </td>
                  <td>{sub.executionTimeMs != null ? `${sub.executionTimeMs} ms` : '—'}</td>
                  <td>{new Date(sub.createdAt).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {isPlatformAdmin && quotaInfo && (
        <section className="coding-table-card coding-admin-panel">
          <div className="coding-sub-head">
            <div>
              <h3 className="coding-section-heading">
                Platform Admin • Authoritative Quota Ledger ({quotaInfo.month})
              </h3>
              <p className="coding-muted-note">
                Monthly Runs: {quotaInfo.usage.monthlyRuns} / {quotaInfo.limits?.monthlyQuota ?? '—'} •
                Daily ({quotaInfo.date}): {quotaInfo.usage.dailyRuns} / {quotaInfo.limits?.dailyLimit ?? '—'} •
                In-Flight: {quotaInfo.usage.inFlightCount} •
                Ledger Entries: {quotaInfo.usage.ledgerEntryCount} •
                Open Discrepancies: {quotaInfo.usage.openDiscrepanciesCount}
              </p>
            </div>
            <button type="button" className="btn-secondary btn-sm" onClick={handleRunSweep}>
              Run Recovery Sweep
            </button>
          </div>

          {uncertainList.length > 0 && (
            <div>
              <h4>Uncertain Reservations Awaiting Verification ({uncertainList.length})</h4>
              <table className="coding-problems-table">
                <thead>
                  <tr>
                    <th>Reservation ID</th>
                    <th>Type</th>
                    <th>Reserved Runs</th>
                    <th>Reason</th>
                    <th>Admin Action</th>
                  </tr>
                </thead>
                <tbody>
                  {uncertainList.map((r) => (
                    <tr key={r.reservationId}>
                      <td><code>{r.reservationId.slice(0, 12)}...</code></td>
                      <td>{r.type}</td>
                      <td>{r.reservedRuns}</td>
                      <td>{r.uncertainMeta?.reason || 'UNCERTAIN'}</td>
                      <td className="coding-row-actions">
                        <button
                          type="button"
                          className="btn-outline-sm"
                          onClick={() => handleAdminSettle(r, r.reservedRuns, true)}
                        >
                          Bill All ({r.reservedRuns})
                        </button>
                        <button
                          type="button"
                          className="btn-outline-sm"
                          onClick={() => handleAdminSettle(r, 0, false)}
                        >
                          Refund All (Undispatched)
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {discrepancies.length > 0 && (
            <div>
              <h4>Open Discrepancy Alerts ({discrepancies.length})</h4>
              <ul className="coding-discrepancy-list">
                {discrepancies.map((d) => (
                  <li key={d._id}>
                    <strong>{d.code}</strong> — Reservation <code>{d.reservationId}</code> ({d.month})
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}
    </div>
  );
};

export default CodingProgressPage;
