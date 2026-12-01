# WAMATHOMO Control Plane

A Next.js control centre for VIĶI VPN account, device, VLESS configuration and usage management.

## Current status

This branch contains the initial dashboard and health endpoint. It intentionally displays setup-pending states rather than fabricated accounts, devices, configurations or traffic.

## Architecture

- Next.js App Router on Vercel Functions.
- Supabase Auth for account identity and PostgreSQL for persistent records.
- Row-level security for user-scoped data.
- Server-only encryption for stored VPN configuration secrets.
- Device registration and approval workflow, with short-lived app credentials.
- Append-only audit and usage events with daily/monthly aggregates.

## Required environment variables

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` (server only; never expose to browser)
- `CONFIG_ENCRYPTION_KEY` (server only; 32-byte key encoded as base64)

Do not commit real credentials. Configure them in Vercel project settings.

## Health check

`GET /api/health` reports application status and whether the Supabase URL is configured. It does not expose secrets or claim that database connectivity has been verified.

## Database

Apply the reviewed SQL migration in `supabase/migrations/0001_initial_schema.sql` after connecting the Supabase project. Then configure the environment variables and deploy a preview for testing.
