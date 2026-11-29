import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { adminAPI } from '../../services/api';
import { AdminSkeleton, AdminToast } from '../../components/admin/AdminUI';

const AdminRolesPage = () => {
  const [roles, setRoles] = useState([]);
  const [selectedRoleId, setSelectedRoleId] = useState('');
  const [roleDetail, setRoleDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [toast, setToast] = useState(null);

  useEffect(() => {
    let mounted = true;
    adminAPI
      .listRoles()
      .then((res) => {
        if (!mounted) return;
        const list = res.data?.roles || [];
        setRoles(list);
        if (list.length > 0) {
          setSelectedRoleId(list[0].key);
        }
      })
      .catch((err) => {
        if (mounted) setToast({ type: 'error', text: err.message || 'Failed to load roles' });
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!selectedRoleId) return;
    let mounted = true;
    setLoadingDetail(true);
    adminAPI
      .getRoleDetail(selectedRoleId)
      .then((res) => {
        if (mounted) setRoleDetail(res.data?.role || null);
      })
      .catch((err) => {
        if (mounted) setToast({ type: 'error', text: err.message || 'Failed to load role details' });
      })
      .finally(() => {
        if (mounted) setLoadingDetail(false);
      });
    return () => {
      mounted = false;
    };
  }, [selectedRoleId]);

  return (
    <div>
      <div className="adm-page-header">
        <div>
          <h1 className="adm-page-title">Role Governance (8 Predefined System Roles)</h1>
          <p className="adm-page-sub">
            Centralized RBAC hierarchy, real MongoDB assignment counts, and module-grouped permissions.
            System role definitions are protected against unauthorized mutation.
          </p>
        </div>
        <Link to="/admin/permissions" className="adm-btn">
          Open Permission Explorer →
        </Link>
      </div>

      <AdminToast toast={toast} onDismiss={() => setToast(null)} />

      {loading ? (
        <AdminSkeleton rows={6} />
      ) : (
        <>
          <div className="adm-card">
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>Role</th>
                    <th>Type</th>
                    <th>Scope</th>
                    <th>Hierarchy Rank</th>
                    <th>Assigned Users</th>
                    <th>Permissions</th>
                    <th>Protection</th>
                  </tr>
                </thead>
                <tbody>
                  {roles.map((r) => (
                    <tr
                      key={r.key}
                      onClick={() => setSelectedRoleId(r.key)}
                      style={{
                        cursor: 'pointer',
                        background:
                          selectedRoleId === r.key ? 'var(--adm-accent-soft)' : undefined
                      }}
                    >
                      <td>
                        <div style={{ fontWeight: 700 }}>{r.label}</div>
                        <code style={{ fontSize: '0.75rem', color: 'var(--adm-text-muted)' }}>{r.key}</code>
                      </td>
                      <td><span className="adm-badge">{r.type}</span></td>
                      <td>{r.scope}</td>
                      <td>{r.hierarchyRank}</td>
                      <td><strong>{r.assignedUsersCount}</strong></td>
                      <td>
                        {r.wildcard ? (
                          <span className="adm-badge adm-badge-accent">All ({r.permissionCount}+ Wildcard)</span>
                        ) : (
                          r.permissionCount
                        )}
                      </td>
                      <td>
                        <span className="adm-badge adm-badge-success">
                          {r.systemProtected ? 'System Protected' : 'Custom'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {loadingDetail ? (
            <AdminSkeleton rows={5} />
          ) : roleDetail ? (
            <div className="adm-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '0.85rem' }}>
                <div>
                  <h2 style={{ margin: 0, fontSize: '1.1rem' }}>
                    {roleDetail.label} (<code>{roleDetail.key}</code>)
                  </h2>
                  <p style={{ margin: '0.25rem 0 0', fontSize: '0.84rem', color: 'var(--adm-text-muted)' }}>
                    {roleDetail.description}
                  </p>
                </div>
                <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                  {roleDetail.wildcard && (
                    <span className="adm-badge adm-badge-accent">Central Super Admin Wildcard</span>
                  )}
                  {(roleDetail.inheritsFrom || []).length > 0 && (
                    <span className="adm-badge">
                      Inherits: {roleDetail.inheritsFrom.join(', ')}
                    </span>
                  )}
                </div>
              </div>

              <div className="adm-grid-2">
                {Object.entries(roleDetail.permissionsByModule || {}).map(([mod, perms]) => (
                  <div
                    key={mod}
                    style={{
                      border: '1px solid var(--adm-border)',
                      borderRadius: '8px',
                      padding: '0.75rem 0.9rem'
                    }}
                  >
                    <div
                      style={{
                        fontSize: '0.76rem',
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        letterSpacing: '0.05em',
                        color: 'var(--adm-accent)',
                        marginBottom: '0.45rem'
                      }}
                    >
                      {mod} ({perms.length})
                    </div>
                    <ul style={{ margin: 0, paddingLeft: '1.1rem', fontSize: '0.82rem' }}>
                      {perms.map((perm) => (
                        <li key={perm.key} style={{ marginBottom: '0.3rem' }}>
                          <strong>{perm.label}</strong>{' '}
                          <code style={{ fontSize: '0.74rem', color: 'var(--adm-text-muted)' }}>{perm.key}</code>{' '}
                          {perm.inherited && (
                            <span className="adm-badge" style={{ fontSize: '0.66rem' }}>Inherited</span>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
};

export default AdminRolesPage;
