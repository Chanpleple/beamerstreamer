import type { Metadata } from 'next';
import { LiveClient } from '@/components/live-client';

export const metadata: Metadata = { title: 'Live TV' };

export default function LivePage() {
  return <LiveClient />;
}