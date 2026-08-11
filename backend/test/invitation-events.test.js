import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { describe, test } from 'node:test';
import request from 'supertest';
import { createInvitationController } from '../src/controllers/invitationController.js';
import { createInvitationEventHub } from '../src/utils/invitationEventHub.js';

process.env.NODE_ENV = 'test';
process.env.FRONTEND_ORIGIN = 'http://localhost:5173';
process.env.SUPABASE_URL = 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-only-placeholder-key';

const { createApp } = await import('../src/app.js');

const AMAN_ID = '10000000-0000-4000-8000-000000000002';
const ROHIT_ID = '10000000-0000-4000-8000-000000000003';

describe('invitation event delivery', () => {
  test('event hub targets subscribed players, deduplicates IDs, and cleans up', () => {
    const hub = createInvitationEventHub();
    const amanEvents = [];
    const rohitEvents = [];
    const unsubscribeAman = hub.subscribe(AMAN_ID, (event) => amanEvents.push(event));
    hub.subscribe(ROHIT_ID, (event) => rohitEvents.push(event));

    assert.equal(hub.subscriberCount(), 2);
    assert.equal(hub.publish([AMAN_ID, AMAN_ID]), 1);
    assert.equal(amanEvents.length, 1);
    assert.equal(amanEvents[0].type, 'invitations-changed');
    assert.equal(amanEvents[0].reason, 'GAME_CREATED');
    assert.equal(rohitEvents.length, 0);

    unsubscribeAman();
    unsubscribeAman();
    assert.equal(hub.subscriberCount(AMAN_ID), 0);
    assert.equal(hub.broadcast(), 1);
    assert.equal(rohitEvents.length, 1);
  });

  test('SSE controller writes safe headers, retry, events, and removes closed streams', () => {
    const hub = createInvitationEventHub();
    const controller = createInvitationController({}, hub, { heartbeatMs: 60_000 });
    const req = new EventEmitter();
    req.validated = { params: { playerId: AMAN_ID } };
    const res = new EventEmitter();
    const writes = [];
    let status;
    let headers;
    res.status = (value) => { status = value; return res; };
    res.set = (value) => { headers = value; return res; };
    res.flushHeaders = () => {};
    res.write = (value) => { writes.push(value); return true; };
    res.writableEnded = false;

    controller.streamPlayerInvitationEvents(req, res);
    assert.equal(status, 200);
    assert.equal(headers['Content-Type'], 'text/event-stream');
    assert.equal(headers['Cache-Control'], 'no-cache, no-transform');
    assert.equal(headers['X-Accel-Buffering'], 'no');
    assert.equal(writes[0], 'retry: 5000\n\n');
    assert.equal(hub.subscriberCount(AMAN_ID), 1);

    hub.publish([AMAN_ID]);
    const eventText = writes.join('');
    assert.match(eventText, /event: invitations-changed/);
    assert.match(eventText, /data: \{"reason":"GAME_CREATED"\}/);
    assert.equal(eventText.includes('phone'), false);

    req.emit('close');
    assert.equal(hub.subscriberCount(AMAN_ID), 0);
  });

  test('SSE route rejects an invalid player ID before opening a stream', async () => {
    const services = {
      healthService: { async checkConnection() {} },
      sportService: { async listActiveSports() { return []; } },
      userService: {},
      gameService: {},
      invitationService: {},
      organizerService: {},
      aiService: {},
    };
    const response = await request(createApp({ services }))
      .get('/api/players/not-a-uuid/invitation-events')
      .expect(422);
    assert.equal(response.body.error.code, 'VALIDATION_ERROR');
  });
});
