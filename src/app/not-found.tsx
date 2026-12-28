import Link from 'next/link';
import { Button } from '@/components/ui/button';

export default function NotFound() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 px-4 text-center">
      <p className="text-6xl font-black text-cyan-400">404</p>
      <p className="text-zinc-400">This page or title could not be found.</p>
      <Link href="/">
        <Button variant="neon">Back to home</Button>
      </Link>
    </div>
  );
}