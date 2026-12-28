'use client';
import { useState } from 'react';
import Link from 'next/link';
import { Scissors, ArrowLeft } from 'lucide-react';

export default function Join() {
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const r = await fetch('/api/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, mobile, pin }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'Registration failed');

      // Save card URL on the customer's phone for automatic login next time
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
    <main className="min-h-screen px-5 py-8">
      <div className="mx-auto max-w-md">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-sm font-bold text-brand-purple"
        >
          <ArrowLeft size={16} /> Back home
        </Link>
        <div className="card mt-6 p-7">
          <div className="mb-6 inline-flex rounded-2xl bg-[#f1eafe] p-3 text-brand-purple">
            <Scissors />
          </div>
          <h1 className="text-3xl font-black">Join the club.</h1>
          <p className="mt-2 text-sm leading-6 muted">
            Create your free digital membership. No OTP and no app installation.
          </p>
          <form onSubmit={submit} className="mt-7 space-y-4">
            <label className="block text-sm font-bold">
              Full name
              <input
                className="field mt-2"
                required
                minLength={2}
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
              />
            </label>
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
              Create a 4-digit PIN
              <input
                className="field mt-2"
                type="password"
                required
                inputMode="numeric"
                pattern="[0-9]{4}"
                maxLength={4}
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="4-digit PIN (e.g. 1234)"
              />
            </label>
            {error && (
              <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">
                {error}
              </p>
            )}
            <button disabled={busy} className="btn btn-primary w-full disabled:opacity-60">
              {busy ? 'Creating membership…' : 'Create my membership'}
            </button>
          </form>
          <p className="mt-5 text-xs leading-5 muted">
            By joining, you agree to our{' '}
            <Link className="text-brand-purple underline" href="/privacy">
              privacy policy
            </Link>
            . Remember your 4-digit PIN to open your card anytime.
          </p>
        </div>
      </div>
    </main>
  );
}
