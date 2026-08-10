import { useCallback, useEffect, useRef, useState } from 'react';
import { getOrganizerDashboard } from '../api/games.js';

export function useOrganizerDashboard(organizerId) {
  const requestRef = useRef(null);
  const [state, setState] = useState({
    organizerId: null,
    data: null,
    status: 'idle',
    error: null,
  });

  const load = useCallback(async ({ quiet = false } = {}) => {
    requestRef.current?.abort();

    if (!organizerId) {
      setState({ organizerId: null, data: null, status: 'idle', error: null });
      return null;
    }

    const controller = new AbortController();
    requestRef.current = controller;
    setState((current) => ({
      organizerId,
      data: quiet && current.organizerId === organizerId ? current.data : null,
      status: quiet && current.organizerId === organizerId && current.data ? 'refreshing' : 'loading',
      error: null,
    }));

    try {
      const data = await getOrganizerDashboard(organizerId, { signal: controller.signal });
      if (!controller.signal.aborted) {
        setState({ organizerId, data, status: 'ready', error: null });
      }
      return data;
    } catch (error) {
      if (error.name === 'AbortError') return null;
      setState((current) => ({
        organizerId,
        data: quiet && current.organizerId === organizerId ? current.data : null,
        status: 'error',
        error,
      }));
      return null;
    }
  }, [organizerId]);

  useEffect(() => {
    load();
    return () => requestRef.current?.abort();
  }, [load]);

  const current = state.organizerId === organizerId
    ? state
    : { organizerId, data: null, status: organizerId ? 'loading' : 'idle', error: null };

  return {
    ...current,
    reload: useCallback((options) => load(options), [load]),
  };
}
