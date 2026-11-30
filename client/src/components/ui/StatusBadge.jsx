import { CheckCircle2, AlertTriangle, XCircle, Info } from 'lucide-react';
import { formatStatusLabel } from '../../utils/formatters';

const ICONS = {
  success: CheckCircle2,
  warning: AlertTriangle,
  error: XCircle,
  info: Info
};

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
  const IconComp = icon ? ICONS[resolvedTone] : null;
  return (
    <span className={`so-status-badge so-status-${resolvedTone} ${className}`.trim()}>
      {IconComp && <IconComp size={13} strokeWidth={2.2} aria-hidden="true" />}
      <span>{resolvedText}</span>
    </span>
  );
};

export default StatusBadge;
