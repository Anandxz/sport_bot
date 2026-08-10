import { useCallback, useEffect, useRef, useState } from 'react';
import {
  createSubscription,
  getUserPreferences,
  unsubscribeUser,
  updateUserPreferences,
} from '../api/users.js';
import { getSports } from '../api/sports.js';
import Alert from '../components/feedback/Alert.jsx';
import ConfirmDialog from '../components/feedback/ConfirmDialog.jsx';
import EmptyState from '../components/feedback/EmptyState.jsx';
import LoadingState from '../components/feedback/LoadingState.jsx';
import ConsentField from '../components/forms/ConsentField.jsx';
import Field from '../components/forms/Field.jsx';
import LocationPicker from '../components/forms/LocationPicker.jsx';
import RadiusSelector from '../components/forms/RadiusSelector.jsx';
import SportPicker from '../components/forms/SportPicker.jsx';
import PageHeader from '../components/layout/PageHeader.jsx';
import { useDemoPersona } from '../context/DemoPersonaContext.jsx';

const emptySubscription = {
  name: '',
  phone: '',
  location: null,
  sports: [],
  notificationRadiusKm: 5,
  notificationEnabled: false,
  contactSharingConsent: false,
};

function preferencesToForm(preferences) {
  return {
    name: preferences.name,
    phone: preferences.phone,
    location: {
      locationLabel: preferences.locationLabel,
      latitude: preferences.latitude,
      longitude: preferences.longitude,
    },
    sports: preferences.sports.map((sport) => sport.slug),
    notificationRadiusKm: preferences.notificationRadiusKm,
    notificationEnabled: preferences.notificationEnabled,
    contactSharingConsent: preferences.contactSharingConsent,
  };
}

function validateSubscription(form, mode) {
  const errors = {};
  if (!form.name.trim()) errors.name = 'Enter a name.';
  else if (form.name.trim().length > 80) errors.name = 'Keep the name under 80 characters.';

  if (mode === 'create') {
    if (!form.phone.trim()) errors.phone = 'Enter a fictional phone number.';
    else if (!/^\+?[0-9][0-9\s()-]{6,22}$/.test(form.phone.trim())) {
      errors.phone = 'Use a valid fictional phone format.';
    }
  }
  if (!form.location) errors.location = 'Choose a neighborhood.';
  if (form.sports.length === 0) errors.sports = 'Select at least one sport.';
  if (![3, 5, 10].includes(form.notificationRadiusKm)) {
    errors.notificationRadiusKm = 'Choose 3, 5, or 10 km.';
  }
  return errors;
}

function fieldErrorsFromApi(error) {
  if (error.code !== 'VALIDATION_ERROR') return {};
  return Object.fromEntries((error.details?.fields ?? []).map((field) => {
    const key = ['locationLabel', 'latitude', 'longitude'].includes(field.field)
      ? 'location'
      : field.field;
    return [key, field.message];
  }));
}

function subscriptionErrorMessage(error, mode) {
  if (error.code === 'PHONE_ALREADY_EXISTS') {
    return 'That fictional number already belongs to a demo profile.';
  }
  if (error.code === 'SPORT_NOT_FOUND') return 'One of those sports is no longer available.';
  if (error.code === 'USER_NOT_FOUND') return 'The selected demo persona could not be found.';
  if (error.code === 'VALIDATION_ERROR') return 'Check the highlighted fields and try again.';
  return mode === 'create'
    ? "We couldn't create this subscription. Try again."
    : "We couldn't save these preferences. Try again.";
}

export default function SubscribePage() {
  const {
    selectedPersona,
    selectedPersonaId,
    status: personaStatus,
    refreshPersonas,
  } = useDemoPersona();
  const [mode, setMode] = useState('edit');
  const [form, setForm] = useState(emptySubscription);
  const [sports, setSports] = useState([]);
  const [sportsStatus, setSportsStatus] = useState('loading');
  const [preferenceStatus, setPreferenceStatus] = useState('idle');
  const [fieldErrors, setFieldErrors] = useState({});
  const [feedback, setFeedback] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [unsubscribing, setUnsubscribing] = useState(false);
  const previousPersonaId = useRef(selectedPersonaId);
  const createdPersonaId = useRef(null);

  const loadSports = useCallback(async () => {
    setSportsStatus('loading');
    try {
      const options = await getSports();
      setSports(options);
      setSportsStatus(options.length ? 'ready' : 'empty');
    } catch {
      setSportsStatus('error');
    }
  }, []);

  useEffect(() => {
    loadSports();
  }, [loadSports]);

  useEffect(() => {
    if (selectedPersonaId === previousPersonaId.current) return;
    const isNewlyCreatedPersona = selectedPersonaId === createdPersonaId.current;
    previousPersonaId.current = selectedPersonaId;
    createdPersonaId.current = null;

    if (!isNewlyCreatedPersona) {
      setFeedback(null);
      if (mode === 'create') setMode('edit');
    }
  }, [selectedPersonaId, mode]);

  useEffect(() => {
    if (mode !== 'edit' || !selectedPersonaId || personaStatus !== 'ready') return undefined;
    const controller = new AbortController();
    setPreferenceStatus('loading');
    setFieldErrors({});

    getUserPreferences(selectedPersonaId, { signal: controller.signal })
      .then((preferences) => {
        setForm(preferencesToForm(preferences));
        setPreferenceStatus('ready');
      })
      .catch((error) => {
        if (error.name !== 'AbortError') {
          setPreferenceStatus('error');
        }
      });

    return () => controller.abort();
  }, [mode, selectedPersonaId, personaStatus]);

  function enterCreateMode() {
    setMode('create');
    setForm({ ...emptySubscription, sports: [] });
    setFieldErrors({});
    setFeedback(null);
    setPreferenceStatus('ready');
  }

  function enterEditMode() {
    setMode('edit');
    setFeedback(null);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting) return;

    const errors = validateSubscription(form, mode);
    setFieldErrors(errors);
    setFeedback(null);
    if (Object.keys(errors).length) return;

    const payload = {
      name: form.name.trim(),
      locationLabel: form.location.locationLabel,
      latitude: form.location.latitude,
      longitude: form.location.longitude,
      notificationRadiusKm: form.notificationRadiusKm,
      notificationEnabled: form.notificationEnabled,
      contactSharingConsent: form.contactSharingConsent,
      sports: form.sports,
    };

    setSubmitting(true);
    try {
      if (mode === 'create') {
        const created = await createSubscription({ ...payload, phone: form.phone.trim() });
        createdPersonaId.current = created.id;
        await refreshPersonas(created.id);
        setMode('edit');
        setFeedback({
          variant: 'success',
          title: 'Subscription created',
          message: "This demo player is ready to be matched with future games.",
        });
      } else {
        const updated = await updateUserPreferences(selectedPersonaId, payload);
        setForm(preferencesToForm(updated));
        await refreshPersonas(selectedPersonaId);
        setFeedback({
          variant: 'success',
          title: 'Preferences saved',
          message: "You'll be matched with future games that fit these settings.",
        });
      }
    } catch (error) {
      setFieldErrors(fieldErrorsFromApi(error));
      setFeedback({
        variant: 'error',
        title: mode === 'create' ? 'Subscription not created' : 'Preferences not saved',
        message: subscriptionErrorMessage(error, mode),
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUnsubscribe() {
    if (!selectedPersonaId || unsubscribing) return;
    setUnsubscribing(true);
    try {
      await unsubscribeUser(selectedPersonaId);
      setForm((current) => ({ ...current, notificationEnabled: false }));
      await refreshPersonas(selectedPersonaId);
      setConfirmOpen(false);
      setFeedback({
        variant: 'success',
        title: 'Future invitations stopped',
        message: 'Existing invitations and joined games remain available.',
      });
    } catch {
      setConfirmOpen(false);
      setFeedback({
        variant: 'error',
        title: 'Notifications not changed',
        message: "We couldn't stop future invitations. Try again.",
      });
    } finally {
      setUnsubscribing(false);
    }
  }

  const pageAction = mode === 'edit'
    ? <button className="button button--secondary" type="button" onClick={enterCreateMode}>Add demo player</button>
    : selectedPersona && <button className="button button--ghost" type="button" onClick={enterEditMode}>Edit {selectedPersona.name}</button>;

  return (
    <div className="product-page content-width">
      <PageHeader
        eyebrow="PlayNear / Player preferences"
        title="Get notified when a game needs you"
        description="Choose the sports, location, and distance that work for you."
        action={pageAction}
      />

      {mode === 'edit' && personaStatus === 'ready' && !selectedPersonaId && (
        <EmptyState
          title="Choose a demo persona"
          description="Select a profile from the header, or create a new fictional player subscription."
          action={<button className="button button--primary" type="button" onClick={enterCreateMode}>Create subscription</button>}
        />
      )}

      {mode === 'edit' && selectedPersonaId && preferenceStatus === 'loading' && (
        <LoadingState label={`Loading ${selectedPersona?.name ?? 'player'} preferences`} />
      )}

      {mode === 'edit' && selectedPersonaId && preferenceStatus === 'error' && (
        <Alert variant="error" title="Preferences couldn't be loaded">
          Choose another persona or retry by selecting this profile again.
        </Alert>
      )}

      {(mode === 'create' || (selectedPersonaId && preferenceStatus === 'ready')) && (
        <div className="settings-layout">
          <div className="settings-layout__main">
            <div className="mode-indicator">
              <span>{mode === 'edit' ? 'Editing preferences for' : 'Creating a fictional profile'}</span>
              <strong>{mode === 'edit' ? selectedPersona?.name : 'New demo player'}</strong>
            </div>

            {feedback && (
              <Alert variant={feedback.variant} title={feedback.title}>{feedback.message}</Alert>
            )}

            {sportsStatus === 'error' && (
              <Alert variant="error" title="Sports couldn't be loaded">
                <span>Try again before saving preferences. </span>
                <button className="text-button" type="button" onClick={loadSports}>Retry</button>
              </Alert>
            )}
            {sportsStatus === 'empty' && (
              <Alert variant="warning" title="No sports are available">
                Preferences cannot be saved until at least one active sport is configured.
              </Alert>
            )}

            <form className="product-form" onSubmit={handleSubmit} noValidate>
              <section className="form-section" aria-labelledby="subscription-details-title">
                <div className="form-section__heading">
                  <span>01</span>
                  <div>
                    <h2 id="subscription-details-title">Your details</h2>
                    <p>Use fictional details for this assessment experience.</p>
                  </div>
                </div>
                <div className="form-grid form-grid--two">
                  <Field id="player-name" label="Name" error={fieldErrors.name} required>
                    <input
                      type="text"
                      maxLength="80"
                      autoComplete="off"
                      value={form.name}
                      disabled={submitting}
                      onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
                    />
                  </Field>
                  <Field
                    id="player-phone"
                    label="Fictional phone"
                    helper={mode === 'create' ? 'Use a fictional number for this demo.' : 'Phone is fixed after a profile is created.'}
                    error={fieldErrors.phone}
                    required={mode === 'create'}
                  >
                    <input
                      type="tel"
                      maxLength="24"
                      autoComplete="off"
                      placeholder="+91 00000 10010"
                      value={form.phone}
                      readOnly={mode === 'edit'}
                      disabled={submitting}
                      onChange={(event) => setForm((current) => ({ ...current, phone: event.target.value }))}
                    />
                  </Field>
                </div>
                <LocationPicker
                  value={form.location}
                  error={fieldErrors.location}
                  disabled={submitting}
                  onChange={(location) => setForm((current) => ({ ...current, location }))}
                />
              </section>

              <section className="form-section" aria-labelledby="matching-title">
                <div className="form-section__heading">
                  <span>02</span>
                  <div>
                    <h2 id="matching-title">Matching preferences</h2>
                    <p>PlayNear uses these choices when a nearby organizer needs players.</p>
                  </div>
                </div>
                {sportsStatus === 'loading' ? (
                  <LoadingState compact label="Loading sports" />
                ) : (
                  <SportPicker
                    sports={sports}
                    selected={form.sports}
                    error={fieldErrors.sports}
                    disabled={submitting || sportsStatus !== 'ready'}
                    onChange={(selectedSports) => setForm((current) => ({ ...current, sports: selectedSports }))}
                  />
                )}
                <RadiusSelector
                  name="notification-radius"
                  value={form.notificationRadiusKm}
                  error={fieldErrors.notificationRadiusKm}
                  disabled={submitting}
                  onChange={(notificationRadiusKm) => setForm((current) => ({ ...current, notificationRadiusKm }))}
                />
              </section>

              <section className="form-section" aria-labelledby="consent-title">
                <div className="form-section__heading">
                  <span>03</span>
                  <div>
                    <h2 id="consent-title">Permissions</h2>
                    <p>You control invitations and when contact details can be shared.</p>
                  </div>
                </div>
                <div className="consent-stack">
                  <ConsentField
                    id="notification-consent"
                    checked={form.notificationEnabled}
                    disabled={submitting}
                    title="Send me nearby game invitations"
                    description="We'll only match games that fit your sports and distance settings."
                    onChange={(notificationEnabled) => setForm((current) => ({ ...current, notificationEnabled }))}
                  />
                  <ConsentField
                    id="contact-consent"
                    checked={form.contactSharingConsent}
                    disabled={submitting}
                    title="Share my phone after I join"
                    description="Your number is never shown before you successfully join a game."
                    onChange={(contactSharingConsent) => setForm((current) => ({ ...current, contactSharingConsent }))}
                  />
                </div>
              </section>

              <div className="form-actions">
                <button
                  className={`button button--primary${submitting ? ' button--loading' : ''}`}
                  type="submit"
                  disabled={submitting || sportsStatus !== 'ready'}
                >
                  {submitting ? 'Saving...' : mode === 'create' ? 'Create subscription' : 'Save preferences'}
                </button>
              </div>
            </form>

            {mode === 'edit' && (
              <section className="danger-zone" aria-labelledby="notifications-title">
                <div>
                  <p className="eyebrow">Notifications</p>
                  <h2 id="notifications-title">
                    {form.notificationEnabled ? 'Currently enabled' : 'Currently stopped'}
                  </h2>
                  <p>Stopping notifications affects future matching only. Existing invitations and joined games remain available.</p>
                </div>
                {form.notificationEnabled && (
                  <button className="button button--secondary button--danger-text" type="button" onClick={() => setConfirmOpen(true)}>
                    Stop future invitations
                  </button>
                )}
              </section>
            )}
          </div>
          <aside className="settings-aside">
            <p className="eyebrow">Privacy by default</p>
            <h2>Your number stays off invitation lists.</h2>
            <p>Contact details become eligible for sharing only after a successful join and only when consent is enabled.</p>
          </aside>
        </div>
      )}

      <ConfirmDialog
        open={confirmOpen}
        title="Stop future game invitations?"
        description="Existing invitations and joined games will stay available. This does not delete the player."
        confirmLabel="Stop future invitations"
        pendingLabel="Stopping..."
        pending={unsubscribing}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={handleUnsubscribe}
      />
    </div>
  );
}
