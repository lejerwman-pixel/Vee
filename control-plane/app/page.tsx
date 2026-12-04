'use client';

import { useCallback, useEffect, useState } from 'react';
import { createClient } from '../lib/supabase-browser';

export default function Home(){
 const [stats,setStats]=useState({devices:0,pending:0,approved:0,traffic:0,configs:0,active:0});
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState('');
 const load=useCallback(async()=>{
  setLoading(true);setError('');
  try{
   const db=createClient();
   const [d,c,u,s]=await Promise.all([
    db.from('devices').select('id,status'),
    db.from('vpn_configs').select('id'),
    db.from('usage_daily').select('upload_bytes,download_bytes'),
    db.from('vpn_sessions').select('session_id').eq('state','active')
   ]);
   if(d.error)throw d.error;if(c.error)throw c.error;if(u.error)throw u.error;if(s.error)throw s.error;
   const devices=d.data||[],usage=u.data||[];
   setStats({devices:devices.length,pending:devices.filter(x=>x.status==='pending').length,approved:devices.filter(x=>x.status==='approved').length,
    traffic:usage.reduce((n,x)=>n+Number(x.upload_bytes||0)+Number(x.download_bytes||0),0),configs:(c.data||[]).length,active:(s.data||[]).length});
  }catch(e){setError(e instanceof Error?e.message:'Dashboard data unavailable.');}
  finally{setLoading(false);}
 },[]);
 useEffect(()=>{void load();},[load]);
 const fmt=(n:number)=>{let v=n,i=0;const u=['B','KB','MB','GB','TB'];while(v>=1024&&i<4){v/=1024;i++;}return (i?v.toFixed(1):String(v))+' '+u[i];};
 const modules=[
  {href:'/devices',title:'Devices',detail:'Approve, block, revoke and inspect installations',tag:'DEV'},
  {href:'/configs',title:'Encrypted configs',detail:'Create VLESS, SSH and other supported configs; assign them to devices',tag:'CFG'},
  {href:'/usage',title:'Usage analytics',detail:'Traffic totals, daily breakdowns and session history',tag:'USG'},
  {href:'/audit',title:'Audit trail',detail:'Review device registrations and administrator actions',tag:'LOG'}
 ];
 return <main className="shell">
  <aside className="sidebar"><a className="brand" href="/"><span className="brand-mark">W</span><span>WAMATHOMO<small>CONTROL CENTRE</small></span></a>
   <div className="nav-label">WORKSPACE</div><a className="nav active" href="/">◫ Overview</a><a className="nav" href="/devices">◎ Devices</a><a className="nav" href="/configs">⌘ VLESS configs</a><a className="nav" href="/usage">▥ Usage & analytics</a>
   <div className="nav-label second">MANAGEMENT</div><a className="nav" href="/limits">◷ Data & days limits</a><a className="nav" href="/messages">✉ App messages</a><a className="nav" href="/audit">≡ Audit logs</a>
   <div className="sidebar-bottom"><span className="status-dot" style={{background:'#2fa875'}}/> Control plane online<br/><small>Owner-only management</small></div>
  </aside>
  <section className="content" id="overview">
   <header className="topbar"><div><div className="eyebrow">VIĶI VPN / ADMINISTRATION</div><h1>Overview</h1></div><div className="admin-pill"><span className="avatar">A</span><span>Administrator<small>Owner account active</small></span></div></header>
   <div className="notice"><span className="notice-icon">i</span><div><strong>Live control plane</strong><p>Manage device approval, encrypted configuration assignments, VPN sessions and reported traffic from one place.</p></div></div>
   {error&&<div className="device-message" role="alert">{error}</div>}
   <div className="section-head"><div><h2>System overview</h2><p>Live totals from the control-plane database.</p></div><button className="refresh-button" onClick={()=>void load()} disabled={loading}>↻ Refresh</button></div>
   <div className="metrics">
    <article className="metric"><span>Registered devices</span><strong>{loading?'—':stats.devices}</strong><small>All device records</small></article>
    <article className="metric"><span>Pending approvals</span><strong>{loading?'—':stats.pending}</strong><small>Awaiting owner review</small></article>
    <article className="metric"><span>Approved devices</span><strong>{loading?'—':stats.approved}</strong><small>Eligible for service access</small></article>
    <article className="metric"><span>Reported traffic</span><strong>{loading?'—':fmt(stats.traffic)}</strong><small>All recorded usage</small></article>
   </div>
   <div className="section-head modules-head"><div><h2>Management modules</h2><p>{stats.configs} configs · {stats.active} active sessions</p></div></div>
   <div className="modules">{modules.map(m=><a className="module" href={m.href} key={m.tag} style={{textDecoration:'none',color:'inherit'}}><div className="module-top"><span className="module-icon">{m.tag}</span><span className="arrow">↗</span></div><h3>{m.title}</h3><p>{m.detail}</p><span className="module-state">Open module</span></a>)}</div>
   <footer>WAMATHOMO <span>•</span> VIĶI VPN management platform <span>•</span> Live control plane</footer>
  </section>
 </main>;
}
