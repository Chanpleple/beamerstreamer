import type { Metadata } from 'next';
import { ResetPasswordClient } from '@/components/reset-client';

export const metadata: Metadata = { title: 'Set a new password' };

export default function ResetPasswordPage() {
  return <ResetPasswordClient />;
}