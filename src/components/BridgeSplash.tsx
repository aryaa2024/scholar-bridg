'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { BRIDGE_SPLASH_SVG } from './bridge-splash-svg';

export const REPLAY_SPLASH_EVENT = 'sb:replay-splash';

export function replayBridgeSplash() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(REPLAY_SPLASH_EVENT));
}

export default function BridgeSplash() {
  const [mounted, setMounted] = useState(false);
  const [exiting, setExiting] = useState(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  const clearTimers = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };

  const dismiss = useCallback(() => {
    clearTimers();
    setExiting(true);
    timers.current.push(setTimeout(() => {
      setMounted(false);
      setExiting(false);
    }, 560));
  }, []);

  const start = useCallback(() => {
    clearTimers();
    setExiting(false);
    setMounted(true);
    timers.current.push(setTimeout(dismiss, 2400));
  }, [dismiss]);

  useEffect(() => {
    try {
      const seen = sessionStorage.getItem('sb_intro_seen');
      if (!seen) {
        sessionStorage.setItem('sb_intro_seen', '1');
        start();
      }
    } catch {
      // sessionStorage tidak tersedia: tetap tampilkan splash sekali
      start();
    }
    const onReplay = () => start();
    window.addEventListener(REPLAY_SPLASH_EVENT, onReplay);
    return () => {
      clearTimers();
      window.removeEventListener(REPLAY_SPLASH_EVENT, onReplay);
    };
  }, [start]);

  if (!mounted) return null;

  return (
    <div
      id="bridge-splash"
      role="dialog"
      aria-label="Memuat Scholar Bridge"
      className={exiting ? 'splash-exiting' : ''}
    >
      <div className="pt-10 sm:pt-14 px-6 text-center relative z-10">
        <div className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-white/85 border border-line text-xs font-bold text-brand mb-3">
          <span className="w-2 h-2 rounded-full bg-accent" />
          Platform Beasiswa Pelajar Indonesia
        </div>
        <h1 className="t-display text-ink leading-none">Scholar Bridge</h1>
        <p className="t-base font-medium text-txtsecondary mt-2 calm-pulse">Menghubungkan mimpimu...</p>
      </div>

      <button
        type="button"
        onClick={dismiss}
        className="absolute top-6 right-6 z-20 btn-base btn-outline !min-h-[36px] px-3 text-xs"
      >
        Lewati
      </button>

      <div
        className="w-full relative mt-auto leading-none"
        dangerouslySetInnerHTML={{ __html: BRIDGE_SPLASH_SVG }}
      />
    </div>
  );
}
