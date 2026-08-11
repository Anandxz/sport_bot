-- Prerequisites: run migrations 001-003 and seed.sql before this file.
-- Everything below is rolled back, including the game, invitations, temporary
-- radius-test players, and temporary preference changes.
begin;

do $$
declare
  v_distance_function oid := to_regprocedure(
    'public.calculate_distance_km(double precision,double precision,double precision,double precision)'
  );
  v_create_function oid := to_regprocedure(
    'public.create_game_with_invitations(uuid,smallint,text,text,double precision,double precision,timestamp with time zone,smallint,numeric,boolean)'
  );
begin
  if v_distance_function is null or v_create_function is null then
    raise exception 'Permission test failed: expected game functions were not found';
  end if;

  if has_function_privilege('anon', v_distance_function, 'EXECUTE')
     or has_function_privilege('authenticated', v_distance_function, 'EXECUTE')
     or has_function_privilege('anon', v_create_function, 'EXECUTE')
     or has_function_privilege('authenticated', v_create_function, 'EXECUTE') then
    raise exception 'Permission test failed: a browser-facing role can execute a game function';
  end if;

  if not has_function_privilege('service_role', v_distance_function, 'EXECUTE')
     or not has_function_privilege('service_role', v_create_function, 'EXECUTE') then
    raise exception 'Permission test failed: service_role cannot execute a game function';
  end if;
end;
$$;

-- Make the organizer otherwise eligible so the exclusion assertion proves the
-- explicit player.id <> organizer condition rather than relying on preferences.
update public.users
set notification_enabled = true,
    notification_radius_km = 10
where id = '10000000-0000-4000-8000-000000000001';

insert into public.user_sports (user_id, sport_id)
select
  '10000000-0000-4000-8000-000000000001'::uuid,
  sport.id
from public.sports as sport
where sport.slug = 'football'
on conflict (user_id, sport_id) do nothing;

-- Synthetic users prove each side of the effective-radius LEAST() rule through
-- the real matching function, not only through arithmetic assertions.
insert into public.users (
  id,
  name,
  phone,
  latitude,
  longitude,
  location_label,
  notification_radius_km,
  notification_enabled,
  contact_sharing_consent
)
values
  (
    '20000000-0000-4000-8000-000000000001',
    'Radius Three Test Player',
    '+91 00000 20001',
    12.9712,
    77.6245,
    'Fictional 4 km test point',
    3,
    true,
    false
  ),
  (
    '20000000-0000-4000-8000-000000000002',
    'Radius Ten Test Player',
    '+91 00000 20002',
    12.9892,
    77.6245,
    'Fictional 6 km test point',
    10,
    true,
    false
  )
on conflict (id) do update
set
  name = excluded.name,
  phone = excluded.phone,
  latitude = excluded.latitude,
  longitude = excluded.longitude,
  location_label = excluded.location_label,
  notification_radius_km = excluded.notification_radius_km,
  notification_enabled = excluded.notification_enabled,
  contact_sharing_consent = excluded.contact_sharing_consent;

insert into public.user_sports (user_id, sport_id)
select test_player.user_id, sport.id
from (
  values
    ('20000000-0000-4000-8000-000000000001'::uuid),
    ('20000000-0000-4000-8000-000000000002'::uuid)
) as test_player (user_id)
cross join public.sports as sport
where sport.slug = 'football'
on conflict (user_id, sport_id) do nothing;

do $$
declare
  v_distance double precision;
begin
  v_distance := public.calculate_distance_km(12.9352, 77.6245, 12.9352, 77.6245);
  if abs(v_distance) > 0.000001 then
    raise exception 'Distance test failed: identical points returned % km', v_distance;
  end if;

  if public.calculate_distance_km(null, 77.6245, 12.9352, 77.6245) is not null then
    raise exception 'Distance test failed: STRICT function should return NULL for NULL input';
  end if;

  select public.calculate_distance_km(12.9352, 77.6245, person.latitude, person.longitude)
  into v_distance
  from public.users as person
  where person.id = '10000000-0000-4000-8000-000000000002';
  if v_distance >= 5 then
    raise exception 'Distance test failed: Aman is % km away, expected < 5', v_distance;
  end if;

  select public.calculate_distance_km(12.9352, 77.6245, person.latitude, person.longitude)
  into v_distance
  from public.users as person
  where person.id = '10000000-0000-4000-8000-000000000003';
  if v_distance >= 5 then
    raise exception 'Distance test failed: Rohit is % km away, expected < 5', v_distance;
  end if;

  select public.calculate_distance_km(12.9352, 77.6245, person.latitude, person.longitude)
  into v_distance
  from public.users as person
  where person.id = '10000000-0000-4000-8000-000000000004';
  if v_distance >= 5 then
    raise exception 'Distance test failed: Riya is % km away, expected < 5', v_distance;
  end if;

  select public.calculate_distance_km(12.9352, 77.6245, person.latitude, person.longitude)
  into v_distance
  from public.users as person
  where person.id = '10000000-0000-4000-8000-000000000005';
  if v_distance <= 5 then
    raise exception 'Distance test failed: Neha is % km away, expected > 5', v_distance;
  end if;

  v_distance := public.calculate_distance_km(12.9352, 77.6245, 12.9712, 77.6245);
  if v_distance <= 3 or v_distance >= 5 then
    raise exception 'Radius test setup failed: 3 km player is % km away, expected between 3 and 5', v_distance;
  end if;

  v_distance := public.calculate_distance_km(12.9352, 77.6245, 12.9892, 77.6245);
  if v_distance <= 5 or v_distance >= 10 then
    raise exception 'Radius test setup failed: 10 km player is % km away, expected between 5 and 10', v_distance;
  end if;
end;
$$;

create temporary table playnear_matching_result
on commit drop
as
select *
from public.create_game_with_invitations(
  p_organizer_id => '10000000-0000-4000-8000-000000000001',
  p_sport_id => (
    select sport.id
    from public.sports as sport
    where sport.slug = 'football'
  ),
  p_venue_name => 'Pulse Arena',
  p_location_label => 'Koramangala, Bengaluru',
  p_latitude => 12.9352,
  p_longitude => 77.6245,
  p_starts_at => now() + interval '1 day',
  p_initial_spots => 2::smallint,
  p_max_notification_distance_km => 5.0,
  p_organizer_phone_share_consent => true
);

do $$
declare
  v_game_id uuid;
  v_reported_count integer;
  v_actual_count integer;
  v_distinct_count integer;
begin
  select result.game_id, result.invitation_count
  into v_game_id, v_reported_count
  from playnear_matching_result as result;

  if v_game_id is null then
    raise exception 'Matching test failed: function did not return a game ID';
  end if;

  if v_reported_count <> 2 then
    raise exception 'Matching test failed: function reported % invitations, expected 2', v_reported_count;
  end if;

  select count(*), count(distinct invitation.player_id)
  into v_actual_count, v_distinct_count
  from public.invitations as invitation
  where invitation.game_id = v_game_id;

  if v_actual_count <> 2 or v_distinct_count <> 2 then
    raise exception 'Matching test failed: found % invitations and % distinct players, expected 2 and 2',
      v_actual_count,
      v_distinct_count;
  end if;

  if not exists (
    select 1 from public.invitations
    where game_id = v_game_id
      and player_id = '10000000-0000-4000-8000-000000000002'
      and status = 'PENDING'
  ) then
    raise exception 'Matching test failed: Aman was not invited';
  end if;

  if not exists (
    select 1 from public.invitations
    where game_id = v_game_id
      and player_id = '10000000-0000-4000-8000-000000000003'
      and status = 'PENDING'
  ) then
    raise exception 'Matching test failed: Rohit was not invited';
  end if;

  if exists (
    select 1 from public.invitations
    where game_id = v_game_id
      and player_id in (
        '10000000-0000-4000-8000-000000000001',
        '10000000-0000-4000-8000-000000000004',
        '10000000-0000-4000-8000-000000000005',
        '20000000-0000-4000-8000-000000000001',
        '20000000-0000-4000-8000-000000000002'
      )
  ) then
    raise exception 'Matching test failed: an ineligible player was invited';
  end if;

  if not exists (
    select 1
    from public.games as game
    where game.id = v_game_id
      and game.status = 'OPEN'
      and game.initial_spots = 2
      and game.available_spots = 2
  ) then
    raise exception 'Matching test failed: game was not created OPEN with two available spots';
  end if;
end;
$$;

-- Unsubscribing must affect only future matching. The previous invitation for
-- Aman remains in place while a newly created game excludes him.
update public.users
set notification_enabled = false
where id = '10000000-0000-4000-8000-000000000002';

create temporary table playnear_unsubscribe_result
on commit drop
as
select *
from public.create_game_with_invitations(
  p_organizer_id => '10000000-0000-4000-8000-000000000001',
  p_sport_id => (
    select sport.id from public.sports as sport where sport.slug = 'football'
  ),
  p_venue_name => 'Future Matching After Unsubscribe',
  p_location_label => 'Koramangala, Bengaluru',
  p_latitude => 12.9352,
  p_longitude => 77.6245,
  p_starts_at => now() + interval '2 days',
  p_initial_spots => 2::smallint,
  p_max_notification_distance_km => 5.0,
  p_organizer_phone_share_consent => false
);

do $$
declare
  v_game_id uuid;
  v_invitation_count integer;
begin
  select game_id, invitation_count
  into v_game_id, v_invitation_count
  from playnear_unsubscribe_result;

  if v_invitation_count <> 1 then
    raise exception 'Unsubscribe matching test failed: received % invitations, expected 1',
      v_invitation_count;
  end if;

  if exists (
    select 1 from public.invitations
    where game_id = v_game_id
      and player_id = '10000000-0000-4000-8000-000000000002'
  ) then
    raise exception 'Unsubscribe matching test failed: Aman received a future invitation';
  end if;

  if not exists (
    select 1 from public.invitations
    where game_id = v_game_id
      and player_id = '10000000-0000-4000-8000-000000000003'
  ) then
    raise exception 'Unsubscribe matching test failed: eligible Rohit was not invited';
  end if;

  if not exists (
    select 1 from public.invitations
    where game_id = (select game_id from playnear_matching_result)
      and player_id = '10000000-0000-4000-8000-000000000002'
  ) then
    raise exception 'Unsubscribe matching test failed: existing Aman invitation was removed';
  end if;
end;
$$;

-- Validate controlled errors without leaving any game behind. Each nested block
-- is a PostgreSQL subtransaction and rolls back the failed function call.
do $$
declare
  v_error_seen boolean := false;
  v_football_id smallint;
  v_tennis_id smallint;
begin
  select id into v_football_id from public.sports where slug = 'football';
  select id into v_tennis_id from public.sports where slug = 'tennis';

  begin
    perform 1
    from public.create_game_with_invitations(
      '10000000-0000-4000-8000-000000000001',
      v_football_id,
      'Past Game Test',
      'Koramangala, Bengaluru',
      12.9352,
      77.6245,
      now() - interval '1 hour',
      2::smallint,
      5.0,
      false
    );
  exception when raise_exception then
    if sqlerrm <> 'GAME_START_MUST_BE_FUTURE' then
      raise;
    end if;
    v_error_seen := true;
  end;

  if not v_error_seen then
    raise exception 'Validation test failed: past game was accepted';
  end if;

  update public.sports set is_active = false where id = v_tennis_id;
  v_error_seen := false;

  begin
    perform 1
    from public.create_game_with_invitations(
      '10000000-0000-4000-8000-000000000001',
      v_tennis_id,
      'Inactive Sport Test',
      'Koramangala, Bengaluru',
      12.9352,
      77.6245,
      now() + interval '1 day',
      2::smallint,
      5.0,
      false
    );
  exception when raise_exception then
    if sqlerrm <> 'SPORT_INACTIVE' then
      raise;
    end if;
    v_error_seen := true;
  end;

  if not v_error_seen then
    raise exception 'Validation test failed: inactive sport was accepted';
  end if;
end;
$$;

select
  'matching verification passed' as result,
  game_id,
  invitation_count
from playnear_matching_result;

rollback;
