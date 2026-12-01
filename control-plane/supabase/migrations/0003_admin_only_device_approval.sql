-- WAMATHOMO customer devices do not need customer dashboard accounts.
-- Devices are created by the trusted server-side registration endpoint and await admin review.
alter table public.devices alter column user_id drop not null;
alter table public.devices alter column status set default 'pending';
alter table public.devices alter column approved_at drop default;

drop policy if exists "devices self register automatically" on public.devices;
drop policy if exists "devices insert self pending only" on public.devices;

drop policy if exists "devices read owner or staff" on public.devices;
create policy "devices staff read" on public.devices
  for select using (public.is_staff());

drop policy if exists "devices update staff only" on public.devices;
create policy "devices update staff only" on public.devices
  for update using (public.is_staff()) with check (public.is_staff());

-- No authenticated customer insert policy: registration must go through a server endpoint
-- using the server-only service role key. The endpoint must always create status='pending'.
