import { createClient } from "npm:@supabase/supabase-js@2";
const url=Deno.env.get("SUPABASE_URL")!,serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
if(!url||!serviceKey)throw new Error("Server Supabase credentials unavailable.");
const db=createClient(url,serviceKey,{auth:{autoRefreshToken:false,persistSession:false}});
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json","Cache-Control":"no-store"};
const reply=(status:number,body:Record<string,unknown>)=>new Response(JSON.stringify(body),{status,headers:cors});
function fromB64(s:string){const raw=atob(s);return Uint8Array.from(raw,c=>c.charCodeAt(0));}
function toB64(b:Uint8Array){let raw="";for(const n of b)raw+=String.fromCharCode(n);return btoa(raw);}
function getKey(){const encoded=Deno.env.get("VLESS_CONFIG_ENCRYPTION_KEY")||"";if(!encoded)throw new Error("Set VLESS_CONFIG_ENCRYPTION_KEY in Supabase Function Secrets first.");const raw=fromB64(encoded);if(raw.length!==32)throw new Error("VLESS_CONFIG_ENCRYPTION_KEY must decode to 32 bytes.");return raw;}
async function encrypt(value:string){const key=await crypto.subtle.importKey("raw",getKey(),"AES-GCM",false,["encrypt"]);const nonce=crypto.getRandomValues(new Uint8Array(12));const ciphertext=await crypto.subtle.encrypt({name:"AES-GCM",iv:nonce},key,new TextEncoder().encode(value));return{config_ciphertext:toB64(new Uint8Array(ciphertext)),config_nonce:toB64(nonce),config_key_version:1};}
async function owner(req:Request){const auth=req.headers.get("authorization")||"",token=auth.replace(/^Bearer\s+/i,"");if(!token||token===auth)return false;const {data:{user},error}=await db.auth.getUser(token);if(error||!user)return false;const {data:p,error:e}=await db.from("profiles").select("role,status").eq("id",user.id).maybeSingle();return !e&&p?.role==="owner"&&p?.status==="active";}
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return reply(405,{error:"Method not allowed."});
 if(!await owner(req))return reply(401,{error:"Owner authentication required."});
 let b:Record<string,unknown>;try{b=await req.json();}catch{return reply(400,{error:"Valid JSON required."});}
 try{
  if(b.action==="list"){
   const [c,d,a]=await Promise.all([db.from("vpn_configs").select("id,name,protocol,enabled,expires_at,created_at,updated_at").order("created_at",{ascending:false}),db.from("devices").select("id,device_id,device_name,status").order("created_at",{ascending:false}),db.from("device_config_assignments").select("id,device_id,config_id,assigned_at")]);
   if(c.error||d.error||a.error)throw new Error("Could not load configuration data.");
   return reply(200,{configs:c.data||[],devices:d.data||[],assignments:a.data||[]});
  }
  if(b.action==="save"){
   const name=typeof b.name==="string"?b.name.trim():"",link=typeof b.link==="string"?b.link.trim():"";
   if(!name||name.length>80||!link||link.length>8192||/[\u0000-\u001f]/.test(link))return reply(400,{error:"Enter a valid config name and link."});
   const protocol=(link.match(/^([a-z0-9]+):\/\//i)?.[1]||"").toLowerCase();
   if(!["vless","trojan","vmess","ss","ssh"].includes(protocol))return reply(400,{error:"Supported links: VLESS, Trojan, VMess, Shadowsocks and SSH."});
   const encrypted=await encrypt(link),row={name,protocol,...encrypted,enabled:b.enabled!==false,expires_at:typeof b.expires_at==="string"&&b.expires_at?b.expires_at:null};
   const id=typeof b.id==="string"?b.id:"",result=id?await db.from("vpn_configs").update(row).eq("id",id).select("id,name,protocol,enabled,expires_at,updated_at").single():await db.from("vpn_configs").insert(row).select("id,name,protocol,enabled,expires_at,created_at").single();
   if(result.error)throw new Error("Could not save configuration.");
   return reply(200,{config:result.data});
  }
  if(b.action==="toggle"){if(typeof b.id!=="string"||typeof b.enabled!=="boolean")return reply(400,{error:"Config ID and enabled state required."});const {error}=await db.from("vpn_configs").update({enabled:b.enabled}).eq("id",b.id);if(error)throw new Error("Could not update configuration.");return reply(200,{ok:true});}
  if(b.action==="delete"){if(typeof b.id!=="string")return reply(400,{error:"Config ID required."});const {error}=await db.from("vpn_configs").delete().eq("id",b.id);if(error)throw new Error("Could not delete configuration.");return reply(200,{ok:true});}
  if(b.action==="assign"||b.action==="unassign"){
   if(typeof b.device_id!=="string"||typeof b.config_id!=="string")return reply(400,{error:"Device and config IDs required."});
   if(b.action==="assign"){const {error}=await db.from("device_config_assignments").upsert({device_id:b.device_id,config_id:b.config_id},{onConflict:"device_id,config_id",ignoreDuplicates:true});if(error)throw new Error("Could not assign configuration.");}
   else{const {error}=await db.from("device_config_assignments").delete().eq("device_id",b.device_id).eq("config_id",b.config_id);if(error)throw new Error("Could not remove assignment.");}
   return reply(200,{ok:true});
  }
  return reply(400,{error:"Unsupported action."});
 }catch(e){console.error("admin config operation failed",e);return reply(503,{error:e instanceof Error?e.message:"Server operation failed."});}
});