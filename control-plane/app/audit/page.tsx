'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { createClient } from '../../lib/supabase-browser';

type AuditEvent = {
  id: number;
  actor_id: string | null;
  action: string;
  target_type: string | null;
  target_id: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
};

function dateLabel(value: string) {
  return new Date(value).toLocaleString();
}

function eventLabel(action: string) {
  const labels: Record<string, string> = {
    'device.registered': 'Device registered',
    'device.status_changed': 'Device status changed',
  };
  return labels[action] || action.replaceAll('.', ' ').replaceAll('_', ' ');
}

export default function AuditPage() {
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');

  const loadEvents = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const supabase = createClient();
      const { data, error: queryError } = await supabase
        .from('audit_logs')
        .select('id,actor_id,action,target_type,target_id,metadata,created_at')
        .order('created_at', { ascending: false })
        .limit(100);
      if (queryError) throw queryError;
      setEvents((data ?? []) as AuditEvent[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load audit events.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadEvents(); }, [loadEvents]);

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return events;
    return events.filter(event =>
      [event.action, event.target_type, event.target_id, event.actor_id, JSON.stringify(event.metadata)]
        .some(value => value?.toLowerCase().includes(term))
    );
  }, [events, search]);

  return (
    <main className="shell">
      <aside className="sidebar">
        <a className="brand" href="/"><span className="brand-mark">W</span><span>WAMATHOMO<small>CONTROL CENTRE</small></span></a>
        <div className="nav-label">WORKSPACE</div>
        <a className="nav" href="/"><span>◫</span> Overview</a>
        <a className="nav" href="/devices"><span>◎</span> Devices</a>
        <a className="nav" href="/configs"><span>⌘</span> VLESS configs</a>
        <a className="nav" href="/usage"><span>▥</span> Usage & analytics</a>
        <div className="nav-label second">MANAGEMENT</div>
        <a className="nav" href="/limits"><span>◷</span> Data & days limits</a>
        <a className="nav" href="/messages"><span>✉</span> App messages</a>
        <a className="nav active" href="/audit"><span>≡</span> Audit logs</a>
        <div className="sidebar-bottom"><span className="status-dot" style={{ background: '#2fa875' }}></span> Database connected<br/><small>Owner-only activity history</small></div>
      </aside>

      <section className="content device-content">
        <header className="topbar">
          <div><div className="eyebrow">VIĶI VPN / SECURITY</div><h1>Audit logs</h1></div>
          <div className="admin-pill"><span className="avatar">A</span><span>Administrator<small>Owner access</small></span></div>
        </header>

        <div className="device-intro">
          <div><h2>Activity history</h2><p>Review device registrations and administrator status changes. Newest events appear first.</p></div>
          <button className="refresh-button" onClick={() => void loadEvents()} disabled={loading}>↻ Refresh</button>
        </div>

        <div className="audit-summary">
          <div><span>Events loaded</span><strong>{events.length}</strong></div>
          <div><span>Showing</span><strong>{visible.length}</strong></div>
          <div><span>History window</span><strong>Latest 100</strong></div>
        </div>

        <div className="device-toolbar">
          <input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search action, device or event details…" aria-label="Search audit logs" />
          <span>Latest 100 events</span>
        </div>

        {error && <div className="device-message" role="alert">{error}</div>}

        <div className="device-table-wrap">
          <table className="device-table audit-table">
            <thead><tr><th>EVENT</th><th>TARGET</th><th>ACTOR</th><th>DETAILS</th><th>TIME</th></tr></thead>
            <tbody>
              {loading ? <tr><td colSpan={5} className="empty-cell">Loading audit history…</td></tr> :
                visible.length === 0 ? <tr><td colSpan={5} className="empty-cell">{events.length === 0 ? 'No audit events yet. Device registrations and status changes will be recorded here automatically.' : 'No events match your search.'}</td></tr> :
                visible.map(event => {
                  const metadata = event.metadata || {};
                  const transition = metadata.from && metadata.to ? String(metadata.from) + ' → ' + String(metadata.to) : '';
                  return <tr key={event.id}>
                    <td><strong className="audit-event-name">{eventLabel(event.action)}</strong><small className="device-platform">{event.action}</small></td>
                    <td><span>{event.target_type || '—'}</span><small className="device-id">{event.target_id || '—'}</small></td>
                    <td>{event.actor_id ? 'Administrator' : 'System / enrollment'}<small className="device-id">{event.actor_id ? event.actor_id : 'System event'}</small></td>
                    <td>{transition || (metadata.status ? 'Initial status: ' + String(metadata.status) : '—')}<small className="device-id">{metadata.platform ? 'Platform: ' + String(metadata.platform) : ''}</small></td>
                    <td>{dateLabel(event.created_at)}</td>
                  </tr>;
                })}
            </tbody>
          </table>
        </div>
        <p className="audit-footnote">This page is read-only. Audit entries are generated by database triggers and cannot be edited from the dashboard.</p>
      </section>
    </main>
  );
}
