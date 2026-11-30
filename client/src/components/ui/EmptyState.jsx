const EmptyState = ({ icon: Icon, title, description, action = null, className = '' }) => {
  return (
    <div className={`so-empty-state ${className}`.trim()}>
      {Icon && (
        <div className="so-empty-icon" aria-hidden="true">
          <Icon size={22} strokeWidth={1.75} />
        </div>
      )}
      {title && <h3 className="so-empty-title">{title}</h3>}
      {description && <p className="so-empty-desc">{description}</p>}
      {action && <div className="so-empty-action">{action}</div>}
    </div>
  );
};

export default EmptyState;
