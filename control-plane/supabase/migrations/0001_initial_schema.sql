-- WAMATHOMO initial schema. Apply through Supabase SQL editor after project connection.
create extension if not exists pgcrypto;

create type public.device_status as enum ('pending', 'approved', 'blocked', 'revoked');
create type public.account_status as enum ('active', 'suspended', 'closed');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  display_name text,
  role text not null default 'user' check (role in ('user','support','admin','owner')),
  status public.account_status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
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
create index devices_user_id_idx on public.devices(user_id);
create index devices_status_idx on public.devices(status);

create table public.vpn_configs (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  protocol text not null default 'vless' check (protocol in ('vless')),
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

create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role in ('support','admin','owner') and status = 'active'
  );
$$;

create or replace function public.is_owner()
returns boolean language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'owner' and status = 'active'
  );
$$;

alter table public.profiles enable row level security;
alter table public.devices enable row level security;
alter table public.vpn_configs enable row level security;
alter table public.device_config_assignments enable row level security;
alter table public.usage_events enable row level security;
alter table public.usage_daily enable row level security;
alter table public.audit_logs enable row level security;
alter table public.app_settings enable row level security;

create policy "profile read self or staff" on public.profiles for select using (id = auth.uid() or public.is_staff());
create policy "profile update self" on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());
-- Prevent users from changing their own role or account status.
revoke update on public.profiles from authenticated;
grant update (display_name) on public.profiles to authenticated;

create policy "devices read owner or staff" on public.devices for select using (user_id = auth.uid() or public.is_staff());
create policy "devices insert self pending only" on public.devices for insert with check (user_id = auth.uid() and status = 'pending');
create policy "devices update staff only" on public.devices for update using (public.is_staff()) with check (public.is_staff());

create policy "configs staff only" on public.vpn_configs for all using (public.is_staff()) with check (public.is_staff());
create policy "assignments read device owner or staff" on public.device_config_assignments for select using (
  public.is_staff() or exists (select 1 from public.devices d where d.id = device_id and d.user_id = auth.uid())
);
create policy "assignments staff manage" on public.device_config_assignments for all using (public.is_staff()) with check (public.is_staff());

create policy "usage read device owner or staff" on public.usage_events for select using (
  public.is_staff() or exists (select 1 from public.devices d where d.id = device_id and d.user_id = auth.uid())
);
create policy "usage daily read device owner or staff" on public.usage_daily for select using (
  public.is_staff() or exists (select 1 from public.devices d where d.id = device_id and d.user_id = auth.uid())
);
create policy "audit staff read" on public.audit_logs for select using (public.is_staff());
create policy "settings staff read" on public.app_settings for select using (public.is_staff());
create policy "settings owner manage" on public.app_settings for all using (public.is_owner()) with check (public.is_owner());

-- Every signup receives an ordinary user profile, never an administrator role.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles (id, email, display_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'display_name',''));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();
