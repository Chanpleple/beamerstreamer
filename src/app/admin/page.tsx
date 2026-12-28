import type { Metadata } from 'next';
import { AdminClient } from '@/components/admin-client';

export const metadata: Metadata = { title: 'Source Health' };

export default function AdminPage() {
  return <AdminClient />;
}