import { createClient } from "npm:@supabase/supabase-js@2";
const url=Deno.env.get("SUPABASE_URL")!, serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
if(!url||!serviceKey) throw new Error("Server Supabase credentials unavailable.");
const db=createClient(url,serviceKey,{auth:{autoRefreshToken:false,persistSession:false}});
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"content-type, apikey, authorization","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json","Cache-Control":"no-store"};
const reply=(status:number,body:Record<string,unknown>)=>new Response(JSON.stringify(body),{status,headers:cors});
function isUuid(v:unknown):v is string{return typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);}
async function hash(v:string){const b=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v));return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,"0")).join("");}
function fromB64(s:string){const raw=atob(s);return Uint8Array.from(raw,c=>c.charCodeAt(0));}
async function decryptConfig(ciphertext:string,nonce:string,version:number){
 if(version!==1)throw new Error("Unsupported config key version.");
 const encoded=Deno.env.get("VLESS_CONFIG_ENCRYPTION_KEY")||"";
 if(!encoded)throw new Error("Config encryption is not configured on the server.");
 const raw=fromB64(encoded);if(raw.length!==32)throw new Error("Config key must decode to 32 bytes.");
 const key=await crypto.subtle.importKey("raw",raw,"AES-GCM",false,["decrypt"]);
 const clear=await crypto.subtle.decrypt({name:"AES-GCM",iv:fromB64(nonce)},key,fromB64(ciphertext));
 return new TextDecoder().decode(clear);
}
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return reply(405,{error:"Method not allowed."});
 if(Number(req.headers.get("content-length")||"0")>12000)return reply(413,{error:"Request too large."});
 let body:Record<string,unknown>;try{body=await req.json();}catch{return reply(400,{error:"Valid JSON required."});}
 const deviceId=body.device_id,secret=body.device_secret,action=body.action;
 if(!isUuid(deviceId))return reply(400,{error:"Invalid device ID."});
 if(typeof secret!=="string"||!/^[A-Za-z0-9_-]{43,44}$/.test(secret))return reply(400,{error:"Invalid device credential."});
 if(typeof action!=="string"||!["configs","usage","session_start","session_heartbeat","session_stop"].includes(action))return reply(400,{error:"Unsupported action."});
 const {data:device,error:deviceError}=await db.from("devices").select("id,status,credential_hash").eq("device_id",deviceId).maybeSingle();
 if(deviceError){console.error("device lookup failed",deviceError);return reply(503,{error:"Device service unavailable."});}
 if(!device||!device.credential_hash||device.credential_hash!==await hash(secret))return reply(401,{error:"Device authentication failed."});
 if(device.status!=="approved"){
  const {data:activeSessions}=await db.from("vpn_sessions").select("session_id,upload_bytes,download_bytes").eq("device_id",device.id).eq("state","active");
  for(const session of activeSessions||[]){
   await db.rpc("record_vpn_heartbeat",{p_session_id:session.session_id,p_device_id:device.id,p_upload_bytes:Number(session.upload_bytes||0),p_download_bytes:Number(session.download_bytes||0),p_close:true});
  }
  return reply(403,{status:device.status,error:"Device is not approved."});
 }
 if(action==="configs"){
  const {data,error}=await db.from("device_config_assignments").select("config_id,config:vpn_configs(id,name,protocol,config_ciphertext,config_nonce,config_key_version,enabled,expires_at)").eq("device_id",device.id);
  if(error){console.error("config assignment lookup failed",error);return reply(503,{error:"Could not load assigned configurations."});}
  const configs:Record<string,unknown>[]=[];
  for(const row of data||[]){const c=row.config as Record<string,unknown>|null;if(!c||c.enabled!==true)continue;
   if(typeof c.expires_at==="string"&&Date.parse(c.expires_at)<=Date.now())continue;
   try{const link=await decryptConfig(String(c.config_ciphertext),String(c.config_nonce),Number(c.config_key_version));configs.push({id:c.id,name:c.name,protocol:c.protocol,link});}
   catch(e){console.error("config decrypt failed",e);return reply(503,{error:"A configuration could not be decrypted."});}}
  return reply(200,{status:"approved",configs,messages:[]});
 }
 if(action==="usage"){
  const now=new Date(),monthStart=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),1)).toISOString().slice(0,10);
  const {data,error}=await db.from("usage_daily").select("upload_bytes,download_bytes").eq("device_id",device.id).gte("usage_date",monthStart);
  if(error)return reply(503,{error:"Usage is temporarily unavailable."});
  const upload=(data||[]).reduce((n,r)=>n+Number(r.upload_bytes||0),0),download=(data||[]).reduce((n,r)=>n+Number(r.download_bytes||0),0);
  const {data:cap}=await db.from("app_settings").select("value").eq("key","monthly_data_cap_bytes").maybeSingle();
  const total=Number((cap?.value as Record<string,unknown>|null)?.bytes||0);
  return reply(200,{used_bytes:upload+download,upload_bytes:upload,download_bytes:download,total_bytes:total,period_start:monthStart});
 }
 if(action==="session_start"){
  const configId=isUuid(body.config_id)?body.config_id:null;
  if(configId){const {data:assigned,error}=await db.from("device_config_assignments").select("config_id,config:vpn_configs(id,enabled,expires_at)").eq("device_id",device.id).eq("config_id",configId).maybeSingle();
   const c=assigned?.config as Record<string,unknown>|null;
   if(error||!c||c.enabled!==true||(typeof c.expires_at==="string"&&Date.parse(c.expires_at)<=Date.now()))return reply(403,{error:"Configuration is not assigned or enabled."});}
  const sessionId=crypto.randomUUID(),now=new Date().toISOString();
  const {error}=await db.from("vpn_sessions").insert({session_id:sessionId,device_id:device.id,config_id:configId,state:"active",started_at:now,last_report_at:now});
  if(error){console.error("session start failed",error);return reply(503,{error:"Could not start usage session."});}
  const day=now.slice(0,10);const {data:current}=await db.from("usage_daily").select("sessions").eq("device_id",device.id).eq("usage_date",day).maybeSingle();
  const {error:dailyError}=await db.from("usage_daily").upsert({device_id:device.id,usage_date:day,sessions:Number(current?.sessions||0)+1},{onConflict:"device_id,usage_date"});
  if(dailyError)console.error("daily session count update failed",dailyError);
  return reply(201,{session_id:sessionId,started_at:now});
 }
 if(action==="session_heartbeat"||action==="session_stop"){
  const sessionId=body.session_id,up=Number(body.upload_bytes),down=Number(body.download_bytes);
  if(!isUuid(sessionId)||!Number.isSafeInteger(up)||!Number.isSafeInteger(down)||up<0||down<0)return reply(400,{error:"Invalid session counters."});
  const {data,error}=await db.rpc("record_vpn_heartbeat",{p_session_id:sessionId,p_device_id:device.id,p_upload_bytes:up,p_download_bytes:down,p_close:action==="session_stop"});
  if(error){console.error("session accounting failed",error);return reply(409,{error:"Session could not be updated."});}
  return reply(200,data as Record<string,unknown>);
 }
 return reply(400,{error:"Unsupported action."});
});