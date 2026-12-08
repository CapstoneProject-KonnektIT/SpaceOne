import { useEffect, useState } from 'react';
import { Lock, Database } from 'lucide-react';
import { adminAPI } from '../../services/api';
import { formatStatusLabel } from '../../utils/formatters';
import PaginationBar from '../../components/ui/PaginationBar';
import { AdminConfirmModal, AdminSkeleton, AdminToast } from '../../components/admin/AdminUI';
import { formatDateTime, statusBadgeClass } from '../../utils/adminFormatters';

const AdminGlobalDataPage = () => {
  const [domains, setDomains] = useState([]);
  const [activeDomain, setActiveDomain] = useState('users');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [reloadTick, setReloadTick] = useState(0);

  const [domainMeta, setDomainMeta] = useState(null);
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);
  const [modalState, setModalState] = useState({ open: false });
  const [modalBusy, setModalBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    adminAPI
      .getGlobalDataSummary()
      .then((res) => {
        if (!cancelled) {
          setDomains(res.data?.domains || []);
        }
      })
      .catch((err) => {
        if (!cancelled) setToast({ type: 'error', text: err.message || 'Failed to load data domains' });
      });
    return () => {
      cancelled = true;
    };
  }, [reloadTick]);

  useEffect(() => {
    let cancelled = false;
    adminAPI
      .listGlobalData(activeDomain, { page, limit: 20, search, status: statusFilter })
      .then((res) => {
        if (cancelled) return;
        setDomainMeta(res.data || null);
        setItems(res.data?.items || []);
        setPagination(res.data?.pagination || { page: 1, limit: 20, total: 0, totalPages: 1 });
      })
      .catch((err) => {
        if (!cancelled) setToast({ type: 'error', text: err.message || 'Failed to load domain records' });
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeDomain, page, search, statusFilter, reloadTick]);

  const selectDomain = (nextDomain) => {
    setLoading(true);
    setActiveDomain(nextDomain);
    setStatusFilter('');
    setSearch('');
    setPage(1);
  };

  const handleStatusChange = async (record, nextStatus) => {
    if (!nextStatus || nextStatus === record._status) return;
    setModalState({
      open: true,
      title: `Update ${domainMeta?.entityType || 'Record'} Status`,
      message: `Change status of "${record._displayTitle}" from ${record._status} to ${nextStatus}?`,
      confirmLabel: 'Apply Status',
      requireReason: true,
      onExecute: async (reason) => {
        await adminAPI.updateGlobalDataStatus(activeDomain, record._id, {
          status: nextStatus,
          reason
        });
        setToast({ type: 'success', text: `Updated status to ${nextStatus}.` });
      }
    });
  };

  const handleSoftDelete = (record) => {
    setModalState({
      open: true,
      title: `Archive / Soft-Delete ${domainMeta?.entityType || 'Record'}`,
      message: `Soft-delete "${record._displayTitle}"? Historical references and audit logs remain preserved.`,
      confirmLabel: 'Archive Record',
      danger: true,
      requireReason: true,
      onExecute: async (reason) => {
        await adminAPI.softDeleteGlobalData(activeDomain, record._id, { reason });
        setToast({ type: 'success', text: `Archived "${record._displayTitle}".` });
      }
    });
  };

  const runModalAction = async (reason) => {
    if (!modalState.onExecute) return;
    setModalBusy(true);
    try {
      await modalState.onExecute(reason);
      setModalState({ open: false });
      setLoading(true);
      setReloadTick((n) => n + 1);
    } catch (err) {
      setToast({ type: 'error', text: err.message || 'Operation failed' });
    } finally {
      setModalBusy(false);
    }
  };

  const isAuditDomain = activeDomain === 'audit-logs';

  return (
    <div>
      <div className="adm-page-header">
        <div>
          <h1 className="adm-page-title" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}>
            <Database size={20} /> Super Admin Global Data Explorer
          </h1>
          <p className="adm-page-sub">
            Centralized cross-domain inspection and safe status governance (secrets, tokens, and hidden test cases automatically redacted)
          </p>
        </div>
      </div>

      <AdminToast toast={toast} onDismiss={() => setToast(null)} />

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(175px, 1fr))',
          gap: '0.65rem',
          marginBottom: '1rem'
        }}
      >
        {domains.map((dom) => {
          const active = dom.key === activeDomain;
          return (
            <button
              key={dom.key}
              type="button"
              onClick={() => selectDomain(dom.key)}
              className="adm-card"
              style={{
                textAlign: 'left',
                margin: 0,
                padding: '0.75rem 0.9rem',
                cursor: 'pointer',
                borderColor: active ? 'var(--adm-accent)' : 'var(--adm-border)',
                boxShadow: active ? '0 0 0 1px var(--adm-accent)' : undefined
              }}
            >
              <div style={{ fontSize: '0.75rem', color: 'var(--adm-text-muted)', fontWeight: 600 }}>
                {dom.label}
              </div>
              <div style={{ fontSize: '1.25rem', fontWeight: 700, marginTop: '0.15rem' }}>{dom.count}</div>
            </button>
          );
        })}
      </div>

      <div className="adm-card">
        {isAuditDomain && (
          <div className="alert-banner alert-warning" style={{ marginBottom: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Lock size={15} />
            <span>Audit logs are strictly append-only. Status updates and deletions are disabled.</span>
          </div>
        )}

        <div className="adm-toolbar">
          <input
            className="adm-input"
            style={{ minWidth: '220px', flex: '1 1 220px' }}
            placeholder={`Search ${domainMeta?.label || activeDomain}...`}
            value={search}
            onChange={(e) => {
              setLoading(true);
              setSearch(e.target.value);
              setPage(1);
            }}
          />
          {(domainMeta?.allowedStatuses || []).length > 0 && (
            <select
              className="adm-select"
              value={statusFilter}
              onChange={(e) => {
                setLoading(true);
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter domain records by status"
            >
              <option value="">All Statuses</option>
              {domainMeta.allowedStatuses.map((s) => (
                <option key={s} value={s}>
                  {formatStatusLabel(s)}
                </option>
              ))}
            </select>
          )}
        </div>

        {loading ? (
          <AdminSkeleton rows={6} />
        ) : items.length === 0 ? (
          <div className="adm-empty">No records matched in {domainMeta?.label || activeDomain}.</div>
        ) : (
          <>
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>Record</th>
                    <th>ID</th>
                    <th>Status</th>
                    <th>Updated</th>
                    {(domainMeta?.mutable || domainMeta?.deletable) && <th>Governance</th>}
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => (
                    <tr key={item._id}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{item._displayTitle}</div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--adm-text-muted)' }}>
                          {item._displaySubtitle || '—'}
                        </div>
                      </td>
                      <td>
                        <code style={{ fontSize: '0.74rem' }}>{String(item._id).slice(-10)}</code>
                      </td>
                      <td>
                        <span className={`adm-badge ${statusBadgeClass(item._status)}`}>
                          {formatStatusLabel(item._status)}
                        </span>
                      </td>
                      <td>{formatDateTime(item.updatedAt || item.createdAt)}</td>
                      {(domainMeta?.mutable || domainMeta?.deletable) && (
                        <td>
                          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', alignItems: 'center' }}>
                            {domainMeta?.mutable && (domainMeta?.allowedStatuses || []).length > 0 && (
                              <select
                                className="adm-select"
                                value={item._status}
                                onChange={(e) => handleStatusChange(item, e.target.value)}
                                aria-label={`Change status for ${item._displayTitle}`}
                              >
                                {domainMeta.allowedStatuses.map((st) => (
                                  <option key={st} value={st}>
                                    {formatStatusLabel(st)}
                                  </option>
                                ))}
                              </select>
                            )}
                            {domainMeta?.deletable && (
                              <button
                                type="button"
                                className="adm-btn adm-btn-sm adm-btn-danger"
                                onClick={() => handleSoftDelete(item)}
                              >
                                Archive
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <PaginationBar
              variant="admin"
              page={pagination.page}
              pages={pagination.totalPages}
              total={pagination.total}
              onPageChange={(nextPage) => {
                setLoading(true);
                setPage(nextPage);
              }}
            />
          </>
        )}
      </div>

      <AdminConfirmModal
        open={modalState.open}
        title={modalState.title}
        message={modalState.message}
        confirmLabel={modalState.confirmLabel}
        danger={modalState.danger}
        requireReason={modalState.requireReason}
        loading={modalBusy}
        onConfirm={runModalAction}
        onCancel={() => setModalState({ open: false })}
      />
    </div>
  );
};

export default AdminGlobalDataPage;
