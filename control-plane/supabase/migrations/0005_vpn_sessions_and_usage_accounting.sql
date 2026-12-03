-- V13 device sessions and server-side aggregation of client-reported tunnel counters.
alter table public.vpn_configs drop constraint if exists vpn_configs_protocol_check;
alter table public.vpn_configs add constraint vpn_configs_protocol_check check (protocol in ('vless','trojan','vmess','ss','ssh'));
create table if not exists public.vpn_sessions (
 session_id uuid primary key, device_id uuid not null references public.devices(id) on delete cascade,
 config_id uuid references public.vpn_configs(id) on delete set null,
 state text not null default 'active' check(state in ('active','closed')),
 started_at timestamptz not null default now(), last_report_at timestamptz not null default now(),
 ended_at timestamptz, upload_bytes bigint not null default 0 check(upload_bytes>=0),
 download_bytes bigint not null default 0 check(download_bytes>=0)
);
create index if not exists vpn_sessions_device_started_idx on public.vpn_sessions(device_id,started_at desc);
alter table public.vpn_sessions enable row level security;
create policy "owner reads vpn sessions" on public.vpn_sessions for select to authenticated using (private.is_owner());
grant select on public.vpn_sessions to authenticated;
revoke insert,update,delete on public.vpn_sessions from anon,authenticated;
create or replace function public.record_vpn_heartbeat(p_session_id uuid,p_device_id uuid,p_upload_bytes bigint,p_download_bytes bigint,p_close boolean default false)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare s public.vpn_sessions%rowtype; v_now timestamptz:=now(); v_up bigint; v_down bigint; v_duration integer;
begin
 if p_upload_bytes<0 or p_download_bytes<0 then raise exception 'Traffic counters must not be negative'; end if;
 select * into s from public.vpn_sessions where session_id=p_session_id and device_id=p_device_id for update;
 if not found then raise exception 'Session not found'; end if;
 if s.state<>'active' then raise exception 'Session is already closed'; end if;
 v_up:=greatest(0,p_upload_bytes-s.upload_bytes);v_down:=greatest(0,p_download_bytes-s.download_bytes);
 v_duration:=greatest(0,floor(extract(epoch from(v_now-s.last_report_at)))::integer);
 update public.vpn_sessions set upload_bytes=greatest(upload_bytes,p_upload_bytes),download_bytes=greatest(download_bytes,p_download_bytes),last_report_at=v_now,state=case when p_close then 'closed' else 'active' end,ended_at=case when p_close then v_now else null end where session_id=p_session_id;
 if v_up>0 or v_down>0 or v_duration>0 then
  insert into public.usage_events(device_id,session_id,occurred_at,upload_bytes,download_bytes,duration_seconds) values(p_device_id,p_session_id,v_now,v_up,v_down,v_duration);
  insert into public.usage_daily(device_id,usage_date,upload_bytes,download_bytes,duration_seconds,sessions) values(p_device_id,(v_now at time zone 'UTC')::date,v_up,v_down,v_duration,0)
  on conflict(device_id,usage_date) do update set upload_bytes=public.usage_daily.upload_bytes+excluded.upload_bytes,download_bytes=public.usage_daily.download_bytes+excluded.download_bytes,duration_seconds=public.usage_daily.duration_seconds+excluded.duration_seconds;
 end if;
 return jsonb_build_object('ok',true,'upload_bytes',greatest(s.upload_bytes,p_upload_bytes),'download_bytes',greatest(s.download_bytes,p_download_bytes),'duration_seconds',v_duration,'closed',p_close);
end;$$;
revoke all on function public.record_vpn_heartbeat(uuid,uuid,bigint,bigint,boolean) from public,anon,authenticated;
grant execute on function public.record_vpn_heartbeat(uuid,uuid,bigint,bigint,boolean) to service_role;