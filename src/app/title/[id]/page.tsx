import { TitleClient } from '@/components/title-client';

export const metadata = { title: 'Title — BeamerStreamer' };

export default async function TitlePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <TitleClient id={decodeURIComponent(id)} />;
}