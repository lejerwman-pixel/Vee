# WAMATHOMO Control Plane

Admin control centre for VIĶI VPN, hosted separately from the existing VEE project.

## Current setup

- Next.js App Router deployed as a separate Vercel project.
- Supabase project: `wamathomo-control-plane`.
- One owner/admin account only. There is no customer account area or public registration flow.
- New Auth users receive a `pending` profile and cannot access the dashboard until explicitly promoted to the single `owner` role.
- Devices are not tied to customer accounts. Device enrollment and all app-facing writes must go through server-side endpoints.
- The dashboard shows setup-pending states rather than fabricated records or traffic.

## Required Vercel environment variables

Already configured for this Vercel project in all environments:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`

Never put a Supabase secret/service-role key in a `NEXT_PUBLIC_*` variable or browser code.

## Database migrations

Migrations are in `supabase/migrations`. Apply them in numerical order:

1. `0001_initial_schema.sql`
2. `0002_move_owner_helper_to_private_schema.sql`

The schema enables RLS on every application table. Owner authorization is checked through a SECURITY DEFINER helper in the non-exposed `private` schema. Usage ingestion and audit writes are reserved for trusted server-side code.

## Provision the sole administrator

1. In Supabase Dashboard, open **Authentication → Settings** and turn **Allow new users to sign up** off.
2. Open **Authentication → Users → Add user** and create the one administrator using the intended email address. Set a strong unique password there; do not commit or share it.
3. In the SQL Editor, promote that exact Auth user to owner:

   ```sql
   update public.profiles
   set role = 'owner', status = 'active', updated_at = now()
   where email = 'ADMIN_EMAIL_HERE';
   ```

4. Verify exactly one owner exists:

   ```sql
   select email, role, status
   from public.profiles
   where role = 'owner';
   ```

The database has a unique constraint that prevents more than one owner profile. Never enable public sign-ups for this project.

## Admin portal

The login route is `/login`. Both middleware and the login flow verify the authenticated profile has `role = owner` and `status = active`. Authenticated non-owner users are denied access.

## Device and configuration APIs

No public table insert policy exists for devices, VPN configs, assignments, usage events, or audit logs. Implement app enrollment, approval actions, encrypted VLESS config delivery, and usage ingestion in trusted server endpoints (prefer Supabase Edge Functions with JWT verification or explicit device-token authentication). Store only hashed device credentials. Keep encryption keys and service-role credentials server-side.

## Health check

`GET /api/health` reports application status and whether the Supabase URL is configured. It does not expose credentials or claim that all application workflows are live.
