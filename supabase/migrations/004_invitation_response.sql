begin;

-- Respond to one invitation while keeping game capacity and participation
-- consistent. Every acceptance follows one lock order: invitation first, then
-- game. This serializes final-spot attempts without relying on application code.
create or replace function public.respond_to_invitation(
  p_invitation_id uuid,
  p_player_id uuid,
  p_response text
)
returns table (
  outcome_code text,
  invitation_id uuid,
  game_id uuid,
  invitation_status public.invitation_status,
  game_status public.game_status,
  remaining_spots smallint
)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_response text := upper(btrim(coalesce(p_response, '')));
  v_game_id uuid;
  v_invitation_player_id uuid;
  v_invitation_status public.invitation_status;
  v_game_status public.game_status;
  v_remaining_spots smallint;
  v_contact_consent boolean;
begin
  if v_response not in ('ACCEPT', 'DECLINE') then
    return query
    select
      'INVALID_RESPONSE'::text,
      p_invitation_id,
      null::uuid,
      null::public.invitation_status,
      null::public.game_status,
      null::smallint;
    return;
  end if;

  -- The invitation is always the first row locked by this function. Calls for
  -- the same invitation therefore serialize before any state is inspected.
  select
    invitation.game_id,
    invitation.player_id,
    invitation.status
  into
    v_game_id,
    v_invitation_player_id,
    v_invitation_status
  from public.invitations as invitation
  where invitation.id = p_invitation_id
  for update;

  if not found then
    return query
    select
      'INVITATION_NOT_FOUND'::text,
      p_invitation_id,
      null::uuid,
      null::public.invitation_status,
      null::public.game_status,
      null::smallint;
    return;
  end if;

  if p_player_id is null or v_invitation_player_id <> p_player_id then
    return query
    select
      'INVITATION_PLAYER_MISMATCH'::text,
      p_invitation_id,
      v_game_id,
      v_invitation_status,
      null::public.game_status,
      null::smallint;
    return;
  end if;

  -- Responded invitations never transition again. Reporting their existing
  -- state makes retries deterministic and prevents duplicate spot decrements.
  if v_invitation_status = 'ACCEPTED' then
    select game.status, game.available_spots
    into v_game_status, v_remaining_spots
    from public.games as game
    where game.id = v_game_id;

    return query
    select
      'ALREADY_ACCEPTED'::text,
      p_invitation_id,
      v_game_id,
      v_invitation_status,
      v_game_status,
      v_remaining_spots;
    return;
  end if;

  if v_invitation_status = 'DECLINED' then
    select game.status, game.available_spots
    into v_game_status, v_remaining_spots
    from public.games as game
    where game.id = v_game_id;

    return query
    select
      'ALREADY_DECLINED'::text,
      p_invitation_id,
      v_game_id,
      v_invitation_status,
      v_game_status,
      v_remaining_spots;
    return;
  end if;

  if v_response = 'DECLINE' then
    update public.invitations as invitation
    set
      status = 'DECLINED',
      responded_at = now()
    where invitation.id = p_invitation_id
    returning invitation.status into v_invitation_status;

    select game.status, game.available_spots
    into v_game_status, v_remaining_spots
    from public.games as game
    where game.id = v_game_id;

    return query
    select
      'DECLINED'::text,
      p_invitation_id,
      v_game_id,
      v_invitation_status,
      v_game_status,
      v_remaining_spots;
    return;
  end if;

  -- ACCEPT path: invitation is already locked. Locking the game second forces
  -- competing invitations for the same final spot to observe committed state
  -- one at a time.
  select game.status, game.available_spots
  into v_game_status, v_remaining_spots
  from public.games as game
  where game.id = v_game_id
  for update;

  if not found then
    -- The foreign key should make this impossible. Treat it as corrupted data,
    -- not as an expected business rejection.
    raise exception using
      errcode = 'P0001',
      message = 'RELATED_GAME_NOT_FOUND';
  end if;

  if exists (
    select 1
    from public.participants as participant
    where participant.game_id = v_game_id
      and participant.player_id = p_player_id
  ) then
    return query
    select
      'PLAYER_ALREADY_JOINED'::text,
      p_invitation_id,
      v_game_id,
      v_invitation_status,
      v_game_status,
      v_remaining_spots;
    return;
  end if;

  if v_game_status = 'FULL' then
    return query
    select
      'GAME_FULL'::text,
      p_invitation_id,
      v_game_id,
      v_invitation_status,
      v_game_status,
      v_remaining_spots;
    return;
  end if;

  if v_game_status = 'CANCELLED' then
    return query
    select
      'GAME_CANCELLED'::text,
      p_invitation_id,
      v_game_id,
      v_invitation_status,
      v_game_status,
      v_remaining_spots;
    return;
  end if;

  if v_game_status = 'COMPLETED' then
    return query
    select
      'GAME_COMPLETED'::text,
      p_invitation_id,
      v_game_id,
      v_invitation_status,
      v_game_status,
      v_remaining_spots;
    return;
  end if;

  if v_game_status <> 'OPEN' then
    return query
    select
      'GAME_NOT_OPEN'::text,
      p_invitation_id,
      v_game_id,
      v_invitation_status,
      v_game_status,
      v_remaining_spots;
    return;
  end if;

  -- Fail safely even if a future schema change permits an inconsistent OPEN
  -- game with no capacity.
  if v_remaining_spots <= 0 then
    return query
    select
      'GAME_FULL'::text,
      p_invitation_id,
      v_game_id,
      v_invitation_status,
      v_game_status,
      v_remaining_spots;
    return;
  end if;

  select player.contact_sharing_consent
  into v_contact_consent
  from public.users as player
  where player.id = p_player_id;

  if not found then
    -- The invitation foreign key should make this impossible.
    raise exception using
      errcode = 'P0001',
      message = 'RELATED_PLAYER_NOT_FOUND';
  end if;

  insert into public.participants (
    game_id,
    player_id,
    invitation_id,
    contact_share_consent_snapshot
  )
  values (
    v_game_id,
    p_player_id,
    p_invitation_id,
    v_contact_consent
  );

  -- Spots and lifecycle status change in one UPDATE, so the games CHECK
  -- constraints never observe OPEN + zero spots or FULL + positive spots.
  update public.games as game
  set
    available_spots = game.available_spots - 1,
    status = case
      when game.available_spots = 1 then 'FULL'::public.game_status
      else 'OPEN'::public.game_status
    end
  where game.id = v_game_id
  returning game.status, game.available_spots
  into v_game_status, v_remaining_spots;

  -- Status and response timestamp change in one UPDATE to preserve the
  -- invitations_response_timestamp_consistent CHECK constraint.
  update public.invitations as invitation
  set
    status = 'ACCEPTED',
    responded_at = now()
  where invitation.id = p_invitation_id
  returning invitation.status into v_invitation_status;

  return query
  select
    'ACCEPTED'::text,
    p_invitation_id,
    v_game_id,
    v_invitation_status,
    v_game_status,
    v_remaining_spots;
end;
$$;

comment on function public.respond_to_invitation(uuid, uuid, text) is
  'Atomically accepts or declines an invitation with invitation-then-game row locking and safe final-spot handling.';

-- PostgreSQL grants new function execution to PUBLIC by default. This RPC is
-- callable only by the server-side Supabase service role.
revoke execute on function public.respond_to_invitation(uuid, uuid, text)
  from public, anon, authenticated;

grant execute on function public.respond_to_invitation(uuid, uuid, text)
  to service_role;

commit;
