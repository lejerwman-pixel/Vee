const sections = [
  { title: 'Admin access', detail: 'Single administrator account and secure access controls', count: 'AUTH' },
  { title: 'Devices', detail: 'Automatic registration, blocks and app versions', count: 'DEV' },
  { title: 'VLESS configs', detail: 'Encrypted configuration vault and device assignments', count: 'CFG' },
  { title: 'Usage analytics', detail: 'Daily and monthly upload, download and session totals', count: 'USG' },
  { title: 'Audit trail', detail: 'Administrator actions and security events', count: 'LOG' },
  { title: 'App controls', detail: 'Minimum version, maintenance mode and announcements', count: 'APP' },
];

export default function Home() {
  return (
    <main className="shell">
      <aside className="sidebar">
        <a className="brand" href="#"><span className="brand-mark">W</span><span>WAMATHOMO<small>CONTROL CENTRE</small></span></a>
        <div className="nav-label">WORKSPACE</div>
        <a className="nav active" href="#overview"><span>◫</span> Overview</a>
        <a className="nav" href="/devices"><span>◎</span> Device approvals</a>
        <a className="nav" href="/devices"><span>▣</span> Devices</a>
        <a className="nav" href="#configs"><span>⌘</span> VLESS configs</a>
        <a className="nav" href="#usage"><span>▥</span> Usage & analytics</a>
        <div className="nav-label second">MANAGEMENT</div>
        <a className="nav" href="#audit"><span>≡</span> Audit logs</a>
        <a className="nav" href="#settings"><span>⚙</span> Settings</a>
        <div className="sidebar-bottom"><span className="status-dot"></span> Database connected<br/><small>Device enrollment awaiting app integration</small></div>
      </aside>
      <section className="content" id="overview">
        <header className="topbar"><div><div className="eyebrow">VIĶI VPN / ADMINISTRATION</div><h1>Overview</h1></div><div className="admin-pill"><span className="avatar">A</span><span>Administrator<small>Owner account active</small></span></div></header>
        <div className="notice"><span className="notice-icon">i</span><div><strong>Initial setup in progress</strong><p>The database and owner access are configured. Device management is ready; devices will appear after the Android app is connected to enrollment.</p></div></div>
        <div className="section-head"><div><h2>System overview</h2><p>Live totals will populate as devices register and usage data arrives.</p></div><span className="live-tag"><i></i> Awaiting live data</span></div>
        <div className="metrics">
          <article className="metric"><span>Total accounts</span><strong>—</strong><small>Awaiting device data</small></article>
          <article className="metric"><span>Registered devices</span><strong>—</strong><small>Not connected</small></article>
          <article className="metric"><span>Pending approvals</span><strong>—</strong><small>Not connected</small></article>
          <article className="metric"><span>Traffic this month</span><strong>—</strong><small>Not connected</small></article>
        </div>
        <div className="section-head modules-head"><div><h2>Management modules</h2><p>Core areas planned for the control centre.</p></div></div>
        <div className="modules">
          {sections.map((item) => <article className="module" key={item.count}><div className="module-top"><span className="module-icon">{item.count}</span><span className="arrow">↗</span></div><h3>{item.title}</h3><p>{item.detail}</p><span className="module-state">Setup pending</span></article>)}
        </div>
        <footer>WAMATHOMO <span>•</span> VIĶI VPN management platform <span>•</span> Initial build</footer>
      </section>
    </main>
  );
}
