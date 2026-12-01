'use client';

import { FormEvent, useState } from 'react';
import { createClient } from '../../lib/supabase-browser';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Sign-in could not be verified.');
      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('role,status')
        .eq('id', user.id)
        .maybeSingle();
      if (profileError) throw profileError;
      if (profile?.role !== 'owner' || profile?.status !== 'active') {
        await supabase.auth.signOut();
        throw new Error('This account is not enabled as the WAMATHOMO administrator.');
      }
      window.location.assign('/');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Sign-in failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-shell">
      <section className="auth-card">
        <a className="brand auth-brand" href="/"><span className="brand-mark">W</span><span>WAMATHOMO<small>ADMIN CONTROL CENTRE</small></span></a>
        <div className="eyebrow">ADMINISTRATOR ACCESS</div>
        <h1>Sign in</h1>
        <p className="auth-subtitle">This portal is restricted to the WAMATHOMO administrator. Customer accounts and public registration are not available here.</p>
        <form onSubmit={submit} className="auth-form">
          <label>Administrator email<input type="email" autoComplete="username" required value={email} onChange={e => setEmail(e.target.value)} placeholder="Admin email" /></label>
          <label>Password<input type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} placeholder="Your password" /></label>
          <button type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in to dashboard'}</button>
        </form>
        {message && <p className="auth-message" role="status">{message}</p>}
      </section>
    </main>
  );
}
