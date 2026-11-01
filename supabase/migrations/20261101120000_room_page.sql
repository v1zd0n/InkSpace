-- Drawing together, part 2: the owner keeps the guests' copy of the page under the drawing up to
-- date (after the sketch became blocks, or any other change), so guests draw over the site as it
-- is now. The owner's browser then says `{ t: 'room', kind: 'page' }` and the guests read it again.

create function public.update_room_page(room uuid, new_page jsonb, new_site jsonb default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.signed_in();
begin
  perform public.room_owner_only(room, me);
  if pg_column_size(new_page) > 2000000 then
    raise exception 'too_big';
  end if;
  update public.rooms
  set page = new_page, site = coalesce(new_site, site)
  where id = room;
end;
$$;

revoke all on function public.update_room_page(uuid, jsonb, jsonb) from public, anon;
grant execute on function public.update_room_page(uuid, jsonb, jsonb) to authenticated;
