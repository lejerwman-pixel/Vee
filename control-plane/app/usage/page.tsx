'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { createClient } from '../../lib/supabase-browser';

type Usage = { device_id:string; usage_date:string; upload_bytes:number; download_bytes:number; duration_seconds:number; sessions:number; device?:{device_name:string|null;device_id:string}|null };
type Session = { session_id:string; device_id:string; config_id:string|null; state:string; started_at:string; ended_at:string|null; upload_bytes:number; download_bytes:number; device?:{device_name:string|null;device_id:string}|null };

const bytes=(n:number)=>{let v=Number(n)||0;const units=['B','KB','MB','GB','TB'];let i=0;while(v>=1024&&i<4){v/=1024;i++;}return (i?v.toFixed(1):String(v))+' '+units[i];};
const duration=(n:number)=>{n=Math.max(0,Number(n)||0);const h=Math.floor(n/3600),m=Math.floor((n%3600)/60);return h? h+'h '+m+'m':m+'m '+(n%60)+'s';};

export default function UsagePage(){
 const [rows,setRows]=useState<Usage[]>([]);const [sessions,setSessions]=useState<Session[]>([]);
 const [loading,setLoading]=useState(true);const [error,setError]=useState('');
 const load=useCallback(async()=>{
  setLoading(true);setError('');
  try{
   const db=createClient();
   const [u,s]=await Promise.all([
    db.from('usage_daily').select('device_id,usage_date,upload_bytes,download_bytes,duration_seconds,sessions,device:devices(device_name,device_id)').order('usage_date',{ascending:false}).limit(500),
    db.from('vpn_sessions').select('session_id,device_id,config_id,state,started_at,ended_at,upload_bytes,download_bytes,device:devices(device_name,device_id)').order('started_at',{ascending:false}).limit(100)
   ]);
   if(u.error)throw u.error;if(s.error)throw s.error;
   setRows((u.data||[]) as unknown as Usage[]);setSessions((s.data||[]) as unknown as Session[]);
  }catch(e){setError(e instanceof Error?e.message:'Could not load usage data.');}
  finally{setLoading(false);}
 },[]);
 useEffect(()=>{void load();},[load]);
 const totals=useMemo(()=>rows.reduce((a,r)=>({up:a.up+Number(r.upload_bytes||0),down:a.down+Number(r.download_bytes||0),duration:a.duration+Number(r.duration_seconds||0),sessions:a.sessions+Number(r.sessions||0)}),{up:0,down:0,duration:0,sessions:0}),[rows]);
 const deviceName=(s:Usage|Session)=>s.device?.device_name||s.device?.device_id||s.device_id;
 return <main className="shell">
  <aside className="sidebar"><a className="brand" href="/"><span className="brand-mark">W</span><span>WAMATHOMO<small>CONTROL CENTRE</small></span></a>
   <div className="nav-label">WORKSPACE</div><a className="nav" href="/">◫ Overview</a><a className="nav" href="/devices">◎ Devices</a><a className="nav" href="/configs">⌘ VLESS configs</a><a className="nav active" href="/usage">▥ Usage & analytics</a>
   <div className="nav-label second">MANAGEMENT</div><a className="nav" href="/limits">◷ Data & days limits</a><a className="nav" href="/messages">✉ App messages</a><a className="nav" href="/audit">≡ Audit logs</a><div className="sidebar-bottom"><span className="status-dot" style={{background:'#2fa875'}}/> Usage accounting<br/><small>Device-reported tunnel counters</small></div>
  </aside>
  <section className="content device-content">
   <header className="topbar"><div><div className="eyebrow">VIĶI VPN / ANALYTICS</div><h1>Usage & analytics</h1></div><div className="admin-pill"><span className="avatar">A</span><span>Administrator<small>Owner access</small></span></div></header>
   <div className="device-intro"><div><h2>Traffic overview</h2><p>Totals are aggregated from authenticated device session reports.</p></div><button className="refresh-button" onClick={()=>void load()} disabled={loading}>↻ Refresh</button></div>
   {error&&<div className="device-message" role="alert">{error}</div>}
   <div className="device-stats">
    <div className="device-stat"><span>Upload</span><strong>{bytes(totals.up)}</strong></div><div className="device-stat"><span>Download</span><strong>{bytes(totals.down)}</strong></div><div className="device-stat"><span>Sessions</span><strong>{totals.sessions}</strong></div><div className="device-stat"><span>Connected time</span><strong>{duration(totals.duration)}</strong></div>
   </div>
   <div className="device-intro"><div><h2>Daily usage</h2><p>Latest 500 device/day records.</p></div></div>
   <div className="device-table-wrap"><table className="device-table"><thead><tr><th>DEVICE</th><th>DATE (UTC)</th><th>UPLOAD</th><th>DOWNLOAD</th><th>TIME</th><th>SESSIONS</th></tr></thead><tbody>
    {loading?<tr><td colSpan={6} className="empty-cell">Loading usage…</td></tr>:rows.length===0?<tr><td colSpan={6} className="empty-cell">No usage has been reported yet.</td></tr>:rows.map((r,i)=><tr key={r.device_id+r.usage_date+i}><td>{deviceName(r)}</td><td>{r.usage_date}</td><td>{bytes(r.upload_bytes)}</td><td>{bytes(r.download_bytes)}</td><td>{duration(r.duration_seconds)}</td><td>{r.sessions}</td></tr>)}
   </tbody></table></div>
   <div className="device-intro" style={{marginTop:28}}><div><h2>Recent sessions</h2><p>Most recent 100 sessions.</p></div></div>
   <div className="device-table-wrap"><table className="device-table"><thead><tr><th>DEVICE</th><th>STATUS</th><th>STARTED</th><th>ENDED</th><th>TRAFFIC</th></tr></thead><tbody>
    {loading?<tr><td colSpan={5} className="empty-cell">Loading sessions…</td></tr>:sessions.length===0?<tr><td colSpan={5} className="empty-cell">No VPN sessions recorded yet.</td></tr>:sessions.map(s=><tr key={s.session_id}><td>{deviceName(s)}</td><td><span className={s.state==='active'?'status-chip status-approved':'status-chip status-blocked'}>{s.state}</span></td><td>{new Date(s.started_at).toLocaleString()}</td><td>{s.ended_at?new Date(s.ended_at).toLocaleString():'—'}</td><td>{bytes(Number(s.upload_bytes)+Number(s.download_bytes))}</td></tr>)}
   </tbody></table></div>
   <p className="audit-footnote">Traffic values are client-reported by the Android tunnel engine and authenticated by each device credential. They are useful for service analytics but are not tamper-proof billing measurements.</p>
  </section>
 </main>;
}
