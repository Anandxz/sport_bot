export function maskPhone(phone) {
  const normalized = String(phone ?? '').trim();
  const internationalMatch = normalized.match(/^(\+\d{1,3})\s*.*?(\d{5})$/);

  if (internationalMatch) {
    return `${internationalMatch[1]} ••••• ${internationalMatch[2]}`;
  }

  const digits = normalized.replace(/\D/g, '');
  return digits.length >= 4 ? `•••• ${digits.slice(-4)}` : '••••';
}

export function mapSport(sport) {
  return {
    id: sport.id,
    slug: sport.slug,
    name: sport.name,
  };
}

export function mapDemoUser(user) {
  return {
    id: user.id,
    name: user.name,
    locationLabel: user.location_label,
    notificationEnabled: user.notification_enabled,
  };
}

export function mapUserPreferences(user) {
  const sports = (user.user_sports ?? [])
    .map((preference) => preference.sports)
    .filter(Boolean)
    .map(({ slug, name }) => ({ slug, name }))
    .sort((left, right) => left.name.localeCompare(right.name));

  return {
    id: user.id,
    name: user.name,
    phone: maskPhone(user.phone),
    locationLabel: user.location_label,
    latitude: user.latitude,
    longitude: user.longitude,
    notificationRadiusKm: user.notification_radius_km,
    notificationEnabled: user.notification_enabled,
    contactSharingConsent: user.contact_sharing_consent,
    sports,
  };
}

export function mapUnsubscribeResult(user) {
  return {
    userId: user.id,
    notificationEnabled: user.notification_enabled,
  };
}

function singleRelation(value) {
  return Array.isArray(value) ? value[0] : value;
}

function mapSafeOrganizer(organizer) {
  const resolved = singleRelation(organizer);
  if (!resolved) {
    return undefined;
  }

  return {
    id: resolved.id,
    name: resolved.name,
    locationLabel: resolved.location_label,
  };
}

export function mapGameSummary(game) {
  const sport = singleRelation(game.sport);
  const organizer = mapSafeOrganizer(game.organizer);
  const result = {
    id: game.id,
    sport: sport ? { slug: sport.slug, name: sport.name } : null,
    venueName: game.venue_name,
    locationLabel: game.location_label,
    startsAt: game.starts_at,
    initialSpots: game.initial_spots,
    availableSpots: game.available_spots,
    status: game.status,
  };

  if (game.max_notification_distance_km !== undefined) {
    result.maxNotificationDistanceKm = Number(game.max_notification_distance_km);
  }

  if (organizer) {
    result.organizer = organizer;
  }

  return result;
}

export function mapOrganizerContactForParticipant(contact) {
  const canViewOrganizerPhone = Boolean(contact?.consent && contact?.phone);
  return {
    canViewOrganizerPhone,
    organizerPhone: canViewOrganizerPhone ? String(contact.phone).trim() : null,
  };
}

export function mapInvitation(invitation, contact) {
  const game = singleRelation(invitation.game);
  const canRespond = invitation.status === 'PENDING'
    && game?.status === 'OPEN'
    && game.available_spots > 0;
  const result = {
    id: invitation.id,
    status: invitation.status,
    createdAt: invitation.created_at,
    respondedAt: invitation.responded_at,
    canRespond,
    game: mapGameSummary(game),
  };

  if (contact !== undefined) {
    result.contact = mapOrganizerContactForParticipant(contact);
  }

  return result;
}

export function mapInvitationResponse(outcome, contact) {
  return {
    outcome: outcome.outcome_code,
    invitationId: outcome.invitation_id,
    gameId: outcome.game_id,
    invitationStatus: outcome.invitation_status,
    gameStatus: outcome.game_status,
    remainingSpots: outcome.remaining_spots,
    contact: mapOrganizerContactForParticipant(contact),
  };
}

export function mapParticipantForOrganizer(participant) {
  const player = singleRelation(participant.player);
  const canViewPhone = Boolean(
    participant.contact_share_consent_snapshot
      && player?.contact_sharing_consent
      && player?.phone,
  );

  return {
    id: player.id,
    name: player.name,
    joinedAt: participant.joined_at,
    phone: canViewPhone ? maskPhone(player.phone) : null,
    canViewPhone,
  };
}

export function mapOrganizerDashboard(dashboard) {
  return {
    organizer: mapSafeOrganizer(dashboard.organizer),
    games: dashboard.games.map((game) => {
      const invitations = game.invitations ?? [];
      const participants = game.participants ?? [];
      const invitationCounts = { pending: 0, accepted: 0, declined: 0 };

      for (const invitation of invitations) {
        const key = invitation.status?.toLowerCase();
        if (key in invitationCounts) {
          invitationCounts[key] += 1;
        }
      }

      const summary = mapGameSummary(game);
      return {
        ...summary,
        joinedCount: participants.length,
        participants: participants.map(mapParticipantForOrganizer),
        invitationCounts,
      };
    }),
  };
}
