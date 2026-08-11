-- Prerequisites: run migrations 001-004 and seed.sql before this file.
-- The entire functional verification is rolled back and leaves no games,
-- invitations, participants, or profile changes behind.
begin;

do $$
declare
  v_function oid := to_regprocedure(
    'public.respond_to_invitation(uuid,uuid,text)'
  );
begin
  if v_function is null then
    raise exception 'Permission test failed: respond_to_invitation was not found';
  end if;

  if has_function_privilege('anon', v_function, 'EXECUTE')
     or has_function_privilege('authenticated', v_function, 'EXECUTE') then
    raise exception 'Permission test failed: a browser-facing role can execute respond_to_invitation';
  end if;

  if not has_function_privilege('service_role', v_function, 'EXECUTE') then
    raise exception 'Permission test failed: service_role cannot execute respond_to_invitation';
  end if;
end;
$$;

do $$
declare
  v_kavya_id constant uuid := '10000000-0000-4000-8000-000000000001';
  v_aman_id constant uuid := '10000000-0000-4000-8000-000000000002';
  v_rohit_id constant uuid := '10000000-0000-4000-8000-000000000003';
  v_missing_invitation constant uuid := '90000000-0000-4000-8000-000000000001';
  v_football_id smallint;
  v_game_id uuid;
  v_invitation_id uuid;
  v_second_invitation_id uuid;
  v_result record;
  v_count integer;
  v_unique_violation_seen boolean;
begin
  select sport.id
  into v_football_id
  from public.sports as sport
  where sport.slug = 'football';

  select *
  into v_result
  from public.respond_to_invitation(v_missing_invitation, v_aman_id, 'ACCEPT');

  if v_result.outcome_code <> 'INVITATION_NOT_FOUND' then
    raise exception 'Expected INVITATION_NOT_FOUND, received %', v_result.outcome_code;
  end if;

  select *
  into v_result
  from public.respond_to_invitation(v_missing_invitation, v_aman_id, 'MAYBE');

  if v_result.outcome_code <> 'INVALID_RESPONSE' then
    raise exception 'Expected INVALID_RESPONSE, received %', v_result.outcome_code;
  end if;

  -- Successful ACCEPT, ownership rejection, duplicate ACCEPT, DECLINE after
  -- ACCEPT, consent snapshot, and unique participant protection.
  select created.game_id
  into v_game_id
  from public.create_game_with_invitations(
    v_kavya_id,
    v_football_id,
    'Response Test - Accept',
    'Koramangala, Bengaluru',
    12.9352,
    77.6245,
    now() + interval '1 day',
    2::smallint,
    5.0,
    false
  ) as created;

  select invitation.id
  into v_invitation_id
  from public.invitations as invitation
  where invitation.game_id = v_game_id
    and invitation.player_id = v_aman_id;

  select *
  into v_result
  from public.respond_to_invitation(v_invitation_id, v_rohit_id, 'ACCEPT');

  if v_result.outcome_code <> 'INVITATION_PLAYER_MISMATCH' then
    raise exception 'Expected INVITATION_PLAYER_MISMATCH, received %', v_result.outcome_code;
  end if;

  select *
  into v_result
  from public.respond_to_invitation(v_invitation_id, v_aman_id, 'ACCEPT');

  if v_result.outcome_code <> 'ACCEPTED'
     or v_result.invitation_status <> 'ACCEPTED'
     or v_result.game_status <> 'OPEN'
     or v_result.remaining_spots <> 1 then
    raise exception 'Successful ACCEPT returned an unexpected result: %', row_to_json(v_result);
  end if;

  if not exists (
    select 1
    from public.participants as participant
    where participant.game_id = v_game_id
      and participant.player_id = v_aman_id
      and participant.invitation_id = v_invitation_id
      and participant.contact_share_consent_snapshot = true
  ) then
    raise exception 'ACCEPT failed to insert Aman with his current consent snapshot';
  end if;

  if not exists (
    select 1
    from public.invitations as invitation
    where invitation.id = v_invitation_id
      and invitation.status = 'ACCEPTED'
      and invitation.responded_at is not null
  ) then
    raise exception 'ACCEPT failed to set invitation status and responded_at atomically';
  end if;

  select *
  into v_result
  from public.respond_to_invitation(v_invitation_id, v_aman_id, 'ACCEPT');

  if v_result.outcome_code <> 'ALREADY_ACCEPTED'
     or v_result.remaining_spots <> 1 then
    raise exception 'Duplicate ACCEPT was not deterministic: %', row_to_json(v_result);
  end if;

  select count(*)
  into v_count
  from public.participants as participant
  where participant.game_id = v_game_id
    and participant.player_id = v_aman_id;

  if v_count <> 1 then
    raise exception 'Duplicate ACCEPT created % participant rows, expected 1', v_count;
  end if;

  select *
  into v_result
  from public.respond_to_invitation(v_invitation_id, v_aman_id, 'DECLINE');

  if v_result.outcome_code <> 'ALREADY_ACCEPTED' then
    raise exception 'DECLINE after ACCEPT was not rejected: %', row_to_json(v_result);
  end if;

  v_unique_violation_seen := false;
  begin
    insert into public.participants (
      game_id,
      player_id,
      invitation_id,
      contact_share_consent_snapshot
    )
    values (v_game_id, v_aman_id, v_invitation_id, true);
  exception when unique_violation then
    v_unique_violation_seen := true;
  end;

  if not v_unique_violation_seen then
    raise exception 'Database unique constraints allowed a duplicate participant';
  end if;

  -- Successful DECLINE, repeated DECLINE, and ACCEPT after DECLINE.
  select created.game_id
  into v_game_id
  from public.create_game_with_invitations(
    v_kavya_id,
    v_football_id,
    'Response Test - Decline',
    'Koramangala, Bengaluru',
    12.9352,
    77.6245,
    now() + interval '2 days',
    2::smallint,
    5.0,
    false
  ) as created;

  select invitation.id
  into v_invitation_id
  from public.invitations as invitation
  where invitation.game_id = v_game_id
    and invitation.player_id = v_rohit_id;

  select *
  into v_result
  from public.respond_to_invitation(v_invitation_id, v_rohit_id, 'DECLINE');

  if v_result.outcome_code <> 'DECLINED'
     or v_result.invitation_status <> 'DECLINED'
     or v_result.remaining_spots <> 2 then
    raise exception 'Successful DECLINE returned an unexpected result: %', row_to_json(v_result);
  end if;

  if exists (
    select 1 from public.participants
    where game_id = v_game_id and player_id = v_rohit_id
  ) then
    raise exception 'DECLINE inserted a participant';
  end if;

  if not exists (
    select 1 from public.invitations
    where id = v_invitation_id
      and status = 'DECLINED'
      and responded_at is not null
  ) then
    raise exception 'DECLINE did not set status and responded_at atomically';
  end if;

  select * into v_result
  from public.respond_to_invitation(v_invitation_id, v_rohit_id, 'DECLINE');
  if v_result.outcome_code <> 'ALREADY_DECLINED' then
    raise exception 'Repeated DECLINE was not deterministic: %', row_to_json(v_result);
  end if;

  select * into v_result
  from public.respond_to_invitation(v_invitation_id, v_rohit_id, 'ACCEPT');
  if v_result.outcome_code <> 'ALREADY_DECLINED' then
    raise exception 'ACCEPT after DECLINE was not rejected: %', row_to_json(v_result);
  end if;

  -- Last spot transitions OPEN -> FULL. The second pending invitation receives
  -- GAME_FULL and remains unaccepted.
  select created.game_id
  into v_game_id
  from public.create_game_with_invitations(
    v_kavya_id,
    v_football_id,
    'Response Test - Last Spot',
    'Koramangala, Bengaluru',
    12.9352,
    77.6245,
    now() + interval '3 days',
    1::smallint,
    5.0,
    false
  ) as created;

  select invitation.id into v_invitation_id
  from public.invitations as invitation
  where invitation.game_id = v_game_id and invitation.player_id = v_aman_id;

  select invitation.id into v_second_invitation_id
  from public.invitations as invitation
  where invitation.game_id = v_game_id and invitation.player_id = v_rohit_id;

  select * into v_result
  from public.respond_to_invitation(v_invitation_id, v_aman_id, 'ACCEPT');

  if v_result.outcome_code <> 'ACCEPTED'
     or v_result.game_status <> 'FULL'
     or v_result.remaining_spots <> 0 then
    raise exception 'Last-spot ACCEPT did not transition to FULL: %', row_to_json(v_result);
  end if;

  select * into v_result
  from public.respond_to_invitation(v_second_invitation_id, v_rohit_id, 'ACCEPT');

  if v_result.outcome_code <> 'GAME_FULL'
     or v_result.invitation_status <> 'PENDING'
     or v_result.remaining_spots <> 0 then
    raise exception 'Full-game rejection returned an unexpected result: %', row_to_json(v_result);
  end if;

  select count(*) into v_count
  from public.participants where game_id = v_game_id;
  if v_count <> 1 then
    raise exception 'Full game contains % participants, expected 1', v_count;
  end if;

  if not exists (
    select 1 from public.games
    where id = v_game_id and status = 'FULL' and available_spots = 0
  ) then
    raise exception 'Full game state is inconsistent';
  end if;

  -- CANCELLED and COMPLETED games reject acceptance without changing invites.
  select created.game_id
  into v_game_id
  from public.create_game_with_invitations(
    v_kavya_id, v_football_id, 'Response Test - Cancelled',
    'Koramangala, Bengaluru', 12.9352, 77.6245,
    now() + interval '4 days', 2::smallint, 5.0, false
  ) as created;

  update public.games set status = 'CANCELLED' where id = v_game_id;
  select id into v_invitation_id from public.invitations
  where game_id = v_game_id and player_id = v_aman_id;
  select * into v_result
  from public.respond_to_invitation(v_invitation_id, v_aman_id, 'ACCEPT');
  if v_result.outcome_code <> 'GAME_CANCELLED'
     or v_result.invitation_status <> 'PENDING'
     or v_result.remaining_spots <> 2 then
    raise exception 'Cancelled-game rejection failed: %', row_to_json(v_result);
  end if;

  select created.game_id
  into v_game_id
  from public.create_game_with_invitations(
    v_kavya_id, v_football_id, 'Response Test - Completed',
    'Koramangala, Bengaluru', 12.9352, 77.6245,
    now() + interval '5 days', 2::smallint, 5.0, false
  ) as created;

  update public.games set status = 'COMPLETED' where id = v_game_id;
  select id into v_invitation_id from public.invitations
  where game_id = v_game_id and player_id = v_aman_id;
  select * into v_result
  from public.respond_to_invitation(v_invitation_id, v_aman_id, 'ACCEPT');
  if v_result.outcome_code <> 'GAME_COMPLETED'
     or v_result.invitation_status <> 'PENDING'
     or v_result.remaining_spots <> 2 then
    raise exception 'Completed-game rejection failed: %', row_to_json(v_result);
  end if;

  -- A pre-existing participant is detected before any spot decrement. This is
  -- deliberately inconsistent test setup and is fully rolled back.
  select created.game_id
  into v_game_id
  from public.create_game_with_invitations(
    v_kavya_id, v_football_id, 'Response Test - Existing Participant',
    'Koramangala, Bengaluru', 12.9352, 77.6245,
    now() + interval '6 days', 2::smallint, 5.0, false
  ) as created;

  select id into v_invitation_id from public.invitations
  where game_id = v_game_id and player_id = v_aman_id;

  insert into public.participants (
    game_id, player_id, invitation_id, contact_share_consent_snapshot
  ) values (v_game_id, v_aman_id, v_invitation_id, true);

  select * into v_result
  from public.respond_to_invitation(v_invitation_id, v_aman_id, 'ACCEPT');

  if v_result.outcome_code <> 'PLAYER_ALREADY_JOINED'
     or v_result.invitation_status <> 'PENDING'
     or v_result.remaining_spots <> 2 then
    raise exception 'Existing-participant protection failed: %', row_to_json(v_result);
  end if;
end;
$$;

select 'invitation response verification passed' as result;

rollback;
