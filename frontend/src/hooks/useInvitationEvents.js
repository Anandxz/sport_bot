import { useEffect, useRef } from 'react';
import { getInvitationEventsUrl } from '../api/invitations.js';

export function useInvitationEvents(
  playerId,
  onInvalidation,
  { fallbackMs = 10_000 } = {},
) {
  const invalidationRef = useRef(onInvalidation);
  invalidationRef.current = onInvalidation;

  useEffect(() => {
    if (!playerId) return undefined;

    let source = null;
    let fallbackTimer = null;
    let connected = false;
    let closed = false;
    let refreshInFlight = false;
    let refreshQueued = false;

    async function refresh() {
      if (closed) return;
      if (refreshInFlight) {
        refreshQueued = true;
        return;
      }
      refreshInFlight = true;
      try {
        await invalidationRef.current?.();
      } finally {
        refreshInFlight = false;
        if (refreshQueued) {
          refreshQueued = false;
          refresh();
        }
      }
    }

    function stopFallback() {
      if (!fallbackTimer) return;
      window.clearInterval(fallbackTimer);
      fallbackTimer = null;
    }

    function startFallback() {
      if (fallbackTimer || closed) return;
      fallbackTimer = window.setInterval(() => {
        if (document.visibilityState === 'visible') refresh();
      }, fallbackMs);
    }

    function handleVisibility() {
      if (document.visibilityState === 'visible' && !connected) refresh();
    }

    if (typeof window.EventSource === 'function') {
      try {
        source = new window.EventSource(getInvitationEventsUrl(playerId));
        source.onopen = () => {
          connected = true;
          stopFallback();
        };
        source.onerror = () => {
          connected = false;
          startFallback();
        };
        source.addEventListener('invitations-changed', refresh);
      } catch {
        startFallback();
      }
    } else {
      startFallback();
    }

    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      closed = true;
      stopFallback();
      document.removeEventListener('visibilitychange', handleVisibility);
      source?.removeEventListener('invitations-changed', refresh);
      source?.close();
    };
  }, [fallbackMs, playerId]);
}
