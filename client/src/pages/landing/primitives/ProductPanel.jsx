/**
 * Shared hairline-framed panel primitive used across landing product previews.
 */
const ProductPanel = ({
  title = '',
  icon: Icon = null,
  tag = 'Product preview',
  tone = 'dark',
  className = '',
  style = undefined,
  headerRight = null,
  children,
  ...rest
}) => {
  const showHeader = Boolean(title || tag || headerRight);

  return (
    <div
      className={`lp-panel is-${tone} ${className}`}
      style={style}
      {...rest}
    >
      {showHeader && (
        <div className="lp-panel-head">
          <div className="lp-panel-title-wrap">
            {Icon && <Icon size={16} strokeWidth={1.5} className="lp-panel-icon" aria-hidden="true" />}
            {title && <span className="lp-panel-title">{title}</span>}
          </div>
          <div className="lp-panel-head-right">
            {headerRight}
            {tag && <span className="lp-preview-tag">{tag}</span>}
          </div>
        </div>
      )}
      <div className="lp-panel-body">{children}</div>
    </div>
  );
};

export default ProductPanel;
