import type { Metadata } from 'next';
import { MyListClient } from '@/components/mylist-client';

export const metadata: Metadata = { title: 'My List' };

export default function MyListPage() {
  return <MyListClient />;
}