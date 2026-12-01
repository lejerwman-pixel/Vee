# WAMATHOMO Control Plane

Admin control centre for VIĶI VPN, hosted separately from the existing VEE project.

## Current setup

- Next.js App Router deployed as a separate Vercel project.
- Supabase project: `wamathomo-control-plane`.
- One owner/admin account only. There is no customer account area or public registration flow.
- New Auth users receive a `pending` profile and cannot access the dashboard until explicitly promoted to the single `owner` role.
- Devices are not tied to customer accounts. Device enrollment and all app-facing writes go through server-side endpoints.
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

## Device enrollment

The Supabase Edge Function `device-enroll` is deployed and its source is stored at `supabase/functions/device-enroll/index.ts`.

Endpoint:

```
POST https://yzwsgairvkfjjboxiygq.supabase.co/functions/v1/device-enroll
Content-Type: application/json
```

Request body:

```json
{
  "device_id": "UUID generated once per app installation",
  "device_secret": "32 random bytes encoded as unpadded base64url",
  "device_name": "Android device label",
  "platform": "android",
  "app_version": "1.0.0"
}
```

The app must generate and persist its own random device ID and 32-byte secret on first launch. Keep the secret in Android Keystore-backed storage where available; never hardcode a shared secret in the app. The server stores only a SHA-256 hash of the device secret. First registration creates a `pending` device. Re-registration with the same ID and secret refreshes metadata. A different secret cannot take over an existing ID. Blocked or revoked devices receive a denial response.

This endpoint is not an approval endpoint and does not deliver VPN configurations. New registrations remain pending until the owner approves them. Before broad public rollout, add platform attestation and abuse/rate controls. The Android app has not yet been wired to call this endpoint.

## Device and configuration APIs

No public table insert policy exists for devices, VPN configs, assignments, usage events, or audit logs. Approval actions, encrypted VLESS config delivery, and usage ingestion must go through authenticated server endpoints. Store only hashed device credentials. Keep encryption keys and service-role credentials server-side.

## Health check

`GET /api/health` reports application status and whether the Supabase URL is configured. It does not expose credentials or claim that all application workflows are live.
