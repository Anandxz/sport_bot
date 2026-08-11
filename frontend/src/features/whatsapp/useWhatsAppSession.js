import { useEffect, useReducer } from 'react';
const STORAGE_PREFIX = 'playnear.whatsappDraft.v1.';

function emptyDraft() {
  return {
    sport: '',
    venueName: '',
    location: null,
    date: '',
    time: '',
    initialSpots: null,
    maxNotificationDistanceKm: null,
    organizerPhoneShareConsent: null,
  };
}

function freshState(personaId) {
  return {
    personaId,
    mode: null,
    step: 'idle',
    draft: emptyDraft(),
    description: '',
    feedback: null,
    createdResult: null,
    transcript: [],
  };
}

function safeTranscript(value) {
  if (!Array.isArray(value)) return [];
  return value.slice(-100).filter((message) => (
    message
    && ['business', 'player'].includes(message.sender)
    && typeof message.text === 'string'
    && message.text.length <= 750
  )).map((message, index) => ({
    id: typeof message.id === 'string' ? message.id : `restored-${index}`,
    sender: message.sender,
    text: message.text,
    createdAt: typeof message.createdAt === 'string' ? message.createdAt : new Date().toISOString(),
  }));
}

function initialState(personaId) {
  if (!personaId) {
    return freshState(null);
  }

  try {
    const stored = window.sessionStorage.getItem(`${STORAGE_PREFIX}${personaId}`);
    if (stored) {
      const parsed = JSON.parse(stored);
      if ([1, 2].includes(parsed?.version) && parsed.personaId === personaId && parsed.draft) {
        const restoredStep = parsed.step === 'extracting'
          ? 'describe'
          : parsed.step === 'submitting'
            ? 'review'
            : parsed.step;
        return {
          personaId,
          mode: parsed.mode === 'describe' ? 'describe' : 'guided',
          step: typeof restoredStep === 'string' ? restoredStep : 'idle',
          draft: { ...emptyDraft(), ...parsed.draft },
          description: typeof parsed.description === 'string' ? parsed.description : '',
          feedback: null,
          createdResult: null,
          transcript: parsed.version === 2 ? safeTranscript(parsed.transcript) : [],
        };
      }
    }
  } catch {
    // A session draft is optional; the live workflow remains available.
  }

  return freshState(personaId);
}

function appendTranscript(state, entries) {
  const timestamp = new Date().toISOString();
  const offset = state.transcript.length;
  return [
    ...state.transcript,
    ...entries.filter((entry) => entry?.text).map((entry, index) => ({
      id: `${Date.now()}-${offset + index}`,
      sender: entry.sender,
      text: String(entry.text).slice(0, 750),
      createdAt: timestamp,
    })),
  ].slice(-100);
}

function reducer(state, action) {
  switch (action.type) {
    case 'START_DESCRIBE':
      return {
        ...state,
        mode: 'describe',
        step: 'describe',
        feedback: null,
        createdResult: null,
        transcript: appendTranscript(state, [{ sender: 'player', text: 'Describe my game' }]),
      };
    case 'START_GUIDED':
      return {
        ...state,
        mode: 'guided',
        step: 'sport',
        draft: emptyDraft(),
        description: '',
        feedback: null,
        createdResult: null,
        transcript: appendTranscript(state, [{ sender: 'player', text: 'Guide me step by step' }]),
      };
    case 'EXTRACT_START':
      return {
        ...state,
        mode: 'describe',
        step: 'extracting',
        description: action.description,
        feedback: null,
        transcript: appendTranscript(state, [
          { sender: 'business', text: 'Tell me about your game' },
          { sender: 'player', text: action.description },
        ]),
      };
    case 'EXTRACT_COMPLETE':
      return {
        ...state,
        draft: { ...state.draft, ...action.draft, organizerPhoneShareConsent: null },
        step: action.nextStep,
        feedback: action.feedback ?? null,
      };
    case 'EXTRACT_FAILED':
      return {
        ...state,
        mode: 'guided',
        step: 'sport',
        feedback: action.message,
      };
    case 'SET_FIELD':
      return {
        ...state,
        draft: { ...state.draft, [action.field]: action.value },
        step: action.nextStep,
        feedback: null,
        transcript: appendTranscript(state, [
          { sender: 'business', text: action.question },
          { sender: 'player', text: action.reply },
        ]),
      };
    case 'EDIT':
      return {
        ...state,
        step: action.step ?? 'sport',
        feedback: null,
        transcript: appendTranscript(state, [{
          sender: 'player',
          text: action.label ? `Edit ${action.label}` : 'Edit details',
        }]),
      };
    case 'SUBMIT_START':
      return {
        ...state,
        step: 'submitting',
        feedback: null,
        transcript: appendTranscript(state, [{ sender: 'player', text: 'Create game' }]),
      };
    case 'SUBMIT_SUCCESS':
      return { ...state, step: 'success', createdResult: action.result, feedback: null };
    case 'SUBMIT_FAILED':
      return { ...state, step: 'review', feedback: action.message };
    case 'START_OVER':
      return {
        ...freshState(state.personaId),
        transcript: appendTranscript(state, [
          state.step === 'success' && state.createdResult
            ? {
                sender: 'business',
                text: `Game created successfully. ${state.createdResult.matching.invitationCount} players notified.`,
              }
            : null,
          { sender: 'player', text: action.label ?? 'Start over' },
        ]),
      };
    default:
      return state;
  }
}

export function useWhatsAppSession(personaId) {
  const [state, dispatch] = useReducer(reducer, personaId, initialState);

  useEffect(() => {
    if (!personaId) return;
    const key = `${STORAGE_PREFIX}${personaId}`;
    try {
      if (state.step === 'idle' && state.transcript.length === 0) {
        window.sessionStorage.removeItem(key);
        return;
      }
      window.sessionStorage.setItem(key, JSON.stringify({
        version: 2,
        personaId,
        mode: state.mode,
        step: state.step === 'success' ? 'idle' : state.step,
        draft: state.step === 'success' ? emptyDraft() : state.draft,
        description: state.step === 'success' ? '' : state.description,
        transcript: state.transcript,
      }));
    } catch {
      // Storage failure must not interrupt game creation.
    }
  }, [personaId, state]);

  return { state, dispatch };
}

export function firstIncompleteStep(draft) {
  if (!draft.sport) return 'sport';
  if (!draft.venueName?.trim()) return 'venue';
  if (!draft.location) return 'location';
  if (!draft.date) return 'date';
  if (!draft.time) return 'time';
  if (!Number.isInteger(draft.initialSpots)) return 'spots';
  if (![3, 5, 10].includes(draft.maxNotificationDistanceKm)) return 'radius';
  if (typeof draft.organizerPhoneShareConsent !== 'boolean') return 'consent';
  return 'review';
}

export function nextStepAfter(currentStep, draft) {
  const order = ['sport', 'venue', 'location', 'date', 'time', 'spots', 'radius', 'consent'];
  const startIndex = Math.max(0, order.indexOf(currentStep) + 1);
  const candidate = { ...draft };
  for (let index = startIndex; index < order.length; index += 1) {
    const step = order[index];
    if (step === 'sport' && !candidate.sport) return step;
    if (step === 'venue' && !candidate.venueName?.trim()) return step;
    if (step === 'location' && !candidate.location) return step;
    if (step === 'date' && !candidate.date) return step;
    if (step === 'time' && !candidate.time) return step;
    if (step === 'spots' && !Number.isInteger(candidate.initialSpots)) return step;
    if (step === 'radius' && ![3, 5, 10].includes(candidate.maxNotificationDistanceKm)) return step;
    if (step === 'consent' && typeof candidate.organizerPhoneShareConsent !== 'boolean') return step;
  }
  return firstIncompleteStep(candidate);
}
