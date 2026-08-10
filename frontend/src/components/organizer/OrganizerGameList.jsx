import GameStatusBadge from '../games/GameStatusBadge.jsx';
import { formatGameStart } from '../../utils/dateTime.js';

function gameCapacityLabel(game) {
  if (game.status === 'FULL' || game.availableSpots === 0) return 'Game full';
  if (game.status === 'CANCELLED') return 'Cancelled';
  if (game.status === 'COMPLETED') return 'Completed';
  return game.availableSpots === 1 ? '1 spot left' : `${game.availableSpots} spots left`;
}

export default function OrganizerGameList({ games, selectedGameId, onSelect }) {
  return (
    <section className="organizer-game-list" aria-labelledby="organizer-games-title">
      <div className="organizer-game-list__heading">
        <p className="eyebrow" id="organizer-games-title">Your games</p>
        <span>{games.length}</span>
      </div>
      <div className="organizer-game-list__items">
        {games.map((game) => {
          const selected = game.id === selectedGameId;
          return (
            <button
              className={`organizer-game-card${selected ? ' organizer-game-card--selected' : ''}`}
              type="button"
              key={game.id}
              aria-pressed={selected}
              aria-controls="organizer-game-detail"
              onClick={() => onSelect(game.id)}
            >
              <span className="organizer-game-card__topline">
                <strong>{game.sport?.name ?? 'Sport'}</strong>
                <GameStatusBadge status={game.status} />
              </span>
              <span className="organizer-game-card__venue">{game.venueName}</span>
              <span className="organizer-game-card__meta">{formatGameStart(game.startsAt)} · {game.locationLabel}</span>
              <span className="organizer-game-card__capacity">
                <span>{game.joinedCount} / {game.initialSpots} joined</span>
                <strong>{gameCapacityLabel(game)}</strong>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
