
create table public.orange_users (
  tg_id bigint primary key,
  username text,
  first_name text,
  photo_url text,
  referrer_id bigint,
  ref_count int not null default 0,
  ref_earned numeric(20,4) not null default 0,
  balance numeric(20,4) not null default 0,
  total_mined numeric(20,4) not null default 0,
  ads_total int not null default 0,
  ads_today int not null default 0,
  ads_date date,
  last_ad_at timestamptz,
  games_today int not null default 0,
  games_date date,
  mining_started_at timestamptz,
  mining_last_tick timestamptz,
  mining_pending numeric(20,6) not null default 0,
  mining_rate numeric(20,6) not null default 0,
  boost_until timestamptz,
  daily_streak int not null default 0,
  daily_last date,
  started_bot boolean not null default false,
  bot_blocked boolean not null default false,
  last_seen timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index orange_users_referrer_idx on public.orange_users(referrer_id);
create index orange_users_username_idx on public.orange_users(lower(username));

create table public.orange_admins (
  username text primary key,
  role text not null default 'tasks' check (role in ('tasks')),
  added_by text,
  created_at timestamptz not null default now()
);

create table public.orange_servers (
  id text primary key,
  name text not null,
  tier int not null default 1,
  price_ton numeric(12,3) not null,
  rate_per_hour numeric(12,3) not null,
  duration_days int not null default 30,
  color text not null default 'sage',
  active boolean not null default true,
  sort int not null default 0
);

create table public.orange_user_servers (
  id uuid primary key default gen_random_uuid(),
  user_id bigint not null references public.orange_users(tg_id) on delete cascade,
  server_id text not null references public.orange_servers(id),
  rate_per_hour numeric(12,3) not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index orange_user_servers_user_idx on public.orange_user_servers(user_id, expires_at);

create table public.orange_payments (
  id uuid primary key default gen_random_uuid(),
  user_id bigint not null references public.orange_users(tg_id) on delete cascade,
  kind text not null default 'server',
  ref_id text,
  amount_nano bigint not null,
  memo text not null unique,
  status text not null default 'pending' check (status in ('pending','confirmed','expired')),
  tx_hash text unique,
  created_at timestamptz not null default now(),
  confirmed_at timestamptz
);
create index orange_payments_status_idx on public.orange_payments(status, created_at);

create table public.orange_tasks (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  kind text not null default 'link' check (kind in ('link','channel','invite','ads')),
  url text,
  chat_id text,
  target int not null default 1,
  reward numeric(12,3) not null default 1,
  icon text not null default 'sparkles',
  active boolean not null default true,
  sort int not null default 0,
  created_by text,
  created_at timestamptz not null default now()
);

create table public.orange_task_claims (
  user_id bigint not null references public.orange_users(tg_id) on delete cascade,
  task_id uuid not null references public.orange_tasks(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, task_id)
);

create table public.orange_ad_views (
  id bigserial primary key,
  user_id bigint not null references public.orange_users(tg_id) on delete cascade,
  purpose text not null,
  used boolean not null default false,
  created_at timestamptz not null default now()
);
create index orange_ad_views_user_idx on public.orange_ad_views(user_id, created_at desc);

create table public.orange_game_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id bigint not null references public.orange_users(tg_id) on delete cascade,
  game text not null,
  started_at timestamptz not null default now(),
  finished boolean not null default false,
  score int not null default 0,
  reward numeric(12,4) not null default 0
);

create table public.orange_withdrawals (
  id uuid primary key default gen_random_uuid(),
  user_id bigint not null references public.orange_users(tg_id) on delete cascade,
  amount numeric(20,4) not null,
  address text not null,
  status text not null default 'pending' check (status in ('pending','paid','rejected')),
  note text,
  created_at timestamptz not null default now(),
  processed_at timestamptz
);

create table public.orange_gifts (
  id uuid primary key default gen_random_uuid(),
  user_id bigint not null references public.orange_users(tg_id) on delete cascade,
  amount numeric(12,4) not null,
  claimed boolean not null default false,
  expires_at timestamptz not null default now() + interval '24 hours',
  created_at timestamptz not null default now(),
  claimed_at timestamptz
);

create table public.orange_jobs (
  key text primary key,
  kind text not null,
  cursor_id bigint not null default 0,
  sent int not null default 0,
  done boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.orange_news (
  id bigserial primary key,
  body text not null,
  created_at timestamptz not null default now()
);

-- Only the server (service role) may touch Orange data.
do $$
declare t text;
begin
  foreach t in array array['orange_users','orange_admins','orange_servers','orange_user_servers','orange_payments','orange_tasks','orange_task_claims','orange_ad_views','orange_game_sessions','orange_withdrawals','orange_gifts','orange_jobs','orange_news'] loop
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;
grant usage, select on all sequences in schema public to service_role;

-- ===== Mining =====
create or replace function public.orange_base_rate() returns numeric language sql immutable as $$ select 1.0::numeric $$;
create or replace function public.orange_session_hours() returns int language sql immutable as $$ select 6 $$;

create or replace function public.orange_rate(_uid bigint) returns numeric
language sql stable security definer set search_path = public as $$
  select public.orange_base_rate() + coalesce((select sum(rate_per_hour) from public.orange_user_servers where user_id = _uid and expires_at > now()), 0)
$$;

create or replace function public.orange_tick(_uid bigint) returns void
language plpgsql security definer set search_path = public as $$
declare u public.orange_users; s_end timestamptz; t_end timestamptz; secs numeric; bsecs numeric;
begin
  select * into u from public.orange_users where tg_id = _uid for update;
  if not found or u.mining_started_at is null then return; end if;
  s_end := u.mining_started_at + make_interval(hours => public.orange_session_hours());
  t_end := least(now(), s_end);
  if t_end > u.mining_last_tick then
    secs := extract(epoch from (t_end - u.mining_last_tick));
    bsecs := greatest(0, extract(epoch from (least(t_end, coalesce(u.boost_until, u.mining_last_tick)) - u.mining_last_tick)));
    update public.orange_users
       set mining_pending = mining_pending + u.mining_rate * (secs + bsecs) / 3600.0,
           mining_last_tick = t_end
     where tg_id = _uid;
  end if;
  update public.orange_users set mining_rate = public.orange_rate(_uid) where tg_id = _uid;
end $$;

create or replace function public.orange_use_ad(_uid bigint, _ad_id bigint, _purpose text) returns boolean
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update public.orange_ad_views set used = true
   where id = _ad_id and user_id = _uid and purpose = _purpose and not used and created_at > now() - interval '10 minutes';
  get diagnostics n = row_count;
  return n = 1;
end $$;

create or replace function public.orange_mining_claim(_uid bigint) returns numeric
language plpgsql security definer set search_path = public as $$
declare u public.orange_users; amt numeric; ref_cut numeric;
begin
  perform public.orange_tick(_uid);
  select * into u from public.orange_users where tg_id = _uid for update;
  if u.mining_started_at is null then raise exception 'not_mining'; end if;
  if now() < u.mining_started_at + make_interval(hours => public.orange_session_hours()) then raise exception 'session_running'; end if;
  amt := round(u.mining_pending, 4);
  update public.orange_users set balance = balance + amt, total_mined = total_mined + amt,
         mining_pending = 0, mining_started_at = null, mining_last_tick = null, boost_until = null
   where tg_id = _uid;
  if u.referrer_id is not null and amt > 0 then
    ref_cut := round(amt * 0.10, 4);
    update public.orange_users set balance = balance + ref_cut, ref_earned = ref_earned + ref_cut where tg_id = u.referrer_id;
  end if;
  return amt;
end $$;

create or replace function public.orange_mining_start(_uid bigint, _ad_id bigint) returns void
language plpgsql security definer set search_path = public as $$
declare u public.orange_users;
begin
  select * into u from public.orange_users where tg_id = _uid for update;
  if u.mining_started_at is not null then
    if now() < u.mining_started_at + make_interval(hours => public.orange_session_hours()) then raise exception 'already_mining'; end if;
    perform public.orange_mining_claim(_uid);
  end if;
  if not public.orange_use_ad(_uid, _ad_id, 'start') then raise exception 'ad_required'; end if;
  update public.orange_users set mining_started_at = now(), mining_last_tick = now(), mining_pending = 0,
         boost_until = null, mining_rate = public.orange_rate(_uid)
   where tg_id = _uid;
end $$;

create or replace function public.orange_mining_boost(_uid bigint, _ad_id bigint) returns timestamptz
language plpgsql security definer set search_path = public as $$
declare u public.orange_users; s_end timestamptz; nb timestamptz;
begin
  perform public.orange_tick(_uid);
  select * into u from public.orange_users where tg_id = _uid for update;
  if u.mining_started_at is null then raise exception 'not_mining'; end if;
  s_end := u.mining_started_at + make_interval(hours => public.orange_session_hours());
  if now() >= s_end then raise exception 'session_ended'; end if;
  if not public.orange_use_ad(_uid, _ad_id, 'boost') then raise exception 'ad_required'; end if;
  nb := least(s_end, greatest(now(), coalesce(u.boost_until, now())) + interval '1 hour');
  update public.orange_users set boost_until = nb where tg_id = _uid;
  return nb;
end $$;

-- ===== Ads =====
create or replace function public.orange_record_ad(_uid bigint, _purpose text) returns bigint
language plpgsql security definer set search_path = public as $$
declare u public.orange_users; new_id bigint; today date := (now() at time zone 'utc')::date;
begin
  select * into u from public.orange_users where tg_id = _uid for update;
  if u.last_ad_at is not null and u.last_ad_at > now() - interval '12 seconds' then raise exception 'ad_cooldown'; end if;
  if u.ads_date = today and u.ads_today >= 80 then raise exception 'ad_daily_limit'; end if;
  update public.orange_users set
    ads_total = ads_total + 1,
    ads_today = case when ads_date = today then ads_today + 1 else 1 end,
    ads_date = today, last_ad_at = now()
   where tg_id = _uid;
  insert into public.orange_ad_views(user_id, purpose) values (_uid, _purpose) returning id into new_id;
  return new_id;
end $$;

-- ===== Balance helpers =====
create or replace function public.orange_add_balance(_uid bigint, _amount numeric) returns numeric
language sql security definer set search_path = public as $$
  update public.orange_users set balance = balance + _amount where tg_id = _uid returning balance
$$;

create or replace function public.orange_claim_task(_uid bigint, _task_id uuid) returns numeric
language plpgsql security definer set search_path = public as $$
declare t public.orange_tasks; u public.orange_users;
begin
  select * into t from public.orange_tasks where id = _task_id and active;
  if not found then raise exception 'task_not_found'; end if;
  select * into u from public.orange_users where tg_id = _uid for update;
  if t.kind = 'invite' and u.ref_count < t.target then raise exception 'not_completed'; end if;
  if t.kind = 'ads' and u.ads_total < t.target then raise exception 'not_completed'; end if;
  insert into public.orange_task_claims(user_id, task_id) values (_uid, _task_id);
  update public.orange_users set balance = balance + t.reward where tg_id = _uid;
  return t.reward;
exception when unique_violation then raise exception 'already_claimed';
end $$;

create or replace function public.orange_daily_checkin(_uid bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u public.orange_users; today date := (now() at time zone 'utc')::date; streak int; reward numeric;
begin
  select * into u from public.orange_users where tg_id = _uid for update;
  if u.daily_last = today then raise exception 'already_claimed'; end if;
  streak := case when u.daily_last = today - 1 then least(u.daily_streak + 1, 7) else 1 end;
  reward := 0.5 * streak;
  update public.orange_users set daily_streak = streak, daily_last = today, balance = balance + reward where tg_id = _uid;
  return jsonb_build_object('streak', streak, 'reward', reward);
end $$;

-- ===== Games =====
create or replace function public.orange_game_start(_uid bigint, _game text, _ad_id bigint) returns uuid
language plpgsql security definer set search_path = public as $$
declare u public.orange_users; today date := (now() at time zone 'utc')::date; sid uuid;
begin
  select * into u from public.orange_users where tg_id = _uid for update;
  if u.games_date = today and u.games_today >= 30 then raise exception 'game_daily_limit'; end if;
  if not public.orange_use_ad(_uid, _ad_id, 'game') then raise exception 'ad_required'; end if;
  update public.orange_users set games_today = case when games_date = today then games_today + 1 else 1 end, games_date = today where tg_id = _uid;
  insert into public.orange_game_sessions(user_id, game) values (_uid, _game) returning id into sid;
  return sid;
end $$;

create or replace function public.orange_game_finish(_uid bigint, _sid uuid, _score int, _reward numeric) returns numeric
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update public.orange_game_sessions set finished = true, score = _score, reward = _reward
   where id = _sid and user_id = _uid and not finished and started_at > now() - interval '15 minutes';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'session_invalid'; end if;
  update public.orange_users set balance = balance + _reward where tg_id = _uid;
  return _reward;
end $$;

-- ===== Withdrawals =====
create or replace function public.orange_withdraw(_uid bigint, _amount numeric, _address text) returns uuid
language plpgsql security definer set search_path = public as $$
declare u public.orange_users; wid uuid;
begin
  select * into u from public.orange_users where tg_id = _uid for update;
  if _amount < 200 then raise exception 'below_minimum'; end if;
  if u.balance < _amount then raise exception 'insufficient_balance'; end if;
  if exists (select 1 from public.orange_withdrawals where user_id = _uid and status = 'pending') then raise exception 'pending_exists'; end if;
  update public.orange_users set balance = balance - _amount where tg_id = _uid;
  insert into public.orange_withdrawals(user_id, amount, address) values (_uid, _amount, _address) returning id into wid;
  return wid;
end $$;

create or replace function public.orange_withdraw_process(_wid uuid, _status text, _note text) returns void
language plpgsql security definer set search_path = public as $$
declare w public.orange_withdrawals;
begin
  select * into w from public.orange_withdrawals where id = _wid for update;
  if not found or w.status <> 'pending' then raise exception 'not_pending'; end if;
  update public.orange_withdrawals set status = _status, note = _note, processed_at = now() where id = _wid;
  if _status = 'rejected' then
    update public.orange_users set balance = balance + w.amount where tg_id = w.user_id;
  end if;
end $$;

-- ===== Gifts =====
create or replace function public.orange_claim_gift(_uid bigint, _gid uuid) returns numeric
language plpgsql security definer set search_path = public as $$
declare amt numeric;
begin
  update public.orange_gifts set claimed = true, claimed_at = now()
   where id = _gid and user_id = _uid and not claimed and expires_at > now()
   returning amount into amt;
  if amt is null then raise exception 'gift_unavailable'; end if;
  update public.orange_users set balance = balance + amt where tg_id = _uid;
  return amt;
end $$;

-- ===== Payments =====
create or replace function public.orange_confirm_payment(_pid uuid, _tx text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare p public.orange_payments; s public.orange_servers;
begin
  select * into p from public.orange_payments where id = _pid for update;
  if not found or p.status <> 'pending' then raise exception 'not_pending'; end if;
  perform public.orange_tick(p.user_id);
  update public.orange_payments set status = 'confirmed', tx_hash = _tx, confirmed_at = now() where id = _pid;
  if p.kind = 'server' then
    select * into s from public.orange_servers where id = p.ref_id;
    insert into public.orange_user_servers(user_id, server_id, rate_per_hour, expires_at)
      values (p.user_id, s.id, s.rate_per_hour, now() + make_interval(days => s.duration_days));
    update public.orange_users set mining_rate = public.orange_rate(p.user_id) where tg_id = p.user_id;
  end if;
  return jsonb_build_object('user_id', p.user_id, 'server', s.name, 'amount_nano', p.amount_nano);
end $$;

-- ===== Registration with referral =====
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
    update public.orange_users set ref_count = ref_count + 1, balance = balance + 5, ref_earned = ref_earned + 5 where tg_id = _ref;
  end if;
  return is_new;
end $$;

-- Lock every Orange function to the server only.
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname like 'orange\_%' loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end $$;

-- ===== Seed =====
insert into public.orange_servers(id, name, tier, price_ton, rate_per_hour, duration_days, color, sort) values
 ('seed',    'Seed Node',     1, 0.5,  0.7, 30, 'sage',  1),
 ('sprout',  'Sprout Rig',    2, 1,    1.5, 30, 'mint',  2),
 ('grove',   'Grove Cluster', 3, 3,    5,   30, 'sky',   3),
 ('orchard', 'Orchard Farm',  4, 5,    9,   30, 'sun',   4),
 ('valley',  'Valley Forge',  5, 10,   20,  30, 'peach', 5),
 ('sunpeak', 'Sunpeak Core',  6, 25,   55,  30, 'gold',  6);

insert into public.orange_tasks(title, description, kind, chat_id, target, reward, icon, sort) values
 ('Join the Orange community', 'Get daily news and gift drops', 'channel', '-1002616088306', 1, 10, 'users', 1),
 ('Invite 1 friend',   'Share your link — earn 10% of their mining', 'invite', null, 1,   5,    'user-plus', 10),
 ('Invite 3 friends',  'Bring your squad', 'invite', null, 3,   15,   'user-plus', 11),
 ('Invite 5 friends',  'Bring your squad', 'invite', null, 5,   30,   'user-plus', 12),
 ('Invite 10 friends', 'Bring your squad', 'invite', null, 10,  70,   'user-plus', 13),
 ('Invite 25 friends', 'Bring your squad', 'invite', null, 25,  180,  'user-plus', 14),
 ('Invite 50 friends', 'Bring your squad', 'invite', null, 50,  400,  'user-plus', 15),
 ('Invite 100 friends','Bring your squad', 'invite', null, 100, 1000, 'user-plus', 16),
 ('Watch 5 videos',   'Any video in the app counts', 'ads', null, 5,   2,   'play', 20),
 ('Watch 10 videos',  'Any video in the app counts', 'ads', null, 10,  5,   'play', 21),
 ('Watch 25 videos',  'Any video in the app counts', 'ads', null, 25,  12,  'play', 22),
 ('Watch 50 videos',  'Any video in the app counts', 'ads', null, 50,  25,  'play', 23),
 ('Watch 100 videos', 'Any video in the app counts', 'ads', null, 100, 55,  'play', 24),
 ('Watch 250 videos', 'Any video in the app counts', 'ads', null, 250, 140, 'play', 25),
 ('Watch 500 videos', 'Any video in the app counts', 'ads', null, 500, 300, 'play', 26);
