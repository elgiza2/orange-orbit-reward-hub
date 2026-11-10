alter table public.orange_game_sessions add column doubled boolean not null default false;
create or replace function public.orange_game_double(_uid bigint, _sid uuid, _ad_id bigint) returns numeric
language plpgsql security definer set search_path = public as $$
declare amt numeric;
begin
  if not public.orange_use_ad(_uid, _ad_id, 'game') then raise exception 'ad_required'; end if;
  update public.orange_game_sessions set doubled = true
   where id = _sid and user_id = _uid and finished and not doubled and started_at > now() - interval '30 minutes'
   returning reward into amt;
  if amt is null then raise exception 'session_invalid'; end if;
  update public.orange_users set balance = balance + amt where tg_id = _uid;
  return amt;
end $$;
revoke execute on function public.orange_game_double(bigint, uuid, bigint) from public, anon, authenticated;
grant execute on function public.orange_game_double(bigint, uuid, bigint) to service_role;