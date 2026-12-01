-- Keep the SECURITY DEFINER authorization helper outside the exposed public API schema.
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create or replace function private.is_owner()
returns boolean
language sql stable security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'owner' and status = 'active'
  );
$$;
revoke all on function private.is_owner() from public, anon;
grant execute on function private.is_owner() to authenticated;

drop policy if exists "profile self or owner read" on public.profiles;
drop policy if exists "owner manages profiles" on public.profiles;
drop policy if exists "owner manages devices" on public.devices;
drop policy if exists "owner manages configs" on public.vpn_configs;
drop policy if exists "owner manages assignments" on public.device_config_assignments;
drop policy if exists "owner reads usage events" on public.usage_events;
drop policy if exists "owner reads daily usage" on public.usage_daily;
drop policy if exists "owner reads audit logs" on public.audit_logs;
drop policy if exists "owner manages settings" on public.app_settings;

create policy "profile self or owner read" on public.profiles
  for select to authenticated using (id = auth.uid() or private.is_owner());
create policy "owner manages profiles" on public.profiles
  for all to authenticated using (private.is_owner()) with check (private.is_owner());
create policy "owner manages devices" on public.devices
  for all to authenticated using (private.is_owner()) with check (private.is_owner());
create policy "owner manages configs" on public.vpn_configs
  for all to authenticated using (private.is_owner()) with check (private.is_owner());
create policy "owner manages assignments" on public.device_config_assignments
  for all to authenticated using (private.is_owner()) with check (private.is_owner());
create policy "owner reads usage events" on public.usage_events
  for select to authenticated using (private.is_owner());
create policy "owner reads daily usage" on public.usage_daily
  for select to authenticated using (private.is_owner());
create policy "owner reads audit logs" on public.audit_logs
  for select to authenticated using (private.is_owner());
create policy "owner manages settings" on public.app_settings
  for all to authenticated using (private.is_owner()) with check (private.is_owner());

drop function public.is_owner();
