import { Link } from 'react-router-dom';
import { formatGameStart } from '../../utils/dateTime.js';
import { getInvitationDisplayState, getSpotLabel } from '../../utils/invitationState.js';

const statusLabels = {
  PENDING: 'Pending',
  JOINED: 'Joined',
  DECLINED: 'Declined',
  UNAVAILABLE: 'Unavailable',
};

function InvitationListItem({ invitation, selected }) {
  const displayState = getInvitationDisplayState(invitation);
  return (
    <li>
      <Link
        className={`conversation-item${selected ? ' conversation-item--selected' : ''}`}
        to={`/inbox/${invitation.id}`}
        aria-current={selected ? 'page' : undefined}
      >
        <span className="conversation-item__mark" aria-hidden="true">
          {invitation.game.sport.name.slice(0, 1)}
        </span>
        <span className="conversation-item__body">
          <span className="conversation-item__topline">
            <strong>{invitation.game.sport.name}</strong>
            <time dateTime={invitation.game.startsAt}>{formatGameStart(invitation.game.startsAt)}</time>
          </span>
          <span className="conversation-item__venue">{invitation.game.venueName}</span>
          <span className="conversation-item__meta">
            <span>{invitation.game.locationLabel}</span>
            <span aria-hidden="true">·</span>
            <span>{getSpotLabel(invitation.game)}</span>
          </span>
          <span className={`invitation-state invitation-state--${displayState.toLowerCase()}`}>
            {displayState === 'PENDING' && <span aria-hidden="true" />}
            {statusLabels[displayState]}
          </span>
        </span>
      </Link>
    </li>
  );
}

export default function ConversationList({ invitations, selectedId, loading = false }) {
  if (loading) {
    return (
      <div className="conversation-skeletons" role="status" aria-label="Loading invitations">
        {[0, 1, 2].map((row) => (
          <div className="conversation-skeleton" key={row} aria-hidden="true">
            <span />
            <div><span /><span /><span /></div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <ul className="conversation-list" aria-label="Game invitations">
      {invitations.map((invitation) => (
        <InvitationListItem
          key={invitation.id}
          invitation={invitation}
          selected={invitation.id === selectedId}
        />
      ))}
    </ul>
  );
}
