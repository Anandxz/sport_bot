import { useState } from 'react';
import { Link } from 'react-router-dom';
import { formatGameDateTime, getTodayInIndia } from '../../utils/dateTime.js';
import InteractiveReplyButtons from './InteractiveReplyButtons.jsx';

function Bubble({ children, outgoing = false, className = '' }) {
  return (
    <div className={`wa-bubble wa-bubble--${outgoing ? 'outgoing' : 'incoming'} ${className}`.trim()}>
      {children}
      <span className="wa-bubble__meta">now {outgoing && <b aria-label="Delivered">✓✓</b>}</span>
    </div>
  );
}

function Prompt({ title, children }) {
  return (
    <Bubble className="wa-question">
      <strong>{title}</strong>
      {children && <p>{children}</p>}
    </Bubble>
  );
}

function nextSaturday() {
  const today = getTodayInIndia();
  const date = new Date(`${today}T00:00:00Z`);
  const days = (6 - date.getUTCDay() + 7) % 7 || 7;
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function ReviewRow({ label, value, step, onEdit }) {
  return (
    <div>
      <span><small>{label}</small><strong>{value}</strong></span>
      <button type="button" onClick={() => onEdit(step, label.toLowerCase())}>Edit</button>
    </div>
  );
}

export default function GameCreationConversation({
  state,
  sports,
  sportsStatus,
  onStartDescribe,
  onStartGuided,
  onSetField,
  onEdit,
  onStartOver,
  onCreate,
}) {
  const { step, draft, description, feedback, createdResult } = state;
  const [locationQuery, setLocationQuery] = useState('');
  const selectedSport = sports.find((sport) => sport.slug === draft.sport);
  const filteredLocations = state.locations.filter((location) => (
    location.label.toLowerCase().includes(locationQuery.trim().toLowerCase())
  ));

  const transcript = state.transcript ?? [];

  return (
    <section className="wa-creation-flow" aria-label="Organize a game with ABC Sports">
      <Bubble>
        <strong>Hi! I'm the ABC Sports game assistant.</strong>
        <p>I can organize your booked game and notify matching nearby PlayNear players.</p>
        <p>Send all the details in one message, or let me ask one question at a time.</p>
      </Bubble>

      {transcript.map((message) => (
        <Bubble outgoing={message.sender === 'player'} key={message.id}>
          {message.text}
        </Bubble>
      ))}

      {step === 'idle' && (
        <InteractiveReplyButtons
          label="Choose how to create a game"
          options={[
            { value: 'describe', label: 'Describe my game', icon: '✦' },
            { value: 'guided', label: 'Guide me step by step', icon: '☷' },
          ]}
          onSelect={(value) => (value === 'describe' ? onStartDescribe() : onStartGuided())}
        />
      )}

      {step === 'describe' && (
        <Prompt title="Tell me about your game">
          Include the sport, venue, neighborhood, date and time, players needed, and notification radius.
        </Prompt>
      )}

      {step === 'extracting' && (
        <div className="wa-bubble wa-bubble--incoming wa-typing" role="status" aria-label="ABC Sports is understanding your game">
          <span /><span /><span />
        </div>
      )}

      {feedback && (
        <div className="wa-flow-feedback" role="alert">
          <strong>ABC Sports</strong>
          <span>{feedback}</span>
        </div>
      )}

      {step === 'sport' && (
        <>
          <Prompt title="What are you playing?">Choose one of the supported sports.</Prompt>
          <InteractiveReplyButtons
            label="Choose a sport"
            disabled={sportsStatus !== 'ready'}
            options={sports.map((sport) => ({ value: sport.slug, label: sport.name }))}
            onSelect={(value, option) => onSetField(
              'sport',
              value,
              'sport',
              'What are you playing?',
              option.label,
            )}
          />
        </>
      )}

      {step === 'venue' && (
        <Prompt title="Where is the court booked?">Type the venue or court name in the message box below.</Prompt>
      )}

      {step === 'location' && (
        <>
          <Prompt title="Which neighborhood is it in?">Only supported demo locations are used for matching.</Prompt>
          <label className="wa-location-search">
            <span className="sr-only">Search supported locations</span>
            <input
              type="search"
              placeholder="Search Bengaluru neighborhoods"
              value={locationQuery}
              onChange={(event) => setLocationQuery(event.target.value)}
            />
          </label>
          <div className="wa-location-list" role="group" aria-label="Choose game location">
            {filteredLocations.map((location) => (
              <button
                type="button"
                key={location.id}
                onClick={() => onSetField(
                  'location',
                  location,
                  'location',
                  'Which neighborhood is it in?',
                  `${location.label}, Bengaluru`,
                )}
              >
                <span aria-hidden="true">●</span><strong>{location.label}</strong><small>Bengaluru</small>
              </button>
            ))}
            {filteredLocations.length === 0 && <p>No supported neighborhoods match that search.</p>}
          </div>
        </>
      )}

      {step === 'date' && (
        <>
          <Prompt title="When is the game?">Choose a suggested date or pick another future date.</Prompt>
          <InteractiveReplyButtons
            label="Choose game date"
            options={[
              { value: state.tomorrow, label: 'Tomorrow' },
              { value: nextSaturday(), label: 'This weekend' },
            ]}
            onSelect={(value, option) => onSetField(
              'date',
              value,
              'date',
              'When is the game?',
              option.label,
            )}
          />
          <label className="wa-inline-field">
            <span>Choose another date</span>
            <input
              type="date"
              min={getTodayInIndia()}
              value={draft.date ?? ''}
              onChange={(event) => onSetField(
                'date',
                event.target.value,
                'date',
                'When is the game?',
                event.target.value,
              )}
            />
          </label>
        </>
      )}

      {step === 'time' && (
        <>
          <Prompt title="What time should players arrive?">Times are displayed in India Standard Time.</Prompt>
          <InteractiveReplyButtons
            label="Choose game time"
            options={['18:00', '19:00', '20:00'].map((value) => ({ value, label: new Date(`2000-01-01T${value}:00`).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }) }))}
            onSelect={(value, option) => onSetField(
              'time',
              value,
              'time',
              'What time should players arrive?',
              option.label,
            )}
          />
          <label className="wa-inline-field">
            <span>Choose another time</span>
            <input
              type="time"
              value={draft.time ?? ''}
              onChange={(event) => onSetField(
                'time',
                event.target.value,
                'time',
                'What time should players arrive?',
                event.target.value,
              )}
            />
          </label>
        </>
      )}

      {step === 'spots' && (
        <>
          <Prompt title="How many players do you need?">This becomes the game's available capacity.</Prompt>
          <InteractiveReplyButtons
            label="Choose players needed"
            options={[1, 2, 3, 4].map((value) => ({ value, label: `${value}` }))}
            onSelect={(value, option) => onSetField(
              'initialSpots',
              value,
              'spots',
              'How many players do you need?',
              option.label,
            )}
          />
          <label className="wa-inline-field">
            <span>Custom amount (1–50)</span>
            <input
              type="number"
              min="1"
              max="50"
              value={draft.initialSpots ?? ''}
              onChange={(event) => {
                const value = Number(event.target.value);
                if (Number.isInteger(value) && value >= 1 && value <= 50) {
                  onSetField(
                    'initialSpots',
                    value,
                    'spots',
                    'How many players do you need?',
                    String(value),
                  );
                }
              }}
            />
          </label>
        </>
      )}

      {step === 'radius' && (
        <>
          <Prompt title="How far should I look?">Players must also allow notifications within this distance.</Prompt>
          <InteractiveReplyButtons
            label="Choose notification radius"
            options={[3, 5, 10].map((value) => ({ value, label: `${value} km` }))}
            onSelect={(value, option) => onSetField(
              'maxNotificationDistanceKm',
              value,
              'radius',
              'How far should I look?',
              option.label,
            )}
          />
        </>
      )}

      {step === 'consent' && (
        <>
          <Prompt title="Share your phone after someone joins?">
            Invited players never receive your number. It is revealed only after a successful join when you choose to share it.
          </Prompt>
          <InteractiveReplyButtons
            label="Choose organizer contact permission"
            options={[
              { value: true, label: 'Share after they join', icon: '☎' },
              { value: false, label: 'Keep my number hidden', icon: '▱' },
            ]}
            onSelect={(value, option) => onSetField(
              'organizerPhoneShareConsent',
              value,
              'consent',
              'Share your phone after someone joins?',
              option.label,
            )}
          />
        </>
      )}

      {['review', 'submitting'].includes(step) && (
        <>
          <Prompt title="Please review before I notify anyone">
            Nothing is created until you confirm this card.
          </Prompt>
          <article className="wa-review-card">
            <header><span>GAME DRAFT</span><strong>Ready to create</strong></header>
            <ReviewRow label="Sport" value={selectedSport?.name ?? draft.sport} step="sport" onEdit={onEdit} />
            <ReviewRow label="Venue" value={draft.venueName} step="venue" onEdit={onEdit} />
            <ReviewRow label="Location" value={`${draft.location?.label}, Bengaluru`} step="location" onEdit={onEdit} />
            <ReviewRow label="When" value={formatGameDateTime(draft.date, draft.time)} step="date" onEdit={onEdit} />
            <ReviewRow label="Players needed" value={String(draft.initialSpots)} step="spots" onEdit={onEdit} />
            <ReviewRow label="Notify within" value={`${draft.maxNotificationDistanceKm} km`} step="radius" onEdit={onEdit} />
            <ReviewRow
              label="Organizer phone"
              value={draft.organizerPhoneShareConsent ? 'Share only after successful join' : 'Keep hidden'}
              step="consent"
              onEdit={onEdit}
            />
            <div className="wa-review-card__actions">
              <button type="button" disabled={step === 'submitting'} onClick={onCreate}>
                {step === 'submitting' ? 'Creating game…' : 'Create game'}
              </button>
              <button type="button" disabled={step === 'submitting'} onClick={() => onEdit('sport')}>Edit details</button>
              <button type="button" disabled={step === 'submitting'} onClick={() => onStartOver('Start over')}>Start over</button>
            </div>
          </article>
        </>
      )}

      {step === 'success' && createdResult && (
        <>
          <article className="wa-bubble wa-bubble--incoming wa-created-card" role="status">
            <span className="wa-created-card__check" aria-hidden="true">✓</span>
            <div><strong>Game created successfully</strong><p>ABC Sports has notified matching nearby players.</p></div>
            <dl>
              <div><dt>Players notified</dt><dd>{createdResult.matching.invitationCount}</dd></div>
              <div><dt>Spots available</dt><dd>{createdResult.game.availableSpots}</dd></div>
              <div><dt>Search radius</dt><dd>{createdResult.game.maxNotificationDistanceKm ?? draft.maxNotificationDistanceKm} km</dd></div>
            </dl>
            <div className="wa-created-card__actions">
              <Link to={`/organizer?game=${createdResult.game.id}`}>View organizer dashboard</Link>
              <button type="button" onClick={() => onStartOver('Create another game')}>Create another game</button>
            </div>
          </article>
        </>
      )}
    </section>
  );
}
