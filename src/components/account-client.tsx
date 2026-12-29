'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Check, Copy, KeyRound, Loader2, LogOut, ShieldCheck, Smartphone, Trash2, Upload, User as UserIcon } from 'lucide-react';
import { toast } from 'sonner';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

interface SessionUser {
  id: string;
  email: string | null;
  name: string | null;
  provider: 'supabase' | 'file';
  createdAt: string | null;
  mfaEnabled?: boolean;
}
interface ProfileRow {
  id: string;
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
  language: string | null;
  theme: string | null;
  privacy: string | null;
  created_at: string;
}
interface DeviceRow {
  id: string;
  device_name: string;
  device_type: string;
  last_active: string | null;
  created_at: string;
}
interface SettingsRow {
  language: string;
  theme: string;
  autoplay: boolean;
  autoplayNext: boolean;
}
interface RecoveryStatus {
  enabled: boolean;
  factorId?: string | null;
  total?: number;
  remaining?: number;
}
interface Enrollment {
  factorId: string;
  qrCode: string;
  secret: string;
  uri: string;
}

const TABS = ['General', 'Profile', 'Security', 'Devices', 'Preferences', 'Privacy'] as const;
type Tab = (typeof TABS)[number];

async function readJson<T>(res: Response): Promise<T> {
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) throw new Error(data.error ?? `Request failed (${res.status})`);
  return data as T;
}

function formatDate(value: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString();
}

export function AccountClient() {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>('General');
  const [user, setUser] = useState<SessionUser | null>(null);
  const [configured, setConfigured] = useState(true);
  const [loading, setLoading] = useState(true);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/account');
        const data = await readJson<{ user: SessionUser | null; configured: boolean }>(res);
        if (cancelled) return;
        setUser(data.user ?? null);
        setConfigured(data.configured !== false);
      } catch {
        if (!cancelled) setUser(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const signOut = useCallback(async () => {
    setSigningOut(true);
    try {
      await fetch('/api/account', { method: 'DELETE' });
      router.push('/');
      router.refresh();
    } catch {
      toast.error('Could not sign out.');
    } finally {
      setSigningOut(false);
    }
  }, [router]);

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-10">
        <div className="skeleton h-8 w-48 rounded-md" />
        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          <div className="skeleton h-24 rounded-xl" />
          <div className="skeleton h-24 rounded-xl" />
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center gap-4 px-4 py-24 text-center">
        <UserIcon className="h-10 w-10 text-[#22D3EE]" aria-hidden="true" />
        <h1 className="text-2xl font-semibold">You’re not signed in</h1>
        <p className="text-sm text-[hsl(var(--muted-foreground))]">
          Sign in to sync your watchlist, progress and settings across devices.
        </p>
        <Link href="/login" className={buttonVariants()}>
          Sign in
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-4 pb-24 pt-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">Account</h1>
        <Button variant="outline" onClick={signOut} disabled={signingOut}>
          {signingOut ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <LogOut className="h-4 w-4" aria-hidden="true" />}
          Sign out
        </Button>
      </div>

      {!configured && (
        <div className="glass mt-4 rounded-lg border border-amber-400/30 p-3 text-sm text-amber-200/90">
          Supabase is not configured on this server, so cloud sync, 2FA and cloud devices are unavailable.
          Your account still works with the built-in local store.
        </div>
      )}

      <div className="mt-6 flex flex-wrap gap-1.5" role="tablist" aria-label="Account sections">
        {TABS.map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={cn(
              'rounded-full px-4 py-1.5 text-sm transition-colors',
              tab === t
                ? 'bg-[#22D3EE]/15 text-[#22D3EE]'
                : 'text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]',
            )}
          >
            {t}
          </button>
        ))}
      </div>

      <div className="mt-6">
        {tab === 'General' && <GeneralTab user={user} />}
        {tab === 'Profile' && <ProfileTab user={user} />}
        {tab === 'Security' && <SecurityTab configured={configured} />}
        {tab === 'Devices' && <DevicesTab />}
        {tab === 'Preferences' && <PreferencesTab />}
        {tab === 'Privacy' && <PrivacyTab onDeleted={() => { router.push('/'); router.refresh(); }} />}
      </div>
    </div>
  );
}

function GeneralTab({ user }: { user: SessionUser }) {
  const rows: Array<[string, string]> = [
    ['Email', user.email ?? '—'],
    ['Provider', user.provider === 'supabase' ? 'Supabase (cloud)' : 'Local (file-backed)'],
    ['Account created', formatDate(user.createdAt)],
    ['User ID', user.id],
  ];
  return (
    <div className="glass rounded-xl p-5">
      <dl className="grid gap-4 sm:grid-cols-2">
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs uppercase tracking-wide text-[hsl(var(--muted-foreground))]">{label}</dt>
            <dd className="mt-1 truncate text-sm" title={value}>{value}</dd>
          </div>
        ))}
      </dl>
      {user.mfaEnabled && (
        <Badge className="mt-4 gap-1">
          <ShieldCheck className="h-3 w-3" aria-hidden="true" /> 2FA enabled
        </Badge>
      )}
    </div>
  );
}

function ProfileTab({ user }: { user: SessionUser }) {
  const [profile, setProfile] = useState<ProfileRow | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [language, setLanguage] = useState('en');
  const [theme, setTheme] = useState<'dark' | 'light' | 'system'>('dark');
  const [privacy, setPrivacy] = useState<'private' | 'public'>('private');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/profile');
        const data = await readJson<{ profile: ProfileRow | null }>(res);
        if (cancelled) return;
        setProfile(data.profile ?? null);
        setUsername(data.profile?.username ?? '');
        setDisplayName(data.profile?.display_name ?? user.name ?? '');
        setLanguage(data.profile?.language ?? 'en');
        setTheme((data.profile?.theme as 'dark' | 'light' | 'system') ?? 'dark');
        setPrivacy((data.profile?.privacy as 'private' | 'public') ?? 'private');
      } catch {
        // profile row may not exist yet — form stays empty, PATCH will create it
      } finally {
        if (!cancelled) setLoaded(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user.name]);

  const save = useCallback(async () => {
    setSaving(true);
    try {
      const res = await fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, display_name: displayName, language, theme, privacy }),
      });
      const data = await readJson<{ profile: ProfileRow }>(res);
      setProfile(data.profile);
      toast.success('Profile saved.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save profile.');
    } finally {
      setSaving(false);
    }
  }, [username, displayName, language, theme, privacy]);

  const uploadAvatar = useCallback(async (file: File) => {
    setUploading(true);
    try {
      const form = new FormData();
      form.append('file', file);
      const res = await fetch('/api/avatar', { method: 'POST', body: form });
      const data = await readJson<{ url: string }>(res);
      setProfile((p) => (p ? { ...p, avatar_url: data.url } : p));
      toast.success('Avatar updated.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Avatar upload failed.');
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }, []);

  const removeAvatar = useCallback(async () => {
    try {
      await fetch('/api/avatar', { method: 'DELETE' });
      setProfile((p) => (p ? { ...p, avatar_url: null } : p));
      toast.success('Avatar removed.');
    } catch {
      toast.error('Could not remove avatar.');
    }
  }, []);

  if (!loaded) return <div className="skeleton h-72 rounded-xl" />;

  return (
    <div className="glass rounded-xl p-5">
      <div className="flex flex-wrap items-center gap-4">
        <div className="relative h-20 w-20 overflow-hidden rounded-full bg-[hsl(var(--muted))]">
          {profile?.avatar_url ? (
            <img src={profile.avatar_url} alt="Profile avatar" className="h-full w-full object-cover" />
          ) : (
            <UserIcon className="absolute inset-0 m-auto h-9 w-9 text-[hsl(var(--muted-foreground))]" aria-hidden="true" />
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            className="sr-only"
            aria-label="Upload avatar image"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void uploadAvatar(f);
            }}
          />
          <Button variant="outline" size="sm" disabled={uploading} onClick={() => fileRef.current?.click()}>
            {uploading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Upload className="h-4 w-4" aria-hidden="true" />}
            Upload
          </Button>
          {profile?.avatar_url && (
            <Button variant="ghost" size="sm" onClick={removeAvatar}>
              <Trash2 className="h-4 w-4" aria-hidden="true" /> Remove
            </Button>
          )}
        </div>
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <label className="grid gap-1.5 text-sm">
          Username
          <Input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="3–20 letters, numbers, _" maxLength={20} />
        </label>
        <label className="grid gap-1.5 text-sm">
          Display name
          <Input value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={80} placeholder="How your name appears" />
        </label>
        <label className="grid gap-1.5 text-sm">
          Language
          <Input value={language} onChange={(e) => setLanguage(e.target.value)} placeholder="e.g. en, de, fr" maxLength={10} />
        </label>
        <label className="grid gap-1.5 text-sm">
          Theme
          <select
            value={theme}
            onChange={(e) => setTheme(e.target.value as 'dark' | 'light' | 'system')}
            className="h-10 rounded-md border border-[hsl(var(--border))] bg-transparent px-3 text-sm"
          >
            <option value="dark">Dark</option>
            <option value="light">Light</option>
            <option value="system">System</option>
          </select>
        </label>
        <label className="grid gap-1.5 text-sm">
          Profile visibility
          <select
            value={privacy}
            onChange={(e) => setPrivacy(e.target.value as 'private' | 'public')}
            className="h-10 rounded-md border border-[hsl(var(--border))] bg-transparent px-3 text-sm"
          >
            <option value="private">Private</option>
            <option value="public">Public</option>
          </select>
        </label>
      </div>

      <div className="mt-5 flex items-center gap-3">
        <Button onClick={save} disabled={saving || !username}>
          {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          Save profile
        </Button>
        {profile && <span className="text-xs text-[hsl(var(--muted-foreground))]">Joined {formatDate(profile.created_at)}</span>}
      </div>
    </div>
  );
}

function SecurityTab({ configured }: { configured: boolean }) {
  const [status, setStatus] = useState<RecoveryStatus | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch('/api/mfa/recovery');
      const data = await readJson<RecoveryStatus>(res);
      setStatus(data);
    } catch {
      setStatus({ enabled: false });
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (!configured) {
      setLoaded(true);
      return;
    }
    void refresh();
  }, [configured, refresh]);

  if (!configured) {
    return (
      <div className="glass rounded-xl p-5 text-sm text-[hsl(var(--muted-foreground))]">
        Two-factor authentication requires a Supabase project. Configure it in your environment variables to enable MFA.
      </div>
    );
  }
  if (!loaded) return <div className="skeleton h-64 rounded-xl" />;

  const startEnroll = async () => {
    setBusy(true);
    try {
      const res = await fetch('/api/mfa/enroll', { method: 'POST' });
      const data = await readJson<Enrollment>(res);
      setEnrollment(data);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not start enrollment.');
    } finally {
      setBusy(false);
    }
  };

  const verify = async () => {
    setBusy(true);
    try {
      const res = await fetch('/api/mfa/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, factorId: enrollment?.factorId }),
      });
      const data = await readJson<{ ok: boolean; recoveryCodes: string[] | null }>(res);
      if (data.recoveryCodes) setRecoveryCodes(data.recoveryCodes);
      toast.success('Two-factor authentication enabled.');
      setEnrollment(null);
      setCode('');
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setBusy(false);
    }
  };

  const unenroll = async () => {
    setBusy(true);
    try {
      const res = await fetch('/api/mfa/unenroll', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ factorId: status?.factorId }),
      });
      await readJson<{ ok: boolean }>(res);
      toast.success('Two-factor authentication disabled.');
      setRecoveryCodes(null);
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not disable 2FA.');
    } finally {
      setBusy(false);
    }
  };

  const regenerate = async () => {
    setBusy(true);
    try {
      const res = await fetch('/api/mfa/recovery', { method: 'POST' });
      const data = await readJson<{ codes: string[] }>(res);
      setRecoveryCodes(data.codes);
      toast.success('New recovery codes generated.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not regenerate codes.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="glass space-y-5 rounded-xl p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-medium">Two-factor authentication</p>
          <p className="text-sm text-[hsl(var(--muted-foreground))]">
            {status?.enabled
              ? `Enabled${typeof status.remaining === 'number' ? ` · ${status.remaining} recovery codes left` : ''}`
              : 'Use an authenticator app (Google Authenticator, Authy, …).'}
          </p>
        </div>
        {status?.enabled ? (
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={regenerate} disabled={busy}>
              <KeyRound className="h-4 w-4" aria-hidden="true" /> New codes
            </Button>
            <Button variant="ghost" size="sm" onClick={unenroll} disabled={busy}>
              Disable
            </Button>
          </div>
        ) : (
          !enrollment && (
            <Button size="sm" onClick={startEnroll} disabled={busy}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <ShieldCheck className="h-4 w-4" aria-hidden="true" />}
              Enable 2FA
            </Button>
          )
        )}
      </div>

      {enrollment && (
        <div className="grid gap-5 border-t border-[hsl(var(--border))] pt-5 sm:grid-cols-[180px,1fr]">
          <div>
            <img src={enrollment.qrCode} alt="QR code for 2FA enrollment" className="w-44 rounded-lg bg-white p-2" />
          </div>
          <div className="space-y-3">
            <p className="text-sm text-[hsl(var(--muted-foreground))]">Scan the QR code, then enter the 6-digit code to activate.</p>
            <div className="flex items-center gap-2">
              <code className="flex-1 overflow-x-auto rounded-md border border-[hsl(var(--border))] px-3 py-2 text-xs">{enrollment.secret}</code>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Copy secret key"
                onClick={() => {
                  void navigator.clipboard?.writeText(enrollment.secret);
                  toast.success('Secret copied.');
                }}
              >
                <Copy className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
            <div className="flex gap-2">
              <Input
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="123456"
                maxLength={6}
                aria-label="Verification code"
              />
              <Button onClick={verify} disabled={busy || code.length !== 6}>
                {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                Verify
              </Button>
              <Button variant="ghost" onClick={() => setEnrollment(null)} disabled={busy}>
                Cancel
              </Button>
            </div>
          </div>
        </div>
      )}

      {recoveryCodes && (
        <div className="rounded-lg border border-amber-400/30 bg-amber-400/5 p-4">
          <p className="text-sm font-medium text-amber-200">Save your recovery codes — they are shown only once.</p>
          <div className="mt-2 grid grid-cols-2 gap-1 font-mono text-xs sm:grid-cols-3">
            {recoveryCodes.map((c) => (
              <span key={c}>{c}</span>
            ))}
          </div>
          <Button
            variant="outline"
            size="sm"
            className="mt-3"
            onClick={() => {
              void navigator.clipboard?.writeText(recoveryCodes.join('\n'));
              toast.success('Codes copied.');
            }}
          >
            <Copy className="h-4 w-4" aria-hidden="true" /> Copy all
          </Button>
        </div>
      )}
    </div>
  );
}

function DevicesTab() {
  const [devices, setDevices] = useState<DeviceRow[] | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [busyAll, setBusyAll] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/devices');
      const data = await readJson<{ devices: DeviceRow[] }>(res);
      setDevices(data.devices ?? []);
    } catch {
      setDevices([]);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const revoke = async (id: string) => {
    setBusyId(id);
    try {
      const res = await fetch('/api/devices', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      });
      await readJson<{ ok: boolean }>(res);
      setDevices((d) => (d ? d.filter((x) => x.id !== id) : d));
      toast.success('Session revoked.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not revoke session.');
    } finally {
      setBusyId(null);
    }
  };

  const revokeAll = async () => {
    setBusyAll(true);
    try {
      const res = await fetch('/api/devices', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'revokeAll' }),
      });
      await readJson<{ ok: boolean }>(res);
      setDevices([]);
      toast.success('Signed out everywhere.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not sign out everywhere.');
    } finally {
      setBusyAll(false);
    }
  };

  if (!devices) return <div className="skeleton h-40 rounded-xl" />;

  return (
    <div className="glass rounded-xl p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-medium">Signed-in devices</p>
          <p className="text-sm text-[hsl(var(--muted-foreground))]">Device names and types are approximate, based on session info.</p>
        </div>
        {devices.length > 1 && (
          <Button variant="outline" size="sm" onClick={revokeAll} disabled={busyAll}>
            {busyAll && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            Sign out everywhere
          </Button>
        )}
      </div>
      {devices.length === 0 ? (
        <p className="mt-4 text-sm text-[hsl(var(--muted-foreground))]">No device sessions recorded yet.</p>
      ) : (
        <ul className="mt-4 divide-y divide-[hsl(var(--border))]">
          {devices.map((d, i) => (
            <li key={d.id} className="flex items-center justify-between gap-3 py-3">
              <div className="flex items-center gap-3">
                <Smartphone className="h-4 w-4 text-[hsl(var(--muted-foreground))]" aria-hidden="true" />
                <div>
                  <p className="text-sm">
                    {d.device_name || 'Unknown device'} {i === 0 && <Badge variant="secondary" className="ml-1">current</Badge>}
                  </p>
                  <p className="text-xs text-[hsl(var(--muted-foreground))]">
                    {d.device_type || 'Unknown type'} · last active {formatDate(d.last_active)}
                  </p>
                </div>
              </div>
              {i > 0 && (
                <Button variant="ghost" size="sm" onClick={() => revoke(d.id)} disabled={busyId === d.id}>
                  {busyId === d.id && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  Revoke
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function PreferencesTab() {
  const [settings, setSettings] = useState<SettingsRow | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/settings');
        const data = await readJson<{ settings: SettingsRow }>(res);
        if (!cancelled && data.settings) setSettings(data.settings);
      } catch {
        if (!cancelled) setSettings({ language: 'en', theme: 'dark', autoplay: true, autoplayNext: true });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const save = async () => {
    setBusy(true);
    try {
      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings),
      });
      const data = await readJson<{ settings: SettingsRow }>(res);
      setSettings(data.settings);
      toast.success('Preferences saved.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save preferences.');
    } finally {
      setBusy(false);
    }
  };

  if (!settings) return <div className="skeleton h-64 rounded-xl" />;

  return (
    <div className="glass space-y-4 rounded-xl p-5">
      <p className="font-medium">Playback preferences</p>
      <label className="flex items-center gap-3 text-sm">
        <input
          type="checkbox"
          checked={Boolean(settings.autoplay)}
          onChange={(e) => setSettings((s) => (s ? { ...s, autoplay: e.target.checked } : s))}
          className="h-4 w-4 accent-[hsl(var(--primary))]"
        />
        Autoplay next episode
      </label>
      <label className="flex items-center gap-3 text-sm">
        <input
          type="checkbox"
          checked={Boolean(settings.autoplayNext)}
          onChange={(e) => setSettings((s) => (s ? { ...s, autoplayNext: e.target.checked } : s))}
          className="h-4 w-4 accent-[hsl(var(--primary))]"
        />
        Autoplay related titles after finishing
      </label>
      <div>
        <label htmlFor="pref-language" className="mb-1 block text-sm text-[hsl(var(--muted-foreground))]">
          Preferred language
        </label>
        <Input
          id="pref-language"
          value={settings.language}
          onChange={(e) => setSettings((s) => (s ? { ...s, language: e.target.value } : s))}
        />
      </div>
      <div>
        <label htmlFor="pref-theme" className="mb-1 block text-sm text-[hsl(var(--muted-foreground))]">
          Theme
        </label>
        <Input
          id="pref-theme"
          value={settings.theme}
          onChange={(e) => setSettings((s) => (s ? { ...s, theme: e.target.value } : s))}
        />
      </div>
      <Button onClick={save} disabled={busy}>
        {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
        Save preferences
      </Button>
    </div>
  );
}

function PrivacyTab({ onDeleted }: { onDeleted: () => void }) {
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState('');

  const deleteAccount = async () => {
    setBusy(true);
    try {
      const res = await fetch('/api/account/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirm }),
      });
      const data = await readJson<{ ok: boolean }>(res);
      if (!data.ok) throw new Error('Account deletion failed.');
      toast.success('Account deleted.');
      onDeleted();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Account deletion failed.');
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="glass rounded-xl p-5">
        <p className="font-medium">Export your data</p>
        <p className="mt-1 text-sm text-[hsl(var(--muted-foreground))]">
          Download a JSON file with your profile, progress, history, watchlist and favorites.
        </p>
        <a
          href="/api/export"
          className={cn(buttonVariants({ variant: 'outline' }), 'mt-3')}
        >
          Download export
        </a>
      </div>
      <div className="glass rounded-xl border-red-500/20 p-5">
        <p className="font-medium text-red-300">Delete account</p>
        <p className="mt-1 text-sm text-[hsl(var(--muted-foreground))]">
          Permanently removes your profile, watch progress, history, watchlist, favorites, avatar and sessions.
          This cannot be undone.
        </p>
        <div className="mt-3 flex gap-2">
          <Input
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            placeholder="Type DELETE to confirm"
            aria-label="Type DELETE to confirm account deletion"
          />
          <Button
            variant="destructive"
            onClick={deleteAccount}
            disabled={busy || confirm !== 'DELETE'}
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Trash2 className="h-4 w-4" aria-hidden="true" />}
            Delete
          </Button>
        </div>
      </div>
    </div>
  );
}