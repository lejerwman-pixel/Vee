'use client';

import { useCallback, useEffect, useState } from 'react';
import { createClient } from '../../lib/supabase-browser';

type Device={id:string;device_id:string;device_name:string|null;status:string};
type Message={id:string;device_id:string|null;title:string;body:string;severity:string;is_active:boolean;starts_at:string;ends_at:string|null;created_at:string};
const dateLabel=(v:string|null)=>v?new Date(v).toLocaleString():'No expiry';

export default function MessagesPage(){
 const [devices,setDevices]=useState<Device[]>([]),[messages,setMessages]=useState<Message[]>([]);
 const [target,setTarget]=useState('all'),[title,setTitle]=useState(''),[body,setBody]=useState(''),[severity,setSeverity]=useState('info'),[ends,setEnds]=useState('');
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 const call=useCallback(async(payload:Record<string,unknown>)=>{const db=createClient();const {data,error}=await db.functions.invoke('admin-control',{body:payload});if(error)throw error;if(data?.error)throw new Error(data.error);return data;},[]);
 const load=useCallback(async()=>{setLoading(true);try{const [d,m]=await Promise.all([call({action:'list_devices'}),call({action:'list_messages'})]);setDevices(d.devices||[]);setMessages(m.messages||[]);}catch(e){setNotice(e instanceof Error?e.message:'Could not load app messages.');}finally{setLoading(false);}},[call]);
 useEffect(()=>{void load();},[load]);
 async function send(e:React.FormEvent){e.preventDefault();setBusy(true);setNotice('');try{await call({action:'create_message',device_id:target,title,body,severity,ends_at:ends?new Date(ends).toISOString():null});setTitle('');setBody('');setEnds('');setNotice('Message published. It will appear in the app on its next server check.');await load();}catch(e){setNotice(e instanceof Error?e.message:'Could not send message.');}finally{setBusy(false);}}
 async function toggle(m:Message){setBusy(true);try{await call({action:'toggle_message',id:m.id,is_active:!m.is_active});await load();}catch(e){setNotice(e instanceof Error?e.message:'Could not update message.');}finally{setBusy(false);}}
 async function remove(m:Message){if(!window.confirm('Delete this app message?'))return;setBusy(true);try{await call({action:'delete_message',id:m.id});await load();}catch(e){setNotice(e instanceof Error?e.message:'Could not delete message.');}finally{setBusy(false);}}
 const deviceName=(id:string|null)=>id?(devices.find(d=>d.id===id)?.device_name||devices.find(d=>d.id===id)?.device_id||'Selected device'):'All devices';
 return <main className="shell">
  <aside className="sidebar"><a className="brand" href="/"><span className="brand-mark">W</span><span>WAMATHOMO<small>CONTROL CENTRE</small></span></a>
   <div className="nav-label">WORKSPACE</div><a className="nav" href="/">◫ Overview</a><a className="nav" href="/devices">◎ Devices</a><a className="nav" href="/configs">⌘ Configs</a><a className="nav" href="/usage">▥ Usage & analytics</a>
   <div className="nav-label second">MANAGEMENT</div><a className="nav" href="/limits">◷ Data & days limits</a><a className="nav active" href="/messages">✉ App messages</a><a className="nav" href="/audit">≡ Audit logs</a>
   <div className="sidebar-bottom"><span className="status-dot" style={{background:'#2fa875'}}/> App announcements<br/><small>Push on next app sync</small></div>
  </aside>
  <section className="content device-content">
   <header className="topbar"><div><div className="eyebrow">VIĶI VPN / COMMUNICATION</div><h1>App messages</h1></div><div className="admin-pill"><span className="avatar">A</span><span>Administrator<small>Owner access</small></span></div></header>
   <div className="device-intro"><div><h2>Send an announcement</h2><p>Publish a message to every device or target one installation.</p></div><button className="refresh-button" onClick={()=>void load()} disabled={loading}>↻ Refresh</button></div>
   {notice&&<div className="device-message" role="status">{notice}</div>}
   <form className="card" style={{padding:20,maxWidth:820,marginBottom:24}} onSubmit={send}>
    <label className="field-label">Recipients</label><select value={target} onChange={e=>setTarget(e.target.value)}><option value="all">All devices</option>{devices.map(d=><option key={d.id} value={d.id}>{d.device_name||'Unnamed'} · {d.device_id.slice(0,8)} · {d.status}</option>)}</select>
    <label className="field-label">Message title</label><input value={title} onChange={e=>setTitle(e.target.value)} maxLength={80} required placeholder="Server temporarily offline"/>
    <label className="field-label">Message</label><textarea value={body} onChange={e=>setBody(e.target.value)} rows={4} maxLength={1200} required placeholder="We are performing maintenance. Service will return shortly."/>
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(190px,1fr))',gap:14,marginTop:14}}>
     <div><label className="field-label">Message type</label><select value={severity} onChange={e=>setSeverity(e.target.value)}><option value="info">Information</option><option value="success">Success</option><option value="warning">Warning</option><option value="maintenance">Maintenance</option></select></div>
     <div><label className="field-label">Automatically expire (optional)</label><input type="datetime-local" value={ends} onChange={e=>setEnds(e.target.value)}/></div>
    </div>
    <button className="action-primary" disabled={busy} style={{marginTop:16}}>{busy?'Publishing…':'Publish message'}</button>
   </form>
   <div className="device-intro"><div><h2>Message history</h2><p>Active messages are returned to the app during its regular server check.</p></div></div>
   <div className="device-table-wrap"><table className="device-table"><thead><tr><th>MESSAGE</th><th>RECIPIENTS</th><th>TYPE</th><th>STATUS</th><th>EXPIRES</th><th>ACTIONS</th></tr></thead><tbody>
    {loading?<tr><td colSpan={6} className="empty-cell">Loading messages…</td></tr>:messages.length===0?<tr><td colSpan={6} className="empty-cell">No messages have been published.</td></tr>:messages.map(m=><tr key={m.id}><td><strong>{m.title}</strong><small className="device-platform">{m.body}</small></td><td>{deviceName(m.device_id)}</td><td><span className="status-chip status-pending">{m.severity}</span></td><td><span className={'status-chip '+(m.is_active?'status-approved':'status-blocked')}>{m.is_active?'active':'disabled'}</span></td><td>{dateLabel(m.ends_at)}</td><td><div className="device-actions"><button className="action-secondary" disabled={busy} onClick={()=>void toggle(m)}>{m.is_active?'Disable':'Enable'}</button><button className="action-danger" disabled={busy} onClick={()=>void remove(m)}>Delete</button></div></td></tr>)}
   </tbody></table></div>
  </section>
 </main>;
}
