import { useEffect, useState } from 'react';
import ConfirmDialog from '../feedback/ConfirmDialog.jsx';
import GameStatusBadge from '../games/GameStatusBadge.jsx';
import ParticipantList from '../games/ParticipantList.jsx';
import SpotMeter from '../games/SpotMeter.jsx';
import { formatGameStart } from '../../utils/dateTime.js';

const lifecycleDialogCopy = {
  CANCELLED: {
    title: 'Cancel this game?',
    description: 'Players will no longer be able to join this game. Existing participant history will remain visible.',
    confirmLabel: 'Cancel game',
    pendingLabel: 'Cancelling...',
    cancelLabel: 'Keep game',
    tone: 'danger',
  },
  COMPLETED: {
    title: 'Mark this game completed?',
    description: 'This closes the game to any further joins.',
    confirmLabel: 'Mark completed',
    pendingLabel: 'Completing...',
    cancelLabel: 'Keep game open',
    tone: 'neutral',
  },
};

function InvitationSummary({ counts }) {
  const sent = counts.pending + counts.accepted + counts.declined;
  return (
    <section className="invitation-summary" aria-labelledby="invitation-summary-title">
      <div>
        <p className="eyebrow" id="invitation-summary-title">Invitations</p>
        <strong>{sent} sent</strong>
      </div>
      <dl>
        <div><dt>Accepted</dt><dd>{counts.accepted}</dd></div>
        <div><dt>Pending</dt><dd>{counts.pending}</dd></div>
        <div><dt>Declined</dt><dd>{counts.declined}</dd></div>
      </dl>
    </section>
  );
}

function LifecycleMessage({ game }) {
  if (game.status === 'FULL') {
    return <div className="game-lifecycle-note game-lifecycle-note--full"><strong>Game full</strong><span>All available spots have been claimed.</span></div>;
  }
  if (game.status === 'CANCELLED') {
    return <div className="game-lifecycle-note"><strong>This game was cancelled.</strong><span>No further players can join. Participant history remains below.</span></div>;
  }
  if (game.status === 'COMPLETED') {
    return <div className="game-lifecycle-note"><strong>Game completed</strong><span>This game is closed to further joins.</span></div>;
  }
  return null;
}

export default function OrganizerGameDetail({ game, actionPending, onUpdateStatus }) {
  const [requestedStatus, setRequestedStatus] = useState(null);
  const canManage = ['OPEN', 'FULL'].includes(game.status);
  const canComplete = canManage && Date.parse(game.startsAt) <= Date.now();
  const invitationCounts = game.invitationCounts ?? { pending: 0, accepted: 0, declined: 0 };
  const invitationTotal = invitationCounts.pending + invitationCounts.accepted + invitationCounts.declined;

  useEffect(() => {
    setRequestedStatus(null);
  }, [game.id]);

  async function confirmLifecycleChange() {
    if (!requestedStatus) return;
    await onUpdateStatus(requestedStatus);
    setRequestedStatus(null);
  }

  const dialogCopy = requestedStatus ? lifecycleDialogCopy[requestedStatus] : null;

  return (
    <article id="organizer-game-detail" className="organizer-game-detail" aria-labelledby="selected-game-title">
      <header className="organizer-game-detail__header">
        <div>
          <div className="organizer-game-detail__topline">
            <span className="sport-tag">{game.sport?.name ?? 'Sport'}</span>
            <GameStatusBadge status={game.status} />
          </div>
          <h2 id="selected-game-title">{game.venueName}</h2>
          <p>{game.locationLabel}</p>
        </div>
        <time dateTime={game.startsAt}>{formatGameStart(game.startsAt)}</time>
      </header>

      <LifecycleMessage game={game} />

      <section className="organizer-capacity" aria-labelledby="game-capacity-title">
        <p className="eyebrow" id="game-capacity-title">Player capacity</p>
        <SpotMeter
          initialSpots={game.initialSpots}
          availableSpots={game.availableSpots}
          joinedCount={game.joinedCount}
          status={game.status}
        />
      </section>

      <section className="organizer-participants" aria-labelledby="game-participants-title">
        <div className="section-heading-row">
          <div>
            <p className="eyebrow">Roster</p>
            <h3 id="game-participants-title">Players</h3>
          </div>
          <span>{game.joinedCount} joined</span>
        </div>
        <ParticipantList participants={game.participants} invitationCount={invitationTotal} />
      </section>

      <InvitationSummary counts={invitationCounts} />

      {canManage && (
        <section className="lifecycle-actions" aria-labelledby="lifecycle-actions-title">
          <div>
            <p className="eyebrow" id="lifecycle-actions-title">Game lifecycle</p>
            <span>Changes are confirmed with PlayNear before this dashboard updates.</span>
          </div>
          <div className="lifecycle-actions__buttons">
            {canComplete && (
              <button className="button button--secondary" type="button" disabled={actionPending} onClick={() => setRequestedStatus('COMPLETED')}>
                Mark completed
              </button>
            )}
            <button className="button button--danger-text" type="button" disabled={actionPending} onClick={() => setRequestedStatus('CANCELLED')}>
              Cancel game
            </button>
          </div>
        </section>
      )}

      {dialogCopy && (
        <ConfirmDialog
          open
          {...dialogCopy}
          pending={actionPending}
          onCancel={() => setRequestedStatus(null)}
          onConfirm={confirmLifecycleChange}
        />
      )}
    </article>
  );
}
