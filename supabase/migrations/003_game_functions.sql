begin;

-- Calculate the great-circle distance between two latitude/longitude points.
-- The Haversine intermediate value is clamped to [0, 1] so floating-point
-- rounding cannot push the ASIN argument outside its valid domain.
create or replace function public.calculate_distance_km(
  p_lat1 double precision,
  p_lon1 double precision,
  p_lat2 double precision,
  p_lon2 double precision
)
returns double precision
language sql
immutable
strict
parallel safe
set search_path = ''
as $$
  select 6371.0 * 2.0 * asin(
    sqrt(
      least(
        1.0,
        greatest(
          0.0,
          power(sin(radians(p_lat2 - p_lat1) / 2.0), 2.0)
          + cos(radians(p_lat1))
            * cos(radians(p_lat2))
            * power(sin(radians(p_lon2 - p_lon1) / 2.0), 2.0)
        )
      )
    )
  );
$$;

comment on function public.calculate_distance_km(
  double precision,
  double precision,
  double precision,
  double precision
) is
  'Returns the Haversine distance in kilometres between two valid coordinates.';

-- A call to this function is one PostgreSQL statement and therefore one
-- transaction: the game and all matching invitations commit or roll back
-- together. It intentionally runs with the caller's privileges; only the
-- backend service role is granted EXECUTE below.
create or replace function public.create_game_with_invitations(
  p_organizer_id uuid,
  p_sport_id smallint,
  p_venue_name text,
  p_location_label text,
  p_latitude double precision,
  p_longitude double precision,
  p_starts_at timestamptz,
  p_initial_spots smallint,
  p_max_notification_distance_km numeric,
  p_organizer_phone_share_consent boolean default false
)
returns table (
  game_id uuid,
  invitation_count integer
)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_game_id uuid;
  v_invitation_count integer;
  v_sport_is_active boolean;
begin
  perform 1
  from public.users as organizer
  where organizer.id = p_organizer_id;

  if not found then
    raise exception using
      errcode = 'P0001',
      message = 'ORGANIZER_NOT_FOUND';
  end if;

  select sport.is_active
  into v_sport_is_active
  from public.sports as sport
  where sport.id = p_sport_id;

  if not found then
    raise exception using
      errcode = 'P0001',
      message = 'SPORT_NOT_FOUND';
  end if;

  if not v_sport_is_active then
    raise exception using
      errcode = 'P0001',
      message = 'SPORT_INACTIVE';
  end if;

  if p_initial_spots is null or p_initial_spots <= 0 then
    raise exception using
      errcode = 'P0001',
      message = 'INVALID_INITIAL_SPOTS';
  end if;

  if p_max_notification_distance_km is null
     or p_max_notification_distance_km <= 0 then
    raise exception using
      errcode = 'P0001',
      message = 'INVALID_NOTIFICATION_DISTANCE';
  end if;

  if p_starts_at is null or p_starts_at <= now() then
    raise exception using
      errcode = 'P0001',
      message = 'GAME_START_MUST_BE_FUTURE';
  end if;

  insert into public.games (
    organizer_id,
    sport_id,
    venue_name,
    location_label,
    latitude,
    longitude,
    starts_at,
    initial_spots,
    available_spots,
    max_notification_distance_km,
    organizer_phone_share_consent,
    status
  )
  values (
    p_organizer_id,
    p_sport_id,
    btrim(p_venue_name),
    btrim(p_location_label),
    p_latitude,
    p_longitude,
    p_starts_at,
    p_initial_spots,
    p_initial_spots,
    p_max_notification_distance_km,
    coalesce(p_organizer_phone_share_consent, false),
    'OPEN'
  )
  returning id into v_game_id;

  insert into public.invitations (game_id, player_id, status)
  select
    v_game_id,
    candidate.player_id,
    'PENDING'
  from (
    select distinct
      player.id as player_id,
      player.notification_radius_km,
      public.calculate_distance_km(
        p_latitude,
        p_longitude,
        player.latitude,
        player.longitude
      ) as distance_km
    from public.users as player
    inner join public.user_sports as preference
      on preference.user_id = player.id
     and preference.sport_id = p_sport_id
    where player.notification_enabled = true
      and player.id <> p_organizer_id
  ) as candidate
  where candidate.distance_km <= least(
    p_max_notification_distance_km::double precision,
    candidate.notification_radius_km::double precision
  )
  on conflict on constraint invitations_game_player_unique do nothing;

  get diagnostics v_invitation_count = row_count;

  return query
  select v_game_id, v_invitation_count;
end;
$$;

comment on function public.create_game_with_invitations(
  uuid,
  smallint,
  text,
  text,
  double precision,
  double precision,
  timestamptz,
  smallint,
  numeric,
  boolean
) is
  'Atomically creates an OPEN game and PENDING invitations for eligible nearby players.';

-- PostgreSQL grants function execution to PUBLIC by default. These RPCs are
-- backend-only and must not be callable with browser-facing Supabase roles.
revoke execute on function public.calculate_distance_km(
  double precision,
  double precision,
  double precision,
  double precision
) from public, anon, authenticated;

revoke execute on function public.create_game_with_invitations(
  uuid,
  smallint,
  text,
  text,
  double precision,
  double precision,
  timestamptz,
  smallint,
  numeric,
  boolean
) from public, anon, authenticated;

grant execute on function public.calculate_distance_km(
  double precision,
  double precision,
  double precision,
  double precision
) to service_role;

grant execute on function public.create_game_with_invitations(
  uuid,
  smallint,
  text,
  text,
  double precision,
  double precision,
  timestamptz,
  smallint,
  numeric,
  boolean
) to service_role;

commit;
