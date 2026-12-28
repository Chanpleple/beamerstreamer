import type { Metadata, Viewport } from 'next';
import './globals.css';
import { Toaster } from 'sonner';
import { Nav } from '@/components/nav';
import { SwRegister } from '@/components/sw-register';

export const metadata: Metadata = {
  title: {
    default: 'BeamerStreamer — free, ad-free streaming aggregator',
    template: '%s · BeamerStreamer',
  },
  description:
    'Self-hostable streaming aggregator. Searches every source, resolves playable streams, plays them in one embedded player. No ads, no subscriptions, no cost.',
  manifest: '/manifest.webmanifest',
  icons: { icon: '/brand/logo-mark.png' },
  appleWebApp: { capable: true, statusBarStyle: 'black-translucent', title: 'BeamerStreamer' },
};

export const viewport: Viewport = {
  themeColor: '#0A0A0B',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-[hsl(var(--background))] pb-16 text-[hsl(var(--foreground))] md:pb-0">
        <SwRegister />
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-[100] focus:rounded focus:bg-[hsl(var(--primary))] focus:px-3 focus:py-1.5 focus:text-sm focus:text-[hsl(var(--primary-foreground))]"
        >
          Skip to content
        </a>
        <Nav />
        <main id="main" className="pt-16">
          {children}
        </main>
        <Toaster
          theme="dark"
          position="bottom-right"
          toastOptions={{
            style: {
              background: 'hsl(240 6% 7%)',
              border: '1px solid hsl(var(--border))',
              color: 'hsl(var(--foreground))',
            },
          }}
        />
      </body>
    </html>
  );
}