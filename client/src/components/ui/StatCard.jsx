const StatCard = ({ label, value, subtitle, icon: Icon, badge, className = '' }) => {
  return (
    <div className={`so-stat-card ${className}`.trim()}>
      <div className="so-stat-card-top">
        <span className="so-stat-label">{label}</span>
        {Icon && (
          <span className="so-stat-icon" aria-hidden="true">
            <Icon size={16} strokeWidth={1.9} />
          </span>
        )}
      </div>
      <div className="so-stat-value">{value ?? '—'}</div>
      {(subtitle || badge) && (
        <div className="so-stat-foot">
          {badge}
          {subtitle && <span className="so-stat-sub">{subtitle}</span>}
        </div>
      )}
    </div>
  );
};

export default StatCard;
