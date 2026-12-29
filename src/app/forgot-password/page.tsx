import type { Metadata } from 'next';
import { ForgotPasswordClient } from '@/components/forgot-client';

export const metadata: Metadata = { title: 'Reset password' };

export default function ForgotPasswordPage() {
  return <ForgotPasswordClient />;
}