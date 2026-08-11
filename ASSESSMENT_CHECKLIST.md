# PlayNear assessment checklist

## Product and routes

- [x] Landing page explains the booked-venue/missing-player problem — `/`
- [x] Player subscription and preference editing — `/subscribe`
- [x] Structured game creation — `/games/new`, **Enter details**
- [x] AI-assisted reviewed draft — `/games/new`, **Describe it**
- [x] Player invitation inbox — `/inbox`
- [x] PlayNear message-style invitation and Yes/No — `/inbox/:invitationId`
- [x] Contextual join success — `/join/:invitationId/success`
- [x] Full/cancelled/completed/stale outcomes — `/join/:invitationId/unavailable`
- [x] Organizer games, roster, capacity, contact state, and lifecycle — `/organizer`
- [x] Standalone WhatsApp Web-inspired ABC Sports experience — `/whatsapp`
- [x] One-thread natural-language and sequential quick-reply game creation
- [x] In-thread invitation accept/decline, lifecycle failures, and consented organizer contact
- [x] Real-time targeted invitation invalidation with disconnected SSE refresh fallback
- [x] Every meaningful creation/response choice persists as a safe outgoing chat message
- [x] Smart long-thread scrolling, visible scrollbar, preserved reading position, and newest-invitation jump
- [x] Per-persona session draft/transcript restoration without storing invitation/contact data
- [x] Persisted demo-persona switcher and responsive desktop/mobile navigation
- [x] Catch-all 404 and remote loading/error/empty/retry states
- [x] No required Coming Soon route or dead CTA

## Matching and database integrity

- [x] Same active sport — `create_game_with_invitations`
- [x] Notifications must be enabled — `create_game_with_invitations`
- [x] Organizer excluded — `create_game_with_invitations`
- [x] Safe Haversine calculation — `calculate_distance_km`
- [x] `distance <= LEAST(game radius, player radius)` — migration 003 + `tests/matching.sql`
- [x] Unique `(game_id, player_id)` invitation — table constraint
- [x] Unique `(game_id, player_id)` participant — table constraint
- [x] Non-negative capacity and OPEN/FULL consistency — table checks
- [x] Atomic game + invitation creation — PostgreSQL RPC
- [x] Atomic profile + exact sport replacement — PostgreSQL RPCs
- [x] RLS enabled and browser roles denied table/business-RPC access — migration 002 onward
- [x] Five deterministic fictional personas — `seed.sql`
- [x] Clean assessment reset without schema drop — `reset_demo.sql`

## Invitation safety

- [x] Invitation and game rows locked in one database transaction — `respond_to_invitation`
- [x] Final spot produces one participant, zero spots, and `FULL`
- [x] True concurrent regression command — `npm run test:concurrency`
- [x] Duplicate accept cannot add/decrement twice — RPC + SQL/API tests
- [x] Decline persists without participant or capacity change — RPC + SQL/API tests
- [x] Cancelled and completed games reject joins with specific outcomes
- [x] React disabled buttons are UX only; database remains the correctness boundary

## Privacy and unsubscribe

- [x] User list omits phones
- [x] Preference phone is masked
- [x] Organizer phone omitted before successful acceptance
- [x] Accepted player sees the full organizer phone only when the organizer consented
- [x] Organizer sees only consent-permitted masked participant phone
- [x] Hidden phones are `null`/omitted by Express, not merely hidden by CSS
- [x] Unsubscribe stops future matching and preserves history
- [x] Persona-switch browser test verifies previous contact is cleared
- [x] WhatsApp-style persona switch clears accepted contact before loading the next thread
- [x] SSE events carry no invitation, game, player, participant, or phone payload

## AI safety

- [x] Browser calls Express, never a provider directly
- [x] Gemini and DeepSeek share one service contract; environment selects provider
- [x] Provider model names are environment configuration
- [x] Structured output is independently normalized/validated with Zod
- [x] Missing venue/location/radius remain missing; unsupported sport is not remapped
- [x] Distinguishes player count from distance (`5 players within 3km`)
- [x] LLM returns location label only; React resolves preset coordinates
- [x] Phone-sharing consent is never inferred by AI
- [x] AI output never writes to Supabase or creates a game
- [x] Provider/network failure keeps manual creation available
- [x] Asia/Kolkata time context and centralized IST form/display conversion

## Engineering quality

- [x] Root install/dev/build/test scripts
- [x] Backend Node/Supertest coverage for health, routes, privacy, lifecycle, and AI
- [x] Rollback-safe SQL checks for matching, invitation response, and subscriptions
- [x] Playwright renders every major screen at 1440/1024/768/390 without page overflow
- [x] Playwright exercises AI review/explicit consent/create and persona privacy transition
- [x] Playwright covers WhatsApp natural-language/guided creation, response outcomes, AI fallback, and draft restoration
- [x] Playwright covers live matching delivery, nonmatching isolation, stream cleanup/fallback, message sequencing, and smart scrolling
- [x] Semantic labels, visible focus, keyboard persona menu, dialog focus trap/restore
- [x] Secrets are backend-only; `.env` files, dependencies, builds, and test outputs ignored
- [x] README documents architecture, data, setup, API, privacy, AI, tests, and limitations
- [x] `DEMO.md` provides the recording sequence

## Environment-dependent verification

The implementation and repeatable checks above are present. Before submission, run the SQL files and primary/secondary demo flows against the evaluator's hosted Supabase project. A real Gemini/DeepSeek result requires that provider's key/model. Record those executions honestly; mocked provider/API tests do not substitute for live credentials.
