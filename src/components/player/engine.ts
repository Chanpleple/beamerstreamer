import Hls from 'hls.js';
import dashjs from 'dashjs';
import type { ResolvedStream } from '@/lib/sources/types';

/** Convert a resolved stream into something a <video> element can consume. */
export function streamSrc(stream: ResolvedStream): string {
  if (stream.kind === 'embed') return stream.url;
  if (stream.kind === 'torrent') {
    const q = new URLSearchParams({ magnet: stream.url });
    if (stream.fileIndex !== undefined) q.set('fileIndex', String(stream.fileIndex));
    return `/api/stream/torrent?${q.toString()}`;
  }
  return stream.url;
}

export interface EngineHandle {
  destroy(): void;
}

/** Attach a stream to a video element. Returns a handle to tear it down. */
export function attachStream(video: HTMLVideoElement, stream: ResolvedStream): EngineHandle {
  const url = streamSrc(stream);
  const plain = (): EngineHandle => {
    video.src = url;
    return { destroy: () => { video.removeAttribute('src'); video.load(); } };
  };

  if (stream.kind === 'embed') return { destroy: () => {} };
  if (stream.kind === 'mp4' || stream.kind === 'torrent') return plain();

  if (stream.kind === 'hls') {
    if (Hls.isSupported()) {
      const hls = new Hls({ maxBufferLength: 60, enableWorker: true });
      hls.loadSource(url);
      hls.attachMedia(video);
      return { destroy: () => hls.destroy() };
    }
    if (video.canPlayType('application/vnd.apple.mpegurl')) return plain();
  }

  if (stream.kind === 'dash') {
    const player = dashjs.MediaPlayer().create();
    player.initialize(video, url, true);
    return { destroy: () => player.destroy() };
  }

  return plain();
}