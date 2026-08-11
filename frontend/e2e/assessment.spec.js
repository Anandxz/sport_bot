import { expect, test } from '@playwright/test';

const ids = {
  kavya: '10000000-0000-4000-8000-000000000001',
  aman: '10000000-0000-4000-8000-000000000002',
  rohit: '10000000-0000-4000-8000-000000000003',
  riya: '10000000-0000-4000-8000-000000000004',
  neha: '10000000-0000-4000-8000-000000000005',
};

const people = [
  [ids.kavya, 'Kavya', 'Koramangala, Bengaluru', false],
  [ids.aman, 'Aman', 'Koramangala, Bengaluru', true],
  [ids.rohit, 'Rohit', 'HSR Layout, Bengaluru', true],
  [ids.riya, 'Riya', 'Ejipura, Bengaluru', true],
  [ids.neha, 'Neha', 'Yelahanka, Bengaluru', true],
].map(([id, name, locationLabel, notificationEnabled]) => ({
  id,
  name,
  locationLabel,
  notificationEnabled,
}));

const sports = [
  { id: 1, slug: 'football', name: 'Football' },
  { id: 2, slug: 'badminton', name: 'Badminton' },
  { id: 3, slug: 'cricket', name: 'Cricket' },
  { id: 4, slug: 'basketball', name: 'Basketball' },
  { id: 5, slug: 'tennis', name: 'Tennis' },
];

function futureIso(days = 2, hour = 19) {
  const date = new Date(Date.now() + days * 86_400_000);
  date.setUTCHours(hour - 5, 30, 0, 0);
  return date.toISOString();
}

function game(overrides = {}) {
  return {
    id: 'game-1',
    sport: { slug: 'football', name: 'Football' },
    venueName: 'Pulse Arena',
    locationLabel: 'Koramangala, Bengaluru',
    startsAt: futureIso(),
    initialSpots: 2,
    availableSpots: 1,
    status: 'OPEN',
    organizer: {
      id: ids.kavya,
      name: 'Kavya',
      locationLabel: 'Koramangala, Bengaluru',
    },
    ...overrides,
  };
}

function invitation(id = 'inv-pending') {
  if (id === 'inv-accepted') {
    return {
      id,
      status: 'ACCEPTED',
      createdAt: new Date().toISOString(),
      respondedAt: new Date().toISOString(),
      canRespond: false,
      game: game(),
      contact: { canViewOrganizerPhone: true, organizerPhone: '+91 00000 10000' },
    };
  }
  if (id === 'inv-full') {
    return {
      id,
      status: 'PENDING',
      createdAt: new Date().toISOString(),
      respondedAt: null,
      canRespond: false,
      game: game({ status: 'FULL', availableSpots: 0 }),
    };
  }
  return {
    id,
    status: 'PENDING',
    createdAt: new Date().toISOString(),
    respondedAt: null,
    canRespond: true,
    game: game(),
  };
}

async function mockApi(page, options = {}) {
  const captured = { gameCreates: [], aiParses: [], invitationResponses: [] };

  await page.addInitScript(() => {
    class MockEventSource {
      static instances = [];

      constructor(url) {
        this.url = url;
        this.listeners = new Map();
        this.closed = false;
        MockEventSource.instances.push(this);
        queueMicrotask(() => this.onopen?.(new Event('open')));
      }

      addEventListener(type, listener) {
        const listeners = this.listeners.get(type) ?? new Set();
        listeners.add(listener);
        this.listeners.set(type, listeners);
      }

      removeEventListener(type, listener) {
        this.listeners.get(type)?.delete(listener);
      }

      emit(type) {
        if (this.closed) return;
        for (const listener of this.listeners.get(type) ?? []) {
          listener(new MessageEvent(type, { data: JSON.stringify({ reason: 'GAME_CREATED' }) }));
        }
      }

      fail() {
        if (!this.closed) this.onerror?.(new Event('error'));
      }

      close() {
        this.closed = true;
      }
    }

    window.EventSource = MockEventSource;
    window.__playnearEmitInvitationEvent = () => {
      for (const source of MockEventSource.instances) source.emit('invitations-changed');
    };
    window.__playnearFailInvitationEvents = () => {
      for (const source of MockEventSource.instances) source.fail();
    };
    window.__playnearEventSources = MockEventSource.instances;
  });

  await page.route((url) => url.pathname.startsWith('/api/'), async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    const method = request.method();
    const ok = (data, status = 200) => route.fulfill({
      status,
      contentType: 'application/json',
      body: JSON.stringify({ data }),
    });
    const fail = (status, code, message) => route.fulfill({
      status,
      contentType: 'application/json',
      body: JSON.stringify({ error: { code, message, details: {} } }),
    });

    if (path === '/api/users' && method === 'GET') return ok(people);
    if (path === '/api/sports' && method === 'GET') return ok(sports);

    const preferencesMatch = path.match(/^\/api\/users\/([^/]+)\/preferences$/);
    if (preferencesMatch && method === 'GET') {
      const person = people.find(({ id }) => id === preferencesMatch[1]) ?? people[0];
      const preferenceSports = person.id === ids.riya
        ? [{ slug: 'badminton', name: 'Badminton' }]
        : person.id === ids.kavya
          ? []
          : [{ slug: 'football', name: 'Football' }];
      return ok({
        ...person,
        phone: '+91 ••••• 10000',
        latitude: 12.9359,
        longitude: 77.6242,
        notificationRadiusKm: person.id === ids.neha ? 10 : 5,
        contactSharingConsent: person.id === ids.aman,
        sports: preferenceSports,
      });
    }

    if (/^\/api\/players\/[^/]+\/invitations$/.test(path) && method === 'GET') {
      const playerId = path.split('/')[3];
      if (typeof options.playerInvitations === 'function') {
        return ok(options.playerInvitations(playerId));
      }
      return ok(playerId === ids.aman
        ? [invitation(), invitation('inv-accepted'), invitation('inv-full')]
        : []);
    }

    const invitationMatch = path.match(/^\/api\/invitations\/([^/]+)$/);
    if (invitationMatch && method === 'GET') {
      if (url.searchParams.get('playerId') !== ids.aman) {
        return fail(403, 'INVITATION_PLAYER_MISMATCH', 'Invitation does not belong to this player.');
      }
      return ok(invitation(invitationMatch[1]));
    }

    if (/^\/api\/invitations\/[^/]+\/respond$/.test(path) && method === 'POST') {
      const body = request.postDataJSON();
      captured.invitationResponses.push(body);
      if (options.invitationResponseError) {
        return fail(
          options.invitationResponseError.status ?? 409,
          options.invitationResponseError.code,
          options.invitationResponseError.message ?? 'The invitation is unavailable.',
        );
      }
      return ok({
        outcome: body.response === 'ACCEPT' ? 'ACCEPTED' : 'DECLINED',
        invitationId: path.split('/')[3],
        gameId: 'game-1',
        invitationStatus: body.response === 'ACCEPT' ? 'ACCEPTED' : 'DECLINED',
        gameStatus: 'OPEN',
        remainingSpots: body.response === 'ACCEPT' ? 0 : 1,
        contact: body.response === 'ACCEPT'
          ? { canViewOrganizerPhone: true, organizerPhone: '+91 00000 10000' }
          : { canViewOrganizerPhone: false, organizerPhone: null },
      });
    }

    if (/^\/api\/organizers\/[^/]+\/dashboard$/.test(path) && method === 'GET') {
      return ok({
        organizer: people[0],
        games: [{
          ...game({ status: 'FULL', availableSpots: 0 }),
          joinedCount: 2,
          participants: [
            { id: ids.aman, name: 'Aman', joinedAt: new Date().toISOString(), phone: '+91 ••••• 10001', canViewPhone: true },
            { id: ids.rohit, name: 'Rohit', joinedAt: new Date().toISOString(), phone: null, canViewPhone: false },
          ],
          invitationCounts: { pending: 0, accepted: 2, declined: 0 },
        }],
      });
    }

    if (path === '/api/ai/parse-game' && method === 'POST') {
      captured.aiParses.push(request.postDataJSON());
      if (options.aiError) {
        return fail(options.aiError.status ?? 503, options.aiError.code, options.aiError.message ?? 'AI unavailable.');
      }
      return ok({
        sport: 'football',
        venueName: 'Pulse Arena',
        locationLabel: 'Koramangala, Bengaluru',
        startsAt: futureIso(),
        availableSpots: 2,
        maxNotificationDistanceKm: 5,
        confidence: {
          sport: 'high', venueName: 'high', locationLabel: 'high', startsAt: 'high',
          availableSpots: 'high', maxNotificationDistanceKm: 'high',
        },
        missingFields: [],
      });
    }

    if (path === '/api/games' && method === 'POST') {
      const body = request.postDataJSON();
      captured.gameCreates.push(body);
      return ok({
        game: game({
          startsAt: body.startsAt,
          initialSpots: body.initialSpots,
          availableSpots: body.initialSpots,
          maxNotificationDistanceKm: body.maxNotificationDistanceKm,
        }),
        matching: { invitationCount: 2 },
      }, 201);
    }

    return fail(404, 'NOT_FOUND', 'Mock route not found.');
  });

  return captured;
}

async function selectPersona(page, name) {
  await page.getByRole('button', { name: /demo persona/i }).click();
  await page.getByRole('menuitemradio', { name: new RegExp(`^${name}`) }).click();
}

const viewports = [
  { name: 'desktop-1440', width: 1440, height: 1000 },
  { name: 'laptop-1024', width: 1024, height: 900 },
  { name: 'tablet-768', width: 768, height: 900 },
  { name: 'mobile-390', width: 390, height: 844 },
];

const surfaces = [
  ['landing', '/', /Your game is booked/],
  ['subscribe', '/subscribe', /Get notified when a game needs you/],
  ['create', '/games/new', /Create a game/],
  ['inbox', '/inbox', /Nearby games/],
  ['invitation', '/inbox/inv-pending', /Would you like to join/],
  ['join-success', '/join/inv-accepted/success', /You're in/],
  ['join-unavailable', '/join/inv-full/unavailable?reason=GAME_FULL', /spot was just taken/i],
  ['dashboard', '/organizer', /Organizer dashboard/],
  ['whatsapp', '/whatsapp', /ABC Sports game assistant/],
  ['not-found', '/does-not-exist', /page isn't on the roster/i],
];

for (const viewport of viewports) {
  test(`renders every major surface without page overflow at ${viewport.width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize(viewport);
    await mockApi(page);
    await page.addInitScript((amanId) => {
      window.localStorage.setItem('playnear.demoPersonaId', amanId);
    }, ids.aman);

    const pageErrors = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') pageErrors.push(message.text());
    });

    for (const [name, path, expectedText] of surfaces) {
      await page.goto(path);
      await expect(page.getByText(expectedText).first()).toBeVisible();
      const overflow = await page.evaluate(() => (
        document.documentElement.scrollWidth - window.innerWidth
      ));
      expect(overflow, `${name} has horizontal page overflow`).toBeLessThanOrEqual(1);
      await page.screenshot({
        path: testInfo.outputPath(`${viewport.name}-${name}.png`),
        fullPage: true,
      });
    }

    expect(pageErrors).toEqual([]);
  });
}

test('AI extraction stays review-first and preserves explicit consent', async ({ page }) => {
  const captured = await mockApi(page);
  await page.addInitScript((kavyaId) => {
    window.localStorage.setItem('playnear.demoPersonaId', kavyaId);
  }, ids.kavya);
  await page.goto('/games/new');

  await page.getByLabel('Game description').fill(
    'Need 2 football players at Pulse Arena Koramangala tomorrow at 7pm within 5km',
  );
  await page.getByRole('button', { name: 'Extract details' }).click();
  await expect(page.getByRole('heading', { name: 'Review your game' })).toBeVisible();
  await expect(page.getByLabel('Venue')).toHaveValue('Pulse Arena');
  await expect(page.getByLabel(/Share my phone/)).not.toBeChecked();

  await page.getByLabel(/Share my phone/).check();
  await page.getByRole('button', { name: 'Create game' }).click();
  await expect(page.getByText('2 nearby players were notified.')).toBeVisible();
  expect(captured.gameCreates).toHaveLength(1);
  expect(captured.gameCreates[0]).toMatchObject({
    organizerId: ids.kavya,
    sport: 'football',
    venueName: 'Pulse Arena',
    initialSpots: 2,
    maxNotificationDistanceKm: 5,
    organizerPhoneShareConsent: true,
  });
});

test('persona switching clears accepted-invitation contact before loading another player', async ({ page }) => {
  await mockApi(page);
  await page.addInitScript((amanId) => {
    window.localStorage.setItem('playnear.demoPersonaId', amanId);
  }, ids.aman);
  await page.goto('/join/inv-accepted/success');
  await expect(page.getByText('+91 00000 10000')).toBeVisible();

  await selectPersona(page, 'Riya');
  await expect(page.getByText('This invitation is not available to the selected demo persona.')).toBeVisible();
  await expect(page.getByText('+91 00000 10000')).toHaveCount(0);
});

test('all seeded personas refresh preferences, inbox, and dashboard identity', async ({ page }) => {
  await mockApi(page);
  await page.addInitScript((kavyaId) => {
    window.localStorage.setItem('playnear.demoPersonaId', kavyaId);
  }, ids.kavya);
  await page.goto('/subscribe');

  await expect(page.getByLabel('Name')).toHaveValue('Kavya');
  for (const person of people.slice(1)) {
    await selectPersona(page, person.name);
    await expect(page.getByLabel('Name')).toHaveValue(person.name);
  }

  await page.goto('/inbox');
  await expect(page.getByText('No game invites yet')).toBeVisible();
  await selectPersona(page, 'Aman');
  await expect(page.getByRole('list', { name: 'Game invitations' })).toBeVisible();

  await page.getByRole('link', { name: 'Dashboard' }).first().click();
  await expect(page.getByText("Manage Aman's games and joined players.")).toBeVisible();
  await selectPersona(page, 'Kavya');
  await expect(page.getByText("Manage Kavya's games and joined players.")).toBeVisible();
});

test('WhatsApp entry preserves the classic UI and provides a return path', async ({ page }) => {
  await mockApi(page);
  await page.addInitScript((kavyaId) => {
    window.localStorage.setItem('playnear.demoPersonaId', kavyaId);
  }, ids.kavya);
  await page.goto('/');

  await page.getByRole('link', { name: 'Try WhatsApp-style demo' }).click();
  await expect(page).toHaveURL(/\/whatsapp$/);
  await expect(page.getByText('ABC Sports').first()).toBeVisible();
  await expect(page.getByText('This is a fictional in-app demo.')).toBeVisible();

  await page.getByRole('link', { name: 'Back to classic PlayNear' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { name: /Your game is booked/ })).toBeVisible();
});

test('WhatsApp natural-language creation remains review-first and consent-explicit', async ({ page }) => {
  const captured = await mockApi(page);
  await page.addInitScript((kavyaId) => {
    window.localStorage.setItem('playnear.demoPersonaId', kavyaId);
  }, ids.kavya);
  await page.goto('/whatsapp');

  const description = 'Need 2 football players at Pulse Arena Koramangala tomorrow at 7 PM within 5 km';
  await page.getByLabel('Message ABC Sports about your game').fill(description);
  await page.getByRole('button', { name: 'Send game description' }).click();
  await expect(page.getByText('Share your phone after someone joins?')).toBeVisible();
  expect(captured.gameCreates).toHaveLength(0);

  await page.getByRole('button', { name: /Share after they join/ }).click();
  await expect(page.getByText('Ready to create')).toBeVisible();
  expect(captured.aiParses).toEqual([{ text: description }]);

  await page.getByRole('button', { name: 'Create game', exact: true }).click();
  await expect(page.getByText('Game created successfully')).toBeVisible();
  expect(captured.gameCreates).toHaveLength(1);
  expect(captured.gameCreates[0]).toMatchObject({
    organizerId: ids.kavya,
    sport: 'football',
    venueName: 'Pulse Arena',
    locationLabel: 'Koramangala',
    initialSpots: 2,
    maxNotificationDistanceKm: 5,
    organizerPhoneShareConsent: true,
  });
});

test('WhatsApp guided replies produce the normal game payload without AI', async ({ page }) => {
  const captured = await mockApi(page);
  await page.addInitScript((kavyaId) => {
    window.localStorage.setItem('playnear.demoPersonaId', kavyaId);
  }, ids.kavya);
  await page.goto('/whatsapp');

  await page.getByRole('button', { name: /Guide me step by step/ }).click();
  await page.getByRole('button', { name: 'Football', exact: true }).click();
  await page.getByLabel('Type the venue name').fill('ABC Arena');
  await page.getByRole('button', { name: 'Send venue' }).click();
  await page.getByRole('button', { name: /Koramangala Bengaluru/ }).click();
  await page.getByRole('button', { name: 'Tomorrow' }).click();
  await page.getByRole('button', { name: /7:00/ }).click();
  await page.getByRole('button', { name: '2', exact: true }).click();
  await page.getByRole('button', { name: '5 km' }).click();
  await page.getByRole('button', { name: /Keep my number hidden/ }).click();
  const outgoing = page.locator('.wa-creation-flow .wa-bubble--outgoing');
  for (const message of [
    'Guide me step by step',
    'Football',
    'ABC Arena',
    'Koramangala, Bengaluru',
    'Tomorrow',
    '5 km',
    'Keep my number hidden',
  ]) {
    await expect(outgoing.filter({ hasText: message })).toBeVisible();
  }

  const venueRow = page.locator('.wa-review-card > div').filter({ hasText: 'Venue' });
  await venueRow.getByRole('button', { name: 'Edit' }).click();
  await expect(outgoing.filter({ hasText: 'Edit venue' })).toBeVisible();
  await page.getByLabel('Type the venue name').fill('ABC Arena Court 2');
  await page.getByRole('button', { name: 'Send venue' }).click();
  await page.getByRole('button', { name: 'Create game', exact: true }).click();

  await expect(page.getByText('Game created successfully')).toBeVisible();
  await expect(outgoing.filter({ hasText: 'Create game' })).toBeVisible();
  expect(captured.aiParses).toHaveLength(0);
  expect(captured.gameCreates[0]).toMatchObject({
    organizerId: ids.kavya,
    sport: 'football',
    venueName: 'ABC Arena Court 2',
    locationLabel: 'Koramangala',
    initialSpots: 2,
    maxNotificationDistanceKm: 5,
    organizerPhoneShareConsent: false,
  });
});

test('WhatsApp player accepts in chat and sees the full consented organizer phone', async ({ page }) => {
  const captured = await mockApi(page);
  await page.addInitScript((amanId) => {
    window.localStorage.setItem('playnear.demoPersonaId', amanId);
  }, ids.aman);
  await page.goto('/whatsapp?invitation=inv-pending');

  await expect(page.getByText('+91 00000 10000')).toHaveCount(1);
  const pendingCard = page.locator('#wa-invitation-inv-pending');
  await expect(pendingCard.getByText('+91 00000 10000')).toHaveCount(0);
  await pendingCard.getByRole('button', { name: /Yes, join/ }).click();

  await expect(pendingCard.getByText("You're in!" )).toBeVisible();
  await expect(pendingCard.getByText('+91 00000 10000')).toBeVisible();
  expect(captured.invitationResponses).toEqual([{ playerId: ids.aman, response: 'ACCEPT' }]);
});

test('WhatsApp persona switch clears contact and session storage never contains phones', async ({ page }) => {
  await mockApi(page);
  await page.addInitScript((amanId) => {
    window.localStorage.setItem('playnear.demoPersonaId', amanId);
  }, ids.aman);
  await page.goto('/whatsapp');

  await expect(page.getByText('+91 00000 10000')).toBeVisible();
  await page.getByLabel('WhatsApp demo persona').selectOption(ids.riya);
  await expect(page.getByText('+91 00000 10000')).toHaveCount(0);
  await expect(page.getByText(/chatting with Riya/)).toBeVisible();
  const eventSources = await page.evaluate(() => window.__playnearEventSources.map((source) => ({
    url: source.url,
    closed: source.closed,
  })));
  expect(eventSources[0].closed).toBe(true);
  expect(eventSources.at(-1).url).toContain(ids.riya);

  const storedDrafts = await page.evaluate(() => Object.keys(window.sessionStorage)
    .filter((key) => key.startsWith('playnear.whatsappDraft'))
    .map((key) => window.sessionStorage.getItem(key)));
  expect(storedDrafts.join(' ')).not.toContain('+91');
  expect(storedDrafts.join(' ')).not.toContain('00000 10000');
});

test('WhatsApp decline remains in chat and never reveals pending organizer contact', async ({ page }) => {
  const captured = await mockApi(page);
  await page.addInitScript((amanId) => {
    window.localStorage.setItem('playnear.demoPersonaId', amanId);
  }, ids.aman);
  await page.goto('/whatsapp?invitation=inv-pending');

  const pendingCard = page.locator('#wa-invitation-inv-pending');
  await pendingCard.getByRole('button', { name: /No, decline/ }).click();
  await expect(pendingCard.getByText('Response saved')).toBeVisible();
  await expect(pendingCard.getByText(/No contact information was shared/)).toBeVisible();
  await expect(pendingCard.getByText('+91 00000 10000')).toHaveCount(0);
  expect(captured.invitationResponses).toEqual([{ playerId: ids.aman, response: 'DECLINE' }]);
});

test('WhatsApp unavailable response renders server truth in the conversation', async ({ page }) => {
  await mockApi(page, {
    invitationResponseError: {
      code: 'GAME_FULL',
      message: 'This game has no remaining spots.',
    },
  });
  await page.addInitScript((amanId) => {
    window.localStorage.setItem('playnear.demoPersonaId', amanId);
  }, ids.aman);
  await page.goto('/whatsapp?invitation=inv-pending');

  const pendingCard = page.locator('#wa-invitation-inv-pending');
  await pendingCard.getByRole('button', { name: /Yes, join/ }).click();
  await expect(pendingCard.getByText('Invitation unavailable')).toBeVisible();
  await expect(pendingCard.getByText(/filled up before your response/)).toBeVisible();
  await expect(pendingCard.getByText('+91 00000 10000')).toHaveCount(0);
});

test('WhatsApp AI failure falls back to the guided questions with the description preserved', async ({ page }) => {
  await mockApi(page, { aiError: { code: 'AI_PROVIDER_UNAVAILABLE' } });
  await page.addInitScript((kavyaId) => {
    window.localStorage.setItem('playnear.demoPersonaId', kavyaId);
  }, ids.kavya);
  await page.goto('/whatsapp');

  const description = 'Football tomorrow evening at ABC Arena';
  await page.getByLabel('Message ABC Sports about your game').fill(description);
  await page.getByRole('button', { name: 'Send game description' }).click();
  await expect(page.getByText(description)).toBeVisible();
  await expect(page.getByText(/finish with the guided questions/)).toBeVisible();
  await expect(page.getByText('What are you playing?')).toBeVisible();
});

test('WhatsApp restores an unfinished per-persona guided draft after refresh', async ({ page }) => {
  await mockApi(page);
  await page.addInitScript((kavyaId) => {
    window.localStorage.setItem('playnear.demoPersonaId', kavyaId);
  }, ids.kavya);
  await page.goto('/whatsapp');

  await page.getByRole('button', { name: /Guide me step by step/ }).click();
  await page.getByRole('button', { name: 'Football', exact: true }).click();
  await expect(page.getByText('Where is the court booked?')).toBeVisible();
  await expect.poll(() => page.evaluate(() => Object.values(window.sessionStorage).join(' '))).toContain('football');

  await page.reload();
  await expect(page.getByText('Where is the court booked?')).toBeVisible();
  await expect(page.getByLabel('Type the venue name')).toBeEnabled();
  await expect(page.locator('.wa-bubble--outgoing').filter({ hasText: 'Guide me step by step' })).toBeVisible();
  await expect(page.locator('.wa-bubble--outgoing').filter({ hasText: 'Football' })).toBeVisible();
  const storedDraft = await page.evaluate(() => Object.keys(window.sessionStorage)
    .filter((key) => key.startsWith('playnear.whatsappDraft'))
    .map((key) => window.sessionStorage.getItem(key))
    .join(' '));
  expect(storedDraft).toContain('"version":2');
  expect(storedDraft).not.toContain('+91');
});

test('live invitation event appends a matching card while nonmatching chats stay unchanged', async ({ page, context }) => {
  let amanInvitations = [];
  const amanPage = await context.newPage();
  await mockApi(amanPage, {
    playerInvitations: (playerId) => (playerId === ids.aman ? amanInvitations : []),
  });
  await amanPage.addInitScript((amanId) => {
    window.localStorage.setItem('playnear.demoPersonaId', amanId);
  }, ids.aman);
  await amanPage.goto('/whatsapp');

  const riyaPage = await context.newPage();
  await mockApi(riyaPage, { playerInvitations: () => [] });
  await riyaPage.addInitScript((riyaId) => {
    window.localStorage.setItem('playnear.demoPersonaId', riyaId);
  }, ids.riya);
  await riyaPage.goto('/whatsapp');

  await mockApi(page);
  await page.addInitScript((kavyaId) => {
    window.localStorage.setItem('playnear.demoPersonaId', kavyaId);
  }, ids.kavya);
  await page.goto('/whatsapp');
  await page.getByLabel('Message ABC Sports about your game').fill(
    'Need 2 football players at Pulse Arena Koramangala tomorrow at 7 PM within 5 km',
  );
  await page.getByRole('button', { name: 'Send game description' }).click();
  await page.getByRole('button', { name: /Keep my number hidden/ }).click();
  await page.getByRole('button', { name: 'Create game', exact: true }).click();
  await expect(page.getByText('Game created successfully')).toBeVisible();

  amanInvitations = [invitation('inv-live')];
  await amanPage.evaluate(() => window.__playnearEmitInvitationEvent());
  await riyaPage.evaluate(() => window.__playnearEmitInvitationEvent());

  const liveCard = amanPage.locator('#wa-invitation-inv-live');
  await expect(liveCard).toBeVisible();
  await expect(amanPage.getByText('New game invitation from ABC Sports')).toBeVisible();
  await expect(liveCard.getByRole('button', { name: /Yes, join/ })).toBeVisible();
  await expect(amanPage.locator('.wa-invitation-group').last()).toHaveAttribute('id', 'wa-invitation-inv-live');
  await expect(riyaPage.locator('.wa-invitation-group')).toHaveCount(0);

  await liveCard.getByRole('button', { name: /Yes, join/ }).click();
  await expect(liveCard.getByText("You're in!")).toBeVisible();
});

test('smart scrolling preserves reading position and exposes the new-invitation jump control', async ({ page }) => {
  let invitations = Array.from({ length: 10 }, (_, index) => ({
    ...invitation(`inv-history-${index}`),
    createdAt: new Date(Date.now() - (10 - index) * 60_000).toISOString(),
  }));
  await mockApi(page, {
    playerInvitations: (playerId) => (playerId === ids.aman ? invitations : []),
  });
  await page.addInitScript((amanId) => {
    window.localStorage.setItem('playnear.demoPersonaId', amanId);
  }, ids.aman);
  await page.goto('/whatsapp');

  const timeline = page.locator('.wa-timeline');
  await expect.poll(() => timeline.evaluate((node) => node.scrollHeight > node.clientHeight)).toBe(true);
  await timeline.evaluate((node) => {
    node.scrollTop = 0;
    node.dispatchEvent(new Event('scroll'));
  });
  await expect(page.getByRole('button', { name: /Latest messages/ })).toBeVisible();
  const readingPosition = await timeline.evaluate((node) => node.scrollTop);

  invitations = [...invitations, invitation('inv-scroll-live')];
  await page.evaluate(() => window.__playnearEmitInvitationEvent());
  await expect(page.getByRole('button', { name: /1 new game invitation/ })).toBeVisible();
  await expect.poll(() => timeline.evaluate(
    (node, expected) => Math.abs(node.scrollTop - expected),
    readingPosition,
  )).toBeLessThanOrEqual(2);

  await page.getByRole('button', { name: /1 new game invitation/ }).click();
  await expect.poll(() => timeline.evaluate(
    (node) => node.scrollHeight - node.clientHeight - node.scrollTop,
  )).toBeLessThanOrEqual(2);
});

test('disconnected invitation stream falls back to quiet polling', async ({ page }) => {
  let invitations = [];
  await mockApi(page, {
    playerInvitations: (playerId) => (playerId === ids.aman ? invitations : []),
  });
  await page.addInitScript((amanId) => {
    window.localStorage.setItem('playnear.demoPersonaId', amanId);
  }, ids.aman);
  await page.goto('/whatsapp');
  await expect(page.locator('.wa-loading-message')).toHaveCount(0);

  invitations = [invitation('inv-fallback')];
  await page.evaluate(() => window.__playnearFailInvitationEvents());
  await expect(page.locator('#wa-invitation-inv-fallback')).toBeVisible({ timeout: 12_000 });
});
