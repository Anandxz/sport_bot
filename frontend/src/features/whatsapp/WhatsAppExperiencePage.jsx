import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { parseGameDescription } from '../../api/ai.js';
import { createGame } from '../../api/games.js';
import { getInvitation, respondToInvitation } from '../../api/invitations.js';
import { getSports } from '../../api/sports.js';
import { useDemoPersona } from '../../context/DemoPersonaContext.jsx';
import { bangaloreLocations, findLocationPreset } from '../../data/bangaloreLocations.js';
import { usePlayerInvitations } from '../../hooks/useInvitations.js';
import { useInvitationEvents } from '../../hooks/useInvitationEvents.js';
import {
  getDefaultGameDateTime,
  indiaDateTimeToIso,
  isoToIndiaFormValues,
} from '../../utils/dateTime.js';
import ChatComposer from './ChatComposer.jsx';
import ChatTimeline from './ChatTimeline.jsx';
import GameCreationConversation from './GameCreationConversation.jsx';
import InvitationChatCard from './InvitationChatCard.jsx';
import WhatsAppShell from './WhatsAppShell.jsx';
import {
  firstIncompleteStep,
  nextStepAfter,
  useWhatsAppSession,
} from './useWhatsAppSession.js';
import './whatsapp.css';

function gameCreationError(error) {
  if (error.code === 'SPORT_NOT_FOUND') return 'That sport is no longer available. Edit the sport and try again.';
  if (['USER_NOT_FOUND', 'ORGANIZER_NOT_FOUND'].includes(error.code)) return 'The selected demo persona could not be found.';
  if (error.code === 'NETWORK_ERROR') return 'I could not reach PlayNear. Your draft is safe; retry when the API is available.';
  if (error.code === 'VALIDATION_ERROR') return 'Some details need attention. Edit the highlighted game information and try again.';
  return 'I could not create the game. Your draft is still here, so you can retry.';
}

function extractionError(error) {
  if (error.code === 'AI_NOT_CONFIGURED') return 'Automatic extraction is not configured. I switched to the guided questions.';
  if (error.code === 'NETWORK_ERROR') return 'I could not reach the extraction service. I switched to the guided questions and kept your message.';
  return 'I could not safely understand every detail, so let’s finish with the guided questions.';
}

function responseFailure(error, response) {
  if (error.code === 'ALREADY_ACCEPTED') {
    return { requestedResponse: response, reply: 'Yes, join', invitationStatus: 'ACCEPTED' };
  }
  if (error.code === 'ALREADY_DECLINED') {
    return { requestedResponse: response, reply: response === 'ACCEPT' ? 'Yes, join' : 'No, decline', invitationStatus: 'DECLINED' };
  }
  return {
    requestedResponse: response,
    reply: response === 'ACCEPT' ? 'Yes, join' : 'No, decline',
    errorCode: error.code ?? 'NETWORK_ERROR',
    message: error.code === 'NETWORK_ERROR' ? 'Your response was not sent. Check the connection and try again.' : error.message,
    retryable: error.code === 'NETWORK_ERROR',
  };
}

function invitationDateLabel(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'EARLIER';
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const key = formatter.format(date);
  const today = formatter.format(new Date());
  const yesterday = formatter.format(new Date(Date.now() - 86_400_000));
  if (key === today) return 'TODAY';
  if (key === yesterday) return 'YESTERDAY';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date).toUpperCase();
}

function groupInvitations(invitations) {
  const groups = [];
  const chronological = [...invitations].sort(
    (left, right) => Date.parse(left.createdAt) - Date.parse(right.createdAt),
  );
  for (const invitation of chronological) {
    const label = invitationDateLabel(invitation.createdAt);
    const current = groups.at(-1);
    if (current?.label === label) current.invitations.push(invitation);
    else groups.push({ label, invitations: [invitation] });
  }
  return groups;
}

function WhatsAppConversation({
  personas,
  selectedPersona,
  selectedPersonaId,
  personaStatus,
  setSelectedPersonaId,
}) {
  const [searchParams] = useSearchParams();
  const focusedInvitationId = searchParams.get('invitation');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [sports, setSports] = useState([]);
  const [sportsStatus, setSportsStatus] = useState('loading');
  const [acceptedDetails, setAcceptedDetails] = useState({});
  const [outcomes, setOutcomes] = useState({});
  const [pendingResponses, setPendingResponses] = useState({});
  const [isNearBottom, setIsNearBottom] = useState(true);
  const [newInvitationIds, setNewInvitationIds] = useState([]);
  const [announcement, setAnnouncement] = useState('');
  const timelineRef = useRef(null);
  const bottomRef = useRef(null);
  const nearBottomRef = useRef(true);
  const knownInvitationIdsRef = useRef(new Set());
  const initialInvitationsLoadedRef = useRef(false);
  const announcementTimerRef = useRef(null);
  const invitationResource = usePlayerInvitations(selectedPersonaId);
  const { state, dispatch } = useWhatsAppSession(selectedPersonaId);

  useInvitationEvents(selectedPersonaId, handleInvitationInvalidation);

  useEffect(() => {
    const controller = new AbortController();
    setSportsStatus('loading');
    getSports({ signal: controller.signal })
      .then((result) => {
        setSports(result);
        setSportsStatus(result.length ? 'ready' : 'empty');
      })
      .catch((error) => {
        if (error.name !== 'AbortError') setSportsStatus('error');
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    setAcceptedDetails({});
    const accepted = (invitationResource.data ?? []).filter((invitation) => invitation.status === 'ACCEPTED');
    if (!selectedPersonaId || accepted.length === 0) return undefined;
    const controller = new AbortController();
    Promise.allSettled(accepted.map(async (invitation) => {
      const detail = await getInvitation(invitation.id, selectedPersonaId, { signal: controller.signal });
      return [invitation.id, detail];
    })).then((results) => {
      if (controller.signal.aborted) return;
      const details = {};
      for (const result of results) {
        if (result.status === 'fulfilled') details[result.value[0]] = result.value[1];
      }
      setAcceptedDetails(details);
    });
    return () => controller.abort();
  }, [invitationResource.data, selectedPersonaId]);

  useEffect(() => {
    if (invitationResource.status !== 'ready') return;
    const ids = new Set((invitationResource.data ?? []).map((invitation) => invitation.id));
    knownInvitationIdsRef.current = ids;
    if (!initialInvitationsLoadedRef.current) {
      initialInvitationsLoadedRef.current = true;
      requestAnimationFrame(() => scrollToLatest(false));
    }
  }, [invitationResource.data, invitationResource.status]);

  useEffect(() => () => {
    if (announcementTimerRef.current) window.clearTimeout(announcementTimerRef.current);
  }, []);

  useEffect(() => {
    if (!focusedInvitationId || invitationResource.status !== 'ready') return;
    requestAnimationFrame(() => {
      document.getElementById(`wa-invitation-${focusedInvitationId}`)?.scrollIntoView({ block: 'center' });
    });
  }, [focusedInvitationId, invitationResource.status]);

  useEffect(() => {
    requestAnimationFrame(() => scrollToLatest());
  }, [state.step, state.transcript.length, outcomes]);

  const tomorrow = useMemo(() => getDefaultGameDateTime().date, []);
  const invitationGroups = useMemo(
    () => groupInvitations(invitationResource.data ?? []),
    [invitationResource.data],
  );

  function scrollToLatest(smooth = true) {
    const timeline = timelineRef.current;
    if (!timeline) return;
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    timeline.scrollTo({
      top: timeline.scrollHeight,
      behavior: smooth && !reduceMotion ? 'smooth' : 'auto',
    });
    nearBottomRef.current = true;
    setIsNearBottom(true);
  }

  function handleTimelineScroll(event) {
    const timeline = event.currentTarget;
    const nearBottom = timeline.scrollHeight - timeline.clientHeight - timeline.scrollTop <= 120;
    nearBottomRef.current = nearBottom;
    setIsNearBottom(nearBottom);
    if (nearBottom && newInvitationIds.length > 0) setNewInvitationIds([]);
  }

  async function handleInvitationInvalidation() {
    const previousIds = new Set(knownInvitationIdsRef.current);
    const shouldFollow = nearBottomRef.current;
    const previousScrollTop = timelineRef.current?.scrollTop ?? 0;
    const invitations = await invitationResource.refreshQuietly();
    if (!Array.isArray(invitations)) return;

    const nextIds = new Set(invitations.map((invitation) => invitation.id));
    const additions = invitations
      .filter((invitation) => !previousIds.has(invitation.id))
      .map((invitation) => invitation.id);
    knownInvitationIdsRef.current = nextIds;
    if (additions.length === 0) return;

    setNewInvitationIds((current) => [...new Set([...current, ...additions])]);
    setAnnouncement(additions.length === 1
      ? 'New game invitation from ABC Sports'
      : `${additions.length} new game invitations from ABC Sports`);
    if (announcementTimerRef.current) window.clearTimeout(announcementTimerRef.current);
    announcementTimerRef.current = window.setTimeout(() => setAnnouncement(''), 4_000);
    if (shouldFollow) {
      requestAnimationFrame(() => scrollToLatest());
    } else {
      requestAnimationFrame(() => {
        if (timelineRef.current) timelineRef.current.scrollTop = previousScrollTop;
        nearBottomRef.current = false;
        setIsNearBottom(false);
      });
    }
  }

  async function extractDescription(description) {
    if (state.step === 'extracting' || sportsStatus !== 'ready') return;
    dispatch({ type: 'EXTRACT_START', description });
    try {
      const extraction = await parseGameDescription(description);
      const location = extraction.locationLabel
        ? findLocationPreset({ locationLabel: extraction.locationLabel })
        : null;
      const dateTime = extraction.startsAt ? isoToIndiaFormValues(extraction.startsAt) : null;
      const draft = {
        sport: sports.some((sport) => sport.slug === extraction.sport) ? extraction.sport : '',
        venueName: extraction.venueName ?? '',
        location,
        date: dateTime?.date ?? '',
        time: dateTime?.time ?? '',
        initialSpots: Number.isInteger(extraction.availableSpots) ? extraction.availableSpots : null,
        maxNotificationDistanceKm: [3, 5, 10].includes(extraction.maxNotificationDistanceKm)
          ? extraction.maxNotificationDistanceKm
          : null,
        organizerPhoneShareConsent: null,
      };
      dispatch({
        type: 'EXTRACT_COMPLETE',
        draft,
        nextStep: firstIncompleteStep(draft),
        feedback: extraction.missingFields?.length
          ? 'I found part of the game. Please answer the missing questions below.'
          : null,
      });
    } catch (error) {
      dispatch({ type: 'EXTRACT_FAILED', message: extractionError(error) });
    }
  }

  function setField(field, value, currentStep, question, reply) {
    const nextDraft = { ...state.draft, [field]: value };
    dispatch({
      type: 'SET_FIELD',
      field,
      value,
      nextStep: nextStepAfter(currentStep, nextDraft),
      question,
      reply,
    });
  }

  async function submitGame() {
    const { draft } = state;
    const startsAt = indiaDateTimeToIso(draft.date, draft.time);
    if (!startsAt || Date.parse(startsAt) <= Date.now()) {
      dispatch({ type: 'SUBMIT_FAILED', message: 'Choose a future game date and time before creating the game.' });
      return;
    }
    const draftIsValid = sports.some((sport) => sport.slug === draft.sport)
      && draft.venueName.trim().length > 0
      && draft.venueName.trim().length <= 120
      && bangaloreLocations.some((location) => location.id === draft.location?.id)
      && Number.isInteger(draft.initialSpots)
      && draft.initialSpots >= 1
      && draft.initialSpots <= 50
      && [3, 5, 10].includes(draft.maxNotificationDistanceKm)
      && typeof draft.organizerPhoneShareConsent === 'boolean';
    if (!draftIsValid) {
      dispatch({ type: 'SUBMIT_FAILED', message: 'Some game details are invalid. Edit them before creating the game.' });
      return;
    }
    if (firstIncompleteStep(draft) !== 'review') {
      dispatch({ type: 'SUBMIT_FAILED', message: 'Complete every game detail before creating the game.' });
      return;
    }

    dispatch({ type: 'SUBMIT_START' });
    try {
      const result = await createGame({
        organizerId: selectedPersonaId,
        sport: draft.sport,
        venueName: draft.venueName.trim(),
        locationLabel: draft.location.label,
        latitude: draft.location.latitude,
        longitude: draft.location.longitude,
        startsAt,
        initialSpots: draft.initialSpots,
        maxNotificationDistanceKm: draft.maxNotificationDistanceKm,
        organizerPhoneShareConsent: draft.organizerPhoneShareConsent,
      });
      dispatch({ type: 'SUBMIT_SUCCESS', result });
      await invitationResource.reload();
    } catch (error) {
      dispatch({ type: 'SUBMIT_FAILED', message: gameCreationError(error) });
    }
  }

  async function respond(invitation, response) {
    if (pendingResponses[invitation.id]) return;
    setPendingResponses((current) => ({ ...current, [invitation.id]: response }));
    setNewInvitationIds((current) => current.filter((id) => id !== invitation.id));
    setOutcomes((current) => ({
      ...current,
      [invitation.id]: { requestedResponse: response, reply: response === 'ACCEPT' ? 'Yes, join' : 'No, decline' },
    }));
    try {
      const result = await respondToInvitation(invitation.id, selectedPersonaId, response);
      setOutcomes((current) => ({ ...current, [invitation.id]: {
        requestedResponse: response,
        reply: response === 'ACCEPT' ? 'Yes, join' : 'No, decline',
        ...result,
      } }));
      await invitationResource.reload();
    } catch (error) {
      const failed = responseFailure(error, response);
      if (error.code === 'ALREADY_ACCEPTED') {
        try {
          const detail = await getInvitation(invitation.id, selectedPersonaId);
          setAcceptedDetails((current) => ({ ...current, [invitation.id]: detail }));
        } catch {
          // The accepted state is still safe to show without contact details.
        }
      }
      setOutcomes((current) => ({ ...current, [invitation.id]: failed }));
      await invitationResource.reload();
    } finally {
      setPendingResponses((current) => ({ ...current, [invitation.id]: null }));
    }
  }

  const composerEnabled = Boolean(selectedPersonaId)
    && sportsStatus === 'ready'
    && ['idle', 'describe', 'venue'].includes(state.step);
  const composerPlaceholder = state.step === 'venue'
    ? 'Type the venue name'
    : 'Message ABC Sports about your game';
  const invitationCount = invitationResource.invitations.filter(
    (invitation) => invitation.status === 'PENDING' && invitation.canRespond,
  ).length;
  const stateWithChoices = { ...state, locations: bangaloreLocations, tomorrow };

  return (
    <WhatsAppShell
      personas={personas}
      selectedPersona={selectedPersona}
      selectedPersonaId={selectedPersonaId}
      personaStatus={personaStatus}
      onPersonaChange={setSelectedPersonaId}
      drawerOpen={drawerOpen}
      onOpenSidebar={() => setDrawerOpen(true)}
      onCloseSidebar={() => setDrawerOpen(false)}
      invitationCount={invitationCount}
      timeline={(
        <ChatTimeline
          ref={timelineRef}
          loading={personaStatus === 'loading' || invitationResource.status === 'loading'}
          error={personaStatus === 'error' || invitationResource.status === 'error'}
          onRetry={invitationResource.reload}
          onScroll={handleTimelineScroll}
          bottomRef={bottomRef}
          showJumpButton={!isNearBottom}
          newInvitationCount={newInvitationIds.length}
          announcement={announcement}
          onJumpToLatest={() => {
            setNewInvitationIds([]);
            scrollToLatest();
          }}
        >
          {selectedPersonaId ? (
            <>
              <div className="wa-date-chip">ORGANIZE A GAME</div>
              <GameCreationConversation
                state={stateWithChoices}
                sports={sports}
                sportsStatus={sportsStatus}
                onStartDescribe={() => dispatch({ type: 'START_DESCRIBE' })}
                onStartGuided={() => dispatch({ type: 'START_GUIDED' })}
                onSetField={setField}
                onEdit={(step, label) => dispatch({ type: 'EDIT', step, label })}
                onStartOver={(label) => dispatch({ type: 'START_OVER', label })}
                onCreate={submitGame}
              />
            </>
          ) : (
            <div className="wa-bubble wa-bubble--incoming"><strong>Choose a demo persona</strong><p>Select a fictional player from the chat sidebar to continue.</p></div>
          )}
          {selectedPersonaId && invitationGroups.map((group) => (
            <section className="wa-invitation-day" aria-label={`${group.label.toLowerCase()} invitations`} key={group.label}>
              <div className="wa-date-chip">{group.label}</div>
              {group.invitations.map((invitation) => (
                <InvitationChatCard
                  key={invitation.id}
                  invitation={invitation}
                  outcome={outcomes[invitation.id]}
                  acceptedDetail={acceptedDetails[invitation.id]}
                  pendingAction={pendingResponses[invitation.id]}
                  onRespond={respond}
                  focused={focusedInvitationId === invitation.id}
                  isNew={newInvitationIds.includes(invitation.id)}
                />
              ))}
            </section>
          ))}
        </ChatTimeline>
      )}
      composer={(
        <ChatComposer
          enabled={composerEnabled}
          placeholder={composerPlaceholder}
          submitLabel={state.step === 'venue' ? 'Send venue' : 'Send game description'}
          onSubmit={(value) => {
            if (state.step === 'venue') {
              setField(
                'venueName',
                value,
                'venue',
                'Where is the court booked?',
                value,
              );
            }
            else extractDescription(value);
          }}
        />
      )}
    />
  );
}

export default function WhatsAppExperiencePage() {
  const persona = useDemoPersona();
  return (
    <WhatsAppConversation
      key={persona.selectedPersonaId ?? 'no-persona'}
      personas={persona.personas}
      selectedPersona={persona.selectedPersona}
      selectedPersonaId={persona.selectedPersonaId}
      personaStatus={persona.status}
      setSelectedPersonaId={persona.setSelectedPersonaId}
    />
  );
}
