'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Loader2, Lock, LogIn, ShieldCheck, Mail } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

type Step = 'credentials' | 'mfa';

export function LoginClient() {
  const router = useRouter();
  const [step, setStep] = useState<Step>('credentials');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [next, setNext] = useState('/');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const n = params.get('next') ?? '/';
    setNext(n.startsWith('/') && !n.startsWith('//') ? n : '/');
    const err = params.get('error');
    if (err) setError(err);
  }, []);

  async function submitCredentials(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/account', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'login', email, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? 'Sign in failed. Please try again.');
        return;
      }
      if (data.mfaRequired) {
        setStep('mfa');
        toast.success('Password OK — enter your 2FA code.');
        return;
      }
      toast.success('Signed in. Welcome back!');
      router.push(next);
      router.refresh();
    } catch {
      setError('Network error. Check your connection and retry.');
    } finally {
      setBusy(false);
    }
  }

  async function submitMfa(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/mfa/verify', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ code: code.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? 'Verification failed.');
        return;
      }
      if (data.recoveryCodes?.length) {
        toast.warning('Used a backup code — regenerate your recovery codes soon.', {
          duration: 8000,
        });
      }
      toast.success('Signed in. Welcome back!');
      router.push(next);
      router.refresh();
    } catch {
      setError('Network error. Check your connection and retry.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-[calc(100vh-6rem)] w-full max-w-md flex-col justify-center px-4 py-10">
      <div className="glass rounded-2xl p-6 sm:p-8">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[hsl(var(--primary)/0.15)] text-[hsl(var(--primary))]">
            {step === 'credentials' ? <LogIn className="h-6 w-6" /> : <ShieldCheck className="h-6 w-6" />}
          </div>
          <h1 className="text-2xl font-bold tracking-tight">
            {step === 'credentials' ? 'Sign in' : 'Two-factor authentication'}
          </h1>
          <p className="mt-1 text-sm text-[hsl(var(--muted-foreground))]">
            {step === 'credentials'
              ? 'Continue to BeamerStreamer'
              : `Enter the 6-digit code from your authenticator for ${email}`}
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300"
          >
            {error}
          </div>
        )}

        {step === 'credentials' ? (
          <form onSubmit={submitCredentials} className="space-y-4" noValidate>
            <div>
              <label htmlFor="email" className="mb-1.5 block text-sm font-medium">
                Email
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[hsl(var(--muted-foreground))]" />
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="pl-9"
                  placeholder="you@example.com"
                />
              </div>
            </div>
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label htmlFor="password" className="block text-sm font-medium">
                  Password
                </label>
                <Link
                  href="/forgot-password"
                  className="text-xs text-[hsl(var(--primary))] hover:underline"
                >
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[hsl(var(--muted-foreground))]" />
                <Input
                  id="password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="pl-9"
                  placeholder="••••••••"
                />
              </div>
            </div>
            <Button type="submit" className="w-full" disabled={busy || !email || !password}>
              {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Sign in
            </Button>
          </form>
        ) : (
          <form onSubmit={submitMfa} className="space-y-4" noValidate>
            <div>
              <label htmlFor="code" className="mb-1.5 block text-sm font-medium">
                Authentication code or recovery code
              </label>
              <Input
                id="code"
                inputMode="text"
                autoComplete="one-time-code"
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
                className="text-center font-mono text-lg tracking-widest"
                placeholder="123456"
                maxLength={32}
              />
              <p className="mt-1.5 text-xs text-[hsl(var(--muted-foreground))]">
                6-digit code, or one of your backup recovery codes.
              </p>
            </div>
            <Button type="submit" className="w-full" disabled={busy || !code}>
              {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Verify and sign in
            </Button>
            <button
              type="button"
              onClick={() => {
                setStep('credentials');
                setCode('');
                setError(null);
              }}
              className="w-full text-center text-xs text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]"
            >
              Back
            </button>
          </form>
        )}
      </div>

      {step === 'credentials' && (
        <p className="mt-4 text-center text-sm text-[hsl(var(--muted-foreground))]">
          No account?{' '}
          <Link href="/signup" className="text-[hsl(var(--primary))] hover:underline">
            Create one — it&rsquo;s free
          </Link>
        </p>
      )}
    </div>
  );
}