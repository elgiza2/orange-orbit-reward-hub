create or replace function public.orange_base_rate() returns numeric language sql immutable set search_path = public as $$ select 60.0::numeric $$;

update public.orange_servers set rate_per_hour = case id
  when 'seed' then 50 when 'sprout' then 100 when 'grove' then 330
  when 'orchard' then 600 when 'valley' then 1300 when 'sunpeak' then 3500 end;

update public.orange_tasks set reward = case
  when kind = 'channel' then 600
  when kind = 'invite' then case target when 1 then 300 when 3 then 900 when 5 then 1800 when 10 then 4000 when 25 then 10000 when 50 then 24000 else 60000 end
  when kind = 'ads' then case target when 5 then 120 when 10 then 300 when 25 then 700 when 50 then 1500 when 100 then 3300 when 250 then 8500 else 18000 end
  else reward end;
alter table public.orange_tasks alter column reward set default 100;

create or replace function public.orange_daily_checkin(_uid bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u public.orange_users; today date := (now() at time zone 'utc')::date; streak int; reward numeric;
begin
  select * into u from public.orange_users where tg_id = _uid for update;
  if u.daily_last = today then raise exception 'already_claimed'; end if;
  streak := case when u.daily_last = today - 1 then least(u.daily_streak + 1, 7) else 1 end;
  reward := 30 * streak;
  update public.orange_users set daily_streak = streak, daily_last = today, balance = balance + reward where tg_id = _uid;
  return jsonb_build_object('streak', streak, 'reward', reward);
end $$;

create or replace function public.orange_withdraw(_uid bigint, _amount numeric, _address text) returns uuid
language plpgsql security definer set search_path = public as $$
declare u public.orange_users; wid uuid;
begin
  select * into u from public.orange_users where tg_id = _uid for update;
  if _amount < 10000 then raise exception 'below_minimum'; end if;
  if u.balance < _amount then raise exception 'insufficient_balance'; end if;
  if exists (select 1 from public.orange_withdrawals where user_id = _uid and status = 'pending') then raise exception 'pending_exists'; end if;
  update public.orange_users set balance = balance - _amount where tg_id = _uid;
  insert into public.orange_withdrawals(user_id, amount, address) values (_uid, _amount, _address) returning id into wid;
  return wid;
end $$;

create or replace function public.orange_register(_uid bigint, _username text, _first text, _photo text, _ref bigint, _from_bot boolean) returns boolean
language plpgsql security definer set search_path = public as $$
declare is_new boolean := false; n int;
begin
  insert into public.orange_users(tg_id, username, first_name, photo_url, started_bot)
  values (_uid, _username, _first, _photo, _from_bot)
  on conflict (tg_id) do nothing;
  get diagnostics n = row_count;
  is_new := n = 1;
  if not is_new then
    update public.orange_users set username = coalesce(_username, username), first_name = coalesce(_first, first_name),
      photo_url = coalesce(_photo, photo_url), last_seen = now(),
      started_bot = started_bot or _from_bot, bot_blocked = case when _from_bot then false else bot_blocked end
     where tg_id = _uid;
  end if;
  if is_new and _ref is not null and _ref <> _uid and exists (select 1 from public.orange_users where tg_id = _ref) then
    update public.orange_users set referrer_id = _ref where tg_id = _uid;
    update public.orange_users set ref_count = ref_count + 1, balance = balance + 300, ref_earned = ref_earned + 300 where tg_id = _ref;
  end if;
  return is_new;
end $$;

do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname like 'orange\_%' loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end $$;