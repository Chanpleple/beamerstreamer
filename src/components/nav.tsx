'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import {
  Home,
  Search,
  Tv,
  Bookmark,
  Activity,
  Menu,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';

const NAV_ITEMS = [
  { href: '/', label: 'Home', icon: Home },
  { href: '/search', label: 'Search', icon: Search },
  { href: '/live', label: 'Live TV', icon: Tv },
  { href: '/mylist', label: 'My List', icon: Bookmark },
  { href: '/admin', label: 'Sources', icon: Activity },
];

function isActive(pathname: string, href: string): boolean {
  if (href === '/') return pathname === '/';
  return pathname === href || pathname.startsWith(href + '/');
}

/** Desktop + mobile navigation shell. */
export function Nav() {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  // Global "/" shortcut focuses search from anywhere
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);
      if (e.key === '/' && !typing) {
        e.preventDefault();
        if (searchRef.current) {
          searchRef.current.focus();
        } else {
          router.push('/search');
          setTimeout(() => {
            document
              .getElementById('search-input')
              ?.querySelector('input')
              ?.focus();
          }, 120);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [router]);

  return (
    <>
      {/* Top bar */}
      <header className="glass-strong fixed inset-x-0 top-0 z-50 h-14">
        <div className="mx-auto flex h-full max-w-[1400px] items-center gap-3 px-4">
          <Link href="/" className="flex items-center gap-2" aria-label="BeamerStreamer home">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/logo.png" alt="" className="h-7 w-7 rounded" />
            <span className="text-gradient text-lg font-bold tracking-tight">
              BeamerStreamer
            </span>
          </Link>

          {/* Desktop nav */}
          <nav className="ml-6 hidden items-center gap-1 md:flex" aria-label="Primary">
            {NAV_ITEMS.map(({ href, label, icon: Icon }) => (
              <Link
                key={href}
                href={href}
                className={cn(
                  'flex items-center gap-2 rounded-md px-3 py-1.5 text-sm transition-colors',
                  isActive(pathname, href)
                    ? 'bg-[#22D3EE]/10 text-[#22D3EE]'
                    : 'text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]',
                )}
                aria-current={isActive(pathname, href) ? 'page' : undefined}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                {label}
              </Link>
            ))}
          </nav>

          <div className="flex-1" />

          {/* Desktop search shortcut */}
          <button
            onClick={() => router.push('/search')}
            className="glass hidden items-center gap-2 rounded-md px-3 py-1.5 text-sm text-[hsl(var(--muted-foreground))] transition-colors hover:text-[hsl(var(--foreground))] md:flex"
            aria-label="Search (press /)"
          >
            <Search className="h-4 w-4" aria-hidden="true" />
            <span>Search…</span>
            <kbd className="rounded border border-[hsl(var(--border))] px-1.5 text-xs">
              /
            </kbd>
          </button>

          {/* Mobile menu toggle */}
          <Button
            variant="ghost"
            size="icon"
            className="md:hidden"
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((v) => !v)}
          >
            {mobileOpen ? <X /> : <Menu />}
          </Button>
        </div>

        {/* Mobile dropdown */}
        {mobileOpen && (
          <nav
            className="glass-strong border-t border-[hsl(var(--border))] px-4 py-2 md:hidden"
            aria-label="Mobile"
          >
            {NAV_ITEMS.map(({ href, label, icon: Icon }) => (
              <Link
                key={href}
                href={href}
                onClick={() => setMobileOpen(false)}
                className={cn(
                  'flex items-center gap-3 rounded-md px-3 py-2.5 text-sm',
                  isActive(pathname, href)
                    ? 'bg-[#22D3EE]/10 text-[#22D3EE]'
                    : 'text-[hsl(var(--muted-foreground))]',
                )}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                {label}
              </Link>
            ))}
          </nav>
        )}
      </header>

      {/* Mobile bottom nav */}
      <nav
        className="glass-strong fixed inset-x-0 bottom-0 z-50 flex h-16 items-stretch border-t border-[hsl(var(--border))] md:hidden"
        aria-label="Primary mobile"
      >
        {NAV_ITEMS.map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            className={cn(
              'flex flex-1 flex-col items-center justify-center gap-1 text-[10px]',
              isActive(pathname, href)
                ? 'text-[#22D3EE]'
                : 'text-[hsl(var(--muted-foreground))]',
            )}
            aria-current={isActive(pathname, href) ? 'page' : undefined}
          >
            <Icon className="h-5 w-5" aria-hidden="true" />
            {label}
          </Link>
        ))}
      </nav>
    </>
  );
}