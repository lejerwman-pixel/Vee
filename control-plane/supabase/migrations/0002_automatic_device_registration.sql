-- New authenticated devices become active immediately; staff can still block/revoke them.
alter table public.devices alter column status set default 'approved';
alter table public.devices alter column approved_at set default now();

drop policy if exists "devices insert self pending only" on public.devices;
create policy "devices self register automatically" on public.devices
  for insert with check (
    user_id = auth.uid()
    and status = 'approved'
    and approved_at is not null
    and blocked_at is null
  );
