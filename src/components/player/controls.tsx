'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { ResolvedStream, StreamSub } from '@/lib/sources/types';
import { cn, formatDuration } from '@/lib/utils';

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];
type Menu = null | 'quality' | 'subs' | 'speed';

interface Props {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  streams: ResolvedStream[];
  activeId: string | null;
  onSelectStream: (s: ResolvedStream) => void;
  subtitles: StreamSub[];
  activeSubUrl: string | null;
  onSelectSub: (url: string | null) => void;
}

export function PlayerControls(props: Props) {
  const { videoRef, streams, activeId, onSelectStream, subtitles, activeSubUrl, onSelectSub } = props;
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [menu, setMenu] = useState<Menu>(null);
  const hostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const sync = () => { setPlaying(!v.paused); setTime(v.currentTime); setDuration(Number.isFinite(v.duration) ? v.duration : 0); setVolume(v.volume); setMuted(v.muted); };
    const evts: [string, EventListener][] = [
      ['play', sync], ['pause', sync], ['timeupdate', sync],
      ['durationchange', sync], ['loadedmetadata', sync], ['volumechange', sync],
    ];
    evts.forEach(([n, fn]) => v.addEventListener(n, fn));
    return () => evts.forEach(([n, fn]) => v.removeEventListener(n, fn));
  }, [videoRef]);

  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) void v.play().catch(() => {}); else v.pause();
  }, [videoRef]);

  const skip = useCallback((sec: number) => {
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = Math.max(0, v.currentTime + sec);
  }, [videoRef]);

  const toggleMute = useCallback(() => {
    const v = videoRef.current;
    if (v) v.muted = !v.muted;
  }, [videoRef]);

  const toggleFs = useCallback(() => {
    const el = hostRef.current;
    if (!el) return;
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    else void el.requestFullscreen().catch(() => {});
  }, []);

  const togglePip = useCallback(async () => {
    const v = videoRef.current;
    if (!v) return;
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else await v.requestPictureInPicture();
    } catch { /* unsupported */ }
  }, [videoRef]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (e.key === ' ' || e.key === 'k') { e.preventDefault(); togglePlay(); }
      else if (e.key === 'ArrowLeft') skip(-10);
      else if (e.key === 'ArrowRight') skip(10);
      else if (e.key === 'm') toggleMute();
      else if (e.key === 'f') toggleFs();
      else if (e.key === 'p') void togglePip();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [togglePlay, skip, toggleMute, toggleFs, togglePip]);

  const seekTo = (frac: number) => {
    const v = videoRef.current;
    if (v && Number.isFinite(v.duration)) v.currentTime = frac * v.duration;
  };

  const btn = 'rounded-md px-2 py-1 text-xs font-semibold text-zinc-200 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22D3EE]';

  return (
    <div ref={hostRef} className="absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-black/80 via-black/40 to-transparent px-3 pb-2 pt-8">
      <div
        role="slider"
        aria-label="Seek"
        aria-valuemin={0}
        aria-valuemax={Math.round(duration)}
        aria-valuenow={Math.round(time)}
        className="group mb-2 h-1.5 w-full cursor-pointer rounded bg-white/20"
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          seekTo(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)));
        }}
      >
        <div className="h-full rounded bg-[#22D3EE] transition-[width]" style={{ width: duration ? `${(time / duration) * 100}%` : '0%' }} />
      </div>
      <div className="flex flex-wrap items-center gap-1">
        <button type="button" aria-label={playing ? 'Pause' : 'Play'} className={btn} onClick={togglePlay}>{playing ? '⏸' : '▶'}</button>
        <button type="button" aria-label="Back 10 seconds" className={btn} onClick={() => skip(-10)}>−10s</button>
        <button type="button" aria-label="Forward 10 seconds" className={btn} onClick={() => skip(10)}>+10s</button>
        <button type="button" aria-label={muted ? 'Unmute' : 'Mute'} className={btn} onClick={toggleMute}>{muted || volume === 0 ? '🔇' : '🔊'}</button>
        <input
          aria-label="Volume"
          type="range" min={0} max={1} step={0.05} value={muted ? 0 : volume}
          className="h-1 w-20 accent-[#22D3EE]"
          onChange={(e) => { const v = videoRef.current; if (v) { v.volume = Number(e.target.value); v.muted = Number(e.target.value) === 0; } }}
        />
        <span className="ml-1 text-xs tabular-nums text-zinc-300">{formatDuration(time)} / {formatDuration(duration)}</span>
        <span className="flex-1" />
        <button type="button" className={cn(btn, menu === 'speed' && 'bg-white/10')} aria-label="Playback speed" onClick={() => setMenu(menu === 'speed' ? null : 'speed')}>{speed}×</button>
        {subtitles.length > 0 && (
          <button type="button" className={cn(btn, menu === 'subs' && 'bg-white/10')} aria-label="Subtitles" onClick={() => setMenu(menu === 'subs' ? null : 'subs')}>CC</button>
        )}
        <button type="button" className={cn(btn, menu === 'quality' && 'bg-white/10')} aria-label="Quality" onClick={() => setMenu(menu === 'quality' ? null : 'quality')}>⚙</button>
        <button type="button" className={btn} aria-label="Picture in picture" onClick={() => void togglePip()}>⧉</button>
        <button type="button" className={btn} aria-label="Fullscreen" onClick={toggleFs}>⛶</button>
      </div>
      {menu && (
        <div className="absolute bottom-full right-2 mb-2 max-h-64 w-64 overflow-auto rounded-xl border border-white/10 bg-[#111113]/95 p-2 shadow-2xl backdrop-blur">
          {menu === 'speed' && SPEEDS.map((s) => (
            <button key={s} type="button" className={cn(btn, 'block w-full text-left', s === speed && 'text-[#22D3EE]')} onClick={() => { const v = videoRef.current; if (v) v.playbackRate = s; setSpeed(s); setMenu(null); }}>{s}×</button>
          ))}
          {menu === 'subs' && (
            <>
              <button type="button" className={cn(btn, 'block w-full text-left', !activeSubUrl && 'text-[#22D3EE]')} onClick={() => { onSelectSub(null); setMenu(null); }}>Off</button>
              {subtitles.map((s) => (
                <button key={s.url} type="button" className={cn(btn, 'block w-full text-left', s.url === activeSubUrl && 'text-[#22D3EE]')} onClick={() => { onSelectSub(s.url); setMenu(null); }}>{s.label ?? s.lang}</button>
              ))}
            </>
          )}
          {menu === 'quality' && streams.map((s) => (
            <button key={s.id} type="button" className={cn(btn, 'block w-full truncate text-left', s.id === activeId && 'text-[#22D3EE]')} onClick={() => { onSelectStream(s); setMenu(null); }}>
              {s.quality} · {s.source}{s.seeders !== undefined ? ` · ⬆${s.seeders}` : ''}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}