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
      contact: { canViewOrganizerPhone: true, organizerPhone: '+91 ••••• 10000' },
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

async function mockApi(page) {
  const captured = { gameCreates: [] };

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
      return ok({
        outcome: body.response === 'ACCEPT' ? 'ACCEPTED' : 'DECLINED',
        invitationId: path.split('/')[3],
        gameId: 'game-1',
        invitationStatus: body.response === 'ACCEPT' ? 'ACCEPTED' : 'DECLINED',
        gameStatus: 'OPEN',
        remainingSpots: body.response === 'ACCEPT' ? 0 : 1,
        contact: { canViewOrganizerPhone: false, organizerPhone: null },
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
  await expect(page.getByText('+91 ••••• 10000')).toBeVisible();

  await selectPersona(page, 'Riya');
  await expect(page.getByText('This invitation is not available to the selected demo persona.')).toBeVisible();
  await expect(page.getByText('+91 ••••• 10000')).toHaveCount(0);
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
