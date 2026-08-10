import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { getDemoUsers } from '../api/users.js';

const STORAGE_KEY = 'playnear.demoPersonaId';
const DemoPersonaContext = createContext(null);

function readStoredPersonaId() {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export function DemoPersonaProvider({ children }) {
  const [personas, setPersonas] = useState([]);
  const [selectedPersonaId, setSelectedPersonaIdState] = useState(readStoredPersonaId);
  const [status, setStatus] = useState('loading');

  const loadPersonas = useCallback(async (preferredPersonaId = null) => {
    setStatus('loading');
    try {
      const users = await getDemoUsers();
      setPersonas(users);
      setSelectedPersonaIdState((currentId) => {
        if (preferredPersonaId && users.some((user) => user.id === preferredPersonaId)) {
          return preferredPersonaId;
        }
        if (users.some((user) => user.id === currentId)) {
          return currentId;
        }
        return users[0]?.id ?? null;
      });
      setStatus(users.length > 0 ? 'ready' : 'empty');
    } catch {
      setPersonas([]);
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    loadPersonas();
  }, [loadPersonas]);

  useEffect(() => {
    if (!selectedPersonaId) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, selectedPersonaId);
    } catch {
      // Selection still works for this session when storage is unavailable.
    }
  }, [selectedPersonaId]);

  const setSelectedPersonaId = useCallback((userId) => {
    if (!personas.some((persona) => persona.id === userId)) {
      return;
    }

    setSelectedPersonaIdState(userId);
  }, [personas]);

  const selectedPersona = useMemo(
    () => personas.find((persona) => persona.id === selectedPersonaId) ?? null,
    [personas, selectedPersonaId],
  );

  const retry = useCallback(() => loadPersonas(), [loadPersonas]);
  const refreshPersonas = useCallback(
    (preferredPersonaId = null) => loadPersonas(preferredPersonaId),
    [loadPersonas],
  );

  const value = useMemo(() => ({
    personas,
    selectedPersona,
    selectedPersonaId,
    setSelectedPersonaId,
    status,
    retry,
    refreshPersonas,
  }), [
    personas,
    selectedPersona,
    selectedPersonaId,
    setSelectedPersonaId,
    status,
    retry,
    refreshPersonas,
  ]);

  return (
    <DemoPersonaContext.Provider value={value}>
      {children}
    </DemoPersonaContext.Provider>
  );
}

export function useDemoPersona() {
  const context = useContext(DemoPersonaContext);
  if (!context) {
    throw new Error('useDemoPersona must be used inside DemoPersonaProvider.');
  }
  return context;
}
