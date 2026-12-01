import { NextResponse } from 'next/server';

export const runtime = 'nodejs';

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: 'wamathomo-control-plane',
    status: 'scaffold',
    database: process.env.NEXT_PUBLIC_SUPABASE_URL ? 'configured' : 'not_configured',
    timestamp: new Date().toISOString(),
  });
}
