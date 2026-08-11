# Final-spot concurrency verification

This verification uses two hosted Supabase SQL Editor tabs. It creates one clearly named test game, proves that the game-row lock serializes simultaneous acceptance, and then removes only that test game. It never modifies or deletes the seeded personas.

Prerequisites: apply migrations `001` through `004`, then run `seed.sql`.

## 1. Create a one-spot test game

Run this once in a SQL Editor tab:

```sql
delete from public.games
where organizer_id = '10000000-0000-4000-8000-000000000001'
  and venue_name = 'Concurrency Test - Safe Final Spot';

select *
from public.create_game_with_invitations(
  p_organizer_id => '10000000-0000-4000-8000-000000000001',
  p_sport_id => (select id from public.sports where slug = 'football'),
  p_venue_name => 'Concurrency Test - Safe Final Spot',
  p_location_label => 'Koramangala, Bengaluru',
  p_latitude => 12.9352,
  p_longitude => 77.6245,
  p_starts_at => now() + interval '1 day',
  p_initial_spots => 1::smallint,
  p_max_notification_distance_km => 5.0,
  p_organizer_phone_share_consent => false
);
```

Confirm that Aman and Rohit both have pending invitations:

```sql
select game.id as game_id, player.name, invitation.id as invitation_id, invitation.status
from public.games as game
join public.invitations as invitation on invitation.game_id = game.id
join public.users as player on player.id = invitation.player_id
where game.venue_name = 'Concurrency Test - Safe Final Spot'
order by player.name;
```

## 2. Run two sessions

Open two SQL Editor tabs. Start Session A, then run Session B while Session A is sleeping. Session A keeps its transaction open after accepting, so Session B must wait on the locked game row.

Session A:

```sql
begin;

select *
from public.respond_to_invitation(
  (
    select invitation.id
    from public.invitations as invitation
    join public.games as game on game.id = invitation.game_id
    where game.venue_name = 'Concurrency Test - Safe Final Spot'
      and invitation.player_id = '10000000-0000-4000-8000-000000000002'
    order by game.created_at desc
    limit 1
  ),
  '10000000-0000-4000-8000-000000000002',
  'ACCEPT'
);

select pg_sleep(10);
commit;
```

Session B, started during the ten-second sleep:

```sql
select *
from public.respond_to_invitation(
  (
    select invitation.id
    from public.invitations as invitation
    join public.games as game on game.id = invitation.game_id
    where game.venue_name = 'Concurrency Test - Safe Final Spot'
      and invitation.player_id = '10000000-0000-4000-8000-000000000003'
    order by game.created_at desc
    limit 1
  ),
  '10000000-0000-4000-8000-000000000003',
  'ACCEPT'
);
```

Session A should return `ACCEPTED`. Session B should wait and then return `GAME_FULL`. If scheduling is reversed, the winning player may reverse, but exactly one call may return `ACCEPTED`.

## 3. Assert final state

```sql
do $$
declare
  v_game_id uuid;
  v_spots smallint;
  v_status public.game_status;
  v_participants integer;
  v_accepted integer;
  v_pending integer;
begin
  select id, available_spots, status
  into v_game_id, v_spots, v_status
  from public.games
  where venue_name = 'Concurrency Test - Safe Final Spot'
  order by created_at desc
  limit 1;

  select count(*) into v_participants
  from public.participants where game_id = v_game_id;

  select count(*) filter (where status = 'ACCEPTED'),
         count(*) filter (where status = 'PENDING')
  into v_accepted, v_pending
  from public.invitations where game_id = v_game_id;

  if v_spots <> 0 or v_status <> 'FULL'
     or v_participants <> 1 or v_accepted <> 1 or v_pending <> 1 then
    raise exception
      'Concurrency failure: spots=%, status=%, participants=%, accepted=%, pending=%',
      v_spots, v_status, v_participants, v_accepted, v_pending;
  end if;

  raise notice 'Concurrency verification passed for game %', v_game_id;
end;
$$;
```

## 4. Remove the test game

After inspection, remove only the named concurrency fixture. Cascades remove its invitations and participant:

```sql
delete from public.games
where organizer_id = '10000000-0000-4000-8000-000000000001'
  and venue_name = 'Concurrency Test - Safe Final Spot';
```
