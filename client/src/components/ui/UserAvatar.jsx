import { useState } from 'react';
import { buildApiUrl } from '../../services/api';

const resolveInitials = (name, email) => {
  const cleanName = String(name || '').trim();
  if (cleanName) {
    const parts = cleanName.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
    }
    return cleanName.slice(0, 2).toUpperCase();
  }
  const cleanEmail = String(email || '').trim();
  return cleanEmail ? cleanEmail.slice(0, 2).toUpperCase() : 'U';
};

const resolveAvatarSrc = (rawUrl) => {
  const val = String(rawUrl || '').trim();
  if (!val) return '';
  if (val.startsWith('data:') || /^https?:\/\//i.test(val)) {
    return val;
  }
  if (val.startsWith('/')) {
    return buildApiUrl(val);
  }
  return '';
};

const UserAvatar = ({
  user = null,
  src = '',
  name = '',
  email = '',
  size = 36,
  rounded = '50%',
  className = '',
  style = {},
  singleInitial = false
}) => {
  const [failedSrc, setFailedSrc] = useState('');
  const resolvedSrc = resolveAvatarSrc(src || user?.avatarUrl || '');
  const displayName = name || user?.name || '';
  const displayEmail = email || user?.email || '';
  const initials = singleInitial
    ? resolveInitials(displayName, displayEmail).slice(0, 1)
    : resolveInitials(displayName, displayEmail);
  const showImage = Boolean(resolvedSrc && failedSrc !== resolvedSrc);

  return (
    <span
      className={className}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: size,
        height: size,
        minWidth: size,
        minHeight: size,
        borderRadius: rounded,
        overflow: 'hidden',
        background: 'var(--color-accent-subtle, rgba(59, 130, 246, 0.14))',
        color: 'var(--color-accent, #2563eb)',
        fontWeight: 700,
        fontSize: Math.max(11, Math.round(size * 0.36)),
        lineHeight: 1,
        userSelect: 'none',
        flexShrink: 0,
        ...style
      }}
    >
      {showImage ? (
        <img
          src={resolvedSrc}
          alt={displayName || 'Profile picture'}
          referrerPolicy="no-referrer"
          onError={() => setFailedSrc(resolvedSrc)}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            display: 'block'
          }}
        />
      ) : (
        <span>{initials}</span>
      )}
    </span>
  );
};

export default UserAvatar;
