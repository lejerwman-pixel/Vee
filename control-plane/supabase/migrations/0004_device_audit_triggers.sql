create schema if not exists private;

create or replace function private.capture_device_audit_event()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $$
declare
  v_action text;
  v_actor uuid;
  v_target text;
  v_metadata jsonb;
begin
  v_actor := auth.uid();
  v_target := coalesce(new.id::text, old.id::text);

  if tg_op = 'INSERT' then
    v_action := 'device.registered';
    v_metadata := jsonb_build_object('status', new.status, 'platform', new.platform);
    insert into public.audit_logs(actor_id, action, target_type, target_id, metadata)
    values (null, v_action, 'device', v_target, v_metadata);
    return new;
  end if;

  if tg_op = 'UPDATE' and old.status is distinct from new.status then
    v_action := 'device.status_changed';
    v_metadata := jsonb_build_object('from', old.status, 'to', new.status, 'device_id', new.device_id);
    insert into public.audit_logs(actor_id, action, target_type, target_id, metadata)
    values (v_actor, v_action, 'device', v_target, v_metadata);
  end if;

  return new;
end;
$$;

revoke all on function private.capture_device_audit_event() from public, anon, authenticated;

drop trigger if exists devices_audit_insert on public.devices;
create trigger devices_audit_insert
after insert on public.devices
for each row execute function private.capture_device_audit_event();

drop trigger if exists devices_audit_status_update on public.devices;
create trigger devices_audit_status_update
after update of status on public.devices
for each row execute function private.capture_device_audit_event();

revoke all on schema private from public, anon, authenticated;
grant usage on schema private to postgres, service_role;
