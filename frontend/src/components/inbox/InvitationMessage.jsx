import GameStatusBadge from '../games/GameStatusBadge.jsx';
import { formatGameStart } from '../../utils/dateTime.js';
import { getSpotLabel } from '../../utils/invitationState.js';

function PlayNearMessageMark() {
  return (
    <svg viewBox="0 0 28 28" aria-hidden="true">
      <path d="M14 3.5a7.25 7.25 0 0 0-7.25 7.25c0 5.15 7.25 13.75 7.25 13.75s7.25-8.6 7.25-13.75A7.25 7.25 0 0 0 14 3.5Z" />
      <path d="M10.5 11.25h7M14 7.75v7" />
    </svg>
  );
}

function messageTime(createdAt) {
  const date = new Date(createdAt);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date).replace(/\b(am|pm)\b/gi, (period) => period.toUpperCase());
}

export default function InvitationMessage({ invitation, children }) {
  const { game } = invitation;
  return (
    <section className="message-simulator" aria-labelledby="message-sender">
      <header className="message-header">
        <span className="message-header__mark"><PlayNearMessageMark /></span>
        <span>
          <strong id="message-sender">PlayNear Games</strong>
          <small>Nearby game invitation</small>
        </span>
      </header>

      <div className="message-canvas">
        <div className="message-date"><span>Game invitation</span></div>
        <article className="message-bubble">
          <p>A {game.sport.name.toLowerCase()} game has opened up near you.</p>
          <div className="message-game">
            <div className="message-game__topline">
              <span className="sport-tag">{game.sport.name}</span>
              <GameStatusBadge status={game.status} />
            </div>
            <h2>{game.venueName}</h2>
            <p className="message-game__location">{game.locationLabel}</p>
            <dl>
              <div>
                <dt>When</dt>
                <dd><time dateTime={game.startsAt}>{formatGameStart(game.startsAt)}</time></dd>
              </div>
              <div>
                <dt>Availability</dt>
                <dd>{getSpotLabel(game)}</dd>
              </div>
            </dl>
          </div>
          {invitation.status === 'PENDING' && invitation.canRespond && (
            <p className="message-bubble__question">Would you like to join?</p>
          )}
          <time className="message-bubble__time" dateTime={invitation.createdAt}>
            {messageTime(invitation.createdAt)}
          </time>
        </article>
        {children}
      </div>
    </section>
  );
}
