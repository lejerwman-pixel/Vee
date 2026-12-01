import { createClient } from "npm:@supabase/supabase-js@2";

const supabaseUrl = Deno.env.get("SUPABASE_URL");
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
if (!supabaseUrl || !serviceRoleKey) {
  throw new Error("Required server-side Supabase environment is unavailable.");
}
const db = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};

function reply(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), { status, headers: corsHeaders });
}

function isUuid(value: unknown): value is string {
  return typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function isSafeText(value: unknown, max: number): value is string {
  return typeof value === "string" && value.trim().length > 0 &&
    value.length <= max && !/[\u0000-\u001f\u007f]/.test(value);
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return reply(405, { error: "Method not allowed." });

  const length = Number(req.headers.get("content-length") ?? "0");
  if (length > 4096) return reply(413, { error: "Request too large." });

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return reply(400, { error: "A valid JSON body is required." });
  }

  const deviceId = body.device_id;
  const deviceSecret = body.device_secret;
  const deviceName = body.device_name;
  const platform = body.platform;
  const appVersion = body.app_version;

  if (!isUuid(deviceId)) return reply(400, { error: "device_id must be a UUID." });
  if (typeof deviceSecret !== "string" ||
      !/^[A-Za-z0-9_-]{43,44}$/.test(deviceSecret)) {
    return reply(400, { error: "device_secret must be a 32-byte base64url secret." });
  }
  if (!isSafeText(deviceName, 80)) return reply(400, { error: "device_name is invalid." });
  if (platform !== "android") return reply(400, { error: "Unsupported platform." });
  if (!isSafeText(appVersion, 32)) return reply(400, { error: "app_version is invalid." });

  const credentialHash = await sha256Hex(deviceSecret);
  const { data: existing, error: lookupError } = await db
    .from("devices")
    .select("id, credential_hash, status")
    .eq("device_id", deviceId)
    .maybeSingle();

  if (lookupError) {
    console.error("device lookup failed", lookupError);
    return reply(500, { error: "Device registration is temporarily unavailable." });
  }

  if (existing) {
    if (!existing.credential_hash || existing.credential_hash !== credentialHash) {
      return reply(409, { error: "This device ID is already registered." });
    }

    const now = new Date().toISOString();
    const { error: updateError } = await db.from("devices").update({
      device_name: deviceName.trim(),
      platform,
      app_version: appVersion.trim(),
      last_seen_at: now,
      updated_at: now,
    }).eq("id", existing.id);

    if (updateError) {
      console.error("device refresh failed", updateError);
      return reply(500, { error: "Device registration is temporarily unavailable." });
    }

    if (existing.status === "blocked" || existing.status === "revoked") {
      return reply(403, { status: existing.status, message: "This device is not permitted." });
    }
    return reply(200, { status: existing.status, device_id: deviceId });
  }

  const { error: insertError } = await db.from("devices").insert({
    device_id: deviceId,
    device_name: deviceName.trim(),
    platform,
    app_version: appVersion.trim(),
    status: "pending",
    credential_hash: credentialHash,
    last_seen_at: new Date().toISOString(),
  });

  if (insertError) {
    if (insertError.code === "23505") {
      return reply(409, { error: "This device ID is already registered." });
    }
    console.error("device enrollment failed", insertError);
    return reply(500, { error: "Device registration is temporarily unavailable." });
  }

  return reply(201, { status: "pending", device_id: deviceId });
});
