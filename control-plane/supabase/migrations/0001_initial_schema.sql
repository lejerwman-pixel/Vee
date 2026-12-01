-- WAMATHOMO control plane: single-owner administration, no customer accounts.
create extension if not exists pgcrypto;

create type public.device_status as enum ('pending', 'approved', 'blocked', 'revoked');
create type public.profile_status as enum ('pending', 'active', 'disabled');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  display_name text,
  role text not null default 'pending' check (role in ('pending', 'owner')),
  status public.profile_status not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index profiles_single_owner_idx on public.profiles ((role)) where role = 'owner';

create table public.devices (
  id uuid primary key default gen_random_uuid(),
  device_id text not null unique,
  device_name text,
  platform text,
  app_version text,
  status public.device_status not null default 'pending',
  credential_hash text,
  last_seen_at timestamptz,
  approved_at timestamptz,
  blocked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index devices_status_idx on public.devices(status);
create index devices_last_seen_idx on public.devices(last_seen_at desc);

create table public.vpn_configs (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  protocol text not null default 'vless' check (protocol = 'vless'),
  config_ciphertext text not null,
  config_nonce text not null,
  config_key_version integer not null default 1,
  enabled boolean not null default true,
  expires_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.device_config_assignments (
  id uuid primary key default gen_random_uuid(),
  device_id uuid not null references public.devices(id) on delete cascade,
  config_id uuid not null references public.vpn_configs(id) on delete cascade,
  assigned_by uuid references public.profiles(id) on delete set null,
  assigned_at timestamptz not null default now(),
  unique(device_id, config_id)
);
create index assignments_device_idx on public.device_config_assignments(device_id);

create table public.usage_events (
  id bigserial primary key,
  device_id uuid not null references public.devices(id) on delete cascade,
  session_id uuid,
  occurred_at timestamptz not null default now(),
  upload_bytes bigint not null default 0 check (upload_bytes >= 0),
  download_bytes bigint not null default 0 check (download_bytes >= 0),
  duration_seconds integer not null default 0 check (duration_seconds >= 0)
);
create index usage_events_device_time_idx on public.usage_events(device_id, occurred_at desc);

create table public.usage_daily (
  device_id uuid not null references public.devices(id) on delete cascade,
  usage_date date not null,
  upload_bytes bigint not null default 0,
  download_bytes bigint not null default 0,
  duration_seconds bigint not null default 0,
  sessions integer not null default 0,
  primary key(device_id, usage_date)
);

create table public.audit_logs (
  id bigserial primary key,
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  target_type text,
  target_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index audit_logs_created_idx on public.audit_logs(created_at desc);

create table public.app_settings (
  key text primary key,
  value jsonb not null,
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

create or replace function public.is_owner()
returns boolean
language sql stable security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'owner' and status = 'active'
  );
$$;
revoke all on function public.is_owner() from public, anon;
grant execute on function public.is_owner() to authenticated;

alter table public.profiles enable row level security;
alter table public.devices enable row level security;
alter table public.vpn_configs enable row level security;
alter table public.device_config_assignments enable row level security;
alter table public.usage_events enable row level security;
alter table public.usage_daily enable row level security;
alter table public.audit_logs enable row level security;
alter table public.app_settings enable row level security;

create policy "profile self or owner read" on public.profiles
  for select to authenticated using (id = auth.uid() or public.is_owner());
create policy "owner manages profiles" on public.profiles
  for all to authenticated using (public.is_owner()) with check (public.is_owner());

create policy "owner manages devices" on public.devices
  for all to authenticated using (public.is_owner()) with check (public.is_owner());
create policy "owner manages configs" on public.vpn_configs
  for all to authenticated using (public.is_owner()) with check (public.is_owner());
create policy "owner manages assignments" on public.device_config_assignments
  for all to authenticated using (public.is_owner()) with check (public.is_owner());
create policy "owner reads usage events" on public.usage_events
  for select to authenticated using (public.is_owner());
create policy "owner reads daily usage" on public.usage_daily
  for select to authenticated using (public.is_owner());
create policy "owner reads audit logs" on public.audit_logs
  for select to authenticated using (public.is_owner());
create policy "owner manages settings" on public.app_settings
  for all to authenticated using (public.is_owner()) with check (public.is_owner());

-- Users cannot elevate their own account or create additional owner accounts.
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (display_name) on public.profiles to authenticated;
grant select, insert, update, delete on public.devices, public.vpn_configs,
  public.device_config_assignments, public.app_settings to authenticated;
grant select on public.usage_events, public.usage_daily, public.audit_logs to authenticated;
revoke insert, update, delete on public.usage_events, public.usage_daily, public.audit_logs from anon, authenticated;

-- Supabase Dashboard-created auth users start as pending; owner promotion is a manual,
-- one-time operator action after the sole administrator account has been created.
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.profiles (id, email, display_name, role, status)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'display_name', ''), 'pending', 'pending');
  return new;
end;
$$;
revoke all on function public.handle_new_auth_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_auth_user();

-- No policies permit public device writes. Device enrollment, approval, config delivery,
-- and usage ingestion must go through authenticated server endpoints using server-only secrets.
