'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useLanguage } from '@/contexts/LanguageContext';

interface DockTabItem {
  href: string;
  key: 'home' | 'progress' | 'questions' | 'scan';
  labelBn: string;
  labelEn: string;
}

const DOCK_TABS: DockTabItem[] = [
  { href: '/student', key: 'home', labelBn: 'হোম', labelEn: 'Home' },
  { href: '/student/progress', key: 'progress', labelBn: 'প্রগতি', labelEn: 'Progress' },
  { href: '/student/questions', key: 'questions', labelBn: 'প্রশ্নোত্তর', labelEn: 'Q&A' },
  { href: '/student/scan', key: 'scan', labelBn: 'কিউআর', labelEn: 'QR Scan' },
];

function DockTabIcon({ name, active }: { name: DockTabItem['key']; active: boolean }) {
  const strokeColor = active ? '#FFFFFF' : 'currentColor';
  const fillOpacity = active ? '0.26' : '0.10';

  if (name === 'home') {
    return (
      <svg viewBox="0 0 24 24" className="w-[21px] h-[21px]" aria-hidden="true">
        <path
          d="M4 10.7L12 4l8 6.7V19a2 2 0 01-2 2H6a2 2 0 01-2-2v-8.3z"
          fill={active ? '#FFFFFF' : 'currentColor'}
          fillOpacity={fillOpacity}
          stroke={strokeColor}
          strokeWidth="1.9"
          strokeLinejoin="round"
        />
        <path
          d="M9.5 21v-5.5a1.5 1.5 0 011.5-1.5h2a1.5 1.5 0 011.5 1.5V21"
          fill="none"
          stroke={strokeColor}
          strokeWidth="1.9"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (name === 'progress') {
    return (
      <svg viewBox="0 0 24 24" className="w-[21px] h-[21px]" aria-hidden="true">
        <rect x="4" y="12" width="4" height="8" rx="1.5" fill={active ? '#FFFFFF' : 'currentColor'} fillOpacity={fillOpacity} stroke={strokeColor} strokeWidth="1.75" />
        <rect x="10" y="8" width="4" height="12" rx="1.5" fill={active ? '#FFFFFF' : 'currentColor'} fillOpacity={fillOpacity} stroke={strokeColor} strokeWidth="1.75" />
        <rect x="16" y="4" width="4" height="16" rx="1.5" fill={active ? '#FFFFFF' : 'currentColor'} fillOpacity={fillOpacity} stroke={strokeColor} strokeWidth="1.75" />
      </svg>
    );
  }

  if (name === 'questions') {
    return (
      <svg viewBox="0 0 24 24" className="w-[21px] h-[21px]" aria-hidden="true">
        <path
          d="M4.5 7.5A3.5 3.5 0 018 4h8a3.5 3.5 0 013.5 3.5v6A3.5 3.5 0 0116 17H10l-4.5 3.5V17A3.5 3.5 0 014.5 13.5v-6z"
          fill={active ? '#FFFFFF' : 'currentColor'}
          fillOpacity={fillOpacity}
          stroke={strokeColor}
          strokeWidth="1.85"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 24 24" className="w-[21px] h-[21px]" aria-hidden="true">
      <rect x="4" y="4" width="6.5" height="6.5" rx="1.5" fill={active ? '#FFFFFF' : 'currentColor'} fillOpacity={fillOpacity} stroke={strokeColor} strokeWidth="1.8" />
      <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5" fill={active ? '#FFFFFF' : 'currentColor'} fillOpacity={fillOpacity} stroke={strokeColor} strokeWidth="1.8" />
      <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5" fill={active ? '#FFFFFF' : 'currentColor'} fillOpacity={fillOpacity} stroke={strokeColor} strokeWidth="1.8" />
      <path d="M14 14h6M14 19h6M17 14v5" stroke={strokeColor} strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function StudentBottomDock() {
  const pathname = usePathname();
  const { isBangla } = useLanguage();
  const activeColIndex = Math.max(
    0,
    DOCK_TABS.findIndex((t) => pathname === t.href)
  );
  const prevColRef = useRef(activeColIndex);
  const [tapCount, setTapCount] = useState(0);
  const [smokeTrail, setSmokeTrail] = useState<{ key: number; fromCol: number; toCol: number } | null>(null);

  useEffect(() => {
    if (prevColRef.current !== activeColIndex) {
      setSmokeTrail({
        key: Date.now() + Math.random(),
        fromCol: prevColRef.current,
        toCol: activeColIndex,
      });
      prevColRef.current = activeColIndex;
      setTapCount((c) => c + 1);
    }
  }, [activeColIndex]);

  useEffect(() => {
    if (!smokeTrail) return;
    const t = window.setTimeout(() => setSmokeTrail(null), 580);
    return () => window.clearTimeout(t);
  }, [smokeTrail]);

  const trailStartCol = smokeTrail ? Math.min(smokeTrail.fromCol, smokeTrail.toCol) : 0;
  const trailSpanCols = smokeTrail ? Math.abs(smokeTrail.toCol - smokeTrail.fromCol) + 1 : 0;
  const trailMovingRight = smokeTrail ? smokeTrail.toCol > smokeTrail.fromCol : true;

  return (
    <div className="fixed inset-x-0 bottom-0 z-40 lg:hidden pointer-events-none">
      <div className="h-24 w-full bg-gradient-to-t from-slate-50/85 via-slate-50/35 to-transparent dark:from-slate-950/90 dark:via-slate-950/40 pointer-events-none" />

      <div className="absolute inset-x-0 bottom-0 px-3.5 pb-[max(env(safe-area-inset-bottom,12px),12px)] flex justify-center">
        <nav
          aria-label={isBangla ? 'স্টুডেন্ট নেভিগেশন' : 'Student navigation'}
          className="pointer-events-auto relative w-full max-w-md rounded-full overflow-hidden bg-white/75 dark:bg-slate-900/75 backdrop-blur-xl border border-white/85 dark:border-slate-700/75 shadow-[0_16px_40px_-10px_rgba(6,44,25,0.22),inset_0_1.5px_2px_rgba(255,255,255,0.92)] dark:shadow-[0_16px_40px_-10px_rgba(0,0,0,0.7)] px-2.5 py-1.5"
        >
          <div className="pointer-events-none absolute inset-x-10 top-0 h-[1.5px] rounded-full bg-gradient-to-r from-transparent via-white/95 dark:via-emerald-300/40 to-transparent z-20" />

          <div className="relative grid grid-cols-4 items-center">
            {smokeTrail && trailSpanCols > 1 && (
              <div
                key={smokeTrail.key}
                aria-hidden="true"
                style={{
                  left: `${trailStartCol * 25}%`,
                  width: `${trailSpanCols * 25}%`,
                  background: trailMovingRight
                    ? 'linear-gradient(90deg, rgba(16,185,129,0.05) 0%, rgba(16,185,129,0.55) 55%, rgba(6,95,70,0.8) 100%)'
                    : 'linear-gradient(270deg, rgba(16,185,129,0.05) 0%, rgba(16,185,129,0.55) 55%, rgba(6,95,70,0.8) 100%)',
                }}
                className="pointer-events-none absolute top-0 bottom-0 my-auto h-5 rounded-full blur-[5px] dock-smoke-trail z-0"
              />
            )}

            <div
              aria-hidden="true"
              style={{
                width: '25%',
                transform: `translate3d(${activeColIndex * 100}%, 0, 0)`,
                transition: 'transform 0.44s cubic-bezier(0.22, 1, 0.36, 1)',
              }}
              className="pointer-events-none absolute inset-y-0 left-0 z-0 flex items-center justify-center overflow-hidden rounded-full"
            >
              <div
                style={{
                  background:
                    'radial-gradient(ellipse at 50% 54%, rgba(6,95,70,0.92) 0%, rgba(16,185,129,0.68) 48%, rgba(52,211,153,0.24) 74%, rgba(16,185,129,0) 94%)',
                }}
                className="pointer-events-none w-[94%] h-[50px] rounded-full blur-[5px] dock-emerald-mist-breath"
              />
              <div
                style={{
                  background:
                    'radial-gradient(ellipse at 45% 60%, rgba(52,211,153,0.68) 0%, rgba(16,185,129,0.34) 50%, rgba(6,95,70,0) 80%)',
                }}
                className="pointer-events-none absolute top-0 w-12 h-8 rounded-full blur-[6px] dock-rising-smoke-a"
              />
              <div
                style={{
                  background:
                    'radial-gradient(ellipse at 58% 60%, rgba(110,231,183,0.58) 0%, rgba(5,150,105,0.28) 52%, rgba(6,78,59,0) 80%)',
                }}
                className="pointer-events-none absolute top-0 w-10 h-8 rounded-full blur-[7px] dock-rising-smoke-b"
              />
              <div
                key={`puff-${activeColIndex}-${tapCount}`}
                style={{
                  background:
                    'radial-gradient(circle, rgba(167,243,208,0.78) 0%, rgba(16,185,129,0.42) 52%, rgba(6,78,59,0) 80%)',
                }}
                className="pointer-events-none absolute inset-0 rounded-full blur-[7px] dock-emerald-smoke-burst"
              />
            </div>

            {DOCK_TABS.map((tab) => {
              const active = pathname === tab.href;
              return (
                <Link
                  key={tab.href}
                  href={tab.href}
                  onClick={() => setTapCount((c) => c + 1)}
                  className={`relative z-10 flex flex-col items-center justify-center py-2 px-1 rounded-full select-none active:scale-95 transition-all duration-200 ${
                    active ? '-translate-y-0.5 text-white' : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <div className="relative flex items-center justify-center w-8 h-6">
                    <span className={`relative z-10 flex items-center justify-center ${active ? 'dock-icon-click-pop' : ''}`}>
                      <DockTabIcon name={tab.key} active={active} />
                    </span>
                  </div>
                  <span
                    className={`mt-0.5 text-[10.5px] leading-tight tracking-tight truncate max-w-full transition-colors ${
                      active
                        ? 'font-extrabold text-white drop-shadow-[0_1px_4px_rgba(6,78,59,0.8)]'
                        : 'font-semibold text-slate-600/90 dark:text-slate-400'
                    }`}
                  >
                    {isBangla ? tab.labelBn : tab.labelEn}
                  </span>
                </Link>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
}
