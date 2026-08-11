import 'dotenv/config';
import { createClient } from '@supabase/supabase-js';

const AMAN_ID = '10000000-0000-4000-8000-000000000002';
const ROHIT_ID = '10000000-0000-4000-8000-000000000003';

function requiredEnvironment(name) {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`${name} is required for the live concurrency verification.`);
  }
  return value;
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function run() {
  let gameId = null;
  const supabase = createClient(
    requiredEnvironment('SUPABASE_URL'),
    requiredEnvironment('SUPABASE_SERVICE_ROLE_KEY'),
    {
      auth: {
        autoRefreshToken: false,
        detectSessionInUrl: false,
        persistSession: false,
      },
    },
  );

  try {
    const { data: sport, error: sportError } = await supabase
      .from('sports')
      .select('id')
      .eq('slug', 'football')
      .eq('is_active', true)
      .single();
    if (sportError) throw new Error(`Could not load football: ${sportError.message}`);

    const fixtureName = `Concurrency verification ${new Date().toISOString()}`;
    const { data: created, error: createError } = await supabase.rpc(
      'create_game_with_invitations',
      {
        p_organizer_id: '10000000-0000-4000-8000-000000000001',
        p_sport_id: sport.id,
        p_venue_name: fixtureName,
        p_location_label: 'Koramangala, Bengaluru',
        p_latitude: 12.9352,
        p_longitude: 77.6245,
        p_starts_at: new Date(Date.now() + 86_400_000).toISOString(),
        p_initial_spots: 1,
        p_max_notification_distance_km: 5,
        p_organizer_phone_share_consent: false,
      },
    );
    if (createError) throw new Error(`Could not create fixture: ${createError.message}`);

    gameId = created?.[0]?.game_id;
    assert(gameId, 'The game creation RPC did not return a game ID.');

    const { data: invitations, error: invitationError } = await supabase
      .from('invitations')
      .select('id, player_id')
      .eq('game_id', gameId)
      .in('player_id', [AMAN_ID, ROHIT_ID]);
    if (invitationError) {
      throw new Error(`Could not load fixture invitations: ${invitationError.message}`);
    }
    assert(
      invitations?.length === 2,
      'Expected pending invitations for Aman and Rohit. Run supabase/reset_demo.sql and retry.',
    );

    const invitationByPlayer = new Map(
      invitations.map((invitation) => [invitation.player_id, invitation.id]),
    );
    const accept = (playerId) => supabase.rpc('respond_to_invitation', {
      p_invitation_id: invitationByPlayer.get(playerId),
      p_player_id: playerId,
      p_response: 'ACCEPT',
    });

    // These HTTP requests are deliberately started together. PostgreSQL, not
    // the client, must serialize the competing writes through its row lock.
    const responses = await Promise.all([accept(AMAN_ID), accept(ROHIT_ID)]);
    for (const response of responses) {
      if (response.error) {
        throw new Error(`Invitation RPC failed: ${response.error.message}`);
      }
    }

    const outcomes = responses
      .map((response) => response.data?.[0]?.outcome_code)
      .sort();
    assert(
      JSON.stringify(outcomes) === JSON.stringify(['ACCEPTED', 'GAME_FULL']),
      `Expected ACCEPTED + GAME_FULL, received ${JSON.stringify(outcomes)}.`,
    );

    const [gameResult, participantResult, acceptedResult] = await Promise.all([
      supabase.from('games').select('available_spots, status').eq('id', gameId).single(),
      supabase.from('participants').select('id', { count: 'exact', head: true }).eq('game_id', gameId),
      supabase.from('invitations').select('id', { count: 'exact', head: true }).eq('game_id', gameId).eq('status', 'ACCEPTED'),
    ]);
    if (gameResult.error || participantResult.error || acceptedResult.error) {
      throw new Error('Could not inspect the final concurrency fixture state.');
    }

    const finalState = {
      outcomes,
      participants: participantResult.count,
      availableSpots: gameResult.data.available_spots,
      gameStatus: gameResult.data.status,
      acceptedInvitations: acceptedResult.count,
    };
    assert(finalState.participants === 1, 'Expected exactly one participant.');
    assert(finalState.availableSpots === 0, 'Expected zero available spots.');
    assert(finalState.gameStatus === 'FULL', 'Expected game status FULL.');
    assert(finalState.acceptedInvitations === 1, 'Expected exactly one accepted invitation.');

    console.log(JSON.stringify({ result: 'concurrency verification passed', ...finalState }, null, 2));
  } finally {
    if (gameId) {
      const { error } = await supabase.from('games').delete().eq('id', gameId);
      if (error) console.error('Fixture cleanup failed; delete game ID:', gameId);
    }
  }
}

run().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
