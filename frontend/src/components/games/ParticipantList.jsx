import { formatGameStart } from '../../utils/dateTime.js';

function ParticipantAvatar({ name }) {
  return <span className="participant-row__avatar" aria-hidden="true">{name?.trim().slice(0, 1) || '?'}</span>;
}

export default function ParticipantList({ participants = [], invitationCount = 0 }) {
  if (!participants.length) {
    return (
      <div className="participant-empty">
        <p>No one has joined yet.</p>
        <span>
          Nearby players with matching preferences have been invited.
          {invitationCount > 0 && ` ${invitationCount} ${invitationCount === 1 ? 'invitation' : 'invitations'} sent.`}
        </span>
      </div>
    );
  }

  return (
    <ul className="participant-list" aria-label="Joined players">
      {participants.map((participant) => (
        <li className="participant-row" key={participant.id}>
          <ParticipantAvatar name={participant.name} />
          <div className="participant-row__identity">
            <strong>{participant.name}</strong>
            <span>Joined {formatGameStart(participant.joinedAt)}</span>
          </div>
          <div className="participant-row__contact">
            {participant.canViewPhone && participant.phone ? (
              <>
                <span>Contact shared</span>
                <strong>{participant.phone}</strong>
              </>
            ) : (
              <>
                <span>Contact private</span>
                <strong>Contact not shared</strong>
              </>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
