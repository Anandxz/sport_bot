import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import request from 'supertest';
import { createGameService } from '../src/services/gameService.js';
import { createInvitationService } from '../src/services/invitationService.js';
import { ApiError } from '../src/utils/ApiError.js';

process.env.NODE_ENV = 'test';
process.env.FRONTEND_ORIGIN = 'http://localhost:5173';
process.env.SUPABASE_URL = 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-only-placeholder-key';

const { createApp } = await import('../src/app.js');

const KAVYA_ID = '10000000-0000-4000-8000-000000000001';
const AMAN_ID = '10000000-0000-4000-8000-000000000002';
const ROHIT_ID = '10000000-0000-4000-8000-000000000003';
const GAME_ID = '20000000-0000-4000-8000-000000000001';
const INVITATION_ID = '30000000-0000-4000-8000-000000000001';

const game = {
  id: GAME_ID,
  venue_name: 'Pulse Arena',
  location_label: 'Koramangala',
  starts_at: '2030-08-12T18:30:00.000Z',
  initial_spots: 2,
  available_spots: 2,
  max_notification_distance_km: '5.00',
  status: 'OPEN',
  sport: { slug: 'football', name: 'Football' },
  organizer: {
    id: KAVYA_ID,
    name: 'Kavya',
    location_label: 'Koramangala, Bengaluru',
    phone: '+91 00000 10000',
  },
};

const invitation = {
  id: INVITATION_ID,
  player_id: AMAN_ID,
  status: 'PENDING',
  created_at: '2026-08-09T10:00:00.000Z',
  responded_at: null,
  game,
};

function validGame(overrides = {}) {
  return {
    organizerId: KAVYA_ID,
    sport: 'football',
    venueName: 'Pulse Arena',
    locationLabel: 'Koramangala',
    latitude: 12.9352,
    longitude: 77.6245,
    startsAt: '2030-08-12T18:30:00.000Z',
    initialSpots: 2,
    maxNotificationDistanceKm: 5,
    organizerPhoneShareConsent: true,
    ...overrides,
  };
}

function baseServices() {
  return {
    healthService: { async checkConnection() {} },
    sportService: { async listActiveSports() { return []; } },
    userService: {
      async listDemoUsers() { return []; },
      async createSubscription() {},
      async getUserPreferences() {},
      async updateUserPreferences() {},
      async unsubscribe() {},
    },
    gameService: {
      async createGame(input) {
        if (input.sport === 'underwater-chess') {
          throw new ApiError(422, 'SPORT_NOT_FOUND', 'Sport is unavailable.');
        }
        return {
          game,
          invitationCount: 2,
          invitedPlayerIds: [AMAN_ID, ROHIT_ID],
          invitationTargetsResolved: true,
        };
      },
      async getGame() { return game; },
      async updateStatus(_gameId, input) {
        if (input.organizerId !== KAVYA_ID) {
          throw new ApiError(403, 'ORGANIZER_MISMATCH', 'Only the game organizer may update its status.');
        }
        return { ...game, status: input.status };
      },
    },
    invitationService: {
      async listForPlayer(playerId) {
        return playerId === AMAN_ID ? [invitation] : [];
      },
      async getInvitation(_invitationId, playerId) {
        if (playerId !== AMAN_ID) {
          throw new ApiError(403, 'INVITATION_PLAYER_MISMATCH', 'Invitation does not belong to this player.');
        }
        return { record: invitation, contact: null };
      },
      async respond(_invitationId, input) {
        if (input.playerId !== AMAN_ID) {
          throw new ApiError(403, 'INVITATION_PLAYER_MISMATCH', 'Invitation does not belong to this player.');
        }
        return {
          outcome: {
            outcome_code: input.response === 'ACCEPT' ? 'ACCEPTED' : 'DECLINED',
            invitation_id: INVITATION_ID,
            game_id: GAME_ID,
            invitation_status: input.response === 'ACCEPT' ? 'ACCEPTED' : 'DECLINED',
            game_status: 'OPEN',
            remaining_spots: input.response === 'ACCEPT' ? 1 : 2,
          },
          contact: input.response === 'ACCEPT'
            ? { consent: true, phone: '+91 00000 10000' }
            : null,
        };
      },
    },
    organizerService: {
      async getDashboard() {
        return {
          organizer: game.organizer,
          games: [{
            ...game,
            available_spots: 0,
            status: 'FULL',
            invitations: [
              { status: 'ACCEPTED' },
              { status: 'ACCEPTED' },
              { status: 'DECLINED' },
            ],
            participants: [
              {
                joined_at: '2026-08-09T11:00:00.000Z',
                contact_share_consent_snapshot: true,
                player: {
                  id: AMAN_ID,
                  name: 'Aman',
                  phone: '+91 00000 10001',
                  contact_sharing_consent: true,
                },
              },
              {
                joined_at: '2026-08-09T11:01:00.000Z',
                contact_share_consent_snapshot: true,
                player: {
                  id: ROHIT_ID,
                  name: 'Rohit',
                  phone: '+91 00000 10002',
                  contact_sharing_consent: false,
                },
              },
            ],
          }],
        };
      },
    },
  };
}

function buildApp(overrides = {}, invitationEventHub) {
  return createApp({
    services: { ...baseServices(), ...overrides },
    ...(invitationEventHub ? { invitationEventHub } : {}),
  });
}

function resultBuilder(result) {
  const builder = {
    select() { return builder; },
    eq() { return builder; },
    lte() { return builder; },
    order() { return Promise.resolve(result); },
    maybeSingle() { return Promise.resolve(result); },
    then(resolve, reject) { return Promise.resolve(result).then(resolve, reject); },
  };
  return builder;
}

describe('PlayNear Part F2 API', () => {
  test('creates a valid football game with the database invitation count', async () => {
    const response = await request(buildApp())
      .post('/api/games')
      .send(validGame())
      .expect(201);

    assert.equal(response.body.data.game.status, 'OPEN');
    assert.equal(response.body.data.game.initialSpots, 2);
    assert.equal(response.body.data.matching.invitationCount, 2);
    assert.equal(JSON.stringify(response.body).includes('+91 00000 10000'), false);
  });

  test('game creation uses the existing matching RPC and exact argument contract', async () => {
    let rpcCall;
    const gameService = createGameService({
      from(table) {
        if (table === 'sports') {
          return resultBuilder({
            data: { id: 1, slug: 'football', name: 'Football' },
            error: null,
          });
        }
        assert.equal(table, 'invitations');
        return resultBuilder({
          data: [{ player_id: AMAN_ID }, { player_id: ROHIT_ID }],
          error: null,
        });
      },
      async rpc(name, parameters) {
        rpcCall = { name, parameters };
        return { data: [{ game_id: GAME_ID, invitation_count: 2 }], error: null };
      },
    });

    await request(buildApp({ gameService }))
      .post('/api/games')
      .send(validGame())
      .expect(201);

    assert.equal(rpcCall.name, 'create_game_with_invitations');
    assert.equal(rpcCall.parameters.p_sport_id, 1);
    assert.equal(rpcCall.parameters.p_initial_spots, 2);
    assert.equal(rpcCall.parameters.p_max_notification_distance_km, 5);
  });

  test('successful game creation publishes only to resolved invitation recipients', async () => {
    const calls = [];
    const eventHub = {
      publish(playerIds) { calls.push(['publish', playerIds]); },
      broadcast() { calls.push(['broadcast']); },
      subscribe() { return () => {}; },
    };

    const response = await request(buildApp({}, eventHub))
      .post('/api/games')
      .send(validGame())
      .expect(201);

    assert.deepEqual(calls, [['publish', [AMAN_ID, ROHIT_ID]]]);
    assert.deepEqual(Object.keys(response.body.data).sort(), ['game', 'matching']);
    assert.equal(JSON.stringify(response.body).includes(AMAN_ID), false);
  });

  test('zero-match and failed game creation do not publish invitation events', async () => {
    const calls = [];
    const eventHub = {
      publish(playerIds) { calls.push(['publish', playerIds]); },
      broadcast() { calls.push(['broadcast']); },
      subscribe() { return () => {}; },
    };
    const zeroMatchService = {
      ...baseServices().gameService,
      async createGame() {
        return {
          game,
          invitationCount: 0,
          invitedPlayerIds: [],
          invitationTargetsResolved: true,
        };
      },
    };

    await request(buildApp({ gameService: zeroMatchService }, eventHub))
      .post('/api/games')
      .send(validGame())
      .expect(201);
    await request(buildApp({}, eventHub))
      .post('/api/games')
      .send(validGame({ sport: 'underwater-chess' }))
      .expect(422);

    assert.deepEqual(calls, []);
  });

  test('post-commit recipient lookup failure preserves creation and broadcasts invalidation', async () => {
    const calls = [];
    const eventHub = {
      publish(playerIds) { calls.push(['publish', playerIds]); },
      broadcast() { calls.push(['broadcast']); },
      subscribe() { return () => {}; },
    };
    const gameService = createGameService({
      from(table) {
        if (table === 'sports') {
          return resultBuilder({
            data: { id: 1, slug: 'football', name: 'Football' },
            error: null,
          });
        }
        return resultBuilder({ data: null, error: { message: 'lookup failed' } });
      },
      async rpc() {
        return { data: [{ game_id: GAME_ID, invitation_count: 2 }], error: null };
      },
    });

    const response = await request(buildApp({ gameService }, eventHub))
      .post('/api/games')
      .send(validGame())
      .expect(201);

    assert.equal(response.body.data.matching.invitationCount, 2);
    assert.deepEqual(calls, [['broadcast']]);
  });

  test('unknown sport returns the stable domain error', async () => {
    const response = await request(buildApp())
      .post('/api/games')
      .send(validGame({ sport: 'underwater-chess' }))
      .expect(422);

    assert.equal(response.body.error.code, 'SPORT_NOT_FOUND');
  });

  for (const [name, override, field] of [
    ['past date', { startsAt: '2020-01-01T10:00:00.000Z' }, 'startsAt'],
    ['invalid coordinates', { latitude: 91 }, 'latitude'],
    ['zero spots', { initialSpots: 0 }, 'initialSpots'],
  ]) {
    test(`rejects ${name} before game creation`, async () => {
      const response = await request(buildApp())
        .post('/api/games')
        .send(validGame(override))
        .expect(422);

      assert.equal(response.body.error.code, 'VALIDATION_ERROR');
      assert.equal(response.body.error.details.fields[0].field, field);
    });
  }

  test('game read returns safe organizer information without a phone', async () => {
    const response = await request(buildApp()).get(`/api/games/${GAME_ID}`).expect(200);
    const serialized = JSON.stringify(response.body);

    assert.equal(response.body.data.organizer.name, 'Kavya');
    assert.equal('phone' in response.body.data.organizer, false);
    assert.equal(serialized.includes('+91 00000 10000'), false);
  });

  test('status update enforces the demo organizer selector', async () => {
    const response = await request(buildApp())
      .patch(`/api/games/${GAME_ID}/status`)
      .send({ organizerId: AMAN_ID, status: 'CANCELLED' })
      .expect(403);

    assert.equal(response.body.error.code, 'ORGANIZER_MISMATCH');
  });

  test('player inbox loads actionable invitations without organizer phone', async () => {
    const response = await request(buildApp())
      .get(`/api/players/${AMAN_ID}/invitations`)
      .expect(200);

    assert.equal(response.body.data[0].canRespond, true);
    assert.equal(response.body.data[0].game.sport.slug, 'football');
    assert.equal(JSON.stringify(response.body).includes('+91 00000 10000'), false);
  });

  test('wrong player cannot access or respond to an invitation', async () => {
    await request(buildApp())
      .get(`/api/invitations/${INVITATION_ID}?playerId=${ROHIT_ID}`)
      .expect(403);

    const response = await request(buildApp())
      .post(`/api/invitations/${INVITATION_ID}/respond`)
      .send({ playerId: ROHIT_ID, response: 'ACCEPT' })
      .expect(403);

    assert.equal(response.body.error.code, 'INVITATION_PLAYER_MISMATCH');
  });

  test('decline and accept return useful outcomes; contact appears only for accept', async () => {
    const declined = await request(buildApp())
      .post(`/api/invitations/${INVITATION_ID}/respond`)
      .send({ playerId: AMAN_ID, response: 'DECLINE' })
      .expect(200);
    assert.equal(declined.body.data.outcome, 'DECLINED');
    assert.equal(declined.body.data.contact.organizerPhone, null);

    const accepted = await request(buildApp())
      .post(`/api/invitations/${INVITATION_ID}/respond`)
      .send({ playerId: AMAN_ID, response: 'ACCEPT' })
      .expect(200);
    assert.equal(accepted.body.data.remainingSpots, 1);
    assert.equal(accepted.body.data.contact.organizerPhone, '+91 00000 10000');
    assert.equal(accepted.body.data.contact.canViewOrganizerPhone, true);
  });

  for (const outcomeCode of [
    'ALREADY_ACCEPTED',
    'GAME_CANCELLED',
    'GAME_COMPLETED',
    'GAME_FULL',
  ]) {
    test(`maps ${outcomeCode} from the join RPC to HTTP 409`, async () => {
      let rpcParameters;
      const invitationService = createInvitationService({
        async rpc(name, parameters) {
          assert.equal(name, 'respond_to_invitation');
          rpcParameters = parameters;
          return {
            data: [{
              outcome_code: outcomeCode,
              invitation_id: INVITATION_ID,
              game_id: GAME_ID,
              invitation_status: 'PENDING',
              game_status: outcomeCode === 'GAME_CANCELLED'
                ? 'CANCELLED'
                : outcomeCode === 'GAME_COMPLETED'
                  ? 'COMPLETED'
                  : 'FULL',
              remaining_spots: 0,
            }],
            error: null,
          };
        },
      });

      const response = await request(buildApp({ invitationService }))
        .post(`/api/invitations/${INVITATION_ID}/respond`)
        .send({ playerId: AMAN_ID, response: 'ACCEPT' })
        .expect(409);

      assert.equal(response.body.error.code, outcomeCode);
      assert.equal(rpcParameters.p_invitation_id, INVITATION_ID);
      assert.equal(rpcParameters.p_player_id, AMAN_ID);
    });
  }

  test('dashboard returns database totals and applies both participant consent checks', async () => {
    const response = await request(buildApp())
      .get(`/api/organizers/${KAVYA_ID}/dashboard`)
      .expect(200);
    const dashboardGame = response.body.data.games[0];

    assert.equal(dashboardGame.status, 'FULL');
    assert.equal(dashboardGame.availableSpots, 0);
    assert.equal(dashboardGame.joinedCount, 2);
    assert.deepEqual(dashboardGame.invitationCounts, {
      pending: 0,
      accepted: 2,
      declined: 1,
    });
    assert.equal(dashboardGame.participants[0].phone, '+91 ••••• 10001');
    assert.equal(dashboardGame.participants[0].canViewPhone, true);
    assert.equal(dashboardGame.participants[1].phone, null);
    assert.equal(dashboardGame.participants[1].canViewPhone, false);
    assert.equal(JSON.stringify(response.body).includes('+91 00000'), false);
  });
});
