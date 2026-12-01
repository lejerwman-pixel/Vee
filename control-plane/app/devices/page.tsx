'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { createClient } from '../../lib/supabase-browser';

type Device = {
  id: string;
  device_id: string;
  device_name: string | null;
  platform: string | null;
  app_version: string | null;
  status: 'pending' | 'approved' | 'blocked' | 'revoked';
  last_seen_at: string | null;
  approved_at: string | null;
  blocked_at: string | null;
  created_at: string;
};

const filters = ['all', 'pending', 'approved', 'blocked', 'revoked'] as const;

function dateLabel(value: string | null) {
  if (!value) return 'Never';
  return new Date(value).toLocaleString();
}

export default function DevicesPage() {
  const [devices, setDevices] = useState<Device[]>([]);
  const [filter, setFilter] = useState<(typeof filters)[number]>('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [selected, setSelected] = useState<Device | null>(null);

  const loadDevices = useCallback(async () => {
    setLoading(true);
    setMessage('');
    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from('devices')
        .select('id,device_id,device_name,platform,app_version,status,last_seen_at,approved_at,blocked_at,created_at')
        .order('created_at', { ascending: false });
      if (error) throw error;
      setDevices((data ?? []) as Device[]);
      setSelected(current => current ? ((data ?? []).find((item: Device) => item.id === current.id) ?? null) : null);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not load devices.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadDevices(); }, [loadDevices]);

  const counts = useMemo(() => ({
    all: devices.length,
    pending: devices.filter(d => d.status === 'pending').length,
    approved: devices.filter(d => d.status === 'approved').length,
    blocked: devices.filter(d => d.status === 'blocked').length,
    revoked: devices.filter(d => d.status === 'revoked').length,
  }), [devices]);

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    return devices.filter(device => {
      const matchesStatus = filter === 'all' || device.status === filter;
      const matchesSearch = !term || [device.device_id, device.device_name, device.platform, device.app_version]
        .some(value => value?.toLowerCase().includes(term));
      return matchesStatus && matchesSearch;
    });
  }, [devices, filter, search]);

  async function changeStatus(device: Device, status: Device['status']) {
    const prompts: Record<Device['status'], string> = {
      pending: 'Return this device to pending?',
      approved: 'Approve this device and allow it to request assigned configurations?',
      blocked: 'Block this device? It will no longer be allowed to connect.',
      revoked: 'Permanently revoke this device? This action should be treated as final.',
    };
    if (!window.confirm(prompts[status])) return;
    setBusyId(device.id);
    setMessage('');
    try {
      const supabase = createClient();
      const update: Record<string, string | null> = { status };
      if (status === 'approved') update.approved_at = new Date().toISOString();
      if (status === 'blocked') update.blocked_at = new Date().toISOString();
      const { error } = await supabase.from('devices').update(update).eq('id', device.id);
      if (error) throw error;
      setMessage(`Device status changed to ${status}.`);
      await loadDevices();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not update device.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <main className="shell">
      <aside className="sidebar">
        <a className="brand" href="/"><span className="brand-mark">W</span><span>WAMATHOMO<small>CONTROL CENTRE</small></span></a>
        <div className="nav-label">WORKSPACE</div>
        <a className="nav" href="/"><span>◫</span> Overview</a>
        <a className="nav active" href="/devices"><span>◎</span> Device approvals</a>
        <a className="nav active" href="/devices"><span>▣</span> Devices</a>
        <a className="nav" href="/#configs"><span>⌘</span> VLESS configs</a>
        <a className="nav" href="/#usage"><span>▥</span> Usage & analytics</a>
        <div className="nav-label second">MANAGEMENT</div>
        <a className="nav" href="/#audit"><span>≡</span> Audit logs</a>
        <a className="nav" href="/#settings"><span>⚙</span> Settings</a>
        <div className="sidebar-bottom"><span className="status-dot" style={{ background: '#2fa875' }}></span> Database connected<br/><small>Waiting for device registrations</small></div>
      </aside>

      <section className="content device-content">
        <header className="topbar">
          <div><div className="eyebrow">VIĶI VPN / ADMINISTRATION</div><h1>Devices</h1></div>
          <div className="admin-pill"><span className="avatar">A</span><span>Administrator<small>Owner access</small></span></div>
        </header>

        <div className="device-intro">
          <div><h2>Device management</h2><p>Review installations and control which devices are allowed to use the service.</p></div>
          <button className="refresh-button" onClick={() => void loadDevices()} disabled={loading}>↻ Refresh</button>
        </div>

        <div className="device-stats">
          {filters.map(key => <button key={key} className={filter === key ? 'device-stat selected' : 'device-stat'} onClick={() => setFilter(key)}>
            <span>{key === 'all' ? 'All devices' : key[0].toUpperCase() + key.slice(1)}</span><strong>{counts[key]}</strong>
          </button>)}
        </div>

        <div className="device-toolbar">
          <input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search device ID, name, platform or version…" aria-label="Search devices" />
          <span>{visible.length} shown</span>
        </div>

        {message && <div className="device-message" role="status">{message}</div>}

        <div className="device-table-wrap">
          <table className="device-table">
            <thead><tr><th>DEVICE</th><th>STATUS</th><th>APP VERSION</th><th>LAST SEEN</th><th>ACTION</th></tr></thead>
            <tbody>
              {loading ? <tr><td colSpan={5} className="empty-cell">Loading registered devices…</td></tr> :
                visible.length === 0 ? <tr><td colSpan={5} className="empty-cell">{devices.length === 0 ? 'No devices registered yet. New app installations will appear here after device enrollment is connected.' : 'No devices match this filter.'}</td></tr> :
                visible.map(device => <tr key={device.id}>
                  <td><button className="device-name-button" onClick={() => setSelected(device)}>{device.device_name || 'Unnamed device'}</button><small className="device-id">{device.device_id}</small><small className="device-platform">{device.platform || 'Unknown platform'}</small></td>
                  <td><span className={`status-chip status-${device.status}`}>{device.status}</span></td>
                  <td>{device.app_version || '—'}</td>
                  <td>{dateLabel(device.last_seen_at)}</td>
                  <td><div className="device-actions">
                    {device.status === 'pending' && <button className="action-primary" disabled={busyId === device.id} onClick={() => void changeStatus(device, 'approved')}>Approve</button>}
                    {device.status === 'approved' && <button className="action-secondary" disabled={busyId === device.id} onClick={() => void changeStatus(device, 'blocked')}>Block</button>}
                    {device.status === 'blocked' && <button className="action-primary" disabled={busyId === device.id} onClick={() => void changeStatus(device, 'approved')}>Unblock</button>}
                    {device.status !== 'revoked' && <button className="action-danger" disabled={busyId === device.id} onClick={() => void changeStatus(device, 'revoked')}>Revoke</button>}
                    {device.status === 'revoked' && <span className="muted-action">Access revoked</span>}
                  </div></td>
                </tr>)}
            </tbody>
          </table>
        </div>

        {selected && <div className="device-detail-backdrop" onClick={() => setSelected(null)}>
          <section className="device-detail" onClick={event => event.stopPropagation()} role="dialog" aria-modal="true" aria-label="Device details">
            <button className="detail-close" onClick={() => setSelected(null)} aria-label="Close details">×</button>
            <div className="eyebrow">DEVICE DETAILS</div><h2>{selected.device_name || 'Unnamed device'}</h2>
            <span className={`status-chip status-${selected.status}`}>{selected.status}</span>
            <dl>
              <dt>Device ID</dt><dd>{selected.device_id}</dd>
              <dt>Platform</dt><dd>{selected.platform || 'Unknown'}</dd>
              <dt>App version</dt><dd>{selected.app_version || 'Unknown'}</dd>
              <dt>Registered</dt><dd>{dateLabel(selected.created_at)}</dd>
              <dt>Last seen</dt><dd>{dateLabel(selected.last_seen_at)}</dd>
              <dt>Approved</dt><dd>{dateLabel(selected.approved_at)}</dd>
              <dt>Blocked</dt><dd>{dateLabel(selected.blocked_at)}</dd>
            </dl>
            <p className="detail-note">Device credentials are never displayed in this panel.</p>
          </section>
        </div>}
      </section>
    </main>
  );
}
