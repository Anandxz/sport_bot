import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import request from 'supertest';
import { createUserService } from '../src/services/userService.js';
import { ApiError } from '../src/utils/ApiError.js';

process.env.NODE_ENV = 'test';
process.env.FRONTEND_ORIGIN = 'http://localhost:5173';
process.env.SUPABASE_URL = 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-only-placeholder-key';

const { createApp } = await import('../src/app.js');

const AMAN_ID = '10000000-0000-4000-8000-000000000002';
const UNKNOWN_ID = '90000000-0000-4000-8000-000000000001';

const aman = {
  id: AMAN_ID,
  name: 'Aman',
  phone: '+91 00000 10001',
  latitude: 12.9345,
  longitude: 77.626,
  location_label: 'Koramangala, Bengaluru',
  notification_radius_km: 5,
  notification_enabled: true,
  contact_sharing_consent: true,
  user_sports: [{ sports: { slug: 'football', name: 'Football' } }],
};

function createServices() {
  return {
    healthService: {
      async checkConnection() {},
    },
    sportService: {
      async listActiveSports() {
        return [
          { id: 2, slug: 'badminton', name: 'Badminton', is_active: true },
          { id: 1, slug: 'football', name: 'Football', is_active: true },
        ];
      },
    },
    userService: {
      async listDemoUsers() {
        return [{ ...aman, secret_internal_field: 'must-not-leak' }];
      },
      async createSubscription(input) {
        if (input.phone === '+91 00000 10001') {
          throw new ApiError(
            409,
            'PHONE_ALREADY_EXISTS',
            'A subscription already exists for this phone number.',
          );
        }
        if (input.sports.includes('underwater-chess')) {
          throw new ApiError(
            422,
            'SPORT_NOT_FOUND',
            'One or more selected sports are unavailable.',
          );
        }
        return { userId: '30000000-0000-4000-8000-000000000001' };
      },
      async getUserPreferences(userId) {
        if (userId !== AMAN_ID) {
          throw new ApiError(404, 'USER_NOT_FOUND', 'User was not found.');
        }
        return aman;
      },
      async updateUserPreferences(userId, input) {
        if (userId !== AMAN_ID) {
          throw new ApiError(404, 'USER_NOT_FOUND', 'User was not found.');
        }
        return {
          ...aman,
          location_label: input.locationLabel ?? aman.location_label,
          notification_radius_km: input.notificationRadiusKm ?? aman.notification_radius_km,
          user_sports: (input.sports ?? ['football']).map((slug) => ({
            sports: { slug, name: slug[0].toUpperCase() + slug.slice(1) },
          })),
        };
      },
      async unsubscribe(userId) {
        if (userId !== AMAN_ID) {
          throw new ApiError(404, 'USER_NOT_FOUND', 'User was not found.');
        }
        return { id: userId, notification_enabled: false };
      },
    },
  };
}

function buildApp(serviceOverrides = {}) {
  const services = { ...createServices(), ...serviceOverrides };
  return createApp({ services });
}

function validSubscription(overrides = {}) {
  return {
    name: 'Fictional New Player',
    phone: '+91 00000 10010',
    locationLabel: 'Indiranagar, Bengaluru',
    latitude: 12.9784,
    longitude: 77.6408,
    notificationRadiusKm: 5,
    notificationEnabled: true,
    contactSharingConsent: true,
    sports: ['football', 'badminton'],
    ...overrides,
  };
}

describe('PlayNear Part F1 API', () => {
  test('health verifies the database service', async () => {
    const response = await request(buildApp()).get('/api/health').expect(200);

    assert.deepEqual(response.body, {
      status: 'ok',
      service: 'playnear-api',
      database: 'connected',
    });
  });

  test('health returns a safe 503 when the database is unavailable', async () => {
    const app = buildApp({
      healthService: {
        async checkConnection() {
          throw new ApiError(
            503,
            'DATABASE_UNAVAILABLE',
            'The database is currently unavailable.',
          );
        },
      },
    });

    const response = await request(app).get('/api/health').expect(503);
    assert.equal(response.body.error.code, 'DATABASE_UNAVAILABLE');
    assert.deepEqual(response.body.error.details, {});
  });

  test('sports returns the public active-sport shape', async () => {
    const response = await request(buildApp()).get('/api/sports').expect(200);

    assert.deepEqual(response.body.data[0], {
      id: 2,
      slug: 'badminton',
      name: 'Badminton',
    });
    assert.equal('is_active' in response.body.data[0], false);
  });

  test('demo users never expose phone, coordinates, consent, or internal fields', async () => {
    const response = await request(buildApp()).get('/api/users').expect(200);
    const serialized = JSON.stringify(response.body);

    assert.deepEqual(response.body.data[0], {
      id: AMAN_ID,
      name: 'Aman',
      locationLabel: 'Koramangala, Bengaluru',
      notificationEnabled: true,
    });
    assert.equal(serialized.includes('+91 00000 10001'), false);
    assert.equal(serialized.includes('77.626'), false);
    assert.equal(serialized.includes('must-not-leak'), false);
  });

  test('known preferences mask the phone server-side', async () => {
    const response = await request(buildApp())
      .get(`/api/users/${AMAN_ID}/preferences`)
      .expect(200);

    assert.equal(response.body.data.phone, '+91 ••••• 10001');
    assert.equal(JSON.stringify(response.body).includes('+91 00000 10001'), false);
    assert.deepEqual(response.body.data.sports, [
      { slug: 'football', name: 'Football' },
    ]);
  });

  test('unknown user returns the consistent 404 contract', async () => {
    const response = await request(buildApp())
      .get(`/api/users/${UNKNOWN_ID}/preferences`)
      .expect(404);

    assert.deepEqual(response.body, {
      error: {
        code: 'USER_NOT_FOUND',
        message: 'User was not found.',
        details: {},
      },
    });
  });

  test('invalid UUID returns field-level 422 validation', async () => {
    const response = await request(buildApp())
      .get('/api/users/not-a-uuid/preferences')
      .expect(422);

    assert.equal(response.body.error.code, 'VALIDATION_ERROR');
    assert.equal(response.body.error.details.fields[0].field, 'userId');
  });

  test('invalid radius is rejected before the update service runs', async () => {
    const response = await request(buildApp())
      .patch(`/api/users/${AMAN_ID}/preferences`)
      .send({ notificationRadiusKm: 7 })
      .expect(422);

    assert.equal(response.body.error.code, 'VALIDATION_ERROR');
    assert.equal(response.body.error.details.fields[0].field, 'notificationRadiusKm');
  });

  test('preference update supports atomic sport replacement contract', async () => {
    const response = await request(buildApp())
      .patch(`/api/users/${AMAN_ID}/preferences`)
      .send({ sports: ['cricket', 'tennis'], notificationRadiusKm: 10 })
      .expect(200);

    assert.equal(response.body.data.notificationRadiusKm, 10);
    assert.deepEqual(response.body.data.sports, [
      { slug: 'cricket', name: 'Cricket' },
      { slug: 'tennis', name: 'Tennis' },
    ]);
  });

  test('unsubscribe disables future notifications without deleting the user', async () => {
    const response = await request(buildApp())
      .post(`/api/users/${AMAN_ID}/unsubscribe`)
      .expect(200);

    assert.deepEqual(response.body, {
      data: { userId: AMAN_ID, notificationEnabled: false },
    });
  });

  test('subscription creation returns 201', async () => {
    let rpcCall;
    const userService = createUserService({
      async rpc(name, parameters) {
        rpcCall = { name, parameters };
        return {
          data: [{ user_id: '30000000-0000-4000-8000-000000000001' }],
          error: null,
        };
      },
    });

    const response = await request(buildApp({ userService }))
      .post('/api/users/subscriptions')
      .send(validSubscription())
      .expect(201);

    assert.deepEqual(response.body, {
      data: { id: '30000000-0000-4000-8000-000000000001' },
    });
    assert.equal(rpcCall.name, 'create_user_subscription');
    assert.deepEqual(rpcCall.parameters.p_sport_slugs, ['football', 'badminton']);
  });

  test('duplicate phone subscription returns 409 without database details', async () => {
    const userService = createUserService({
      async rpc() {
        return {
          data: null,
          error: { code: '23505', message: 'duplicate key value' },
        };
      },
    });

    const response = await request(buildApp({ userService }))
      .post('/api/users/subscriptions')
      .send(validSubscription({ phone: '+91 00000 10001' }))
      .expect(409);

    assert.equal(response.body.error.code, 'PHONE_ALREADY_EXISTS');
    assert.equal(JSON.stringify(response.body).includes('users_phone_unique'), false);
  });

  test('subscription with unavailable sport is rejected', async () => {
    const userService = createUserService({
      async rpc() {
        return {
          data: null,
          error: { code: 'P0001', message: 'SPORT_NOT_FOUND_OR_INACTIVE' },
        };
      },
    });

    const response = await request(buildApp({ userService }))
      .post('/api/users/subscriptions')
      .send(validSubscription({ sports: ['underwater-chess'] }))
      .expect(422);

    assert.equal(response.body.error.code, 'SPORT_NOT_FOUND');
  });

  test('CORS allows only the configured frontend origin', async () => {
    const response = await request(buildApp())
      .get('/api/health')
      .set('Origin', 'http://localhost:5173')
      .expect(200);

    assert.equal(
      response.headers['access-control-allow-origin'],
      'http://localhost:5173',
    );
  });
});
