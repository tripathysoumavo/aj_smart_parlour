'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';

export default function Access() {
  const [mobile, setMobile] = useState('');
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [checkingSaved, setCheckingSaved] = useState(true);
  
  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    async function openSaved() {
      try {
        const saved = localStorage.getItem('aj_member_url');
        const prefix = location.origin + '/member/';
        const token = saved?.startsWith(prefix) ? saved.slice(prefix.length) : '';
        if (token && !token.includes('/')) {
          const response = await fetch('/api/member/' + encodeURIComponent(token), { cache: 'no-store', signal: controller.signal });
          if (response.ok && !cancelled && saved) {
            location.replace(saved);
            return;
          }
        }
      } catch {
        // Show the sign-in form if the link cannot be checked.
      } finally {
        clearTimeout(timeout);
      }
      if (!cancelled) setCheckingSaved(false);
    }
    void openSaved();
    return () => {
      cancelled = true;
      clearTimeout(timeout);
      controller.abort();
    };
  }, []);
  if (checkingSaved) return 'Checking saved membership...';
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const r = await fetch('/api/member/access', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mobile, pin }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'Could not open membership.');

      try {
        localStorage.setItem('aj_member_url', d.url);
      } catch {}

      location.href = d.url;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen px-5 py-12">
      <div className="card mx-auto max-w-md p-7">
        <Link href="/" className="text-sm font-bold text-brand-purple">
          ← Home
        </Link>
        <h1 className="mt-5 text-3xl font-black">Already a member?</h1>
        <p className="mt-2 text-sm muted">
          Enter your mobile number and 4-digit PIN to open your loyalty card.
        </p>

        <form onSubmit={submit} className="mt-6 space-y-4">
          <label className="block text-sm font-bold">
            Indian mobile number
            <input
              className="field mt-2"
              required
              inputMode="numeric"
              pattern="[6-9][0-9]{9}"
              maxLength={10}
              value={mobile}
              onChange={(e) => setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
              placeholder="10-digit mobile number"
            />
          </label>
          <label className="block text-sm font-bold">
            4-digit PIN
            <input
              className="field mt-2"
              type="password"
              required
              inputMode="numeric"
              pattern="[0-9]{4}"
              maxLength={4}
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="Enter your 4-digit PIN"
            />
          </label>
          {error && (
            <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">
              {error}
            </p>
          )}
          <button disabled={busy} className="btn btn-primary w-full disabled:opacity-60">
            {busy ? 'Opening membership…' : 'Open my membership'}
          </button>
        </form>

        <p className="mt-4 text-xs muted">
          Forgot your PIN? Ask the AJ Smart Parlour staff at the counter to help reset it.
        </p>
      </div>
    </main>
  );
}
