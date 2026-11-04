-- Accounts: a profile for every person who signs up (docs/supabase.md).
-- The studio reads and changes profiles through the functions below; row level security keeps
-- the tables closed otherwise. Errors are raised with a code as their message
-- ('username_taken', 'not_signed_in', …), which the studio turns into words.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_.]{3,20}$'),
  display_name text not null check (char_length(display_name) between 1 and 60),
  bio text not null default '' check (char_length(bio) <= 160),
  avatar_path text check (avatar_path is null or char_length(avatar_path) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

-- Names and pictures are what friends search for and see; nothing private is kept here.
create policy "Signed-in people can read profiles"
  on public.profiles for select to authenticated
  using (true);

-- What only the person sees: settings that follow them to every device, and when they were
-- last here (friends see only "online", through the friends' functions).
create table public.user_settings (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  preferences jsonb not null default '{}'::jsonb
    check (jsonb_typeof(preferences) = 'object' and octet_length(preferences::text) <= 8192),
  show_online boolean not null default true,
  last_seen timestamptz
);

alter table public.user_settings enable row level security;
-- No policies: only the functions below read and write it.

-- A free username from what someone asked for, or from their e-mail: only a-z, 0-9, _ and .,
-- 3 to 20 characters, with digits added while it is taken.
create function public.username_from(wanted text, fallback text)
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  base text := regexp_replace(
    lower(coalesce(nullif(wanted, ''), nullif(fallback, ''), 'artist')),
    '[^a-z0-9_.]', '', 'g');
  candidate text;
begin
  if char_length(base) < 3 then
    base := 'artist' || base;
  end if;
  candidate := left(base, 20);
  while exists (select 1 from public.profiles where username = candidate) loop
    candidate := left(base, 16) || (1000 + floor(random() * 9000))::int::text;
  end loop;
  return candidate;
end;
$$;

revoke all on function public.username_from(text, text) from public, anon, authenticated;

-- Every new account gets its profile: the name and username from the registration form, or
-- from Google and GitHub.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  local_part text := split_part(coalesce(new.email, ''), '@', 1);
  name text := left(coalesce(
    nullif(trim(meta ->> 'display_name'), ''),
    nullif(trim(meta ->> 'full_name'), ''),
    nullif(trim(meta ->> 'name'), ''),
    nullif(trim(meta ->> 'user_name'), ''),
    nullif(local_part, ''),
    'Artist'), 60);
begin
  insert into public.profiles (id, username, display_name)
  values (
    new.id,
    public.username_from(
      coalesce(meta ->> 'username', meta ->> 'user_name', meta ->> 'preferred_username'),
      local_part),
    name);
  insert into public.user_settings (user_id) values (new.id);
  return new;
end;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Whether a username can be taken (the registration form asks before it sends).
create function public.username_available(candidate text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select lower(candidate) ~ '^[a-z0-9_.]{3,20}$'
    and not exists (select 1 from public.profiles where username = lower(candidate));
$$;

revoke all on function public.username_available(text) from public;
grant execute on function public.username_available(text) to anon, authenticated;

-- The signed-in person's own profile with their settings; null for nobody.
create function public.my_profile()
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
    'show_online', s.show_online,
    'preferences', s.preferences)
  from public.profiles p
  join public.user_settings s on s.user_id = p.id
  where p.id = (select auth.uid());
$$;

revoke all on function public.my_profile() from public, anon;
grant execute on function public.my_profile() to authenticated;

-- Changes the signed-in person's profile; what is null stays as it was.
create function public.update_my_profile(
  new_display_name text default null,
  new_username text default null,
  new_bio text default null,
  new_avatar_path text default null,
  clear_avatar boolean default false,
  new_show_online boolean default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
begin
  if me is null then
    raise exception 'not_signed_in';
  end if;
  if new_username is not null then
    new_username := lower(trim(new_username));
    if new_username !~ '^[a-z0-9_.]{3,20}$' then
      raise exception 'invalid_username';
    end if;
    if exists (select 1 from public.profiles where username = new_username and id <> me) then
      raise exception 'username_taken';
    end if;
  end if;
  if new_display_name is not null then
    new_display_name := trim(new_display_name);
    if char_length(new_display_name) not between 1 and 60 then
      raise exception 'invalid_display_name';
    end if;
  end if;
  if new_bio is not null then
    new_bio := trim(new_bio);
    if char_length(new_bio) > 160 then
      raise exception 'invalid_bio';
    end if;
  end if;
  -- A picture lies in the person's own folder of the avatars bucket.
  if new_avatar_path is not null and new_avatar_path not like me::text || '/%' then
    raise exception 'invalid_avatar';
  end if;

  update public.profiles set
    username = coalesce(new_username, username),
    display_name = coalesce(new_display_name, display_name),
    bio = coalesce(new_bio, bio),
    avatar_path = case when clear_avatar then null else coalesce(new_avatar_path, avatar_path) end,
    updated_at = now()
  where id = me;

  if new_show_online is not null then
    update public.user_settings set show_online = new_show_online where user_id = me;
  end if;

  return public.my_profile();
exception
  when unique_violation then
    raise exception 'username_taken';
end;
$$;

revoke all on function public.update_my_profile(text, text, text, text, boolean, boolean)
  from public, anon;
grant execute on function public.update_my_profile(text, text, text, text, boolean, boolean)
  to authenticated;

-- The display and accessibility settings that follow the person to every device.
create function public.save_my_preferences(new_preferences jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'not_signed_in';
  end if;
  if jsonb_typeof(new_preferences) <> 'object' or octet_length(new_preferences::text) > 8192 then
    raise exception 'invalid_preferences';
  end if;
  update public.user_settings set preferences = new_preferences
  where user_id = (select auth.uid());
end;
$$;

revoke all on function public.save_my_preferences(jsonb) from public, anon;
grant execute on function public.save_my_preferences(jsonb) to authenticated;

-- The person is here: friends see them online for the next 90 seconds.
create function public.heartbeat()
returns void
language sql
security definer
set search_path = ''
as $$
  update public.user_settings set last_seen = now() where user_id = (select auth.uid());
$$;

revoke all on function public.heartbeat() from public, anon;
grant execute on function public.heartbeat() to authenticated;

-- Someone's public profile by username (their page /u/<username>); null when there is none.
create function public.profile_by_username(wanted text)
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
    'avatar_path', p.avatar_path)
  from public.profiles p
  where p.username = lower(wanted) and (select auth.uid()) is not null;
$$;

revoke all on function public.profile_by_username(text) from public, anon;
grant execute on function public.profile_by_username(text) to authenticated;

-- Deletes the signed-in person's account; their profile, settings and everything that belongs
-- to it go with it. The studio removes their pictures from the storage first.
create function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'not_signed_in';
  end if;
  delete from auth.users where id = (select auth.uid());
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- Profile pictures: anyone can see them (they are on profiles), only the person can put,
-- change or remove the files in their own folder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 1048576, array['image/webp', 'image/png', 'image/jpeg'])
on conflict (id) do nothing;

create policy "People see their own avatar files"
  on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid()::text));

create policy "People put avatars in their own folder"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid()::text));

create policy "People change their own avatars"
  on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid()::text));

create policy "People remove their own avatars"
  on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid()::text));
