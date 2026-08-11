import { forwardRef } from 'react';

const ChatTimeline = forwardRef(function ChatTimeline({
  children,
  loading,
  error,
  onRetry,
  onScroll,
  bottomRef,
  showJumpButton,
  newInvitationCount,
  announcement,
  onJumpToLatest,
}, ref) {
  return (
    <div className="wa-timeline-wrap">
      <div className="wa-timeline" ref={ref} onScroll={onScroll} tabIndex="0" aria-label="ABC Sports message history">
        <div className="wa-encryption-note">
          <span className="wa-lock-mark" aria-hidden="true" />
          Messages in this assessment demo stay inside PlayNear. No real WhatsApp message is sent.
        </div>
        {loading && (
          <div className="wa-bubble wa-bubble--incoming wa-loading-message">
            <span /><span /><span /><small>ABC Sports is loading your games</small>
          </div>
        )}
        {error && (
          <div className="wa-bubble wa-bubble--incoming wa-result-message wa-result-message--warning" role="alert">
            <strong>Invitations could not be loaded</strong>
            <p>Check the API connection and try again.</p>
            <button type="button" onClick={onRetry}>Retry</button>
          </div>
        )}
        {children}
        <div className="wa-bottom-sentinel" ref={bottomRef} aria-hidden="true" />
      </div>
      {announcement && <div className="wa-live-banner" role="status">{announcement}</div>}
      {showJumpButton && (
        <button className="wa-scroll-latest" type="button" onClick={onJumpToLatest}>
          {newInvitationCount > 0
            ? `${newInvitationCount} new game ${newInvitationCount === 1 ? 'invitation' : 'invitations'}`
            : 'Latest messages'}
          <span aria-hidden="true">↓</span>
        </button>
      )}
    </div>
  );
});

export default ChatTimeline;
