import { ApiError } from '../utils/ApiError.js';

const INVITATION_SELECT = `
  id,
  player_id,
  status,
  created_at,
  responded_at,
  game:games!invitations_game_foreign_key (
    id,
    venue_name,
    location_label,
    starts_at,
    initial_spots,
    available_spots,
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
  )
`;

const OUTCOME_ERRORS = {
  INVALID_RESPONSE: [422, 'INVALID_RESPONSE', 'Response must be ACCEPT or DECLINE.'],
  INVITATION_NOT_FOUND: [404, 'INVITATION_NOT_FOUND', 'Invitation was not found.'],
  INVITATION_PLAYER_MISMATCH: [403, 'INVITATION_PLAYER_MISMATCH', 'Invitation does not belong to this player.'],
  ALREADY_ACCEPTED: [409, 'ALREADY_ACCEPTED', 'Invitation was already accepted.'],
  ALREADY_DECLINED: [409, 'ALREADY_DECLINED', 'Invitation was already declined.'],
  PLAYER_ALREADY_JOINED: [409, 'PLAYER_ALREADY_JOINED', 'Player has already joined this game.'],
  GAME_FULL: [409, 'GAME_FULL', 'Game has no remaining spots.'],
  GAME_CANCELLED: [409, 'GAME_CANCELLED', 'Game has been cancelled.'],
  GAME_COMPLETED: [409, 'GAME_COMPLETED', 'Game has been completed.'],
  GAME_NOT_OPEN: [409, 'GAME_NOT_OPEN', 'Game is not open for joining.'],
};

function databaseError(message) {
  return new ApiError(500, 'DATABASE_ERROR', message);
}

function unwrapRelation(value) {
  return Array.isArray(value) ? value[0] : value;
}

export function createInvitationService(supabaseClient) {
  async function getOrganizerContact(gameId) {
    const { data, error } = await supabaseClient
      .from('games')
      .select(`
        organizer_phone_share_consent,
        organizer:users!games_organizer_foreign_key (phone)
      `)
      .eq('id', gameId)
      .maybeSingle();

    if (error || !data) {
      throw databaseError('Unable to load organizer contact permission.');
    }

    return {
      consent: data.organizer_phone_share_consent,
      phone: unwrapRelation(data.organizer)?.phone ?? null,
    };
  }

  return {
    async listForPlayer(playerId) {
      const { data: player, error: playerError } = await supabaseClient
        .from('users')
        .select('id')
        .eq('id', playerId)
        .maybeSingle();

      if (playerError) {
        throw databaseError('Unable to load player invitations.');
      }

      if (!player) {
        throw new ApiError(404, 'PLAYER_NOT_FOUND', 'Player was not found.');
      }

      const { data, error } = await supabaseClient
        .from('invitations')
        .select(INVITATION_SELECT)
        .eq('player_id', playerId)
        .order('created_at', { ascending: false });

      if (error) {
        throw databaseError('Unable to load player invitations.');
      }

      return data ?? [];
    },

    async getInvitation(invitationId, playerId) {
      const { data, error } = await supabaseClient
        .from('invitations')
        .select(INVITATION_SELECT)
        .eq('id', invitationId)
        .maybeSingle();

      if (error) {
        throw databaseError('Unable to load the invitation.');
      }

      if (!data) {
        throw new ApiError(404, 'INVITATION_NOT_FOUND', 'Invitation was not found.');
      }

      if (data.player_id !== playerId) {
        throw new ApiError(
          403,
          'INVITATION_PLAYER_MISMATCH',
          'Invitation does not belong to this player.',
        );
      }

      const game = unwrapRelation(data.game);
      const contact = data.status === 'ACCEPTED'
        ? await getOrganizerContact(game.id)
        : null;

      return { record: data, contact };
    },

    async respond(invitationId, input) {
      const { data, error } = await supabaseClient.rpc('respond_to_invitation', {
        p_invitation_id: invitationId,
        p_player_id: input.playerId,
        p_response: input.response,
      });

      if (error) {
        throw databaseError('Unable to respond to the invitation.');
      }

      const outcome = data?.[0];
      if (!outcome?.outcome_code) {
        throw databaseError('Unable to respond to the invitation.');
      }

      if (!['ACCEPTED', 'DECLINED'].includes(outcome.outcome_code)) {
        const mapped = OUTCOME_ERRORS[outcome.outcome_code];
        if (!mapped) {
          throw databaseError('Unable to respond to the invitation.');
        }
        throw new ApiError(...mapped);
      }

      const contact = outcome.outcome_code === 'ACCEPTED'
        ? await getOrganizerContact(outcome.game_id)
        : null;

      return { outcome, contact };
    },
  };
}
