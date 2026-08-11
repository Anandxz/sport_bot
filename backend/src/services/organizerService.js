import { ApiError } from '../utils/ApiError.js';

const DASHBOARD_GAMES_SELECT = `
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
  invitations:invitations!invitations_game_foreign_key (
    status
  ),
  participants:participants!participants_game_foreign_key (
    joined_at,
    contact_share_consent_snapshot,
    player:users!participants_player_foreign_key (
      id,
      name,
      phone,
      contact_sharing_consent
    )
  )
`;

function databaseError(message) {
  return new ApiError(500, 'DATABASE_ERROR', message);
}

export function createOrganizerService(supabaseClient) {
  return {
    async getDashboard(organizerId) {
      const { data: organizer, error: organizerError } = await supabaseClient
        .from('users')
        .select('id, name, location_label')
        .eq('id', organizerId)
        .maybeSingle();

      if (organizerError) {
        throw databaseError('Unable to load the organizer dashboard.');
      }

      if (!organizer) {
        throw new ApiError(404, 'ORGANIZER_NOT_FOUND', 'Organizer was not found.');
      }

      const { data: games, error } = await supabaseClient
        .from('games')
        .select(DASHBOARD_GAMES_SELECT)
        .eq('organizer_id', organizerId)
        .order('created_at', { ascending: false });

      if (error) {
        throw databaseError('Unable to load the organizer dashboard.');
      }

      return { organizer, games: games ?? [] };
    },
  };
}
