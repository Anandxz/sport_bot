begin;

-- This partial index keeps the future notification-matching candidate lookup
-- focused on opted-in users.
create index users_notification_enabled_idx
  on public.users (notification_enabled)
  where notification_enabled = true;

-- The user_sports primary key starts with user_id, so this reverse-direction
-- index is required for finding all users interested in one sport.
create index user_sports_sport_id_idx
  on public.user_sports (sport_id);

create index games_organizer_id_idx
  on public.games (organizer_id);

create index games_sport_id_idx
  on public.games (sport_id);

create index games_status_idx
  on public.games (status);

create index games_starts_at_idx
  on public.games (starts_at);

-- This composite index serves the player inbox and also covers lookups by
-- player_id alone. The unique (game_id, player_id) constraint already covers
-- invitation lookups by game_id.
create index invitations_player_status_created_at_idx
  on public.invitations (player_id, status, created_at desc);

-- The unique (game_id, player_id) constraint already supports participant
-- lookups by game_id, while this index supports a player's joined games.
create index participants_player_id_idx
  on public.participants (player_id);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger users_set_updated_at
before update on public.users
for each row
execute function public.set_updated_at();

create trigger games_set_updated_at
before update on public.games
for each row
execute function public.set_updated_at();

create trigger invitations_set_updated_at
before update on public.invitations
for each row
execute function public.set_updated_at();

-- Security boundary: the React application talks only to Express. There are
-- intentionally no anon/authenticated RLS policies because this prototype has
-- no end-user authentication and its contact data must not be publicly readable.
alter table public.sports enable row level security;
alter table public.users enable row level security;
alter table public.user_sports enable row level security;
alter table public.games enable row level security;
alter table public.invitations enable row level security;
alter table public.participants enable row level security;

revoke all privileges
  on table
    public.sports,
    public.users,
    public.user_sports,
    public.games,
    public.invitations,
    public.participants
  from public, anon, authenticated;

revoke all privileges
  on sequence public.sports_id_seq
  from public, anon, authenticated;

revoke all privileges
  on function public.set_updated_at()
  from public, anon, authenticated;

-- Only the backend's server-side service-role client receives direct data
-- privileges. Supabase's service_role also bypasses RLS by design.
grant select, insert, update, delete
  on table
    public.sports,
    public.users,
    public.user_sports,
    public.games,
    public.invitations,
    public.participants
  to service_role;

grant usage, select
  on sequence public.sports_id_seq
  to service_role;

grant execute
  on function public.set_updated_at()
  to service_role;

comment on table public.users is
  'Private PlayNear profiles; accessible through the Express backend only.';
comment on table public.invitations is
  'Private game invitations; accessible through the Express backend only.';
comment on table public.participants is
  'Private game participation and consent snapshots; accessible through the Express backend only.';

commit;
