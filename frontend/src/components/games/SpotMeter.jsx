export default function SpotMeter({ initialSpots, availableSpots, joinedCount, status = 'OPEN' }) {
  const total = Math.max(0, Number(initialSpots) || 0);
  const remaining = Math.min(total, Math.max(0, Number(availableSpots) || 0));
  const reportedJoined = Number(joinedCount);
  const joined = Number.isFinite(reportedJoined)
    ? Math.min(total, Math.max(0, reportedJoined))
    : total - remaining;
  const percentage = total > 0 ? (joined / total) * 100 : 0;
  let remainingLabel = remaining === 1 ? '1 spot remaining' : `${remaining} spots remaining`;
  if (status === 'FULL' || remaining === 0) remainingLabel = 'Game full';
  if (status === 'CANCELLED') remainingLabel = 'Spots closed';
  if (status === 'COMPLETED') remainingLabel = 'Game completed';

  return (
    <div className="spot-meter">
      <div className="spot-meter__labels">
        <span>Players joined</span>
        <strong>{joined} / {total}</strong>
      </div>
      <div
        className="spot-meter__track"
        role="progressbar"
        aria-label={`${joined} of ${total} players joined; ${remainingLabel}`}
        aria-valuemin="0"
        aria-valuemax={total}
        aria-valuenow={joined}
      >
        <span className="spot-meter__fill" style={{ width: `${percentage}%` }} />
      </div>
      <span className="spot-meter__remaining">{remainingLabel}</span>
    </div>
  );
}
