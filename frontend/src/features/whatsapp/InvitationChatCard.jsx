import { formatGameStart } from '../../utils/dateTime.js';
import { getInvitationDisplayState, getSpotLabel } from '../../utils/invitationState.js';
import InteractiveReplyButtons from './InteractiveReplyButtons.jsx';

const unavailableMessages = {
  GAME_FULL: 'That game filled up before your response could be confirmed.',
  GAME_CANCELLED: 'The organizer cancelled this game.',
  GAME_COMPLETED: 'This game has already been completed.',
  GAME_NOT_OPEN: 'This game is no longer open for joining.',
  INVITATION_NOT_FOUND: 'This invitation is no longer available.',
  INVITATION_PLAYER_MISMATCH: 'This invitation does not belong to the selected demo persona.',
};

function statusLabel(invitation, outcome) {
  if (outcome?.invitationStatus === 'ACCEPTED') return 'Joined';
  if (outcome?.invitationStatus === 'DECLINED') return 'Declined';
  const state = getInvitationDisplayState(invitation);
  return {
    PENDING: 'Reply requested',
    JOINED: 'Joined',
    DECLINED: 'Declined',
    UNAVAILABLE: 'Unavailable',
  }[state];
}

export default function InvitationChatCard({
  invitation,
  outcome,
  acceptedDetail,
  pendingAction,
  onRespond,
  focused,
  isNew,
}) {
  const { game } = invitation;
  const effectiveStatus = outcome?.invitationStatus ?? invitation.status;
  const contact = outcome?.contact ?? acceptedDetail?.contact ?? invitation.contact;
  const unavailableMessage = outcome?.errorCode
    ? unavailableMessages[outcome.errorCode] ?? outcome.message
    : null;
  const canRespond = effectiveStatus === 'PENDING' && invitation.canRespond && !outcome?.errorCode;

  return (
    <div
      className={`wa-invitation-group${focused ? ' wa-invitation-group--focused' : ''}${isNew ? ' wa-invitation-group--new' : ''}`}
      id={`wa-invitation-${invitation.id}`}
    >
      <article className="wa-bubble wa-bubble--incoming wa-invitation" aria-label={`${game.sport.name} invitation at ${game.venueName}`}>
        <div className="wa-invitation__brand">
          <span>NEARBY GAME</span>
          <strong>{statusLabel(invitation, outcome)}</strong>
        </div>
        <h3>{game.sport.name} at {game.venueName}</h3>
        <p className="wa-invitation__location"><span aria-hidden="true">●</span> {game.locationLabel}</p>
        <dl>
          <div><dt>When</dt><dd>{formatGameStart(game.startsAt)}</dd></div>
          <div><dt>Availability</dt><dd>{getSpotLabel(game)}</dd></div>
        </dl>
        {canRespond && <p>Would you like ABC Sports to reserve this spot for you?</p>}
        <time>{new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit' }).format(new Date(invitation.createdAt))}</time>
      </article>

      {canRespond && (
        <InteractiveReplyButtons
          label={`Respond to ${game.sport.name} invitation`}
          disabled={Boolean(pendingAction)}
          options={[
            { value: 'ACCEPT', label: pendingAction === 'ACCEPT' ? 'Joining…' : 'Yes, join', icon: '✓' },
            { value: 'DECLINE', label: pendingAction === 'DECLINE' ? 'Declining…' : 'No, decline', icon: '×' },
          ]}
          onSelect={(response) => onRespond(invitation, response)}
        />
      )}

      {outcome?.reply && (
        <div className="wa-bubble wa-bubble--outgoing wa-short-reply">
          {outcome.reply}
          <span className="wa-bubble__meta">now <b aria-label="Delivered">✓✓</b></span>
        </div>
      )}

      {effectiveStatus === 'ACCEPTED' && (
        <div className="wa-bubble wa-bubble--incoming wa-result-message" role="status">
          <strong>You're in!</strong>
          <p>Your place is confirmed for this game.</p>
          {contact?.canViewOrganizerPhone && contact.organizerPhone ? (
            <a className="wa-contact-card" href={`tel:${contact.organizerPhone.replace(/\s/g, '')}`}>
              <span aria-hidden="true">☎</span>
              <span><small>Organizer contact</small><strong>{contact.organizerPhone}</strong></span>
            </a>
          ) : (
            <p className="wa-contact-hidden">The organizer chose to keep their phone number private.</p>
          )}
        </div>
      )}

      {effectiveStatus === 'DECLINED' && (
        <div className="wa-bubble wa-bubble--incoming wa-result-message" role="status">
          <strong>Response saved</strong>
          <p>You declined this invitation. No contact information was shared.</p>
        </div>
      )}

      {unavailableMessage && (
        <div className="wa-bubble wa-bubble--incoming wa-result-message wa-result-message--warning" role="alert">
          <strong>Invitation unavailable</strong>
          <p>{unavailableMessage}</p>
          {outcome.retryable && (
            <button type="button" onClick={() => onRespond(invitation, outcome.requestedResponse)}>Try again</button>
          )}
        </div>
      )}
    </div>
  );
}
