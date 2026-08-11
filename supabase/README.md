# Supabase database setup

PlayNear uses a hosted Supabase PostgreSQL project. Local Supabase, Docker, and the Supabase CLI are not required for the basic assessment setup.

## Apply the schema

1. Create or open the hosted project in the Supabase dashboard.
2. Open **SQL Editor**.
3. Run each migration as a separate query, in this exact order:
   1. `migrations/001_types_and_tables.sql`
   2. `migrations/002_indexes_and_security.sql`
   3. `migrations/003_game_functions.sql`
   4. `migrations/004_invitation_response.sql`
   5. `migrations/005_user_subscription_functions.sql`
4. Run `seed.sql` after all migrations succeed.

The seed is repeatable and uses stable UUIDs plus fictional Bangalore persona data. Rerunning it restores the five personas and their exact sport preferences, but intentionally does not remove games or extra fictional users.

For a fully clean assessment baseline, run `reset_demo.sql`. It removes all prototype games (cascading to invitations and participants), removes non-seeded fictional users, and restores the stable personas/preferences. It does not drop schema. Use it only in the dedicated no-auth assessment database, not in a project containing real data.

## Backend credentials

From **Project Settings → API**, copy the project URL and backend-only `service_role` secret into `backend/.env`:

```dotenv
SUPABASE_URL=your-project-url
SUPABASE_SERVICE_ROLE_KEY=your-service-role-secret
```

Never place `SUPABASE_SERVICE_ROLE_KEY` in `frontend/.env`, source code, SQL, or committed files. The frontend environment contains only its Express API location:

```dotenv
VITE_API_BASE_URL=http://localhost:5000/api
```

All tables have RLS enabled without anonymous or authenticated policies. The intended data path is React → Express → Supabase, with the service role used only by the backend.

## Game creation and matching

`003_game_functions.sql` adds:

- `calculate_distance_km(...)`, a pure PostgreSQL Haversine calculation using a 6,371 km Earth radius and a clamped intermediate value.
- `create_game_with_invitations(...)`, which atomically creates an `OPEN` game and its `PENDING` invitations.

Eligible players must have notifications enabled, prefer the same sport, not be the organizer, and satisfy:

```text
distance_km <= LEAST(game maximum radius, player notification radius)
```

Both functions use caller privileges and can be executed only by `service_role`; they are not available to `PUBLIC`, `anon`, or `authenticated`.

After applying migrations and the seed, run `tests/matching.sql` as one SQL Editor query. It verifies the seeded Pulse Arena scenario, Haversine distances, both effective-radius limits, organizer exclusion, validation errors, and duplicate-free invitations. The test ends with `ROLLBACK`, so it leaves no games, invitations, preference changes, or test users behind.

## Invitation responses and safe joining

`004_invitation_response.sql` adds `respond_to_invitation(invitation_id, player_id, response)`. It supports `ACCEPT` and `DECLINE` and returns stable outcome codes for expected business rejections. It never returns phone numbers.

Acceptance locks the invitation first and then the game with `FOR UPDATE`. It checks participation and game state, snapshots the player's current contact-sharing consent, inserts one participant, decrements one spot, transitions the last spot to `FULL`, and marks the invitation accepted—all in one transaction. Database uniqueness constraints remain the final duplicate protection. Decline changes only the pending invitation status and response timestamp.

Final-spot correctness belongs to PostgreSQL rather than React: competing acceptances serialize on the game row, so one can take the last spot and the next receives `GAME_FULL` without decrementing below zero.

Run `tests/invitation_response.sql` for rollback-safe functional verification. Follow `tests/invitation_concurrency.md` in two hosted SQL Editor sessions for a true parallel final-spot check, then run its targeted cleanup query.

With backend credentials configured, the repeatable command-line concurrency check is:

```bash
npm run test:concurrency
```

It creates a one-spot game, starts Aman and Rohit's acceptance RPCs concurrently, asserts one `ACCEPTED` and one `GAME_FULL`, verifies the final row counts/status, and deletes its fixture.

## User subscriptions and preferences

`005_user_subscription_functions.sql` adds backend-only RPCs for creating a user with selected active sports and for updating a profile with optional atomic sport replacement. Duplicate phones remain protected by the table's unique constraint. Both RPCs use caller privileges and are executable only by `service_role`.

Run `tests/user_subscriptions.sql` after migration `005` and the seed. It verifies atomic user creation, exact sport replacement, invalid-sport rollback, duplicate-phone rejection, and function permissions, then rolls everything back.

`tests/matching.sql` also disables Aman's notifications inside its rolled-back transaction and verifies that an existing invitation remains while a newly created game excludes him.

The Supabase CLI may be adopted later as an optional migration workflow, but it is not part of this hosted-first milestone.
