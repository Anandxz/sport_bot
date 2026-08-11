begin;

-- Create the user and all selected sports as one PostgreSQL operation. Any
-- validation or insert failure rolls the entire function call back.
create or replace function public.create_user_subscription(
  p_name text,
  p_phone text,
  p_location_label text,
  p_latitude double precision,
  p_longitude double precision,
  p_notification_radius_km smallint,
  p_notification_enabled boolean,
  p_contact_sharing_consent boolean,
  p_sport_slugs text[]
)
returns table (user_id uuid)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_sport_slugs text[];
  v_active_sport_count integer;
begin
  select coalesce(
    array_agg(normalized.slug order by normalized.slug),
    array[]::text[]
  )
  into v_sport_slugs
  from (
    select distinct lower(btrim(requested.slug)) as slug
    from unnest(coalesce(p_sport_slugs, array[]::text[])) as requested (slug)
    where nullif(btrim(requested.slug), '') is not null
  ) as normalized;

  if cardinality(v_sport_slugs) = 0 then
    raise exception using
      errcode = 'P0001',
      message = 'SPORT_SELECTION_REQUIRED';
  end if;

  select count(*)
  into v_active_sport_count
  from public.sports as sport
  where sport.is_active = true
    and sport.slug = any(v_sport_slugs);

  if v_active_sport_count <> cardinality(v_sport_slugs) then
    raise exception using
      errcode = 'P0001',
      message = 'SPORT_NOT_FOUND_OR_INACTIVE';
  end if;

  insert into public.users (
    name,
    phone,
    latitude,
    longitude,
    location_label,
    notification_radius_km,
    notification_enabled,
    contact_sharing_consent
  )
  values (
    btrim(p_name),
    btrim(p_phone),
    p_latitude,
    p_longitude,
    btrim(p_location_label),
    p_notification_radius_km,
    p_notification_enabled,
    p_contact_sharing_consent
  )
  returning id into v_user_id;

  insert into public.user_sports (user_id, sport_id)
  select v_user_id, sport.id
  from public.sports as sport
  where sport.slug = any(v_sport_slugs);

  return query select v_user_id;
end;
$$;

-- Nullable parameters mean "leave unchanged". A non-null sports array replaces
-- the complete preference set inside the same transaction as the profile edit.
create or replace function public.update_user_preferences(
  p_user_id uuid,
  p_name text default null,
  p_location_label text default null,
  p_latitude double precision default null,
  p_longitude double precision default null,
  p_notification_radius_km smallint default null,
  p_notification_enabled boolean default null,
  p_contact_sharing_consent boolean default null,
  p_sport_slugs text[] default null
)
returns table (user_id uuid)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_sport_slugs text[];
  v_active_sport_count integer;
begin
  perform 1
  from public.users as profile
  where profile.id = p_user_id;

  if not found then
    raise exception using
      errcode = 'P0001',
      message = 'USER_NOT_FOUND';
  end if;

  if p_sport_slugs is not null then
    select coalesce(
      array_agg(normalized.slug order by normalized.slug),
      array[]::text[]
    )
    into v_sport_slugs
    from (
      select distinct lower(btrim(requested.slug)) as slug
      from unnest(p_sport_slugs) as requested (slug)
      where nullif(btrim(requested.slug), '') is not null
    ) as normalized;

    if cardinality(v_sport_slugs) = 0 then
      raise exception using
        errcode = 'P0001',
        message = 'SPORT_SELECTION_REQUIRED';
    end if;

    select count(*)
    into v_active_sport_count
    from public.sports as sport
    where sport.is_active = true
      and sport.slug = any(v_sport_slugs);

    if v_active_sport_count <> cardinality(v_sport_slugs) then
      raise exception using
        errcode = 'P0001',
        message = 'SPORT_NOT_FOUND_OR_INACTIVE';
    end if;
  end if;

  update public.users as profile
  set
    name = coalesce(btrim(p_name), profile.name),
    location_label = coalesce(btrim(p_location_label), profile.location_label),
    latitude = coalesce(p_latitude, profile.latitude),
    longitude = coalesce(p_longitude, profile.longitude),
    notification_radius_km = coalesce(
      p_notification_radius_km,
      profile.notification_radius_km
    ),
    notification_enabled = coalesce(
      p_notification_enabled,
      profile.notification_enabled
    ),
    contact_sharing_consent = coalesce(
      p_contact_sharing_consent,
      profile.contact_sharing_consent
    )
  where profile.id = p_user_id;

  if p_sport_slugs is not null then
    delete from public.user_sports as preference
    where preference.user_id = p_user_id;

    insert into public.user_sports (user_id, sport_id)
    select p_user_id, sport.id
    from public.sports as sport
    where sport.slug = any(v_sport_slugs);
  end if;

  return query select p_user_id;
end;
$$;

comment on function public.create_user_subscription(
  text,
  text,
  text,
  double precision,
  double precision,
  smallint,
  boolean,
  boolean,
  text[]
) is
  'Atomically creates a PlayNear user and active sport preferences.';

comment on function public.update_user_preferences(
  uuid,
  text,
  text,
  double precision,
  double precision,
  smallint,
  boolean,
  boolean,
  text[]
) is
  'Atomically updates a PlayNear profile and optionally replaces sport preferences.';

revoke execute on function public.create_user_subscription(
  text,
  text,
  text,
  double precision,
  double precision,
  smallint,
  boolean,
  boolean,
  text[]
) from public, anon, authenticated;

revoke execute on function public.update_user_preferences(
  uuid,
  text,
  text,
  double precision,
  double precision,
  smallint,
  boolean,
  boolean,
  text[]
) from public, anon, authenticated;

grant execute on function public.create_user_subscription(
  text,
  text,
  text,
  double precision,
  double precision,
  smallint,
  boolean,
  boolean,
  text[]
) to service_role;

grant execute on function public.update_user_preferences(
  uuid,
  text,
  text,
  double precision,
  double precision,
  smallint,
  boolean,
  boolean,
  text[]
) to service_role;

commit;
