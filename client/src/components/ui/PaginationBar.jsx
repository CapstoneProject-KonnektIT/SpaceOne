const PaginationBar = ({
  page = 1,
  pages = 1,
  total = 0,
  onPageChange,
  variant = 'app'
}) => {
  const safePage = Math.max(1, Number(page) || 1);
  const safePages = Math.max(1, Number(pages) || 1);

  if (safePages <= 1) return null;

  const isAdmin = variant === 'admin';
  const btnClass = isAdmin ? 'adm-btn adm-btn-sm' : 'btn btn-secondary';

  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: '0.75rem',
        flexWrap: 'wrap',
        marginTop: '1rem',
        paddingTop: '0.85rem',
        borderTop: isAdmin ? '1px solid var(--adm-border)' : '1px solid var(--color-border-subtle)'
      }}
      aria-label="Pagination"
    >
      <span
        style={{
          fontSize: '0.8rem',
          fontVariantNumeric: 'tabular-nums',
          color: isAdmin ? 'var(--adm-text-muted)' : 'var(--color-text-muted)'
        }}
      >
        Page {safePage} of {safePages}
        {total > 0 ? ` (${total} total)` : ''}
      </span>
      <div style={{ display: 'flex', gap: '0.45rem' }}>
        <button
          type="button"
          className={btnClass}
          disabled={safePage <= 1}
          onClick={() => onPageChange(safePage - 1)}
        >
          Previous
        </button>
        <button
          type="button"
          className={btnClass}
          disabled={safePage >= safePages}
          onClick={() => onPageChange(safePage + 1)}
        >
          Next
        </button>
      </div>
    </div>
  );
};

export default PaginationBar;
