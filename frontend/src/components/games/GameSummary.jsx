import GameStatusBadge from './GameStatusBadge.jsx';
import SpotMeter from './SpotMeter.jsx';

function CalendarIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <path d="M5 2.75v2.5M15 2.75v2.5M3.25 7.25h13.5M4.25 4.25h11.5a1 1 0 0 1 1 1v11.5H3.25V5.25a1 1 0 0 1 1-1Z" />
    </svg>
  );
}

function LocationIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <path d="M15.5 8.25c0 4-5.5 8.5-5.5 8.5s-5.5-4.5-5.5-8.5a5.5 5.5 0 1 1 11 0Z M10 10.25a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z" />
    </svg>
  );
}

export default function GameSummary({
  sport,
  venueName,
  locationLabel,
  dateLabel,
  initialSpots,
  availableSpots,
  status,
  participants = [],
  preview = false,
  previewLabel = 'Product preview',
  notificationRadiusKm,
}) {
  return (
    <article className={`game-summary${preview ? ' game-summary--preview' : ''}`}>
      {preview && <p className="game-summary__preview-label">{previewLabel}</p>}
      <div className="game-summary__topline">
        <span className="sport-tag">{sport}</span>
        <GameStatusBadge status={status} />
      </div>
      <div className="game-summary__heading">
        <h2>{venueName}</h2>
        <p><LocationIcon /> {locationLabel}</p>
      </div>
      <div className="game-summary__date">
        <CalendarIcon />
        <span>{dateLabel}</span>
        {notificationRadiusKm && (
          <span className="game-summary__radius">Within {notificationRadiusKm} km</span>
        )}
      </div>

      {participants.length > 0 && (
        <div className="game-summary__participants">
          <span className="game-summary__meta-label">Confirmed players</span>
          <div className="participant-chips" aria-label={`Confirmed players: ${participants.join(', ')}`}>
            {participants.map((name) => (
              <span className="participant-chip" key={name}>
                <span aria-hidden="true">{name.slice(0, 1)}</span>
                {name}
              </span>
            ))}
          </div>
        </div>
      )}

      <SpotMeter initialSpots={initialSpots} availableSpots={availableSpots} />
    </article>
  );
}
