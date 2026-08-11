import { useCallback, useEffect, useState } from 'react';
import { getInvitation, getPlayerInvitations } from '../api/invitations.js';

function useRemoteResource(load, dependencies) {
  const [data, setData] = useState(null);
  const [status, setStatus] = useState('idle');
  const [error, setError] = useState(null);

  const reload = useCallback(async (signal, { quiet = false } = {}) => {
    if (!quiet) {
      setStatus('loading');
      setError(null);
    }
    try {
      const result = await load(signal);
      setData(result);
      setStatus('ready');
      setError(null);
      return result;
    } catch (caughtError) {
      if (caughtError.name === 'AbortError') return null;
      if (!quiet) {
        setData(null);
        setError(caughtError);
        setStatus('error');
      }
      return null;
    }
  // The caller supplies the exact request identity dependencies.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, dependencies);

  useEffect(() => {
    setData(null);
    if (dependencies.some((value) => !value)) {
      setStatus('idle');
      return undefined;
    }

    const controller = new AbortController();
    reload(controller.signal);
    return () => controller.abort();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reload]);

  return {
    data,
    status,
    error,
    reload: () => reload(),
    refreshQuietly: () => reload(undefined, { quiet: true }),
  };
}

export function usePlayerInvitations(playerId) {
  const resource = useRemoteResource(
    (signal) => getPlayerInvitations(playerId, { signal }),
    [playerId],
  );
  return { ...resource, invitations: resource.data ?? [] };
}

export function useInvitation(invitationId, playerId) {
  const resource = useRemoteResource(
    (signal) => getInvitation(invitationId, playerId, { signal }),
    [invitationId, playerId],
  );
  return { ...resource, invitation: resource.data };
}
