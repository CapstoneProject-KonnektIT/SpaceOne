export const formatDateTime = (val) => {
  if (!val) return '—';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString();
};

export const statusBadgeClass = (status) => {
  const s = String(status || '').toUpperCase();
  if (['ACTIVE', 'VERIFIED', 'PUBLISHED', 'SUCCESS', 'CONFIGURED', 'CONNECTED', 'ACCEPTED'].includes(s)) {
    return 'adm-badge-success';
  }
  if (['PENDING', 'UNDER_REVIEW', 'NEEDS_INFO', 'DRAFT', 'INVITED', 'RESERVED', 'IN_FLIGHT', 'UNCERTAIN'].includes(s)) {
    return 'adm-badge-warn';
  }
  if (['SUSPENDED', 'DEACTIVATED', 'REJECTED', 'FAILURE', 'REMOVED', 'WITHDRAWN', 'ARCHIVED', 'NOT_CONFIGURED'].includes(s)) {
    return 'adm-badge-danger';
  }
  return '';
};
