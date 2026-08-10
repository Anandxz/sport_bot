const labels = {
  OPEN: 'Open',
  FULL: 'Full',
  CANCELLED: 'Cancelled',
  COMPLETED: 'Completed',
};

export default function GameStatusBadge({ status = 'OPEN' }) {
  const normalizedStatus = labels[status] ? status : 'COMPLETED';
  return (
    <span className={`status-badge status-badge--${normalizedStatus.toLowerCase()}`}>
      <span className="status-badge__dot" aria-hidden="true" />
      {labels[normalizedStatus]}
    </span>
  );
}
