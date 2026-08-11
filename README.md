# PlayNear

PlayNear is a full-stack assessment prototype that helps an organizer fill the remaining spots in an already-booked sports game. Opted-in players are matched by sport and geographic distance, receive a PlayNear message-style invitation, and can accept or decline. PostgreSQL owns matching, capacity, and final-spot correctness.

## Problem and solution

Organizers often have a venue and most of a lineup, but no reliable way to find the last few interested players nearby. PlayNear lets an organizer create a game manually or extract a draft from natural language, then notifies only eligible fictional demo players. Players remain in control of notification and contact-sharing consent.

Key capabilities:

- player subscriptions, preferences, unsubscribe, and explicit consent;
- structured and AI-assisted game creation with a mandatory review step;
- an alternate WhatsApp Web-inspired ABC Sports chat for natural-language or guided game creation;
- same-sport, two-radius geographic matching in PostgreSQL;
- classic and WhatsApp-style notification simulators with in-thread Yes/No responses;
- transactional, concurrency-safe joining and duplicate prevention;
- specific full, cancelled, completed, joined, and declined states;
- organizer dashboard with capacity, roster, invitation, privacy, and lifecycle state;
- stable demo personas, repeatable reset SQL, API tests, SQL tests, and browser QA.

## Architecture

```mermaid
flowchart LR
    Browser[React + Vite] -->|REST /api| API[Express]
    API -->|service role, server only| DB[(Supabase PostgreSQL)]
    API -->|optional extraction| LLM[Gemini or DeepSeek]
    DB --> Rules[matching + transactional joining]
    LLM -->|validated draft only| API
```

The browser never connects to Supabase or an LLM directly. Express is the only holder of the Supabase service-role and provider credentials. The AI endpoint only returns a structured draft; the organizer reviews and edits it, explicitly chooses contact consent, and then submits the normal game API.

## Tech stack

- Frontend: React 19, React Router, Vite, plain responsive CSS
- Backend: Node.js 22, Express 5, Zod, Supabase JavaScript client
- Database: hosted Supabase PostgreSQL, SQL migrations/RPCs/RLS
- AI: Google GenAI SDK or native DeepSeek JSON request behind one provider interface
- Testing: Node test runner, Supertest, rollback-safe SQL checks, Playwright

## Project structure

```text
frontend/                 React application and Playwright browser checks
backend/src/              Express routes, controllers, services, validation
backend/scripts/          live final-spot concurrency verifier
backend/test/             mocked API/service integration tests
supabase/migrations/      ordered schema, security, and RPC migrations
supabase/tests/           rollback-safe database verification
supabase/seed.sql         repeatable fictional baseline
supabase/reset_demo.sql   assessment-only deterministic reset
DEMO.md                   concise screen-recording sequence
ASSESSMENT_CHECKLIST.md   requirement-to-implementation map
```

## Local setup

Prerequisites:

- Node.js 22.12 or newer
- npm 9 or newer
- a dedicated hosted Supabase project

1. Clone the repository and enter it:

```bash
git clone https://github.com/YOUR_GITHUB_USERNAME/playnear.git
cd playnear
```

2. Install both frontend and backend dependencies from the repository root:

```bash
npm install
```

3. Create the local environment files:

```bash
cp frontend/.env.example frontend/.env
cp backend/.env.example backend/.env
```

`frontend/.env` should contain:

```dotenv
VITE_API_BASE_URL=http://localhost:5000/api
```

4. Open `backend/.env` and configure:

```dotenv
PORT=5000
FRONTEND_ORIGIN=http://localhost:5173
SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
SUPABASE_SERVICE_ROLE_KEY=YOUR_BACKEND_ONLY_SERVICE_ROLE_KEY

# Optional AI extraction
LLM_PROVIDER=gemini
GEMINI_API_KEY=
GEMINI_MODEL=
DEEPSEEK_API_KEY=
DEEPSEEK_MODEL=
```

Use the Supabase **HTTP Project URL**, such as `https://project-ref.supabase.co`. Do not use the `postgresql://...` database connection string as `SUPABASE_URL`; the Supabase JavaScript client cannot use it. `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are required to start the API.

AI extraction is optional: select `gemini` or `deepseek` and configure that provider's key and model. If AI is unavailable, guided and structured game creation continue to work. Never put the service-role or LLM credentials in `frontend/.env`.

5. Apply the database migrations and seed described in [Database setup](#database-setup).

6. Start the frontend and backend together from the repository root:

```bash
npm run dev
```

7. Open `http://localhost:5173`. The API runs at `http://localhost:5000`; verify it with:

```bash
curl http://localhost:5000/api/health
```

## Database setup

Open the hosted Supabase SQL Editor and run these files in order:

1. `supabase/migrations/001_types_and_tables.sql`
2. `supabase/migrations/002_indexes_and_security.sql`
3. `supabase/migrations/003_game_functions.sql`
4. `supabase/migrations/004_invitation_response.sql`
5. `supabase/migrations/005_user_subscription_functions.sql`
6. `supabase/seed.sql`

The migrations create enums, tables, checks, foreign keys, indexes, update triggers, RLS, restricted grants, matching/game creation, invitation response, and atomic subscription/preference RPCs. Browser-facing `anon` and `authenticated` roles receive no application-table access or business-RPC execution. The backend uses `service_role`.

For a clean assessment demo, run `supabase/reset_demo.sql`. It deletes games (cascading to invitations and participants), removes non-seeded fictional users, and restores the five stable personas and their exact preferences. It does not drop or recreate schema. Use it only in the dedicated prototype database.

More database instructions are in [`supabase/README.md`](supabase/README.md).

## Data model

```mermaid
erDiagram
    SPORTS ||--o{ USER_SPORTS : selected_by
    USERS ||--o{ USER_SPORTS : prefers
    USERS ||--o{ GAMES : organizes
    SPORTS ||--o{ GAMES : classifies
    GAMES ||--o{ INVITATIONS : sends
    USERS ||--o{ INVITATIONS : receives
    GAMES ||--o{ PARTICIPANTS : contains
    USERS ||--o{ PARTICIPANTS : joins
    INVITATIONS ||--o| PARTICIPANTS : creates
```

- `sports`: active supported sports and stable slugs.
- `users`: fictional profile, broad coordinates, radii, and consent flags.
- `user_sports`: many-to-many sport preferences.
- `games`: organizer, sport, venue, time, radius, capacity, status, and organizer consent snapshot.
- `invitations`: one per `(game_id, player_id)` with pending/accepted/declined state.
- `participants`: one per `(game_id, player_id)` and per invitation, plus join-time contact consent snapshot.

Checks prevent negative capacity and enforce `OPEN => available_spots > 0` and `FULL => available_spots = 0`. Unique constraints provide final duplicate protection for invitations and participants.

## Matching and distance

`create_game_with_invitations` creates the game and all invitations in one PostgreSQL transaction. A player is eligible only when:

- the player selected the same active sport;
- notifications are enabled;
- the player is not the organizer; and
- `distance_km <= LEAST(game_radius_km, player_notification_radius_km)`.

`calculate_distance_km` uses the Haversine formula with a 6,371 km Earth radius and clamps the floating-point intermediate value before `asin`. Matching remains in PostgreSQL rather than React or Express, so every client uses one source of truth.

## Final-spot concurrency

`respond_to_invitation` locks the invitation and then the game row with `FOR UPDATE` inside PostgreSQL. Concurrent attempts for the same final spot serialize:

1. the first transaction observes `OPEN`, inserts one participant, decrements to zero, accepts the invitation, and changes the game to `FULL`;
2. the next transaction acquires the lock, observes `FULL`/zero spots, and returns `GAME_FULL` without inserting or decrementing.

The capacity check and update are in the same transaction. Unique participant constraints add protection against duplicate requests. Run the live verifier with:

```bash
npm run test:concurrency
```

It creates a temporary one-spot fixture for Aman and Rohit, starts both acceptance RPCs together, asserts exactly `ACCEPTED + GAME_FULL`, verifies one participant/zero spots/`FULL`/one accepted invitation, and deletes the fixture in `finally`. It requires the backend Supabase credentials and a reset seeded baseline.

## AI extraction

The flow is intentionally review-first:

```text
natural-language description
  -> POST /api/ai/parse-game
  -> selected Gemini or DeepSeek provider
  -> server-side Zod validation and normalization
  -> editable React form
  -> explicit organizer consent choice
  -> POST /api/games
  -> PostgreSQL matching
```

The provider receives active sport slugs and time context for `Asia/Kolkata`. It returns fields equivalent to `sport`, `venueName`, `locationLabel`, `startsAt`, `availableSpots`, `maxNotificationDistanceKm`, confidence, and `missingFields`. Unsupported sports and absent details remain missing; the server does not trust JSON mode alone. The model returns a location label, never coordinates. React resolves only known Bangalore presets. Organizer phone-sharing consent is never sent to or inferred by the LLM.

Provider selection changes only backend environment variables. No frontend change is required. Provider failures are mapped to controlled API errors and the structured form remains available.

## WhatsApp-style alternate experience

Open `http://localhost:5173/whatsapp` or select **Try WhatsApp-style demo** on the landing page. This standalone interface preserves the classic PlayNear routes while presenting the same game and invitation APIs as one fictional **ABC Sports** business conversation.

- Organizers can send one natural-language game description or use sequential quick replies for sport, venue, location, date, time, capacity, radius, and contact consent.
- Both paths end at an editable review card. The normal `POST /api/games` request runs only after explicit confirmation.
- Players receive their real PlayNear invitations in the same thread and accept or decline without leaving the conversation.
- Connected matching players receive a payload-free Server-Sent Events invalidation immediately after the database commits a new game and its invitations. REST remains the source of truth, with a 10-second visible-tab refresh fallback while SSE is disconnected.
- Meaningful quick replies and typed choices are preserved as outgoing chat bubbles before ABC Sports asks the next question.
- Long threads have an independent visible scrollbar, keyboard and touch scrolling, smart near-bottom following, and a new-invitation jump button that preserves the reading position when the player has scrolled upward.
- Accepted players see the organizer's full phone only when the game contains explicit organizer sharing consent; pending and declined cards never receive it.
- Invitations are loaded from the API. Only an unfinished non-contact game draft and safe display-only organizer transcript are stored per persona in browser `sessionStorage`.
- Persona changes remount the conversation and clear all prior invitation/contact projections before loading the next player.

This is a responsive in-app assessment simulation, not a WhatsApp Business API integration. It uses ABC Sports and PlayNear branding, does not use the WhatsApp logo, and sends no external messages.

## Contact privacy and consent

- User-list responses omit phone numbers.
- Preference responses contain only a masked phone.
- Pending/declined invitation responses do not include organizer phone data.
- An accepted player receives the organizer's full phone only if the organizer consented.
- An organizer receives a masked participant phone only if both the join-time consent snapshot and the player's current consent are true.
- Hidden phone fields are `null` or omitted by Express; CSS is never the privacy boundary.
- Unsubscribe disables future matching but preserves existing invitations, participants, and history.

This prototype intentionally has no authentication. IDs select fictional demo identities and are not authorization. Real deployment must add authentication and per-resource authorization before exposing contact data.

## Demo personas

The stable profiles prove matching, rather than merely making the UI look populated:

- Kavya — organizer; notifications disabled; no seeded sport preference.
- Aman — football, notifications enabled, near Pulse Arena, within 5 km.
- Rohit — football, notifications enabled, within 5 km.
- Riya — nearby but badminton, so excluded from the football game.
- Neha — football and notifications enabled, but outside the demo game's 5 km radius.

All names, phone numbers, and profile data are fictional. Coordinates represent broad Bangalore neighborhoods, not residences.

## Run the application

After the one-time setup, start both development servers with:

```bash
npm run dev
```

The frontend runs at `http://localhost:5173`; the API runs at `http://localhost:5000`. Check live readiness:

```bash
curl http://localhost:5000/api/health
```

Main demo routes:

- Classic experience: `http://localhost:5173/`
- WhatsApp-style alternate experience: `http://localhost:5173/whatsapp`

Build and preview production assets:

```bash
npm run build
npm run start
```

If you prefer separate terminals, run `npm run dev:backend` in one and `npm run dev:frontend` in the other.

## API summary

| Method | Route | Purpose |
| --- | --- | --- |
| GET | `/api/health` | API/database readiness |
| GET | `/api/sports` | active sports |
| GET | `/api/users` | safe demo-persona list |
| POST | `/api/users/subscriptions` | atomic fictional subscription |
| GET | `/api/users/:userId/preferences` | masked preferences |
| PATCH | `/api/users/:userId/preferences` | atomic preference replacement |
| POST | `/api/users/:userId/unsubscribe` | stop future invitations |
| POST | `/api/games` | validated game creation and matching |
| GET | `/api/games/:gameId` | game summary |
| PATCH | `/api/games/:gameId/status` | cancel/complete lifecycle |
| GET | `/api/players/:playerId/invitations` | safe inbox list |
| GET | `/api/players/:playerId/invitation-events` | payload-free SSE invitation invalidation stream |
| GET | `/api/invitations/:invitationId?playerId=...` | player-scoped invitation detail |
| POST | `/api/invitations/:invitationId/respond` | atomic accept/decline |
| GET | `/api/organizers/:organizerId/dashboard` | games, counts, and privacy-safe roster |
| POST | `/api/ai/parse-game` | validated extraction draft only |

## Verification commands

```bash
npm install                 # workspace install and lock consistency
npm test                    # backend Node/Supertest tests
npm run build               # frontend production build + backend syntax checks
npm run test:e2e            # Playwright mocked-API browser checks
npm run test:concurrency    # live hosted-Postgres final-spot race
```

Install a Playwright browser once if needed:

```bash
npx playwright install --with-deps chromium
```

## Publish this repository to GitHub

Create a new empty GitHub repository named `playnear` without adding a README, license, or `.gitignore`, then run these commands from this project directory:

```bash
git branch -M main
git remote add origin https://github.com/YOUR_GITHUB_USERNAME/playnear.git
git push -u origin main
```

For SSH authentication, use `git@github.com:YOUR_GITHUB_USERNAME/playnear.git` instead. If `origin` already exists, replace it safely with:

```bash
git remote set-url origin https://github.com/YOUR_GITHUB_USERNAME/playnear.git
git push -u origin main
```

The real `backend/.env` and `frontend/.env` files are ignored. Commit only the supplied `.env.example` templates and never paste service-role or AI keys into GitHub.

The SQL Editor checks are:

- `supabase/tests/matching.sql`
- `supabase/tests/invitation_response.sql`
- `supabase/tests/user_subscriptions.sql`

They wrap changes in a transaction and finish with `ROLLBACK`. A manual two-session alternative for observing the lock is in `supabase/tests/invitation_concurrency.md`.

## Prototype limitations

- no authentication or production authorization;
- fictional demo identities and phones;
- classic and WhatsApp-style in-app simulators, not Meta WhatsApp/Twilio/push delivery;
- the invitation event hub is in-memory and intended for this assessment's single Express process, not multi-instance deployment;
- preset Bangalore neighborhood coordinates, not maps/geocoding;
- hosted Supabase migrations are applied through SQL Editor;
- no provider rate limiting or production abuse controls;
- AI extraction requires a configured external provider, but manual creation does not.

See [`DEMO.md`](DEMO.md) for the recording sequence and [`ASSESSMENT_CHECKLIST.md`](ASSESSMENT_CHECKLIST.md) for the requirement map.
