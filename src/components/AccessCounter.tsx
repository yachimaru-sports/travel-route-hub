import React, { useEffect, useRef, useState } from 'react';
import { Activity, Eye } from 'lucide-react';

interface AccessCounterProps {
  variant?: 'compact' | 'footer';
}

const STORAGE_KEY = 'travel_route_hub_local_hits';
const SESSION_KEY = 'travel_route_hub_session_active';
const FALLBACK_MIN_COUNT = 1;
const COUNTER_NS = 'yachimaru-travel-route-hub';
const COUNTER_KEY = 'visits';

// ヘッダー・フッターの2箇所にマウントされても API 呼び出しは1回にまとめる
let sharedFetchPromise: Promise<number | null> | null = null;

function fetchSharedCount(): Promise<number | null> {
  if (sharedFetchPromise) return sharedFetchPromise;
  sharedFetchPromise = (async () => {
    try {
      const isLocal =
        typeof window !== 'undefined' &&
        /^(localhost|127\.0\.0\.1)$/i.test(window.location.hostname);
      const isNewSession = !sessionStorage.getItem(SESSION_KEY);
      if (isNewSession) {
        sessionStorage.setItem(SESSION_KEY, '1');
      }
      const action = isNewSession && !isLocal ? 'hit' : 'get';
      const res = await fetch(
        `https://abacus.jasoncameron.dev/${action}/${COUNTER_NS}/${COUNTER_KEY}`,
        { signal: AbortSignal.timeout(5000) }
      );
      if (!res.ok) return null;
      const data = (await res.json()) as { value?: number };
      if (typeof data.value !== 'number' || Number.isNaN(data.value)) return null;
      return data.value >= FALLBACK_MIN_COUNT ? data.value : FALLBACK_MIN_COUNT;
    } catch {
      return null;
    }
  })();
  return sharedFetchPromise;
}

const REEL_DIGITS = [
  '0', '1', '2', '3', '4', '5', '6', '7', '8', '9',
  '0', '1', '2', '3', '4', '5', '6', '7', '8', '9',
];

/** 1桁ずつくるくる回転するドラムロール式デジタルリール */
const DigitReel: React.FC<{
  digit: string;
  index: number;
  spinning: boolean;
  size: 'compact' | 'footer';
}> = ({ digit, index, spinning, size }) => {
  const num = Number(digit);
  // 回転開始時は0番目、確定時は2周目(10 + num)へ滑らかに回転させる
  const targetIndex = spinning ? 10 + num : 0;
  const rowHeight = size === 'footer' ? 32 : 20;
  const isCompact = size === 'compact';

  return (
    <span
      className={
        isCompact
          ? 'relative inline-flex h-[20px] w-[13px] justify-center overflow-hidden rounded-[4px] border border-teal-500/40 bg-slate-950/90 shadow-inner'
          : 'relative inline-flex h-[32px] w-[24px] justify-center overflow-hidden rounded-md border border-slate-700/80 bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 shadow-[inset_0_2px_4px_rgba(0,0,0,0.8)]'
      }
    >
      {/* 機械式メーター風の中央ライン */}
      {!isCompact && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-1/2 z-10 h-px bg-black/50"
        />
      )}
      <span
        className="flex flex-col items-center will-change-transform"
        style={{
          transform: `translateY(-${targetIndex * rowHeight}px)`,
          transition: `transform ${950 + index * 140}ms cubic-bezier(0.16, 1, 0.3, 1)`,
          transitionDelay: `${index * 60}ms`,
        }}
      >
        {REEL_DIGITS.map((d, i) => (
          <span
            key={i}
            style={{ height: `${rowHeight}px`, lineHeight: `${rowHeight}px` }}
            className={
              isCompact
                ? 'block select-none text-center font-mono text-[12px] font-black text-teal-300'
                : 'block select-none text-center font-mono text-[17px] font-black text-emerald-300 drop-shadow-[0_0_6px_rgba(52,211,153,0.45)]'
            }
          >
            {d}
          </span>
        ))}
      </span>
    </span>
  );
};

export const AccessCounter: React.FC<AccessCounterProps> = ({ variant = 'compact' }) => {
  const [count, setCount] = useState<number>(() => {
    if (typeof window === 'undefined') return FALLBACK_MIN_COUNT;
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      const val = saved ? parseInt(saved, 10) : NaN;
      return !Number.isNaN(val) && val >= FALLBACK_MIN_COUNT ? val : FALLBACK_MIN_COUNT;
    } catch {
      return FALLBACK_MIN_COUNT;
    }
  });

  const [ready, setReady] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let mounted = true;
    fetchSharedCount().then((total) => {
      if (!mounted || total === null) return;
      setCount(total);
      try {
        localStorage.setItem(STORAGE_KEY, String(total));
      } catch {
        // localStorage 制限時は無視
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  // compact はマウント直後、footer は画面に表示された瞬間に回転開始
  useEffect(() => {
    if (variant === 'compact') {
      const id = requestAnimationFrame(() => setReady(true));
      return () => cancelAnimationFrame(id);
    }

    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      const id = requestAnimationFrame(() => setReady(true));
      return () => cancelAnimationFrame(id);
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setReady(true);
          observer.disconnect();
        }
      },
      { threshold: 0.2 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [variant]);

  const formattedChars = count.toLocaleString().split('');

  // ヘッダー用（右上コンパクトピル）
  if (variant === 'compact') {
    return (
      <div
        ref={containerRef}
        className="inline-flex shrink-0 select-none items-center gap-1.5 rounded-full border border-slate-700/90 bg-slate-900/95 px-2 py-1 text-xs font-black leading-none text-slate-100 shadow-sm transition-colors hover:border-teal-400/80 sm:px-2.5"
        title="サイト累計アクセス数（PC・スマホ全端末合算）"
      >
        <Eye className="h-3.5 w-3.5 shrink-0 text-teal-400" />
        <span className="hidden text-[10px] font-bold tracking-wide text-slate-300 sm:inline">
          ACCESS
        </span>
        <div className="inline-flex items-center gap-[2px]" aria-label={`累計アクセス ${count}`}>
          {formattedChars.map((ch, idx) =>
            ch === ',' ? (
              <span
                key={`c-${idx}`}
                className="pb-0.5 font-mono text-[11px] font-black leading-none text-teal-400"
              >
                ,
              </span>
            ) : (
              <DigitReel key={`d-${idx}`} digit={ch} index={idx} spinning={ready} size="compact" />
            )
          )}
        </div>
      </div>
    );
  }

  // フッター用（メカニカル・オドメーター風）
  return (
    <div
      ref={containerRef}
      className="inline-flex flex-wrap items-center justify-center gap-3 rounded-2xl border border-slate-700/80 bg-gradient-to-r from-slate-900 via-slate-900 to-slate-800 px-4 py-2.5 shadow-lg shadow-slate-950/15"
    >
      <div className="flex items-center gap-2">
        <span className="relative flex h-2.5 w-2.5">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
          <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500" />
        </span>
        <Activity className="h-4 w-4 shrink-0 text-teal-400" />
        <span className="text-xs font-extrabold uppercase tracking-wider text-slate-200">
          ACCESS
        </span>
      </div>

      <div
        className="inline-flex items-center gap-1 rounded-xl border border-slate-700/70 bg-black/50 px-2 py-1"
        aria-label={`公式累計アクセス数 ${count}`}
      >
        {formattedChars.map((ch, idx) =>
          ch === ',' ? (
            <span
              key={`fc-${idx}`}
              className="self-end pb-1 font-mono text-base font-black text-emerald-400"
            >
              ,
            </span>
          ) : (
            <DigitReel key={`fd-${idx}`} digit={ch} index={idx} spinning={ready} size="footer" />
          )
        )}
      </div>

      <span className="text-[11px] font-bold tracking-wide text-teal-300/90">
        累計アクセス
      </span>
    </div>
  );
};
