export function createInvitationEventHub() {
  const subscribers = new Map();
  let nextEventId = 1;

  function subscribe(playerId, listener) {
    const playerSubscribers = subscribers.get(playerId) ?? new Set();
    playerSubscribers.add(listener);
    subscribers.set(playerId, playerSubscribers);

    let active = true;
    return () => {
      if (!active) return;
      active = false;
      const current = subscribers.get(playerId);
      if (!current) return;
      current.delete(listener);
      if (current.size === 0) subscribers.delete(playerId);
    };
  }

  function event() {
    const result = {
      id: nextEventId,
      type: 'invitations-changed',
      reason: 'GAME_CREATED',
    };
    nextEventId += 1;
    return result;
  }

  function notify(listeners, message) {
    for (const listener of [...listeners]) {
      try {
        listener(message);
      } catch {
        // A broken connection must not stop delivery to other subscribers.
      }
    }
  }

  function publish(playerIds) {
    const message = event();
    let deliveryCount = 0;
    for (const playerId of new Set(playerIds)) {
      const listeners = subscribers.get(playerId);
      if (!listeners) continue;
      deliveryCount += listeners.size;
      notify(listeners, message);
    }
    return deliveryCount;
  }

  function broadcast() {
    const message = event();
    let deliveryCount = 0;
    for (const listeners of subscribers.values()) {
      deliveryCount += listeners.size;
      notify(listeners, message);
    }
    return deliveryCount;
  }

  return {
    subscribe,
    publish,
    broadcast,
    subscriberCount(playerId) {
      if (playerId) return subscribers.get(playerId)?.size ?? 0;
      let count = 0;
      for (const listeners of subscribers.values()) count += listeners.size;
      return count;
    },
  };
}
