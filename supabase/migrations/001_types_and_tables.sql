begin;

-- Supabase supports pgcrypto in its managed extensions schema. The extension
-- provides gen_random_uuid() for stable PostgreSQL-generated UUID keys.
create extension if not exists pgcrypto with schema extensions;

create type public.game_status as enum (
  'OPEN',
  'FULL',
  'CANCELLED',
  'COMPLETED'
);

create type public.invitation_status as enum (
  'PENDING',
  'ACCEPTED',
  'DECLINED'
);

create table public.sports (
  id smallint generated always as identity primary key,
  slug text not null,
  name text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),

  constraint sports_slug_unique unique (slug),
  constraint sports_name_unique unique (name),
  constraint sports_slug_not_blank check (char_length(btrim(slug)) > 0),
  constraint sports_name_not_blank check (char_length(btrim(name)) > 0)
);

create table public.users (
  id uuid primary key default gen_random_uuid(),
  name varchar(80) not null,
  phone varchar(24) not null,
  latitude double precision not null,
  longitude double precision not null,
  location_label varchar(120) not null,
  notification_radius_km smallint not null default 5,
  notification_enabled boolean not null default false,
  contact_sharing_consent boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint users_phone_unique unique (phone),
  constraint users_name_not_blank check (char_length(btrim(name)) > 0),
  constraint users_phone_not_blank check (char_length(btrim(phone)) > 0),
  constraint users_location_label_not_blank check (char_length(btrim(location_label)) > 0),
  constraint users_latitude_valid check (latitude >= -90 and latitude <= 90),
  constraint users_longitude_valid check (longitude >= -180 and longitude <= 180),
  constraint users_notification_radius_valid check (notification_radius_km in (3, 5, 10))
);

create table public.user_sports (
  user_id uuid not null,
  sport_id smallint not null,

  constraint user_sports_primary_key primary key (user_id, sport_id),
  constraint user_sports_user_foreign_key
    foreign key (user_id) references public.users (id) on delete cascade,
  constraint user_sports_sport_foreign_key
    foreign key (sport_id) references public.sports (id) on delete restrict
);

create table public.games (
  id uuid primary key default gen_random_uuid(),
  organizer_id uuid not null,
  sport_id smallint not null,
  venue_name varchar(120) not null,
  location_label varchar(160) not null,
  latitude double precision not null,
  longitude double precision not null,
  starts_at timestamptz not null,
  initial_spots smallint not null,
  available_spots smallint not null,
  max_notification_distance_km numeric(5, 2) not null,
  organizer_phone_share_consent boolean not null default false,
  status public.game_status not null default 'OPEN',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint games_organizer_foreign_key
    foreign key (organizer_id) references public.users (id) on delete restrict,
  constraint games_sport_foreign_key
    foreign key (sport_id) references public.sports (id) on delete restrict,
  constraint games_venue_name_not_blank check (char_length(btrim(venue_name)) > 0),
  constraint games_location_label_not_blank check (char_length(btrim(location_label)) > 0),
  constraint games_latitude_valid check (latitude >= -90 and latitude <= 90),
  constraint games_longitude_valid check (longitude >= -180 and longitude <= 180),
  constraint games_initial_spots_positive check (initial_spots > 0),
  constraint games_available_spots_nonnegative check (available_spots >= 0),
  constraint games_available_spots_within_initial check (available_spots <= initial_spots),
  constraint games_notification_distance_positive check (max_notification_distance_km > 0),
  constraint games_open_has_spots check (status <> 'OPEN' or available_spots > 0),
  constraint games_full_has_no_spots check (status <> 'FULL' or available_spots = 0)
);

create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null,
  player_id uuid not null,
  status public.invitation_status not null default 'PENDING',
  responded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint invitations_game_foreign_key
    foreign key (game_id) references public.games (id) on delete cascade,
  constraint invitations_player_foreign_key
    foreign key (player_id) references public.users (id) on delete cascade,
  constraint invitations_game_player_unique unique (game_id, player_id),
  constraint invitations_response_timestamp_consistent check (
    (status = 'PENDING' and responded_at is null)
    or
    (status in ('ACCEPTED', 'DECLINED') and responded_at is not null)
  )
);

create table public.participants (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null,
  player_id uuid not null,
  invitation_id uuid not null,
  contact_share_consent_snapshot boolean not null,
  joined_at timestamptz not null default now(),

  constraint participants_game_foreign_key
    foreign key (game_id) references public.games (id) on delete cascade,
  constraint participants_player_foreign_key
    foreign key (player_id) references public.users (id) on delete cascade,
  constraint participants_invitation_foreign_key
    foreign key (invitation_id) references public.invitations (id),
  constraint participants_invitation_unique unique (invitation_id),
  constraint participants_game_player_unique unique (game_id, player_id)
);

commit;
