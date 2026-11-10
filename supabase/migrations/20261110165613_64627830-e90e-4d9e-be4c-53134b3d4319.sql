create or replace function public.orange_base_rate() returns numeric language sql immutable set search_path = public as $$ select 10.0::numeric $$;
revoke execute on function public.orange_base_rate() from public, anon, authenticated;
grant execute on function public.orange_base_rate() to service_role;
update public.orange_servers set rate_per_hour = case id
  when 'seed' then 12 when 'sprout' then 25 when 'grove' then 80
  when 'orchard' then 140 when 'valley' then 300 when 'sunpeak' then 800 end;