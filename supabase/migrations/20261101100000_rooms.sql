-- Drawing together: rooms of friends, the steps of their drawing, the chat, the files of the
-- painting, and who may use a room's Realtime channel (docs/supabase.md). Everything changes
-- through the functions below; only the room's members see a room. A function's error has a
-- code as its message.

create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  -- The host's project in the projects' API (another database: no foreign key).
  project_id text check (project_id is null or char_length(project_id) <= 100),
  -- A copy of the page the painting lies over and of the site's look, for the guests.
  page jsonb check (page is null or octet_length(page::text) <= 500000),
  site jsonb check (site is null or octet_length(site::text) <= 50000),
  -- The painting's size, so every sheet has the same pixels.
  width integer not null default 1280 check (width between 1 and 4096),
  height integer not null default 2000 check (height between 1 and 20000),
  created_at timestamptz not null default now(),
  closed_at timestamptz
);

create index rooms_owner on public.rooms (owner_id);

create table public.room_members (
  room_id uuid not null references public.rooms (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null check (role in ('owner', 'guest')),
  status text not null default 'invited'
    check (status in ('invited', 'joined', 'left', 'removed')),
  -- The colour of the person's cursor and name in this room.
  color text not null check (color ~ '^#[0-9a-f]{6}$'),
  invited_by uuid references public.profiles (id) on delete set null,
  invited_at timestamptz not null default now(),
  joined_at timestamptz,
  primary key (room_id, user_id)
);

create index room_members_user on public.room_members (user_id);
create index room_members_invited_by on public.room_members (invited_by);

-- Every finished step of the drawing, in the order of each author (`seq`): a stroke of the
-- sketch, strokes of the painting, or a part of the painting as a picture of the rooms bucket.
create table public.room_steps (
  id bigint generated always as identity primary key,
  room_id uuid not null references public.rooms (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  surface text not null check (surface in ('paint', 'sketch')),
  seq integer not null check (seq >= 0),
  change jsonb not null check (octet_length(change::text) <= 300000),
  created_at timestamptz not null default now(),
  unique (room_id, author_id, surface, seq)
);

create index room_steps_room on public.room_steps (room_id, id);
create index room_steps_author on public.room_steps (author_id);

-- A picture of an author's whole painting up to a step: who comes later starts from it.
create table public.room_snapshots (
  room_id uuid not null references public.rooms (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  surface text not null check (surface in ('paint', 'sketch')),
  seq integer not null check (seq >= 0),
  path text not null check (char_length(path) <= 300),
  updated_at timestamptz not null default now(),
  primary key (room_id, author_id, surface)
);

create index room_snapshots_author on public.room_snapshots (author_id);

create table public.room_messages (
  id bigint generated always as identity primary key,
  room_id uuid not null references public.rooms (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  -- A caption is what someone said in the voice chat, written down.
  kind text not null default 'text' check (kind in ('text', 'caption')),
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);

create index room_messages_room on public.room_messages (room_id, id);
create index room_messages_author on public.room_messages (author_id);

alter table public.notifications
  add constraint notifications_room_fk foreign key (room_id)
  references public.rooms (id) on delete cascade;

create index notifications_room on public.notifications (room_id);

-- ---------------------------------------------------------------- who is in a room

-- Whether the signed-in person is in a room now (joined, and the room still open).
create function public.is_room_member(room uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.room_members m
    join public.rooms r on r.id = m.room_id
    where m.room_id = room
      and m.user_id = (select auth.uid())
      and m.status = 'joined'
      and r.closed_at is null);
$$;

revoke all on function public.is_room_member(uuid) from public, anon;
grant execute on function public.is_room_member(uuid) to authenticated;

-- The room of a Realtime topic `room:<id>`, or null for any other topic.
create function public.room_of_topic(topic text)
returns uuid
language sql
immutable
set search_path = ''
as $$
  select case
    when topic ~ '^room:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then substring(topic from 6)::uuid
    else null
  end;
$$;

revoke all on function public.room_of_topic(text) from public, anon;
grant execute on function public.room_of_topic(text) to authenticated;

-- The room of a file of the rooms bucket (its first folder), or null.
create function public.room_of_path(path text)
returns uuid
language sql
immutable
set search_path = ''
as $$
  select case
    when split_part(path, '/', 1) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then split_part(path, '/', 1)::uuid
    else null
  end;
$$;

revoke all on function public.room_of_path(text) from public, anon;
grant execute on function public.room_of_path(text) to authenticated;

alter table public.rooms enable row level security;
alter table public.room_members enable row level security;
alter table public.room_steps enable row level security;
alter table public.room_snapshots enable row level security;
alter table public.room_messages enable row level security;

create policy "Members see their rooms" on public.rooms for select to authenticated
  using (public.is_room_member(id));
create policy "Members see who is in their rooms" on public.room_members for select to authenticated
  using (public.is_room_member(room_id) or user_id = (select auth.uid()));
create policy "Members see the steps" on public.room_steps for select to authenticated
  using (public.is_room_member(room_id));
create policy "Members see the snapshots" on public.room_snapshots for select to authenticated
  using (public.is_room_member(room_id));
create policy "Members see the chat" on public.room_messages for select to authenticated
  using (public.is_room_member(room_id));

-- The room's channel: only its members receive and send (private channels).
create policy "Room members receive the room's channel"
  on realtime.messages for select to authenticated
  using (public.is_room_member(public.room_of_topic((select realtime.topic()))));

create policy "Room members send on the room's channel"
  on realtime.messages for insert to authenticated
  with check (public.is_room_member(public.room_of_topic((select realtime.topic()))));

-- The painting's files: only the room's members, in the room's folder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('rooms', 'rooms', false, 5242880, array['image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "Room members see the room's files"
  on storage.objects for select to authenticated
  using (bucket_id = 'rooms' and public.is_room_member(public.room_of_path(name)));

create policy "Room members add files to the room"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'rooms' and public.is_room_member(public.room_of_path(name)));

create policy "Room members replace their files"
  on storage.objects for update to authenticated
  using (bucket_id = 'rooms' and public.is_room_member(public.room_of_path(name))
         and owner_id = (select auth.uid()::text));

create policy "Room members remove their files"
  on storage.objects for delete to authenticated
  using (bucket_id = 'rooms' and public.is_room_member(public.room_of_path(name))
         and owner_id = (select auth.uid()::text));

-- ---------------------------------------------------------------- helpers (not callable)

-- The colours of the people of a room, in the order they come (distinct, readable on paper).
create function public.room_color(place integer)
returns text
language sql
immutable
set search_path = ''
as $$
  select (array['#d9412f', '#1d6fb8', '#2a8a4a', '#8a3fb8', '#b86a00', '#00838f'])[(place % 6) + 1];
$$;

revoke all on function public.room_color(integer) from public, anon, authenticated;

create function public.room_json(room uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', r.id,
    'title', r.title,
    'owner', public.person_json(r.owner_id),
    'project_id', r.project_id,
    'page', r.page,
    'site', r.site,
    'width', r.width,
    'height', r.height,
    'closed', r.closed_at is not null,
    'members', coalesce((
      select jsonb_agg(public.person_json(m.user_id) || jsonb_build_object(
          'role', m.role, 'status', m.status, 'color', m.color)
        order by m.role desc, m.joined_at nulls last, m.invited_at)
      from public.room_members m
      where m.room_id = r.id and m.status in ('invited', 'joined')), '[]'::jsonb))
  from public.rooms r
  where r.id = room;
$$;

revoke all on function public.room_json(uuid) from public, anon, authenticated;

create function public.room_owner_only(room uuid, me uuid)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.rooms where id = room and owner_id = me and closed_at is null) then
    raise exception 'room_not_found';
  end if;
end;
$$;

revoke all on function public.room_owner_only(uuid, uuid) from public, anon, authenticated;

create function public.room_member_only(room uuid)
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me uuid := public.signed_in();
begin
  if not public.is_room_member(room) then
    raise exception 'room_not_found';
  end if;
  return me;
end;
$$;

revoke all on function public.room_member_only(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------- what the studio calls

-- A new room of the signed-in person, who is in it at once.
create function public.create_room(
  new_title text,
  new_project_id text default null,
  new_page jsonb default null,
  new_site jsonb default null,
  new_width integer default 1280,
  new_height integer default 2000)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.signed_in();
  room uuid;
begin
  if (select count(*) from public.rooms where owner_id = me and closed_at is null) >= 5 then
    raise exception 'too_many_rooms';
  end if;
  insert into public.rooms (owner_id, title, project_id, page, site, width, height)
  values (me, left(trim(new_title), 80), new_project_id, new_page, new_site, new_width, new_height)
  returning id into room;
  insert into public.room_members (room_id, user_id, role, status, color, joined_at)
  values (room, me, 'owner', 'joined', public.room_color(0), now());
  return public.room_json(room);
end;
$$;

revoke all on function public.create_room(text, text, jsonb, jsonb, integer, integer) from public, anon;
grant execute on function public.create_room(text, text, jsonb, jsonb, integer, integer) to authenticated;

-- Invites friends to the room (only its owner; at most four people in a room).
create function public.invite_to_room(room uuid, people uuid[])
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.signed_in();
  person uuid;
  places integer;
begin
  perform public.room_owner_only(room, me);
  foreach person in array people loop
    if person = me or not public.are_friends(me, person) or public.blocked_between(me, person) then
      raise exception 'not_a_friend';
    end if;
    if exists (
      select 1 from public.room_members
      where room_id = room and user_id = person and status in ('invited', 'joined')
    ) then
      continue;
    end if;
    select count(*) into places from public.room_members
    where room_id = room and status in ('invited', 'joined');
    if places >= 4 then
      raise exception 'room_full';
    end if;
    insert into public.room_members (room_id, user_id, role, status, color, invited_by)
    values (room, person, 'guest', 'invited', public.room_color(places), me)
    on conflict (room_id, user_id) do update
      set status = 'invited', invited_at = now(), invited_by = me
      where public.room_members.status <> 'removed';
    perform public.notify(person, 'room_invite', me, room);
  end loop;
  return public.room_json(room);
end;
$$;

revoke all on function public.invite_to_room(uuid, uuid[]) from public, anon;
grant execute on function public.invite_to_room(uuid, uuid[]) to authenticated;

-- Comes into a room the person was invited to (or comes back).
create function public.join_room(room uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.signed_in();
begin
  update public.room_members m set status = 'joined', joined_at = coalesce(m.joined_at, now())
  from public.rooms r
  where m.room_id = room and m.user_id = me and m.status in ('invited', 'joined', 'left')
    and r.id = m.room_id and r.closed_at is null;
  if not found then
    raise exception 'room_not_found';
  end if;
  delete from public.notifications where user_id = me and room_id = room and kind = 'room_invite';
  return public.room_json(room);
end;
$$;

revoke all on function public.join_room(uuid) from public, anon;
grant execute on function public.join_room(uuid) to authenticated;

create function public.leave_room(room uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.room_members set status = 'left'
  where room_id = room and user_id = public.signed_in() and role = 'guest';
$$;

revoke all on function public.leave_room(uuid) from public, anon;
grant execute on function public.leave_room(uuid) to authenticated;

-- The owner ends drawing together: nobody can come in or draw any more.
create function public.close_room(room uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.signed_in();
begin
  perform public.room_owner_only(room, me);
  update public.rooms set closed_at = now() where id = room;
  delete from public.notifications where room_id = room and kind = 'room_invite';
end;
$$;

revoke all on function public.close_room(uuid) from public, anon;
grant execute on function public.close_room(uuid) to authenticated;

-- The owner sends someone out of the room; they cannot come back.
create function public.remove_from_room(room uuid, person uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.signed_in();
begin
  perform public.room_owner_only(room, me);
  update public.room_members set status = 'removed'
  where room_id = room and user_id = person and role = 'guest';
  delete from public.notifications where user_id = person and room_id = room;
  return public.room_json(room);
end;
$$;

revoke all on function public.remove_from_room(uuid, uuid) from public, anon;
grant execute on function public.remove_from_room(uuid, uuid) to authenticated;

-- The room as its members see it; for an invited person, what they are invited to.
create function public.room_state(room uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me uuid := public.signed_in();
begin
  if public.is_room_member(room) then
    return public.room_json(room);
  end if;
  if exists (
    select 1 from public.room_members m join public.rooms r on r.id = m.room_id
    where m.room_id = room and m.user_id = me and m.status in ('invited', 'left')
      and r.closed_at is null
  ) then
    return public.room_json(room) - 'page' - 'site';
  end if;
  raise exception 'room_not_found';
end;
$$;

revoke all on function public.room_state(uuid) from public, anon;
grant execute on function public.room_state(uuid) to authenticated;

-- The open rooms the person is in or invited to, the newest first.
create function public.my_rooms()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', r.id,
      'title', r.title,
      'owner', public.person_json(r.owner_id),
      'status', m.status,
      'created_at', r.created_at)
    order by r.created_at desc), '[]'::jsonb)
  from public.room_members m
  join public.rooms r on r.id = m.room_id
  where m.user_id = public.signed_in()
    and m.status in ('invited', 'joined')
    and r.closed_at is null;
$$;

revoke all on function public.my_rooms() from public, anon;
grant execute on function public.my_rooms() to authenticated;

-- Keeps finished steps of the signed-in person's drawing: [{ seq, change }]; a step kept
-- before is left as it was. Gives the ids, for the order of all steps.
create function public.add_room_steps(room uuid, step_surface text, steps jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.room_member_only(room);
begin
  if jsonb_typeof(steps) <> 'array' or jsonb_array_length(steps) > 50 then
    raise exception 'invalid_steps';
  end if;
  insert into public.room_steps (room_id, author_id, surface, seq, change)
  select room, me, step_surface, (step ->> 'seq')::integer, step -> 'change'
  from jsonb_array_elements(steps) as step
  on conflict (room_id, author_id, surface, seq) do nothing;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', s.id, 'seq', s.seq) order by s.id)
    from public.room_steps s
    where s.room_id = room and s.author_id = me and s.surface = step_surface
      and s.seq in (select (step ->> 'seq')::integer from jsonb_array_elements(steps) as step)),
    '[]'::jsonb);
end;
$$;

revoke all on function public.add_room_steps(uuid, text, jsonb) from public, anon;
grant execute on function public.add_room_steps(uuid, text, jsonb) to authenticated;

-- The steps after one, in the order they were kept (at most 500 at once).
create function public.room_steps_since(room uuid, after_id bigint default 0)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.room_member_only(room);
  return coalesce((
    select jsonb_agg(jsonb_build_object(
        'id', s.id, 'author_id', s.author_id, 'surface', s.surface, 'seq', s.seq,
        'change', s.change) order by s.id)
    from (
      select * from public.room_steps
      where room_id = room and id > after_id
      order by id
      limit 500
    ) s), '[]'::jsonb);
end;
$$;

revoke all on function public.room_steps_since(uuid, bigint) from public, anon;
grant execute on function public.room_steps_since(uuid, bigint) to authenticated;

-- A picture of the signed-in person's painting up to a step: the steps it covers go.
create function public.save_room_snapshot(room uuid, snapshot_surface text, upto integer, file text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.room_member_only(room);
begin
  if public.room_of_path(file) is distinct from room then
    raise exception 'invalid_snapshot';
  end if;
  insert into public.room_snapshots (room_id, author_id, surface, seq, path)
  values (room, me, snapshot_surface, upto, file)
  on conflict (room_id, author_id, surface) do update
    set seq = excluded.seq, path = excluded.path, updated_at = now()
    where public.room_snapshots.seq < excluded.seq;
  delete from public.room_steps
  where room_id = room and author_id = me and surface = snapshot_surface and seq <= upto;
end;
$$;

revoke all on function public.save_room_snapshot(uuid, text, integer, text) from public, anon;
grant execute on function public.save_room_snapshot(uuid, text, integer, text) to authenticated;

create function public.room_snapshots_of(room uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.room_member_only(room);
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'author_id', s.author_id, 'surface', s.surface, 'seq', s.seq, 'path', s.path))
    from public.room_snapshots s where s.room_id = room), '[]'::jsonb);
end;
$$;

revoke all on function public.room_snapshots_of(uuid) from public, anon;
grant execute on function public.room_snapshots_of(uuid) to authenticated;

-- A message of the room's chat (or a caption of the voice chat).
create function public.send_room_message(room uuid, message text, message_kind text default 'text')
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.room_member_only(room);
  kept public.room_messages%rowtype;
begin
  if char_length(trim(message)) not between 1 and 1000 then
    raise exception 'invalid_message';
  end if;
  insert into public.room_messages (room_id, author_id, kind, body)
  values (room, me, coalesce(message_kind, 'text'), trim(message))
  returning * into kept;
  return jsonb_build_object(
    'id', kept.id, 'author_id', kept.author_id, 'kind', kept.kind, 'body', kept.body,
    'created_at', kept.created_at);
end;
$$;

revoke all on function public.send_room_message(uuid, text, text) from public, anon;
grant execute on function public.send_room_message(uuid, text, text) to authenticated;

-- The last 100 messages before one (all the last ones when none is named), the oldest first.
create function public.room_messages_of(room uuid, before_id bigint default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.room_member_only(room);
  return coalesce((
    select jsonb_agg(jsonb_build_object(
        'id', m.id, 'author_id', m.author_id, 'kind', m.kind, 'body', m.body,
        'created_at', m.created_at) order by m.id)
    from (
      select * from public.room_messages
      where room_id = room and (before_id is null or id < before_id)
      order by id desc
      limit 100
    ) m), '[]'::jsonb);
end;
$$;

revoke all on function public.room_messages_of(uuid, bigint) from public, anon;
grant execute on function public.room_messages_of(uuid, bigint) to authenticated;

-- The notifications now say which room an invitation is to.
create or replace function public.my_notifications()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(item order by (item ->> 'id')::bigint desc), '[]'::jsonb)
  from (
    select jsonb_build_object(
      'id', n.id,
      'kind', n.kind,
      'actor', public.person_json(n.actor_id),
      'room_id', n.room_id,
      'room_title', r.title,
      'read', n.read_at is not null,
      'created_at', n.created_at) as item
    from public.notifications n
    left join public.rooms r on r.id = n.room_id
    where n.user_id = public.signed_in()
    order by n.id desc
    limit 50
  ) latest;
$$;
