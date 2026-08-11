# PlayNear Implementation Plan

## 1. Architecture

Build a small npm-workspaces monorepo:

- React/Vite SPA communicates only with the Express REST API.
- Express owns validation, response shaping, matching orchestration, and privileged Supabase access.
- Supabase PostgreSQL owns persistence, constraints, and transactional invitation responses.
- PostgreSQL functions perform atomic game creation/matching and invitation acceptance.
- No authentication. A clearly labeled demo-persona switcher selects seeded users and passes their UUIDs to the backend. This is a demo mechanism, not a security boundary.
- Store timestamps as UTC; display game times in `Asia/Kolkata`.
- Use local Supabase during development and the same migrations against hosted Supabase.

Only these frontend variables are allowed:

- `VITE_API_BASE_URL`

Backend-only variables:

- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `FRONTEND_ORIGIN`
- `PORT`

## 2. Exact Folder Structure

```text
/
├── package.json
├── package-lock.json
├── .gitignore
├── README.md
├── frontend/
│   ├── package.json
│   ├── .env.example
│   ├── index.html
│   ├── vite.config.js
│   └── src/
│       ├── main.jsx
│       ├── App.jsx
│       ├── api/
│       │   ├── client.js
│       │   ├── games.js
│       │   ├── invitations.js
│       │   └── users.js
│       ├── components/
│       │   ├── layout/
│       │   │   ├── AppShell.jsx
│       │   │   ├── Header.jsx
│       │   │   ├── MobileNav.jsx
│       │   │   └── PageHeader.jsx
│       │   ├── forms/
│       │   │   ├── Field.jsx
│       │   │   ├── LocationPicker.jsx
│       │   │   ├── SportPicker.jsx
│       │   │   └── ConsentField.jsx
│       │   ├── games/
│       │   │   ├── GameSummary.jsx
│       │   │   ├── GameStatusBadge.jsx
│       │   │   ├── ParticipantList.jsx
│       │   │   └── SpotMeter.jsx
│       │   ├── inbox/
│       │   │   ├── ConversationList.jsx
│       │   │   ├── InvitationMessage.jsx
│       │   │   └── ResponseActions.jsx
│       │   └── feedback/
│       │       ├── Alert.jsx
│       │       ├── EmptyState.jsx
│       │       ├── LoadingState.jsx
│       │       └── ConfirmDialog.jsx
│       ├── context/
│       │   └── DemoPersonaContext.jsx
│       ├── data/
│       │   └── bangaloreLocations.js
│       ├── hooks/
│       │   └── useAsync.js
│       ├── pages/
│       │   ├── LandingPage.jsx
│       │   ├── SubscribePage.jsx
│       │   ├── CreateGamePage.jsx
│       │   ├── InboxPage.jsx
│       │   ├── InvitationPage.jsx
│       │   ├── JoinSuccessPage.jsx
│       │   ├── JoinUnavailablePage.jsx
│       │   ├── OrganizerDashboardPage.jsx
│       │   └── NotFoundPage.jsx
│       ├── styles/
│       │   ├── tokens.css
│       │   ├── global.css
│       │   └── utilities.css
│       └── test/
│           └── setup.js
├── backend/
│   ├── package.json
│   ├── .env.example
│   ├── src/
│   │   ├── app.js
│   │   ├── server.js
│   │   ├── config/
│   │   │   ├── env.js
│   │   │   └── supabase.js
│   │   ├── controllers/
│   │   │   ├── gameController.js
│   │   │   ├── invitationController.js
│   │   │   ├── sportController.js
│   │   │   └── userController.js
│   │   ├── routes/
│   │   │   ├── gameRoutes.js
│   │   │   ├── invitationRoutes.js
│   │   │   ├── sportRoutes.js
│   │   │   └── userRoutes.js
│   │   ├── services/
│   │   │   ├── gameService.js
│   │   │   ├── invitationService.js
│   │   │   ├── matchingService.js
│   │   │   └── userService.js
│   │   ├── validators/
│   │   │   ├── gameSchemas.js
│   │   │   ├── invitationSchemas.js
│   │   │   └── userSchemas.js
│   │   ├── middleware/
│   │   │   ├── errorHandler.js
│   │   │   ├── notFound.js
│   │   │   └── validate.js
│   │   └── utils/
│   │       ├── ApiError.js
│   │       ├── asyncHandler.js
│   │       └── responseMappers.js
│   └── test/
│       ├── games.test.js
│       ├── invitations.test.js
│       └── users.test.js
└── supabase/
    ├── config.toml
    ├── migrations/
    │   ├── 001_types_and_tables.sql
    │   ├── 002_indexes_and_security.sql
    │   └── 003_game_functions.sql
    ├── seed.sql
    └── tests/
        ├── constraints.sql
        ├── matching.sql
        └── invitation_concurrency.md
```

Use plain JavaScript, CSS Modules/component styles where isolation is useful, Zod for API validation, Vitest/React Testing Library, Supertest, and one Playwright core-flow test.

## 3. Database Schema

### `sports`

- `id smallint generated always as identity primary key`
- `slug text not null unique`
- `name text not null unique`
- `is_active boolean not null default true`
- `created_at timestamptz not null default now()`

Seed football, badminton, cricket, basketball, and tennis.

### `users`

- `id uuid primary key default gen_random_uuid()`
- `name varchar(80) not null`
- `phone varchar(24) not null unique`
- `latitude double precision not null`, constrained to `-90..90`
- `longitude double precision not null`, constrained to `-180..180`
- `location_label varchar(120) not null`
- `notification_radius_km smallint not null default 5`, constrained to `3, 5, 10`
- `notification_enabled boolean not null default false`
- `contact_sharing_consent boolean not null default false`
- `created_at`, `updated_at timestamptz not null`

Users can organize and join games; no role enum is needed.

### `user_sports`

- `user_id uuid references users(id) on delete cascade`
- `sport_id smallint references sports(id)`
- Composite primary key: `(user_id, sport_id)`

### `games`

- `id uuid primary key default gen_random_uuid()`
- `organizer_id uuid not null references users(id)`
- `sport_id smallint not null references sports(id)`
- `venue_name varchar(120) not null`
- `location_label varchar(160) not null`
- `latitude`, `longitude` with geographic constraints
- `starts_at timestamptz not null`
- `initial_spots smallint not null check (initial_spots > 0)`
- `available_spots smallint not null`
- `max_notification_distance_km numeric(5,2) not null check (> 0)`
- `organizer_phone_share_consent boolean not null`
- `status game_status not null default 'OPEN'`
- `created_at`, `updated_at`

`game_status`: `OPEN`, `FULL`, `CANCELLED`, `COMPLETED`.

Constraints ensure available spots remain between zero and initial spots, `OPEN` has at least one spot, and `FULL` has zero spots.

### `invitations`

- `id uuid primary key default gen_random_uuid()`
- `game_id uuid not null references games(id)`
- `player_id uuid not null references users(id)`
- `status invitation_status not null default 'PENDING'`
- `responded_at timestamptz`
- `created_at`, `updated_at`
- Unique `(game_id, player_id)`

`invitation_status`: `PENDING`, `ACCEPTED`, `DECLINED`.

A failed acceptance because the game became unavailable leaves the invitation unaccepted; API projections show it as unavailable using current game status.

### `participants`

- `id uuid primary key default gen_random_uuid()`
- `game_id uuid not null references games(id)`
- `player_id uuid not null references users(id)`
- `invitation_id uuid not null unique references invitations(id)`
- `contact_share_consent_snapshot boolean not null`
- `joined_at timestamptz not null default now()`
- Unique `(game_id, player_id)`

Add indexes for player inbox queries, organizer games, game participants, game status/start time, and sport matching. Use an `updated_at` trigger.

Enable RLS on every table, revoke direct anonymous/authenticated table and function access, and permit privileged operations only through the backend service-role client.

## 4. REST API

All errors use:

```json
{
  "error": {
    "code": "GAME_FULL",
    "message": "This game has no remaining spots.",
    "details": {}
  }
}
```

Endpoints:

- `GET /api/health` — API/database health.
- `GET /api/sports` — active sport options.
- `GET /api/users` — demo persona names, IDs, location labels, and capabilities; never returns phone numbers.
- `POST /api/users/subscriptions` — atomically create a user and selected sports.
- `GET /api/users/:userId/preferences` — return the selected persona’s notification settings with a masked phone.
- `PATCH /api/users/:userId/preferences` — update sports, location, radius, notification consent, or contact-sharing consent.
- `POST /api/users/:userId/unsubscribe` — set `notification_enabled=false`; existing invitations and participations remain intact.
- `POST /api/games` — validate and atomically create a game plus matching invitations; return game and match count.
- `GET /api/games/:gameId` — sanitized game summary.
- `PATCH /api/games/:gameId/status` — organizer marks an open/full game `CANCELLED` or an elapsed game `COMPLETED`; requires matching `organizerId`.
- `GET /api/players/:playerId/invitations` — player inbox with game availability computed from current state.
- `GET /api/invitations/:invitationId?playerId=...` — invitation detail without organizer phone before acceptance.
- `POST /api/invitations/:invitationId/respond` — body `{ "playerId", "response": "ACCEPT" | "DECLINE" }`; invokes the transactional database function.
- `GET /api/organizers/:organizerId/dashboard` — games, counts, status, and consent-filtered participant details.

Response codes:

- `201` for subscription/game creation.
- `200` for reads, updates, acceptance, and decline.
- `400` malformed JSON or unsupported values.
- `404` missing game, invitation, player, or organizer.
- `409` full/not-open game, duplicate join, or already-responded invitation.
- `422` valid JSON that violates business validation.
- `500/503` unexpected or database availability failures.

## 5. Frontend Routes and Components

Routes:

- `/` — polished landing/overview and demo flow explanation.
- `/subscribe` — create or edit player notification preferences and unsubscribe.
- `/games/new` — organizer game form.
- `/inbox` — selected player’s message-style invitation list.
- `/inbox/:invitationId` — invitation conversation and response actions.
- `/join/:invitationId/success` — refresh-safe success screen.
- `/join/:invitationId/unavailable` — full, cancelled, completed, duplicate, or stale-invitation state.
- `/organizer` — selected organizer’s dashboard.
- `*` — branded not-found state.

The persona switcher persists the selected UUID in local storage and labels itself “Demo persona.” It never stores a service key or phone number.

Major shared components are the application shell/navigation, form fields, sport and location pickers, consent controls, status badges, spot meter, invitation message, response actions, participant list, and consistent loading/error/empty-state components.

## 6. Backend Modules

- Controllers translate HTTP requests and service results into response codes.
- Zod validators normalize strings, fictional phone formatting, coordinates, UUIDs, enums, spot counts, radii, and future timestamps.
- `userService` manages subscriptions, preferences, and unsubscribe.
- `gameService` manages lifecycle and organizer dashboard queries.
- `matchingService` invokes the atomic game/matching function and maps its result.
- `invitationService` invokes the response function and converts database outcome codes into API errors.
- Response mappers enforce phone-redaction rules before data leaves the backend.
- Central error middleware handles validation, expected domain errors, Supabase failures, and unknown errors without leaking secrets or SQL details.

## 7. Matching Flow

1. Validate organizer, active sport, future date, spots, coordinates, maximum distance, and consent.
2. Call `create_game_with_invitations(...)`.
3. Inside one PostgreSQL transaction, insert the game and identify candidates who:
   - selected the same sport;
   - have `notification_enabled=true`;
   - are not the organizer;
   - are within both the game’s maximum distance and their own notification radius.
4. Calculate distance using a pure PostgreSQL Haversine expression with Earth radius `6371 km`, clamping floating-point input to avoid invalid trigonometric values.
5. Insert one pending invitation per candidate using the unique game/player constraint.
6. Return the game ID and invitation count only after the transaction commits.
7. Inbox reads render these rows as WhatsApp-style messages; no external messaging occurs.

The effective allowed distance is:

```text
distance <= min(game.max_notification_distance_km,
                player.notification_radius_km)
```

Retries cannot create duplicate invitations.

## 8. Safe Join and Concurrency Strategy

Create a service-role-only PostgreSQL function:

```text
respond_to_invitation(invitation_id, player_id, response)
```

For acceptance, the function:

1. Locks the invitation row and verifies it belongs to the player.
2. Locks the associated game row using `SELECT ... FOR UPDATE`.
3. Rejects missing, declined, already accepted, or otherwise responded invitations.
4. Checks the unique participant relationship to reject duplicate joins.
5. Rejects `CANCELLED`, `COMPLETED`, `FULL`, or non-`OPEN` games.
6. Verifies `available_spots > 0`.
7. Inserts the participant with the player’s contact-consent snapshot.
8. Atomically decrements `available_spots`.
9. Changes the game to `FULL` when the previous count was one.
10. Marks the invitation `ACCEPTED` and sets `responded_at`.
11. Returns a stable outcome code and remaining spot count.

For decline, it conditionally changes only a pending invitation to `DECLINED`.

PostgreSQL executes the function in one transaction. Concurrent final-spot attempts serialize on the game row: exactly one commits; the next observes `FULL` and returns `GAME_FULL`. Database unique constraints remain the final protection against duplicates.

## 9. Contact Consent

- Organizer phone is hidden from invitations before acceptance.
- After acceptance, the player can see it only when `games.organizer_phone_share_consent=true`.
- Organizer always sees participant names, but sees a phone only when:
  - the participant’s join-time consent snapshot is true; and
  - the player’s current contact-sharing consent remains true.
- Revoking player contact consent hides the phone from subsequent dashboard responses.
- Unsubscribing affects only future matching and does not delete existing invitations or participants.
- APIs return `phone: null` and `canViewPhone: false` when redacted; frontend code never attempts to infer or fetch hidden values.
- The seeded demo uses intentionally invalid, clearly fictional numbers such as `+91 00000 10001`.
- Because there is no authentication, persona IDs are not real authorization. README will identify this limitation and state that production contact privacy requires authentication/authorization.

## 10. UI Design System

- Typography: locally bundled Inter for body/UI and Manrope for display headings.
- Background: warm neutral `#F5F7F4`; surfaces `#FFFFFF`; primary text `#14201C`; muted text `#65716C`.
- Primary sports accent: energetic orange `#E4572E`; dark hover `#BD3E1D`.
- Messaging accent: restrained teal `#167D6C`, distinct from WhatsApp branding.
- Semantic colors: green for success, amber for warnings, red for destructive/error states.
- Spacing: 4px base scale using `4, 8, 12, 16, 24, 32, 48, 64`.
- Corners: 8–12px for controls/panels; pills only for statuses and compact filters.
- Cards: white, subtle neutral border, minimal shadow; use panels only to group related content.
- Buttons: 44–48px minimum height, solid primary, quiet secondary, and explicit destructive style; visible keyboard focus.
- Forms: labels above fields, helpful copy below, inline validation, disabled submitting state, and accessible consent controls.
- Navigation: startup-style header on marketing pages; compact SaaS header/side navigation on desktop and bottom navigation on mobile.
- Messaging simulator: conversation list plus chat pane on desktop; stacked navigation on mobile; custom message bubbles and timestamp/status treatment.
- Dashboard: summary strip, game panels, spot meter, participant roster, and lifecycle actions rather than a raw CRUD table.
- Responsive behavior: two-column layouts collapse below approximately 768px, tables become structured cards, forms become single-column, and actions remain thumb-accessible.
- Include deliberate skeleton/loading, empty, success, retry, offline/API-error, full, cancelled, and completed states.

## 11. Sample Data

Seed idempotently with stable UUIDs:

- Demo organizer: Kavya, fictional phone, Koramangala-area location.
- Aman: football, notifications on, 5 km radius, near Pulse Arena.
- Rohit: football, notifications on, 5 km radius, HSR Layout.
- Riya: badminton, notifications on, 5 km radius, nearby.
- Neha: football, notifications on, 10 km radius, Yelahanka/outside the game limit.

Demo game fixture:

- Football
- Pulse Arena, Koramangala
- Approximate coordinates `12.9352, 77.6245`
- Two spots
- Five-kilometre maximum notification distance
- Future date generated/reset for demos

Expected matching is asserted by IDs: Aman and Rohit invited; Riya excluded by sport; Neha excluded by distance. Seed only fictional venue/contact data and document how to reset the demonstration.

## 12. Error and Edge Cases

Cover:

- Invalid UUID, phone, sport, coordinate, radius, date, spot count, or string length.
- Past game time and unsupported status transition.
- Missing organizer/player/game/invitation.
- Notifications disabled or no preferred sports.
- Organizer accidentally matching their own game.
- Exact-radius boundary and malformed Haversine inputs.
- Game creation retry producing duplicate invitations.
- Invitation acceptance after game cancellation, completion, or filling.
- Duplicate acceptance and duplicate participant creation.
- Concurrent final-spot requests.
- Decline after acceptance and acceptance after decline.
- Stale frontend spot count.
- Unsubscribe with existing invitations.
- Consent revocation after joining.
- Database/API outage, timeout, and generic unexpected error.
- Page refresh on success/failure routes.
- Empty inbox/dashboard and games with no matching players.
- Direct frontend attempts to access Supabase, prevented by architecture and environment configuration.

## 13. Ordered Milestones and Verification Gates

1. **Repository and tooling**
   - Create workspaces, Vite/Express apps, lint/test/build scripts, environment examples, and README setup skeleton.
   - Verify clean installs, backend health response, frontend render, lint, tests, and production build.

2. **Database foundation**
   - Add enums, tables, constraints, indexes, timestamps, RLS, grants, and seed data.
   - Run a clean database reset; verify foreign keys, unique constraints, status/spot checks, stable seed IDs, and that anon access is denied.

3. **Atomic database functions**
   - Implement game/matching and invitation-response functions.
   - Verify matching SQL, duplicate-invitation protection, status transitions, duplicate join rejection, and two parallel final-spot attempts yielding one success and one `GAME_FULL`.

4. **Backend foundation**
   - Add configuration validation, Supabase client, middleware, error contract, CORS, and routes.
   - Verify startup fails clearly without secrets, service-role values never appear in responses, unknown routes return JSON, and health checks include database status.

5. **Subscription and preference API**
   - Implement create/read/update/unsubscribe behavior.
   - Verify sport replacement, radius validation, disabled notifications, contact-consent updates, masked phone output, and unsubscribe persistence.

6. **Game creation and matching API**
   - Implement game validation, RPC invocation, lifecycle updates, and sanitized reads.
   - Verify the Pulse Arena fixture invites only Aman and Rohit and that cancelled/completed games reject joining.

7. **Invitation and organizer APIs**
   - Implement inbox, detail, response, dashboard, and consent-aware response mapping.
   - Verify accept/decline behavior, duplicate responses, participant counts, full status, and phone visibility in both consent states.

8. **Frontend design foundation**
   - Implement tokens, typography, application shell, persona switcher, navigation, and reusable feedback/form components.
   - Verify keyboard navigation, focus visibility, mobile/desktop breakpoints, and no generic/default Vite styling remains.

9. **Subscription and game creation screens**
   - Connect forms to the APIs with presets plus optional coordinates.
   - Verify inline validation, loading/retry states, successful persistence, consent copy, and game-created match summary.

10. **Inbox and join experience**
    - Build the messaging simulator, invitation detail, Yes/No actions, and refresh-safe result screens.
    - Verify pending, accepted, declined, full, cancelled, completed, duplicate, loading, and empty states.

11. **Organizer dashboard**
    - Add game summaries, status/spot indicators, participant roster, consent-redacted contacts, cancellation, and completion.
    - Verify dashboard refresh after joins and that hidden phone numbers never appear in network payloads.

12. **End-to-end assessment flow**
    - Reset seed state; create Pulse Arena game; confirm only Aman/Rohit receive invitations; accept both; confirm `FULL`; attempt another and duplicate acceptance.
    - Verify exactly two participants, zero spots, correct invitation statuses, consent behavior, and no negative count under parallel requests.

13. **Quality and handoff**
    - Run unit, API integration, SQL, concurrency, accessibility smoke, responsive, lint, and production-build checks.
    - Complete README with setup, migrations, environment boundaries, demo steps, architecture rationale, API summary, concurrency explanation, and the explicit no-auth prototype limitation.

## Assumptions

- The workspace is currently empty and is not yet a Git repository.
- npm workspaces will coordinate frontend and backend scripts without adding heavier monorepo tooling.
- Bangalore location presets plus optional latitude/longitude entry are sufficient; no maps or geocoding API will be introduced.
- The seeded organizer/persona switcher is the agreed no-auth interaction model.
- Existing invitations remain actionable after unsubscribe because unsubscribe affects future notifications only.
- Games are lifecycle-managed with statuses and are not hard-deleted.
- Real WhatsApp, authentication, payments, maps, background jobs, and multi-tenant administration are out of scope.
