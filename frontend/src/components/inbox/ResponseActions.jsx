export default function ResponseActions({ pendingAction, onAccept, onDecline }) {
  const submitting = Boolean(pendingAction);
  return (
    <div className="response-actions" aria-label="Respond to invitation">
      <button
        className={`button button--primary${pendingAction === 'ACCEPT' ? ' button--loading' : ''}`}
        type="button"
        disabled={submitting}
        onClick={onAccept}
      >
        {pendingAction === 'ACCEPT' ? 'Joining...' : "Yes, I'm interested"}
      </button>
      <button
        className="button button--secondary"
        type="button"
        disabled={submitting}
        onClick={onDecline}
      >
        {pendingAction === 'DECLINE' ? 'Declining...' : 'No'}
      </button>
    </div>
  );
}
