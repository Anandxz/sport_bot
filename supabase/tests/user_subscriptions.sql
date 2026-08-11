-- Prerequisites: run migrations 001-005 and seed.sql before this file.
-- This verification is fully rolled back and does not alter seeded personas.
begin;

do $$
declare
  v_create_function oid := to_regprocedure(
    'public.create_user_subscription(text,text,text,double precision,double precision,smallint,boolean,boolean,text[])'
  );
  v_update_function oid := to_regprocedure(
    'public.update_user_preferences(uuid,text,text,double precision,double precision,smallint,boolean,boolean,text[])'
  );
begin
  if v_create_function is null or v_update_function is null then
    raise exception 'Permission test failed: subscription functions were not found';
  end if;

  if has_function_privilege('anon', v_create_function, 'EXECUTE')
     or has_function_privilege('authenticated', v_create_function, 'EXECUTE')
     or has_function_privilege('anon', v_update_function, 'EXECUTE')
     or has_function_privilege('authenticated', v_update_function, 'EXECUTE') then
    raise exception 'Permission test failed: a browser-facing role can execute a subscription function';
  end if;

  if not has_function_privilege('service_role', v_create_function, 'EXECUTE')
     or not has_function_privilege('service_role', v_update_function, 'EXECUTE') then
    raise exception 'Permission test failed: service_role cannot execute a subscription function';
  end if;
end;
$$;

do $$
declare
  v_created_user_id uuid;
  v_preference_count integer;
  v_error_seen boolean := false;
begin
  select created.user_id
  into v_created_user_id
  from public.create_user_subscription(
    'Fictional API Test User',
    '+91 00000 30001',
    'Indiranagar, Bengaluru',
    12.9784,
    77.6408,
    5::smallint,
    true,
    true,
    array['football', 'badminton']
  ) as created;

  if v_created_user_id is null then
    raise exception 'Subscription test failed: no user ID returned';
  end if;

  select count(*)
  into v_preference_count
  from public.user_sports as preference
  where preference.user_id = v_created_user_id;

  if v_preference_count <> 2 then
    raise exception 'Subscription test failed: found % sports, expected 2', v_preference_count;
  end if;

  perform 1
  from public.update_user_preferences(
    p_user_id => v_created_user_id,
    p_location_label => 'Fictional Updated Location',
    p_notification_radius_km => 10::smallint,
    p_notification_enabled => false,
    p_contact_sharing_consent => false,
    p_sport_slugs => array['cricket', 'tennis']
  );

  if not exists (
    select 1
    from public.users as profile
    where profile.id = v_created_user_id
      and profile.location_label = 'Fictional Updated Location'
      and profile.notification_radius_km = 10
      and profile.notification_enabled = false
      and profile.contact_sharing_consent = false
  ) then
    raise exception 'Preference update test failed: profile fields were not updated';
  end if;

  select count(*)
  into v_preference_count
  from public.user_sports as preference
  join public.sports as sport on sport.id = preference.sport_id
  where preference.user_id = v_created_user_id
    and sport.slug in ('cricket', 'tennis');

  if v_preference_count <> 2 or exists (
    select 1
    from public.user_sports as preference
    join public.sports as sport on sport.id = preference.sport_id
    where preference.user_id = v_created_user_id
      and sport.slug not in ('cricket', 'tennis')
  ) then
    raise exception 'Preference update test failed: sport replacement was not exact';
  end if;

  v_error_seen := false;
  begin
    perform 1
    from public.update_user_preferences(
      p_user_id => v_created_user_id,
      p_sport_slugs => array['not-a-real-sport']
    );
  exception when raise_exception then
    if sqlerrm <> 'SPORT_NOT_FOUND_OR_INACTIVE' then
      raise;
    end if;
    v_error_seen := true;
  end;

  if not v_error_seen then
    raise exception 'Invalid replacement test failed: unavailable sport was accepted';
  end if;

  select count(*)
  into v_preference_count
  from public.user_sports as preference
  join public.sports as sport on sport.id = preference.sport_id
  where preference.user_id = v_created_user_id
    and sport.slug in ('cricket', 'tennis');

  if v_preference_count <> 2 then
    raise exception 'Atomicity test failed: invalid replacement changed existing sports';
  end if;

  v_error_seen := false;
  begin
    perform 1
    from public.create_user_subscription(
      'Duplicate Phone Test',
      '+91 00000 30001',
      'Fictional Test Location',
      12.9784,
      77.6408,
      5::smallint,
      true,
      false,
      array['football']
    );
  exception when unique_violation then
    v_error_seen := true;
  end;

  if not v_error_seen then
    raise exception 'Duplicate phone test failed: duplicate was accepted';
  end if;

  v_error_seen := false;
  begin
    perform 1
    from public.create_user_subscription(
      'Invalid Sport Test',
      '+91 00000 30002',
      'Fictional Test Location',
      12.9784,
      77.6408,
      5::smallint,
      true,
      false,
      array['not-a-real-sport']
    );
  exception when raise_exception then
    if sqlerrm <> 'SPORT_NOT_FOUND_OR_INACTIVE' then
      raise;
    end if;
    v_error_seen := true;
  end;

  if not v_error_seen then
    raise exception 'Invalid sport test failed: unavailable sport was accepted';
  end if;

  if exists (
    select 1 from public.users where phone = '+91 00000 30002'
  ) then
    raise exception 'Atomicity test failed: invalid sport left a partial user';
  end if;
end;
$$;

select 'user subscription verification passed' as result;

rollback;
