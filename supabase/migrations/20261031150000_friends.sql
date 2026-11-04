-- Friends: requests, friendships, blocks, invite links, and the notifications they bring
-- (docs/supabase.md). Everything changes through the functions below; people see only their
-- own rows. A function's error has a code as its message.

create table public.friend_requests (
  sender_id uuid not null references public.profiles (id) on delete cascade,
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (sender_id, recipient_id),
  constraint friend_requests_not_self check (sender_id <> recipient_id)
);

create index friend_requests_recipient on public.friend_requests (recipient_id);

alter table public.friend_requests enable row level security;

create policy "People see the friend requests they sent or got"
  on public.friend_requests for select to authenticated
  using ((select auth.uid()) in (sender_id, recipient_id));

-- One row a friendship, the smaller id first.
create table public.friendships (
  user_a uuid not null references public.profiles (id) on delete cascade,
  user_b uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_a, user_b),
  constraint friendships_ordered check (user_a < user_b)
);

create index friendships_user_b on public.friendships (user_b);

alter table public.friendships enable row level security;

create policy "People see their friendships"
  on public.friendships for select to authenticated
  using ((select auth.uid()) in (user_a, user_b));

-- Someone blocked cannot find the person, send them requests or invite them anywhere.
create table public.blocks (
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  constraint blocks_not_self check (blocker_id <> blocked_id)
);

create index blocks_blocked on public.blocks (blocked_id);

alter table public.blocks enable row level security;

create policy "People see whom they blocked"
  on public.blocks for select to authenticated
  using (blocker_id = (select auth.uid()));

-- A link that makes anyone who opens it the inviter's friend, for a week.
create table public.friend_invites (
  code text primary key check (code ~ '^[a-f0-9]{10}$'),
  inviter_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days'
);

create index friend_invites_inviter on public.friend_invites (inviter_id);

alter table public.friend_invites enable row level security;

create policy "People see their invite links"
  on public.friend_invites for select to authenticated
  using (inviter_id = (select auth.uid()));

-- What happened that the person should know: they arrive live (Realtime, postgres_changes).
create table public.notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('friend_request', 'friend_accepted', 'room_invite')),
  actor_id uuid references public.profiles (id) on delete cascade,
  -- The room of an invitation to draw together (its foreign key comes with the rooms).
  room_id uuid,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index notifications_user on public.notifications (user_id, created_at desc);
create index notifications_actor on public.notifications (actor_id);

alter table public.notifications enable row level security;

create policy "People see their notifications"
  on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));

alter publication supabase_realtime add table public.notifications;

-- ---------------------------------------------------------------- helpers (not callable)

create function public.are_friends(a uuid, b uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.friendships
    where user_a = least(a, b) and user_b = greatest(a, b));
$$;

revoke all on function public.are_friends(uuid, uuid) from public, anon, authenticated;

create function public.blocked_between(a uuid, b uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.blocks
    where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a));
$$;

revoke all on function public.blocked_between(uuid, uuid) from public, anon, authenticated;

-- How the signed-in person stands with someone: friend, sent, received, blocked or none.
create function public.relation_with(me uuid, other uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when me = other then 'me'
    when exists (select 1 from public.blocks where blocker_id = me and blocked_id = other)
      then 'blocked'
    when public.are_friends(me, other) then 'friend'
    when exists (select 1 from public.friend_requests where sender_id = me and recipient_id = other)
      then 'sent'
    when exists (select 1 from public.friend_requests where sender_id = other and recipient_id = me)
      then 'received'
    else 'none'
  end;
$$;

revoke all on function public.relation_with(uuid, uuid) from public, anon, authenticated;

-- Someone as others see them.
create function public.person_json(person uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', p.id,
    'username', p.username,
    'display_name', p.display_name,
    'avatar_path', p.avatar_path)
  from public.profiles p
  where p.id = person;
$$;

revoke all on function public.person_json(uuid) from public, anon, authenticated;

create function public.notify(recipient uuid, what text, actor uuid, room uuid default null)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (user_id, kind, actor_id, room_id)
  values (recipient, what, actor, room);
$$;

revoke all on function public.notify(uuid, text, uuid, uuid) from public, anon, authenticated;

-- Friends from now on: the friendship, no more requests between them, and the news.
create function public.befriend(me uuid, other uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.friendships (user_a, user_b)
  values (least(me, other), greatest(me, other))
  on conflict do nothing;
  delete from public.friend_requests
  where (sender_id = me and recipient_id = other) or (sender_id = other and recipient_id = me);
  delete from public.notifications
  where kind = 'friend_request'
    and ((user_id = me and actor_id = other) or (user_id = other and actor_id = me));
  perform public.notify(other, 'friend_accepted', me);
end;
$$;

revoke all on function public.befriend(uuid, uuid) from public, anon, authenticated;

create function public.signed_in()
returns uuid
language plpgsql
stable
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'not_signed_in';
  end if;
  return (select auth.uid());
end;
$$;

revoke all on function public.signed_in() from public, anon;
grant execute on function public.signed_in() to authenticated;

-- ---------------------------------------------------------------- what the studio calls

-- Up to ten people whose username starts with the words, or whose name has them.
create function public.search_people(query text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with me as (select public.signed_in() as id),
  words as (
    select replace(replace(replace(lower(trim(query)), '\', '\\'), '%', '\%'), '_', '\_') as text
  )
  select coalesce(jsonb_agg(found.person order by found.rank, found.name), '[]'::jsonb)
  from (
    select
      public.person_json(p.id) || jsonb_build_object('relation', public.relation_with(me.id, p.id))
        as person,
      case when p.username like words.text || '%' then 0 else 1 end as rank,
      lower(p.display_name) as name
    from public.profiles p, me, words
    where char_length(words.text) >= 2
      and p.id <> me.id
      and not public.blocked_between(me.id, p.id)
      and (p.username like words.text || '%' or lower(p.display_name) like '%' || words.text || '%')
    order by rank, name
    limit 10
  ) found;
$$;

revoke all on function public.search_people(text) from public, anon;
grant execute on function public.search_people(text) to authenticated;

-- A friend request; when the other person has already asked, they become friends at once.
create function public.send_friend_request(to_username text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.signed_in();
  other uuid;
begin
  select id into other from public.profiles where username = lower(trim(to_username));
  if other is null or public.blocked_between(me, other) then
    raise exception 'person_not_found';
  end if;
  if other = me then
    raise exception 'own_profile';
  end if;
  if public.are_friends(me, other) then
    return jsonb_build_object('relation', 'friend');
  end if;
  if exists (select 1 from public.friend_requests where sender_id = other and recipient_id = me) then
    perform public.befriend(me, other);
    return jsonb_build_object('relation', 'friend');
  end if;
  insert into public.friend_requests (sender_id, recipient_id) values (me, other)
  on conflict do nothing;
  if found then
    perform public.notify(other, 'friend_request', me);
  end if;
  return jsonb_build_object('relation', 'sent');
end;
$$;

revoke all on function public.send_friend_request(text) from public, anon;
grant execute on function public.send_friend_request(text) to authenticated;

-- Yes or no to a request someone sent.
create function public.respond_friend_request(from_id uuid, accept boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.signed_in();
begin
  if not exists (
    select 1 from public.friend_requests where sender_id = from_id and recipient_id = me
  ) then
    raise exception 'request_not_found';
  end if;
  if accept then
    perform public.befriend(me, from_id);
    return jsonb_build_object('relation', 'friend');
  end if;
  delete from public.friend_requests where sender_id = from_id and recipient_id = me;
  delete from public.notifications
  where user_id = me and actor_id = from_id and kind = 'friend_request';
  return jsonb_build_object('relation', 'none');
end;
$$;

revoke all on function public.respond_friend_request(uuid, boolean) from public, anon;
grant execute on function public.respond_friend_request(uuid, boolean) to authenticated;

-- Takes back a request that was not answered yet.
create function public.cancel_friend_request(to_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.signed_in();
begin
  delete from public.friend_requests where sender_id = me and recipient_id = to_id;
  delete from public.notifications
  where user_id = to_id and actor_id = me and kind = 'friend_request';
  return jsonb_build_object('relation', public.relation_with(me, to_id));
end;
$$;

revoke all on function public.cancel_friend_request(uuid) from public, anon;
grant execute on function public.cancel_friend_request(uuid) to authenticated;

create function public.remove_friend(friend_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.signed_in();
begin
  delete from public.friendships
  where user_a = least(me, friend_id) and user_b = greatest(me, friend_id);
  return jsonb_build_object('relation', public.relation_with(me, friend_id));
end;
$$;

revoke all on function public.remove_friend(uuid) from public, anon;
grant execute on function public.remove_friend(uuid) to authenticated;

-- Blocks someone: no friendship, requests or news between them any more.
create function public.block_person(person_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.signed_in();
begin
  if person_id = me then
    raise exception 'own_profile';
  end if;
  insert into public.blocks (blocker_id, blocked_id) values (me, person_id)
  on conflict do nothing;
  delete from public.friendships
  where user_a = least(me, person_id) and user_b = greatest(me, person_id);
  delete from public.friend_requests
  where (sender_id = me and recipient_id = person_id)
     or (sender_id = person_id and recipient_id = me);
  delete from public.notifications
  where (user_id = me and actor_id = person_id) or (user_id = person_id and actor_id = me);
  return jsonb_build_object('relation', 'blocked');
end;
$$;

revoke all on function public.block_person(uuid) from public, anon;
grant execute on function public.block_person(uuid) to authenticated;

create function public.unblock_person(person_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.signed_in();
begin
  delete from public.blocks where blocker_id = me and blocked_id = person_id;
  return jsonb_build_object('relation', public.relation_with(me, person_id));
end;
$$;

revoke all on function public.unblock_person(uuid) from public, anon;
grant execute on function public.unblock_person(uuid) to authenticated;

-- The friends, those here now first: "online" when they were here in the last 90 seconds and
-- let friends see it.
create function public.my_friends()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with me as (select public.signed_in() as id),
  friends as (
    select
      case when f.user_a = me.id then f.user_b else f.user_a end as id,
      f.created_at as since
    from public.friendships f, me
    where me.id in (f.user_a, f.user_b)
  )
  select coalesce(jsonb_agg(item.person order by item.online desc, item.name), '[]'::jsonb)
  from (
    select
      public.person_json(friends.id) || jsonb_build_object(
        'online', coalesce(s.show_online and s.last_seen > now() - interval '90 seconds', false),
        'since', friends.since) as person,
      coalesce(s.show_online and s.last_seen > now() - interval '90 seconds', false) as online,
      lower(p.display_name) as name
    from friends
    join public.profiles p on p.id = friends.id
    left join public.user_settings s on s.user_id = friends.id
  ) item;
$$;

revoke all on function public.my_friends() from public, anon;
grant execute on function public.my_friends() to authenticated;

-- The requests the person got and sent, the newest first.
create function public.my_friend_requests()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with me as (select public.signed_in() as id)
  select jsonb_build_object(
    'incoming', coalesce((
      select jsonb_agg(public.person_json(r.sender_id) || jsonb_build_object('sent_at', r.created_at)
        order by r.created_at desc)
      from public.friend_requests r, me where r.recipient_id = me.id), '[]'::jsonb),
    'outgoing', coalesce((
      select jsonb_agg(public.person_json(r.recipient_id) || jsonb_build_object('sent_at', r.created_at)
        order by r.created_at desc)
      from public.friend_requests r, me where r.sender_id = me.id), '[]'::jsonb));
$$;

revoke all on function public.my_friend_requests() from public, anon;
grant execute on function public.my_friend_requests() to authenticated;

create function public.my_blocked()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(public.person_json(b.blocked_id) order by b.created_at desc), '[]'::jsonb)
  from public.blocks b
  where b.blocker_id = public.signed_in();
$$;

revoke all on function public.my_blocked() from public, anon;
grant execute on function public.my_blocked() to authenticated;

-- A new invite link for a week (expired ones go; at most 20 at once).
create function public.create_friend_invite()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.signed_in();
  new_code text := left(replace(gen_random_uuid()::text, '-', ''), 10);
  until timestamptz;
begin
  delete from public.friend_invites where inviter_id = me and expires_at < now();
  if (select count(*) from public.friend_invites where inviter_id = me) >= 20 then
    raise exception 'too_many_invites';
  end if;
  insert into public.friend_invites (code, inviter_id) values (new_code, me)
  returning expires_at into until;
  return jsonb_build_object('code', new_code, 'expires_at', until);
end;
$$;

revoke all on function public.create_friend_invite() from public, anon;
grant execute on function public.create_friend_invite() to authenticated;

-- Who invites with a link, for the page the link opens (also before signing in).
create function public.friend_invite_info(invite_code text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'inviter', jsonb_build_object(
      'display_name', p.display_name,
      'username', p.username,
      'avatar_path', p.avatar_path),
    'expired', i.expires_at < now())
  from public.friend_invites i
  join public.profiles p on p.id = i.inviter_id
  where i.code = lower(trim(invite_code));
$$;

revoke all on function public.friend_invite_info(text) from public;
grant execute on function public.friend_invite_info(text) to anon, authenticated;

-- Opening someone's invite link makes the two friends.
create function public.accept_friend_invite(invite_code text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.signed_in();
  invite public.friend_invites%rowtype;
begin
  select * into invite from public.friend_invites where code = lower(trim(invite_code));
  if not found or public.blocked_between(me, invite.inviter_id) then
    raise exception 'invite_not_found';
  end if;
  if invite.expires_at < now() then
    raise exception 'invite_expired';
  end if;
  if invite.inviter_id = me then
    raise exception 'own_invite';
  end if;
  if not public.are_friends(me, invite.inviter_id) then
    perform public.befriend(me, invite.inviter_id);
  end if;
  return public.person_json(invite.inviter_id) || jsonb_build_object('relation', 'friend');
end;
$$;

revoke all on function public.accept_friend_invite(text) from public, anon;
grant execute on function public.accept_friend_invite(text) to authenticated;

-- The last 50 notifications, with who did it.
create function public.my_notifications()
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
      'read', n.read_at is not null,
      'created_at', n.created_at) as item
    from public.notifications n
    where n.user_id = public.signed_in()
    order by n.id desc
    limit 50
  ) latest;
$$;

revoke all on function public.my_notifications() from public, anon;
grant execute on function public.my_notifications() to authenticated;

-- Marks notifications read: these, or all when none are named.
create function public.mark_notifications_read(ids bigint[] default null)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.notifications set read_at = now()
  where user_id = public.signed_in()
    and read_at is null
    and (ids is null or id = any (ids));
$$;

revoke all on function public.mark_notifications_read(bigint[]) from public, anon;
grant execute on function public.mark_notifications_read(bigint[]) to authenticated;

-- Someone's public profile now says how the signed-in person stands with them.
create or replace function public.profile_by_username(wanted text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', p.id,
    'username', p.username,
    'display_name', p.display_name,
    'bio', p.bio,
    'avatar_path', p.avatar_path,
    'relation', public.relation_with(public.signed_in(), p.id))
  from public.profiles p
  where p.username = lower(wanted)
    and not exists (
      select 1 from public.blocks b
      where b.blocker_id = p.id and b.blocked_id = (select auth.uid()));
$$;
