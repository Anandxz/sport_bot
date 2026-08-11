begin;

-- Sports are linked by stable slugs rather than generated identity values.
insert into public.sports (slug, name, is_active)
values
  ('football', 'Football', true),
  ('badminton', 'Badminton', true),
  ('cricket', 'Cricket', true),
  ('basketball', 'Basketball', true),
  ('tennis', 'Tennis', true)
on conflict (slug) do update
set
  name = excluded.name,
  is_active = excluded.is_active;

-- All identities, phone numbers, and locations below are fictional demo data.
-- Coordinates identify only broad Bangalore neighbourhoods, never residences.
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
    '10000000-0000-4000-8000-000000000001',
    'Kavya',
    '+91 00000 10000',
    12.9359,
    77.6242,
    'Koramangala, Bengaluru',
    5,
    false,
    false
  ),
  (
    '10000000-0000-4000-8000-000000000002',
    'Aman',
    '+91 00000 10001',
    12.9345,
    77.6260,
    'Koramangala, Bengaluru',
    5,
    true,
    true
  ),
  (
    '10000000-0000-4000-8000-000000000003',
    'Rohit',
    '+91 00000 10002',
    12.9116,
    77.6389,
    'HSR Layout, Bengaluru',
    5,
    true,
    true
  ),
  (
    '10000000-0000-4000-8000-000000000004',
    'Riya',
    '+91 00000 10003',
    12.9382,
    77.6308,
    'Ejipura, Bengaluru',
    5,
    true,
    false
  ),
  (
    '10000000-0000-4000-8000-000000000005',
    'Neha',
    '+91 00000 10004',
    13.1007,
    77.5963,
    'Yelahanka, Bengaluru',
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

-- Make reruns deterministic: remove preferences added during a previous demo
-- before restoring the exact baseline below. Kavya intentionally has none.
delete from public.user_sports
where user_id in (
  '10000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000002',
  '10000000-0000-4000-8000-000000000003',
  '10000000-0000-4000-8000-000000000004',
  '10000000-0000-4000-8000-000000000005'
);

with seed_preferences (user_id, sport_slug) as (
  values
    ('10000000-0000-4000-8000-000000000002'::uuid, 'football'),
    ('10000000-0000-4000-8000-000000000003'::uuid, 'football'),
    ('10000000-0000-4000-8000-000000000004'::uuid, 'badminton'),
    ('10000000-0000-4000-8000-000000000005'::uuid, 'football')
)
insert into public.user_sports (user_id, sport_id)
select seed_preferences.user_id, sports.id
from seed_preferences
join public.sports on sports.slug = seed_preferences.sport_slug
on conflict (user_id, sport_id) do nothing;

commit;
