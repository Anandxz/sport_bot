export function getInvitationDisplayState(invitation) {
  if (invitation.status === 'ACCEPTED') return 'JOINED';
  if (invitation.status === 'DECLINED') return 'DECLINED';
  if (!invitation.canRespond) return 'UNAVAILABLE';
  return 'PENDING';
}

export function getSpotLabel(game) {
  if (game.status === 'FULL' || game.availableSpots === 0) return 'Full';
  return game.availableSpots === 1
    ? '1 spot left'
    : `${game.availableSpots} spots left`;
}

export function getUnavailableReason(invitation, fallbackReason = 'GAME_NOT_OPEN') {
  const gameStatus = invitation?.game?.status;
  if (gameStatus === 'FULL') return 'GAME_FULL';
  if (gameStatus === 'CANCELLED') return 'GAME_CANCELLED';
  if (gameStatus === 'COMPLETED') return 'GAME_COMPLETED';
  return fallbackReason;
}

export const unavailableContent = {
  GAME_FULL: {
    eyebrow: 'Game full',
    title: 'That spot was just taken',
    description: 'This game is now full. Your invitation was not accepted and no spots were changed by this request.',
    tone: 'warning',
  },
  GAME_CANCELLED: {
    eyebrow: 'Game cancelled',
    title: 'This game was cancelled',
    description: 'The organizer has cancelled this game, so the invitation is no longer active.',
    tone: 'error',
  },
  GAME_COMPLETED: {
    eyebrow: 'Game completed',
    title: 'This game has already ended',
    description: 'The invitation is no longer available because the game is complete.',
    tone: 'neutral',
  },
  GAME_NOT_OPEN: {
    eyebrow: 'Invitation unavailable',
    title: 'This game is not open for joining',
    description: 'Its availability changed before your response could be completed.',
    tone: 'neutral',
  },
  INVITATION_NOT_FOUND: {
    eyebrow: 'Invitation unavailable',
    title: 'We could not find this invitation',
    description: 'It may have been removed or the link may no longer be valid.',
    tone: 'neutral',
  },
  INVITATION_PLAYER_MISMATCH: {
    eyebrow: 'Invitation unavailable',
    title: 'This invitation is not available to this persona',
    description: 'Switch back to the invited demo persona or return to the inbox.',
    tone: 'neutral',
  },
};

export const unavailableErrorCodes = new Set([
  'GAME_FULL',
  'GAME_CANCELLED',
  'GAME_COMPLETED',
  'GAME_NOT_OPEN',
]);
