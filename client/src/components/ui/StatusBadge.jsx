import { formatStatusLabel } from '../../utils/formatters';

const inferToneFromStatus = (status) => {
  const s = String(status || '').toUpperCase();
  if (['ACTIVE', 'VERIFIED', 'PUBLISHED', 'COMPLETED', 'ACCEPTED', 'PASSED', 'SUCCESS'].includes(s)) {
    return 'success';
  }
  if (['PENDING', 'DRAFT', 'INVITED', 'RESERVED', 'IN_FLIGHT', 'UNCERTAIN'].includes(s)) {
    return 'warning';
  }
  if (['SUSPENDED', 'REJECTED', 'FAILED', 'FAILURE', 'DEACTIVATED', 'CANCELLED', 'ERROR'].includes(s)) {
    return 'error';
  }
  return 'neutral';
};

const StatusBadge = ({ tone, status, label, icon = true, children, className = '' }) => {
  const resolvedTone = tone || (status ? inferToneFromStatus(status) : 'neutral');
  const resolvedText =
    children !== undefined && children !== null
      ? children
      : label || (status ? formatStatusLabel(status) : '');
  return (
    <span className={`so-status-badge so-status-${resolvedTone} ${className}`.trim()}>
      {icon && <span className="so-status-dot" aria-hidden="true" />}
      <span>{resolvedText}</span>
    </span>
  );
};

export default StatusBadge;
