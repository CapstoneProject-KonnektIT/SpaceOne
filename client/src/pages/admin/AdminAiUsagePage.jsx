import { useCallback, useEffect, useState } from 'react';
import { Activity, AlertTriangle, RefreshCw, Shield } from 'lucide-react';
import { aiAPI } from '../../services/api';
import { AdminSkeleton, AdminStatCard, AdminToast } from '../../components/admin/AdminUI';
import { statusBadgeClass } from '../../utils/adminFormatters';

const AdminAiUsagePage = () => {
  const [days, setDays] = useState(7);
  const [usage, setUsage] = useState(null);
  const [insights, setInsights] = useState(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [uRes, iRes] = await Promise.all([
        aiAPI.adminUsage({ days }),
        aiAPI.adminInsights({ days }).catch(() => null)
      ]);
      setUsage(uRes.data || null);
      setInsights(iRes?.data || null);
    } catch (err) {
      setToast({ type: 'error', text: err.message || 'Unable to load AI usage metrics.' });
    } finally {
      setLoading(false);
    }
  }, [days]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadData();
    });
    return () => {
      active = false;
    };
  }, [loadData]);

  return (
    <div>
      <div className="adm-page-header">
        <div>
          <h1 className="adm-page-title">AI Usage, Telemetry &amp; Operational Insights</h1>
          <p className="adm-page-sub">
            Monitor Gemini requests, token consumption, latency, anomalies, and governance signals. Advisory only.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          <select className="adm-select" value={days} onChange={(e) => setDays(Number(e.target.value))}>
            <option value={1}>Last 24 Hours</option>
            <option value={7}>Last 7 Days</option>
            <option value={30}>Last 30 Days</option>
          </select>
          <button type="button" className="adm-btn adm-btn-sm" onClick={loadData}>
            <RefreshCw size={14} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      <AdminToast toast={toast} onDismiss={() => setToast(null)} />

      {loading ? (
        <AdminSkeleton rows={6} />
      ) : (
        <>
          <div className="adm-stat-grid">
            <AdminStatCard
              label="Total AI Requests"
              value={usage?.totals?.totalRequests ?? 0}
              subtitle={`Window: ${usage?.windowDays || days} day(s)`}
              icon={Activity}
            />
            <AdminStatCard
              label="Total Tokens"
              value={usage?.totals?.totalTokens ?? 0}
              subtitle={`Est. cost \$${usage?.totals?.totalEstimatedCostUsd ?? 0}`}
              icon={Shield}
            />
            <AdminStatCard
              label="Avg Latency"
              value={`${usage?.totals?.avgLatencyMs ?? 0} ms`}
              subtitle={`Model: ${usage?.providerStatus?.model || 'gemini-2.5-flash'}`}
              icon={Activity}
            />
            <AdminStatCard
              label="Errors & Throttles"
              value={(usage?.totals?.errorCount ?? 0) + (usage?.totals?.rateLimitedCount ?? 0)}
              subtitle={`${usage?.totals?.errorCount ?? 0} errors • ${usage?.totals?.rateLimitedCount ?? 0} quota/rate`}
              icon={AlertTriangle}
            />
          </div>

          {(usage?.anomalies || []).length > 0 && (
            <div className="adm-card" style={{ marginBottom: '1rem' }}>
              <h3 className="adm-card-title">Detected Usage Anomalies (Advisory Review Only)</h3>
              <ul style={{ margin: 0, paddingLeft: '1.2rem', fontSize: '0.84rem' }}>
                {usage.anomalies.map((a, idx) => (
                  <li key={`anom-${idx}`} style={{ marginBottom: '0.35rem' }}>
                    <span className={`adm-badge ${statusBadgeClass(a.severity === 'HIGH' ? 'REJECTED' : 'PENDING')}`}>
                      {a.severity}
                    </span>{' '}
                    {a.message}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {insights?.aiInsights?.executiveSummary && (
            <div className="adm-card" style={{ marginBottom: '1rem' }}>
              <h3 className="adm-card-title">Gemini Operational Digest</h3>
              <p style={{ margin: 0, fontSize: '0.88rem', lineHeight: 1.55 }}>
                {insights.aiInsights.executiveSummary}
              </p>
            </div>
          )}

          <div className="adm-card">
            <h3 className="adm-card-title">Usage Breakdown by Feature</h3>
            {(usage?.byFeature || []).length === 0 ? (
              <div className="adm-empty">No AI requests recorded in this window yet.</div>
            ) : (
              <div className="adm-table-wrap">
                <table className="adm-table">
                  <thead>
                    <tr>
                      <th>Feature</th>
                      <th>Requests</th>
                      <th>Tokens</th>
                      <th>Avg Latency</th>
                      <th>Errors</th>
                    </tr>
                  </thead>
                  <tbody>
                    {usage.byFeature.map((row) => (
                      <tr key={row.feature}>
                        <td><code>{row.feature}</code></td>
                        <td>{row.requests}</td>
                        <td>{row.totalTokens}</td>
                        <td>{row.avgLatencyMs} ms</td>
                        <td>{row.errors}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};

export default AdminAiUsagePage;
