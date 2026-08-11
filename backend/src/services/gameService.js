import { ApiError } from '../utils/ApiError.js';

const GAME_SELECT = `
  id,
  venue_name,
  location_label,
  starts_at,
  initial_spots,
  available_spots,
  max_notification_distance_km,
  status,
  sport:sports!games_sport_foreign_key (
    slug,
    name
  ),
  organizer:users!games_organizer_foreign_key (
    id,
    name,
    location_label
  )
`;

function databaseError(message) {
  return new ApiError(500, 'DATABASE_ERROR', message);
}

function throwCreateRpcError(error) {
  const code = error?.message;

  if (code === 'ORGANIZER_NOT_FOUND') {
    throw new ApiError(404, 'ORGANIZER_NOT_FOUND', 'Organizer was not found.');
  }

  if (code === 'SPORT_NOT_FOUND' || code === 'SPORT_INACTIVE') {
    throw new ApiError(422, 'SPORT_NOT_FOUND', 'Sport is unavailable.');
  }

  if (code === 'INVALID_INITIAL_SPOTS'
    || code === 'INVALID_NOTIFICATION_DISTANCE'
    || code === 'GAME_START_MUST_BE_FUTURE') {
    throw new ApiError(422, 'VALIDATION_ERROR', 'The game details are invalid.');
  }

  throw databaseError('Unable to create the game.');
}

export function createGameService(supabaseClient) {
  async function getGame(gameId) {
    const { data, error } = await supabaseClient
      .from('games')
      .select(GAME_SELECT)
      .eq('id', gameId)
      .maybeSingle();

    if (error) {
      throw databaseError('Unable to load the game.');
    }

    if (!data) {
      throw new ApiError(404, 'GAME_NOT_FOUND', 'Game was not found.');
    }

    return data;
  }

  return {
    async createGame(input) {
      const { data: sport, error: sportError } = await supabaseClient
        .from('sports')
        .select('id, slug, name')
        .eq('slug', input.sport)
        .eq('is_active', true)
        .maybeSingle();

      if (sportError) {
        throw databaseError('Unable to resolve the selected sport.');
      }

      if (!sport) {
        throw new ApiError(422, 'SPORT_NOT_FOUND', 'Sport is unavailable.');
      }

      const { data, error } = await supabaseClient.rpc('create_game_with_invitations', {
        p_organizer_id: input.organizerId,
        p_sport_id: sport.id,
        p_venue_name: input.venueName,
        p_location_label: input.locationLabel,
        p_latitude: input.latitude,
        p_longitude: input.longitude,
        p_starts_at: input.startsAt,
        p_initial_spots: input.initialSpots,
        p_max_notification_distance_km: input.maxNotificationDistanceKm,
        p_organizer_phone_share_consent: input.organizerPhoneShareConsent,
      });

      if (error) {
        throwCreateRpcError(error);
      }

      const result = data?.[0];
      if (!result?.game_id || !Number.isInteger(result.invitation_count)) {
        throw databaseError('Unable to create the game.');
      }

      let invitedPlayerIds = [];
      let invitationTargetsResolved = result.invitation_count === 0;
      if (result.invitation_count > 0) {
        const { data: invitationTargets, error: invitationTargetError } = await supabaseClient
          .from('invitations')
          .select('player_id')
          .eq('game_id', result.game_id);

        if (!invitationTargetError && Array.isArray(invitationTargets)) {
          invitedPlayerIds = invitationTargets
            .map((invitation) => invitation.player_id)
            .filter(Boolean);
          invitationTargetsResolved = true;
        }
      }

      return {
        game: {
          id: result.game_id,
          venue_name: input.venueName,
          location_label: input.locationLabel,
          starts_at: input.startsAt,
          initial_spots: input.initialSpots,
          available_spots: input.initialSpots,
          max_notification_distance_km: input.maxNotificationDistanceKm,
          status: 'OPEN',
          sport,
        },
        invitationCount: result.invitation_count,
        invitedPlayerIds,
        invitationTargetsResolved,
      };
    },

    getGame,

    async updateStatus(gameId, input) {
      const { data: current, error: readError } = await supabaseClient
        .from('games')
        .select('id, organizer_id, status, starts_at')
        .eq('id', gameId)
        .maybeSingle();

      if (readError) {
        throw databaseError('Unable to update the game status.');
      }

      if (!current) {
        throw new ApiError(404, 'GAME_NOT_FOUND', 'Game was not found.');
      }

      if (current.organizer_id !== input.organizerId) {
        throw new ApiError(
          403,
          'ORGANIZER_MISMATCH',
          'Only the game organizer may update its status.',
        );
      }

      if (!['OPEN', 'FULL'].includes(current.status)) {
        throw new ApiError(
          409,
          'INVALID_GAME_STATUS_TRANSITION',
          `A ${current.status.toLowerCase()} game cannot change status.`,
        );
      }

      const now = new Date().toISOString();
      if (input.status === 'COMPLETED' && Date.parse(current.starts_at) > Date.now()) {
        throw new ApiError(
          409,
          'GAME_NOT_ELAPSED',
          'A game cannot be completed before its start time.',
        );
      }

      let updateQuery = supabaseClient
        .from('games')
        .update({ status: input.status })
        .eq('id', gameId)
        .eq('organizer_id', input.organizerId)
        .eq('status', current.status);

      if (input.status === 'COMPLETED') {
        updateQuery = updateQuery.lte('starts_at', now);
      }

      const { data, error } = await updateQuery.select(GAME_SELECT).maybeSingle();

      if (error) {
        throw databaseError('Unable to update the game status.');
      }

      if (!data) {
        throw new ApiError(
          409,
          'GAME_STATUS_CONFLICT',
          'The game status changed before this update completed.',
        );
      }

      return data;
    },
  };
}
