'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { createClient } from '../../lib/supabase-browser';

type Device={id:string;device_id:string;device_name:string|null;status:string;data_limit_bytes:number|string;days_limit:number;limit_started_at:string|null;access_expires_at:string|null};
const GB=1024**3;
const fmtBytes=(n:number)=>{if(!n)return 'Unlimited';let v=n,i=0;const u=['B','GB','TB'];if(v>=GB){v/=GB;i=1;}else u[1]='GB';return (i?v.toFixed(2):String(v))+' '+u[i];};
const fmtDate=(v:string|null)=>v?new Date(v).toLocaleString():'No expiry';

export default function LimitsPage(){
 const [devices,setDevices]=useState<Device[]>([]),[selected,setSelected]=useState('');
 const [gb,setGb]=useState(''),[days,setDays]=useState(''),[reset,setReset]=useState(false);
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 const call=useCallback(async(body:Record<string,unknown>)=>{const db=createClient();const {data,error}=await db.functions.invoke('admin-control',{body});if(error)throw error;if(data?.error)throw new Error(data.error);return data;},[]);
 const load=useCallback(async()=>{setLoading(true);try{const d=await call({action:'list_devices'});setDevices(d.devices||[]);}catch(e){setNotice(e instanceof Error?e.message:'Could not load device limits.');}finally{setLoading(false);}},[call]);
 useEffect(()=>{void load();},[load]);
 const current=useMemo(()=>devices.find(d=>d.id===selected)||null,[devices,selected]);
 function choose(id:string){setSelected(id);const d=devices.find(x=>x.id===id);if(d){const n=Number(d.data_limit_bytes||0);setGb(n?String(Number((n/GB).toFixed(3))):'0');setDays(String(d.days_limit||0));setReset(false);}}
 async function save(e:React.FormEvent){e.preventDefault();if(!selected)return;const g=Number(gb),day=Number(days);if(!Number.isFinite(g)||g<0||!Number.isInteger(day)||day<0){setNotice('Enter a valid data amount and whole number of days.');return;}const bytes=Math.round(g*GB);if(!Number.isSafeInteger(bytes)){setNotice('Data allowance is too large.');return;}setBusy(true);setNotice('');try{await call({action:'set_limits',device_id:selected,data_limit_bytes:bytes,days_limit:day,reset_period:reset});setNotice('Device allowance saved. The app will receive the new limits on its next server check.');await load();}catch(e){setNotice(e instanceof Error?e.message:'Could not save limits.');}finally{setBusy(false);}}
 return <main className="shell">
  <aside className="sidebar"><a className="brand" href="/"><span className="brand-mark">W</span><span>WAMATHOMO<small>CONTROL CENTRE</small></span></a>
   <div className="nav-label">WORKSPACE</div><a className="nav" href="/">◫ Overview</a><a className="nav" href="/devices">◎ Devices</a><a className="nav" href="/configs">⌘ Configs</a><a className="nav" href="/usage">▥ Usage & analytics</a>
   <div className="nav-label second">MANAGEMENT</div><a className="nav active" href="/limits">◷ Data & days limits</a><a className="nav" href="/messages">✉ App messages</a><a className="nav" href="/audit">≡ Audit logs</a>
   <div className="sidebar-bottom"><span className="status-dot" style={{background:'#2fa875'}}/> Per-device allowances<br/><small>Server-enforced limits</small></div>
  </aside>
  <section className="content device-content">
   <header className="topbar"><div><div className="eyebrow">VIĶI VPN / ACCESS CONTROL</div><h1>Data & days limits</h1></div><div className="admin-pill"><span className="avatar">A</span><span>Administrator<small>Owner access</small></span></div></header>
   <div className="device-intro"><div><h2>Device allowances</h2><p>Set a separate data allowance and validity period for each approved device. Zero means unlimited.</p></div><button className="refresh-button" onClick={()=>void load()} disabled={loading}>↻ Refresh</button></div>
   {notice&&<div className="device-message" role="status">{notice}</div>}
   <div className="device-table-wrap"><table className="device-table"><thead><tr><th>DEVICE</th><th>STATUS</th><th>DATA ALLOWANCE</th><th>VALIDITY</th><th>STARTED</th><th>EXPIRES</th></tr></thead><tbody>
    {loading?<tr><td colSpan={6} className="empty-cell">Loading devices…</td></tr>:devices.length===0?<tr><td colSpan={6} className="empty-cell">No devices registered yet.</td></tr>:devices.map(d=><tr key={d.id}><td><strong>{d.device_name||'Unnamed device'}</strong><small className="device-id">{d.device_id}</small></td><td><span className={'status-chip status-'+d.status}>{d.status}</span></td><td>{fmtBytes(Number(d.data_limit_bytes||0))}</td><td>{d.days_limit?d.days_limit+' days':'Unlimited'}</td><td>{fmtDate(d.limit_started_at)}</td><td>{fmtDate(d.access_expires_at)}</td></tr>)}
   </tbody></table></div>
   <div className="device-intro" style={{marginTop:28}}><div><h2>Assign or update an allowance</h2><p>Changing limits preserves the current period unless you explicitly start a fresh period.</p></div></div>
   <form className="card" style={{padding:20,maxWidth:720}} onSubmit={save}>
    <label className="field-label">Device</label><select value={selected} onChange={e=>choose(e.target.value)} required><option value="">Select a device</option>{devices.map(d=><option key={d.id} value={d.id}>{d.device_name||'Unnamed'} · {d.device_id.slice(0,8)} · {d.status}</option>)}</select>
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(190px,1fr))',gap:14,marginTop:14}}>
     <div><label className="field-label">Data allowance (GB)</label><input type="number" min="0" step="0.1" value={gb} onChange={e=>setGb(e.target.value)} placeholder="0 = unlimited" required/><small className="device-platform">Example: 5 = 5 GB</small></div>
     <div><label className="field-label">Validity (days)</label><input type="number" min="0" step="1" value={days} onChange={e=>setDays(e.target.value)} placeholder="0 = unlimited" required/><small className="device-platform">Example: 30 = 30 days</small></div>
    </div>
    <label style={{display:'flex',alignItems:'center',gap:9,fontSize:12,color:'#52647a',margin:'18px 0'}}><input type="checkbox" checked={reset} onChange={e=>setReset(e.target.checked)}/> Start a fresh allowance period now (renew/reset its usage window)</label>
    <button className="action-primary" disabled={busy||!selected}>{busy?'Saving…':'Save device limits'}</button>
    {current&&<p className="device-platform">Current period started: {fmtDate(current.limit_started_at)} · Current expiry: {fmtDate(current.access_expires_at)}</p>}
   </form>
  </section>
 </main>;
}
