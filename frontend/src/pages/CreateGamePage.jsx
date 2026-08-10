import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { parseGameDescription } from '../api/ai.js';
import { createGame } from '../api/games.js';
import { getSports } from '../api/sports.js';
import Alert from '../components/feedback/Alert.jsx';
import EmptyState from '../components/feedback/EmptyState.jsx';
import LoadingState from '../components/feedback/LoadingState.jsx';
import ConsentField from '../components/forms/ConsentField.jsx';
import Field from '../components/forms/Field.jsx';
import LocationPicker from '../components/forms/LocationPicker.jsx';
import RadiusSelector from '../components/forms/RadiusSelector.jsx';
import SportPicker from '../components/forms/SportPicker.jsx';
import GameSummary from '../components/games/GameSummary.jsx';
import PageHeader from '../components/layout/PageHeader.jsx';
import { useDemoPersona } from '../context/DemoPersonaContext.jsx';
import { bangaloreLocations, findLocationPreset } from '../data/bangaloreLocations.js';
import {
  formatGameDateTime,
  formatGameStart,
  getDefaultGameDateTime,
  getTodayInIndia,
  indiaDateTimeToIso,
  isoToIndiaFormValues,
} from '../utils/dateTime.js';

const descriptionExamples = [
  'Need 2 football players at Pulse Arena Koramangala tomorrow at 7 PM within 5 km',
  'Badminton at Smash Court Indiranagar tomorrow at 8 PM, need 3 players within 3 km',
];

const extractionFieldLabels = {
  sport: 'sport',
  venueName: 'venue',
  locationLabel: 'location',
  startsAt: 'date and time',
  availableSpots: 'players needed',
  maxNotificationDistanceKm: 'notification radius',
};

function initialGameForm() {
  const dateTime = getDefaultGameDateTime();
  const location = bangaloreLocations[0];
  return {
    sport: '',
    venueName: 'Pulse Arena',
    location: {
      locationLabel: location.label,
      latitude: location.latitude,
      longitude: location.longitude,
    },
    date: dateTime.date,
    time: dateTime.time,
    initialSpots: 2,
    maxNotificationDistanceKm: 5,
    organizerPhoneShareConsent: false,
  };
}

function validateGame(form) {
  const errors = {};
  if (!form.sport) errors.sport = 'Choose a sport.';
  if (!form.venueName.trim()) errors.venueName = 'Enter a venue name.';
  else if (form.venueName.trim().length > 120) errors.venueName = 'Keep the venue under 120 characters.';
  if (!form.location) errors.location = 'Choose a neighborhood.';
  if (!form.date) errors.date = 'Choose a date.';
  if (!form.time) errors.time = 'Choose a time.';
  const startsAt = indiaDateTimeToIso(form.date, form.time);
  if (form.date && form.time && (!startsAt || Date.parse(startsAt) <= Date.now())) {
    errors.date = 'Choose a future date and time.';
  }
  if (!Number.isInteger(form.initialSpots) || form.initialSpots < 1 || form.initialSpots > 50) {
    errors.initialSpots = 'Choose between 1 and 50 spots.';
  }
  if (![3, 5, 10].includes(form.maxNotificationDistanceKm)) {
    errors.maxNotificationDistanceKm = 'Choose 3, 5, or 10 km.';
  }
  return errors;
}

function gameErrorMessage(error) {
  if (error.code === 'SPORT_NOT_FOUND') return 'That sport is no longer available.';
  if (['USER_NOT_FOUND', 'ORGANIZER_NOT_FOUND'].includes(error.code)) {
    return 'The selected demo persona could not be found.';
  }
  if (error.code === 'VALIDATION_ERROR') return 'Check the highlighted fields.';
  return "We couldn't create the game. Try again.";
}

function gameFieldErrorsFromApi(error) {
  if (error.code !== 'VALIDATION_ERROR') return {};
  return Object.fromEntries((error.details?.fields ?? []).map((field) => {
    let key = field.field;
    if (['locationLabel', 'latitude', 'longitude'].includes(key)) key = 'location';
    if (key === 'startsAt') key = 'date';
    return [key, field.message];
  }));
}

function extractionErrorMessage(error) {
  if (error.code === 'AI_NOT_CONFIGURED') {
    return "Automatic extraction isn't configured. Enter the game details manually.";
  }
  if (error.code === 'AI_PROVIDER_UNAVAILABLE') {
    return "We couldn't understand that description right now. You can enter the details below.";
  }
  if (['AI_INVALID_RESPONSE', 'AI_PARSE_FAILED'].includes(error.code)) {
    return "We couldn't confidently extract the game details. Review them manually.";
  }
  if (error.code === 'NETWORK_ERROR') return "We couldn't reach the server. Enter the details manually or try again.";
  if (error.code === 'VALIDATION_ERROR') return 'Describe the game in 750 characters or fewer.';
  return "We couldn't extract the details. You can enter them manually.";
}

function fieldErrorsForMissing(missingFields, unmatchedLocationLabel) {
  const missing = new Set(missingFields);
  const errors = {};
  if (missing.has('sport')) errors.sport = 'Choose a supported sport.';
  if (missing.has('venueName')) errors.venueName = 'Enter the venue name.';
  if (missing.has('locationLabel')) {
    errors.location = unmatchedLocationLabel
      ? 'Choose the closest supported neighborhood.'
      : 'Choose a neighborhood.';
  }
  if (missing.has('startsAt')) errors.date = 'Choose a future date and time.';
  if (missing.has('availableSpots')) errors.initialSpots = 'Choose how many players you need.';
  if (missing.has('maxNotificationDistanceKm')) errors.maxNotificationDistanceKm = 'Choose a notification radius.';
  return errors;
}

export default function CreateGamePage() {
  const { selectedPersona, selectedPersonaId, status: personaStatus } = useDemoPersona();
  const [form, setForm] = useState(initialGameForm);
  const [sports, setSports] = useState([]);
  const [sportsStatus, setSportsStatus] = useState('loading');
  const [fieldErrors, setFieldErrors] = useState({});
  const [feedback, setFeedback] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [createdResult, setCreatedResult] = useState(null);
  const [creationMode, setCreationMode] = useState('describe');
  const [description, setDescription] = useState('');
  const [extracting, setExtracting] = useState(false);
  const [extractionReview, setExtractionReview] = useState(null);

  const loadSports = useCallback(async () => {
    setSportsStatus('loading');
    try {
      const options = await getSports();
      setSports(options);
      setSportsStatus(options.length ? 'ready' : 'empty');
      setForm((current) => ({
        ...current,
        sport: options.some((sport) => sport.slug === current.sport)
          ? current.sport
          : options.find((sport) => sport.slug === 'football')?.slug ?? options[0]?.slug ?? '',
      }));
    } catch {
      setSportsStatus('error');
    }
  }, []);

  useEffect(() => {
    loadSports();
  }, [loadSports]);

  const selectedSportName = useMemo(
    () => sports.find((sport) => sport.slug === form.sport)?.name ?? 'Choose a sport',
    [sports, form.sport],
  );

  function updateFormField(field, value, errorField = field) {
    const nextForm = { ...form, [field]: value };
    setForm(nextForm);
    setFieldErrors((current) => ({
      ...current,
      [errorField]: undefined,
      ...(field === 'date' || field === 'time' ? { date: undefined, time: undefined } : {}),
    }));

    const extractionFieldByFormField = {
      sport: 'sport',
      venueName: 'venueName',
      location: 'locationLabel',
      date: 'startsAt',
      time: 'startsAt',
      initialSpots: 'availableSpots',
      maxNotificationDistanceKm: 'maxNotificationDistanceKm',
    };
    const extractionField = extractionFieldByFormField[field];
    if (!extractionField) return;
    const isComplete = extractionField === 'startsAt'
      ? Boolean(nextForm.date && nextForm.time)
      : Boolean(value);
    setExtractionReview((current) => {
      if (!current) return current;
      const missing = new Set(current.missingFields);
      if (isComplete) missing.delete(extractionField);
      else missing.add(extractionField);
      return {
        ...current,
        missingFields: [...missing],
        unmatchedLocationLabel: field === 'location' && value
          ? null
          : current.unmatchedLocationLabel,
      };
    });
  }

  async function handleExtraction(event) {
    event.preventDefault();
    const normalizedDescription = description.trim();
    if (!normalizedDescription || extracting || sportsStatus !== 'ready') return;

    setExtracting(true);
    setFeedback(null);
    try {
      const extraction = await parseGameDescription(normalizedDescription);
      const matchedLocation = extraction.locationLabel
        ? findLocationPreset({ locationLabel: extraction.locationLabel })
        : null;
      const unmatchedLocationLabel = extraction.locationLabel && !matchedLocation
        ? extraction.locationLabel
        : null;
      const indiaDateTime = extraction.startsAt
        ? isoToIndiaFormValues(extraction.startsAt)
        : null;
      const supportedRadius = [3, 5, 10].includes(extraction.maxNotificationDistanceKm)
        ? extraction.maxNotificationDistanceKm
        : null;
      const missingFields = new Set(extraction.missingFields);
      if (!matchedLocation) missingFields.add('locationLabel');
      if (!indiaDateTime) missingFields.add('startsAt');
      if (!supportedRadius) missingFields.add('maxNotificationDistanceKm');

      setForm((current) => ({
        sport: extraction.sport ?? '',
        venueName: extraction.venueName ?? '',
        location: matchedLocation ? {
          locationLabel: matchedLocation.label,
          latitude: matchedLocation.latitude,
          longitude: matchedLocation.longitude,
        } : null,
        date: indiaDateTime?.date ?? '',
        time: indiaDateTime?.time ?? '',
        initialSpots: extraction.availableSpots ?? '',
        maxNotificationDistanceKm: supportedRadius,
        organizerPhoneShareConsent: current.organizerPhoneShareConsent,
      }));
      const normalizedMissingFields = [...missingFields];
      setFieldErrors(fieldErrorsForMissing(normalizedMissingFields, unmatchedLocationLabel));
      setExtractionReview({
        missingFields: normalizedMissingFields,
        unmatchedLocationLabel,
      });
      setCreationMode('details');
    } catch (error) {
      setFeedback({
        variant: 'warning',
        title: 'Use the manual details',
        message: extractionErrorMessage(error),
      });
      setExtractionReview(null);
      setCreationMode('details');
    } finally {
      setExtracting(false);
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting || !selectedPersonaId) return;

    const errors = validateGame(form);
    setFieldErrors(errors);
    setFeedback(null);
    if (Object.keys(errors).length) return;

    setSubmitting(true);
    try {
      const startsAt = indiaDateTimeToIso(form.date, form.time);
      const result = await createGame({
        organizerId: selectedPersonaId,
        sport: form.sport,
        venueName: form.venueName.trim(),
        locationLabel: form.location.locationLabel,
        latitude: form.location.latitude,
        longitude: form.location.longitude,
        startsAt,
        initialSpots: form.initialSpots,
        maxNotificationDistanceKm: form.maxNotificationDistanceKm,
        organizerPhoneShareConsent: form.organizerPhoneShareConsent,
      });
      setCreatedResult({
        ...result,
        requestedRadiusKm: result.game.maxNotificationDistanceKm
          ?? form.maxNotificationDistanceKm,
      });
      setFieldErrors({});
    } catch (error) {
      setFieldErrors(gameFieldErrorsFromApi(error));
      setFeedback({ variant: 'error', title: 'Game not created', message: gameErrorMessage(error) });
    } finally {
      setSubmitting(false);
    }
  }

  function resetGame() {
    setForm((current) => ({ ...initialGameForm(), sport: current.sport }));
    setCreatedResult(null);
    setFeedback(null);
    setFieldErrors({});
    setCreationMode('describe');
    setDescription('');
    setExtractionReview(null);
  }

  if (createdResult) {
    const { game, matching } = createdResult;
    const invitationCount = matching.invitationCount;
    return (
      <div className="product-page content-narrow game-success-page">
        <Alert variant="success" title="Game created">
          {invitationCount > 0
            ? `${invitationCount} nearby ${invitationCount === 1 ? 'player was' : 'players were'} notified.`
            : 'No matching players were found within the selected radius yet.'}
        </Alert>
        <GameSummary
          sport={game.sport.name}
          venueName={game.venueName}
          locationLabel={game.locationLabel}
          dateLabel={formatGameStart(game.startsAt)}
          initialSpots={game.initialSpots}
          availableSpots={game.availableSpots}
          status={game.status}
          notificationRadiusKm={createdResult.requestedRadiusKm}
        />
        <div className="match-summary" aria-label="Game creation summary">
          <div><strong>{invitationCount}</strong><span>Players notified</span></div>
          <div><strong>{game.availableSpots}</strong><span>Spots available</span></div>
          <div><strong>{createdResult.requestedRadiusKm} km</strong><span>Search radius</span></div>
        </div>
        <div className="game-success-page__actions">
          <Link className="button button--primary" to={`/organizer?game=${game.id}`}>View organizer dashboard</Link>
          <button className="button button--secondary" type="button" onClick={resetGame}>Create another game</button>
        </div>
      </div>
    );
  }

  return (
    <div className="product-page content-width">
      <PageHeader
        eyebrow="PlayNear / Organize"
        title="Create a game"
        description="Tell PlayNear what you're playing and how many people you still need."
      />

      {personaStatus === 'loading' && <LoadingState label="Loading demo personas" />}

      {personaStatus === 'ready' && !selectedPersonaId && (
        <EmptyState title="Choose an organizer" description="Select a demo persona from the header before creating a game." />
      )}

      {selectedPersonaId && (
        <>
          <div className="organize-context">
            <div className="mode-indicator">
              <span>Organizing as</span>
              <strong>{selectedPersona?.name}</strong>
            </div>
            <div className="creation-mode-tabs" role="tablist" aria-label="Game creation method">
              <button
                id="describe-game-tab"
                type="button"
                role="tab"
                aria-selected={creationMode === 'describe'}
                aria-controls="describe-game-panel"
                onClick={() => setCreationMode('describe')}
              >
                Describe it
              </button>
              <button
                id="game-details-tab"
                type="button"
                role="tab"
                aria-selected={creationMode === 'details'}
                aria-controls="game-details-panel"
                onClick={() => setCreationMode('details')}
              >
                Enter details
              </button>
            </div>
          </div>

          {feedback && <Alert variant={feedback.variant} title={feedback.title}>{feedback.message}</Alert>}
          {sportsStatus === 'error' && (
            <Alert variant="error" title="Sports couldn't be loaded">
              <span>Try again before creating the game. </span>
              <button className="text-button" type="button" onClick={loadSports}>Retry</button>
            </Alert>
          )}
          {sportsStatus === 'empty' && (
            <Alert variant="warning" title="No sports are available">
              A game cannot be created until an active sport is configured.
            </Alert>
          )}

          {creationMode === 'describe' ? (
            <section
              id="describe-game-panel"
              className="natural-game-panel"
              role="tabpanel"
              aria-labelledby="describe-game-tab"
            >
              <div className="natural-game-panel__heading">
                <p className="eyebrow">Faster setup</p>
                <h2>Describe your game</h2>
                <p>Tell us what you're playing, where, when, and how many players you need. PlayNear will turn it into details for you to review.</p>
              </div>
              <form className="natural-game-form" onSubmit={handleExtraction}>
                <label htmlFor="game-description">Game description</label>
                <textarea
                  id="game-description"
                  maxLength="750"
                  rows="5"
                  placeholder="Need 2 football players at Pulse Arena Koramangala tomorrow at 7 PM within 5 km"
                  value={description}
                  disabled={extracting}
                  onChange={(event) => setDescription(event.target.value)}
                />
                <div className="natural-game-form__meta">
                  <span>Include sport, venue, neighborhood, time, players needed, and radius.</span>
                  <span>{description.length} / 750</span>
                </div>
                <div className="prompt-examples" aria-label="Example descriptions">
                  <span>Try an example</span>
                  {descriptionExamples.map((example) => (
                    <button type="button" key={example} disabled={extracting} onClick={() => setDescription(example)}>
                      {example}
                    </button>
                  ))}
                </div>
                <button
                  className={`button button--primary natural-game-form__submit${extracting ? ' button--loading' : ''}`}
                  type="submit"
                  disabled={extracting || sportsStatus !== 'ready' || !description.trim()}
                >
                  {extracting ? 'Understanding your game...' : 'Extract details'}
                </button>
              </form>
              <p className="natural-game-panel__privacy">Nothing is created until you review the details and select Create game.</p>
            </section>
          ) : (
            <div id="game-details-panel" role="tabpanel" aria-labelledby="game-details-tab">
              {extractionReview && (
                <section className={`extraction-review${extractionReview.missingFields.length ? ' extraction-review--incomplete' : ''}`} aria-live="polite">
                  <div>
                    <p className="eyebrow">Extraction complete</p>
                    <h2>{extractionReview.missingFields.length ? 'Almost there' : 'Review your game'}</h2>
                    <p>
                      {extractionReview.missingFields.length
                        ? 'We need a few more details before creating the game.'
                        : 'We filled the form from your description. Check every detail before creating the game.'}
                    </p>
                  </div>
                  {extractionReview.missingFields.length > 0 && (
                    <div className="extraction-review__missing">
                      <span>Needs review</span>
                      <ul>
                        {extractionReview.missingFields.map((field) => <li key={field}>{extractionFieldLabels[field]}</li>)}
                      </ul>
                    </div>
                  )}
                </section>
              )}

              <div className="create-game-layout">
                <div className="create-game-layout__form">
            <form className="product-form" onSubmit={handleSubmit} noValidate>
              <section className="form-section" aria-labelledby="game-details-title">
                <div className="form-section__heading">
                  <span>01</span>
                  <div>
                    <h2 id="game-details-title">Game details</h2>
                    <p>Start with the sport and the venue you have already booked.</p>
                  </div>
                </div>
                {sportsStatus === 'loading' ? (
                  <LoadingState compact label="Loading sports" />
                ) : (
                  <SportPicker
                    sports={sports}
                    selected={form.sport}
                    multiple={false}
                    error={fieldErrors.sport}
                    disabled={submitting || sportsStatus !== 'ready'}
                    onChange={(sport) => updateFormField('sport', sport)}
                  />
                )}
                <Field id="venue-name" label="Venue" error={fieldErrors.venueName} required>
                  <input
                    type="text"
                    maxLength="120"
                    placeholder="e.g. Pulse Arena"
                    value={form.venueName}
                    disabled={submitting}
                    onChange={(event) => updateFormField('venueName', event.target.value)}
                  />
                </Field>
                {extractionReview?.unmatchedLocationLabel && (
                  <p className="extraction-field-note">
                    We found “{extractionReview.unmatchedLocationLabel}”, but need you to choose the closest supported neighborhood.
                  </p>
                )}
                <LocationPicker
                  id="game-location"
                  value={form.location}
                  error={fieldErrors.location}
                  disabled={submitting}
                  onChange={(location) => updateFormField('location', location)}
                />
              </section>

              <section className="form-section" aria-labelledby="schedule-title">
                <div className="form-section__heading">
                  <span>02</span>
                  <div>
                    <h2 id="schedule-title">Schedule and spots</h2>
                    <p>Times are entered and displayed in India Standard Time.</p>
                  </div>
                </div>
                <div className="form-grid form-grid--two">
                  <Field id="game-date" label="Date" error={fieldErrors.date} required>
                    <input
                      type="date"
                      min={getTodayInIndia()}
                      value={form.date}
                      disabled={submitting}
                      onChange={(event) => updateFormField('date', event.target.value)}
                    />
                  </Field>
                  <Field id="game-time" label="Time (IST)" error={fieldErrors.time} required>
                    <input
                      type="time"
                      value={form.time}
                      disabled={submitting}
                      onChange={(event) => updateFormField('time', event.target.value)}
                    />
                  </Field>
                </div>
                <div className="form-field">
                  <label className="form-label" htmlFor="game-spots">Players needed <span aria-hidden="true">*</span></label>
                  <div className="spots-stepper">
                    <button
                      type="button"
                      aria-label="Decrease players needed"
                      disabled={submitting || form.initialSpots <= 1}
                      onClick={() => updateFormField('initialSpots', Math.max(1, Number(form.initialSpots) - 1))}
                    >−</button>
                    <input
                      id="game-spots"
                      type="number"
                      min="1"
                      max="50"
                      inputMode="numeric"
                      aria-invalid={Boolean(fieldErrors.initialSpots)}
                      aria-describedby={fieldErrors.initialSpots ? 'game-spots-error' : undefined}
                      value={form.initialSpots ?? ''}
                      disabled={submitting}
                      onChange={(event) => updateFormField(
                        'initialSpots',
                        event.target.value === '' ? '' : Number(event.target.value),
                      )}
                    />
                    <button
                      type="button"
                      aria-label="Increase players needed"
                      disabled={submitting || form.initialSpots >= 50}
                      onClick={() => updateFormField('initialSpots', Math.min(50, (Number(form.initialSpots) || 0) + 1))}
                    >+</button>
                  </div>
                  {fieldErrors.initialSpots && <span className="form-error" id="game-spots-error">{fieldErrors.initialSpots}</span>}
                </div>
              </section>

              <section className="form-section" aria-labelledby="game-matching-title">
                <div className="form-section__heading">
                  <span>03</span>
                  <div>
                    <h2 id="game-matching-title">Player matching</h2>
                    <p>Set the maximum search area and what joined players may see.</p>
                  </div>
                </div>
                <RadiusSelector
                  name="game-radius"
                  label="Notify players within"
                  value={form.maxNotificationDistanceKm}
                  error={fieldErrors.maxNotificationDistanceKm}
                  disabled={submitting}
                  onChange={(maxNotificationDistanceKm) => updateFormField('maxNotificationDistanceKm', maxNotificationDistanceKm)}
                />
                <ConsentField
                  id="organizer-phone-consent"
                  checked={form.organizerPhoneShareConsent}
                  disabled={submitting}
                  title="Share my phone with players who successfully join"
                  description="Your number stays hidden from invited players until they join."
                  onChange={(organizerPhoneShareConsent) => setForm((current) => ({ ...current, organizerPhoneShareConsent }))}
                />
              </section>

              <div className="form-actions">
                <button
                  className={`button button--primary${submitting ? ' button--loading' : ''}`}
                  type="submit"
                  disabled={submitting || sportsStatus !== 'ready'}
                >
                  {submitting ? 'Creating game...' : 'Create game'}
                </button>
              </div>
            </form>
          </div>

                <aside className="live-summary" aria-label="Game preview">
            <GameSummary
              preview
              previewLabel="Preview · Not created yet"
              sport={selectedSportName}
              venueName={form.venueName.trim() || 'Your venue'}
              locationLabel={form.location?.locationLabel || 'Choose a location'}
              dateLabel={formatGameDateTime(form.date, form.time)}
              initialSpots={form.initialSpots || 0}
              availableSpots={form.initialSpots || 0}
              status="OPEN"
              notificationRadiusKm={form.maxNotificationDistanceKm}
            />
            <p className="live-summary__note">This preview updates as you edit. Matching begins only after the API confirms creation.</p>
                </aside>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
