const LoadingState = ({ label = 'Loading...', rows = 0 }) => {
  if (rows > 0) {
    return (
      <div className="card so-skeleton-card" role="status" aria-label={label}>
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="so-skeleton-line" style={{ width: `${92 - (i % 3) * 14}%` }} />
        ))}
      </div>
    );
  }

  return (
    <div className="so-loading-inline" role="status">
      <div className="spinner" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
};

export default LoadingState;
