import { Terminal } from 'lucide-react';

const BrandMark = ({ size = 28, showWordmark = true, subtitle = '' }) => {
  return (
    <span className="so-brand" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.55rem' }}>
      <span
        className="so-brand-emblem"
        aria-hidden="true"
        style={{
          width: `${size}px`,
          height: `${size}px`,
          borderRadius: `${Math.round(size * 0.28)}px`
        }}
      >
        <Terminal size={Math.round(size * 0.56)} strokeWidth={2.2} />
      </span>
      {showWordmark && (
        <span style={{ display: 'inline-flex', flexDirection: 'column', lineHeight: 1.15 }}>
          <span className="so-brand-name">SpaceOne</span>
          {subtitle && <span className="so-brand-sub">{subtitle}</span>}
        </span>
      )}
    </span>
  );
};

export default BrandMark;
