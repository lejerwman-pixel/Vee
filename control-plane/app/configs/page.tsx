'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { createClient } from '../../lib/supabase-browser';

type Config = {
  id:string;
  name:string;
  protocol:string;
  enabled:boolean;
  expires_at:string|null;
  created_at:string;
  host_data_limit_bytes:number|string;
  host_used_bytes:number|string;
  host_exhausted_at:string|null;
};
type Device = { id:string; device_id:string; device_name:string|null; status:string };
type Assignment = { id:string; device_id:string; config_id:string; assigned_at:string };

const GB = 1024 ** 3;
const bytesLabel = (value:number|string) => {
  const n = Number(value) || 0;
  if (n === 0) return '0 B';
  const units = ['B','KB','MB','GB','TB'];
  let amount = n, index = 0;
  while (amount >= 1024 && index < units.length - 1) { amount /= 1024; index++; }
  return amount.toFixed(index >= 2 ? 2 : 1) + ' ' + units[index];
};
const quotaLabel = (value:number|string) => Number(value) > 0 ? bytesLabel(value) : 'Unlimited';

export default function ConfigsPage() {
  const [configs,setConfigs]=useState<Config[]>([]);
  const [devices,setDevices]=useState<Device[]>([]);
  const [assignments,setAssignments]=useState<Assignment[]>([]);
  const [name,setName]=useState('');
  const [link,setLink]=useState('');
  const [expires,setExpires]=useState('');
  const [assignDevice,setAssignDevice]=useState('');
  const [assignConfig,setAssignConfig]=useState('');
  const [busy,setBusy]=useState(false);
  const [loading,setLoading]=useState(true);
  const [message,setMessage]=useState('');
  const [editing,setEditing]=useState<string|null>(null);
  const [quotaDrafts,setQuotaDrafts]=useState<Record<string,string>>({});

  const call=useCallback(async (body:Record<string,unknown>)=>{
    const supabase=createClient();
    const {data,error}=await supabase.functions.invoke('admin-configs',{body});
    if(error) throw error;
    if(data?.error) throw new Error(data.error);
    return data;
  },[]);

  const load=useCallback(async()=>{
    setLoading(true);setMessage('');
    try{
      const data=await call({action:'list'});
      const nextConfigs=(data.configs||[]) as Config[];
      setConfigs(nextConfigs);setDevices(data.devices||[]);setAssignments(data.assignments||[]);
      setQuotaDrafts(current=>{
        const next={...current};
        nextConfigs.forEach(c=>{if(next[c.id]===undefined)next[c.id]=Number(c.host_data_limit_bytes||0)?String(Number((Number(c.host_data_limit_bytes)/GB).toFixed(3))):'0';});
        return next;
      });
    }catch(e){setMessage(e instanceof Error?e.message:'Could not load configuration data.');}
    finally{setLoading(false);}
  },[call]);
  useEffect(()=>{void load();},[load]);

  const approvedDevices=useMemo(()=>devices.filter(d=>d.status==='approved'),[devices]);
  async function save(e:React.FormEvent){
    e.preventDefault();setBusy(true);setMessage('');
    try{
      await call({action:'save',id:editing||undefined,name,link,expires_at:expires||null,enabled:true});
      setName('');setLink('');setExpires('');setEditing(null);setMessage('Configuration saved and encrypted on the server.');await load();
    }catch(e){setMessage(e instanceof Error?e.message:'Could not save configuration.');}
    finally{setBusy(false);}
  }
  async function toggle(c:Config){
    setBusy(true);
    try{await call({action:'toggle',id:c.id,enabled:!c.enabled});await load();}
    catch(e){setMessage(e instanceof Error?e.message:'Could not update configuration.');}
    finally{setBusy(false);}
  }
  async function remove(c:Config){
    if(!window.confirm('Delete '+c.name+' and all its device assignments?'))return;
    setBusy(true);
    try{await call({action:'delete',id:c.id});setMessage('Configuration deleted.');await load();}
    catch(e){setMessage(e instanceof Error?e.message:'Could not delete configuration.');}
    finally{setBusy(false);}
  }
  async function assign(){
    if(!assignDevice||!assignConfig)return;
    setBusy(true);
    try{await call({action:'assign',device_id:assignDevice,config_id:assignConfig});setMessage('Configuration assigned.');await load();}
    catch(e){setMessage(e instanceof Error?e.message:'Could not assign configuration.');}
    finally{setBusy(false);}
  }
  async function unassign(a:Assignment){
    setBusy(true);
    try{await call({action:'unassign',device_id:a.device_id,config_id:a.config_id});await load();}
    catch(e){setMessage(e instanceof Error?e.message:'Could not remove assignment.');}
    finally{setBusy(false);}
  }
  async function saveHostLimit(c:Config){
    const gb=Number(quotaDrafts[c.id]??'0');
    if(!Number.isFinite(gb)||gb<0||!Number.isSafeInteger(Math.round(gb*GB))){
      setMessage('Enter a valid non-negative host allowance in GB.');return;
    }
    const bytes=Math.round(gb*GB);
    setBusy(true);setMessage('');
    try{
      await call({action:'host_limit_set',id:c.id,host_data_limit_bytes:bytes});
      setMessage(bytes===0?'Shared host allowance set to unlimited.':'Shared host allowance updated. The cap applies across all devices using this host.');
      await load();
    }catch(e){setMessage(e instanceof Error?e.message:'Could not update shared host allowance.');}
    finally{setBusy(false);}
  }
  async function resetHostUsage(c:Config){
    if(!window.confirm('Reset shared usage for "'+c.name+'"? This resets the host total for every device using this configuration. The allowance will not reset automatically.'))return;
    setBusy(true);setMessage('');
    try{
      await call({action:'host_limit_reset',id:c.id});
      setMessage('Shared host usage reset manually. All devices using this host now share the reset allowance.');
      await load();
    }catch(e){setMessage(e instanceof Error?e.message:'Could not reset shared host usage.');}
    finally{setBusy(false);}
  }
  function deviceLabel(id:string){const d=devices.find(x=>x.id===id);return d?.device_name||d?.device_id||id;}

  return <main className="shell">
    <aside className="sidebar">
      <a className="brand" href="/"><span className="brand-mark">W</span><span>WAMATHOMO<small>CONTROL CENTRE</small></span></a>
      <div className="nav-label">WORKSPACE</div>
      <a className="nav" href="/">◫ Overview</a><a className="nav" href="/devices">◎ Devices</a>
      <a className="nav active" href="/configs">⌘ VLESS configs</a><a className="nav" href="/usage">▥ Usage & analytics</a>
      <div className="nav-label second">MANAGEMENT</div><a className="nav" href="/limits">◷ Data & days limits</a><a className="nav" href="/messages">✉ App messages</a><a className="nav" href="/audit">≡ Audit logs</a>
      <div className="sidebar-bottom"><span className="status-dot" style={{background:'#2fa875'}}/> Secure config vault<br/><small>Server-side AES-GCM encryption</small></div>
    </aside>
    <section className="content device-content">
      <header className="topbar"><div><div className="eyebrow">VIĶI VPN / CONFIGURATION VAULT</div><h1>VLESS configs</h1></div><div className="admin-pill"><span className="avatar">A</span><span>Administrator<small>Owner access</small></span></div></header>
      <div className="device-intro"><div><h2>Configuration management</h2><p>Save supported connection links, encrypt them on the server and assign them to approved devices.</p></div><button className="refresh-button" onClick={()=>void load()} disabled={loading}>↻ Refresh</button></div>
      {message&&<div className="device-message" role="status">{message}</div>}
      <form onSubmit={save} className="card" style={{padding:20,marginBottom:22}}>
        <h2 style={{marginTop:0}}>{editing?'Edit configuration':'Add configuration'}</h2>
        <label className="field-label">Display name</label><input value={name} onChange={e=>setName(e.target.value)} required maxLength={80} placeholder="South Africa - Primary"/>
        <label className="field-label">Connection link</label><textarea value={link} onChange={e=>setLink(e.target.value)} required rows={4} maxLength={8192} placeholder="vless://… or ssh://…"/>
        <label className="field-label">Expiry (optional)</label><input type="datetime-local" value={expires} onChange={e=>setExpires(e.target.value)}/>
        <div style={{display:'flex',gap:10,marginTop:14}}><button className="action-primary" disabled={busy}>{busy?'Saving…':'Encrypt and save'}</button>{editing&&<button type="button" className="action-secondary" onClick={()=>{setEditing(null);setName('');setLink('');setExpires('');}}>Cancel edit</button>}</div>
        <p className="device-platform">Supported link formats: VLESS, Trojan, VMess, Shadowsocks and SSH. Raw links are sent only to the server for encryption and are not returned by the listing API.</p>
      </form>
      <div className="device-intro"><div><h2>Stored configurations</h2><p>{configs.length} configuration(s) in the encrypted vault.</p></div></div>
      <div className="device-table-wrap"><table className="device-table"><thead><tr><th>CONFIGURATION</th><th>PROTOCOL</th><th>STATUS</th><th>SHARED HOST USAGE</th><th>HOST ALLOWANCE</th><th>EXPIRES</th><th>ACTIONS</th></tr></thead><tbody>
        {loading?<tr><td colSpan={7} className="empty-cell">Loading…</td></tr>:configs.length===0?<tr><td colSpan={7} className="empty-cell">No configurations yet.</td></tr>:configs.map(c=>{
          const used=Number(c.host_used_bytes||0),limit=Number(c.host_data_limit_bytes||0),remaining=limit>0?Math.max(0,limit-used):null;
          const exhausted=Boolean(c.host_exhausted_at)||(limit>0&&used>=limit);
          return <tr key={c.id}>
            <td><strong>{c.name}</strong><small className="device-id">{c.id}</small></td>
            <td>{c.protocol.toUpperCase()}</td>
            <td><span className={c.enabled?'status-chip status-approved':'status-chip status-blocked'}>{c.enabled?'enabled':'disabled'}</span></td>
            <td><strong>{bytesLabel(used)}</strong><small className="device-platform">{remaining===null?'No shared cap':bytesLabel(remaining)+' remaining'}</small></td>
            <td>
              <span className={'status-chip '+(exhausted?'status-blocked':'status-approved')}>{exhausted?'exhausted':limit>0?'active cap':'unlimited'}</span>
              <div className="host-quota-control">
                <input aria-label={'Shared host allowance in GB for '+c.name} type="number" min="0" step="0.1" value={quotaDrafts[c.id]??'0'} onChange={e=>setQuotaDrafts(v=>({...v,[c.id]:e.target.value}))}/>
                <button className="action-secondary" disabled={busy} onClick={()=>void saveHostLimit(c)}>Set GB</button>
              </div>
              <small className="device-platform">Current cap: {quotaLabel(limit)}</small>
            </td>
            <td>{c.expires_at?new Date(c.expires_at).toLocaleString():'Never'}</td>
            <td><div className="device-actions"><button className="action-secondary" disabled={busy} onClick={()=>void resetHostUsage(c)}>Reset shared usage</button><button className="action-secondary" disabled={busy} onClick={()=>void toggle(c)}>{c.enabled?'Disable':'Enable'}</button><button className="action-danger" disabled={busy} onClick={()=>void remove(c)}>Delete</button></div></td>
          </tr>;
        })}</tbody></table></div>
      <p className="audit-footnote">Host usage is one shared pool across every device assigned to that configuration. Usage is not reset automatically; use “Reset shared usage” only when you intentionally renew the pool. Reported traffic can overshoot the cap between device heartbeat updates.</p>
      <div className="device-intro" style={{marginTop:28}}><div><h2>Assign to devices</h2><p>Only approved devices can receive configurations.</p></div></div>
      <div className="card" style={{padding:18,marginBottom:18}}>
        <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(210px,1fr))',gap:12}}>
          <select value={assignDevice} onChange={e=>setAssignDevice(e.target.value)}><option value="">Select approved device</option>{approvedDevices.map(d=><option key={d.id} value={d.id}>{d.device_name||'Android'} · {d.device_id.slice(0,8)}</option>)}</select>
          <select value={assignConfig} onChange={e=>setAssignConfig(e.target.value)}><option value="">Select config</option>{configs.filter(c=>c.enabled).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select>
          <button className="action-primary" disabled={busy||!assignDevice||!assignConfig} onClick={()=>void assign()}>Assign config</button>
        </div>
      </div>
      <div className="device-table-wrap"><table className="device-table"><thead><tr><th>DEVICE</th><th>CONFIG ID</th><th>ASSIGNED</th><th>ACTION</th></tr></thead><tbody>
        {assignments.length===0?<tr><td colSpan={4} className="empty-cell">No assignments yet.</td></tr>:assignments.map(a=><tr key={a.id}><td>{deviceLabel(a.device_id)}</td><td className="device-id">{a.config_id}</td><td>{new Date(a.assigned_at).toLocaleString()}</td><td><button className="action-danger" disabled={busy} onClick={()=>void unassign(a)}>Remove</button></td></tr>)}
      </tbody></table></div>
    </section>
  </main>;
}
