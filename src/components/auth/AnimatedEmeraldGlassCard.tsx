'use client';

import React, { useRef } from 'react';
import { motion } from 'framer-motion';

interface AnimatedEmeraldGlassCardProps {
  children: React.ReactNode;
  className?: string;
  innerClassName?: string;
  beamDurationSeconds?: number;
  showBottomWave?: boolean;
}

/**
 * Shared 21st.dev animated frosted-emerald glass card with a continuous rotating
 * border beam, ambient aurora orbs, subtle flowing bottom wave, and GPU spotlight.
 */
export function AnimatedEmeraldGlassCard({
  children,
  className = '',
  innerClassName = '',
  beamDurationSeconds = 9,
  showBottomWave = true,
}: AnimatedEmeraldGlassCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty('--mx', `${e.clientX - rect.left}px`);
    el.style.setProperty('--my', `${e.clientY - rect.top}px`);
    el.style.setProperty('--spot-opacity', '1');
  };

  const handleMouseLeave = () => {
    const el = cardRef.current;
    if (!el) return;
    el.style.setProperty('--spot-opacity', '0');
  };

  return (
    <div
      ref={cardRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={
        {
          '--mx': '50%',
          '--my': '45%',
          '--spot-opacity': '0',
        } as React.CSSProperties
      }
      className={`group relative rounded-[32px] p-[2px] overflow-hidden shadow-[0_24px_56px_-14px_rgba(11,77,44,0.20)] ${className}`}
    >
      {/* Continuous rotating emerald conic border beam */}
      <motion.div
        aria-hidden="true"
        animate={{ rotate: 360 }}
        transition={{ duration: beamDurationSeconds, repeat: Infinity, ease: 'linear' }}
        className="absolute -inset-[140px] pointer-events-none"
        style={{
          background:
            'conic-gradient(from 0deg, rgba(16,185,129,0.12) 0deg, rgba(16,185,129,0.12) 225deg, #10B981 290deg, #0B4D2C 322deg, #6EE7B7 346deg, rgba(16,185,129,0.12) 360deg)',
        }}
      />

      {/* Inner frosted glass surface */}
      <div className={`relative rounded-[30px] glass-3d-bento overflow-hidden ${innerClassName}`}>
        {/* Interactive cursor spotlight (CSS variables only — 0 re-renders) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-300"
          style={{
            opacity: 'var(--spot-opacity)',
            background:
              'radial-gradient(360px circle at var(--mx) var(--my), rgba(16, 185, 129, 0.14), transparent 65%)',
          }}
        />

        {/* Ambient drifting emerald aurora orbs */}
        <motion.div
          aria-hidden="true"
          animate={{ x: [-16, 20, -16], y: [-10, 14, -10], scale: [1, 1.12, 1] }}
          transition={{ duration: 8.5, repeat: Infinity, ease: 'easeInOut' }}
          className="pointer-events-none absolute -top-14 -left-12 w-48 h-48 rounded-full"
          style={{
            background: 'radial-gradient(circle, rgba(52,211,153,0.22) 0%, transparent 72%)',
          }}
        />
        <motion.div
          aria-hidden="true"
          animate={{ x: [18, -16, 18], y: [12, -14, 12], scale: [1.05, 0.94, 1.05] }}
          transition={{ duration: 10.5, repeat: Infinity, ease: 'easeInOut' }}
          className="pointer-events-none absolute -bottom-12 -right-10 w-52 h-52 rounded-full"
          style={{
            background: 'radial-gradient(circle, rgba(16,185,129,0.16) 0%, transparent 72%)',
          }}
        />

        {/* Subtle flowing bottom wave */}
        {showBottomWave && (
          <div aria-hidden="true" className="pointer-events-none absolute bottom-0 inset-x-0 h-20 overflow-hidden">
            <motion.svg
              animate={{ x: [0, -28, 0] }}
              transition={{ duration: 9, repeat: Infinity, ease: 'easeInOut' }}
              className="w-[115%] -ml-[5%] h-full"
              viewBox="0 0 500 90"
              preserveAspectRatio="none"
              fill="none"
            >
              <path
                d="M0 46C120 14 240 74 370 40C430 24 470 30 500 42V90H0V46Z"
                fill="#10B981"
                fillOpacity="0.13"
              />
              <path
                d="M0 64C140 84 290 28 500 56V90H0V64Z"
                fill="#0B4D2C"
                fillOpacity="0.09"
              />
            </motion.svg>
          </div>
        )}

        <div className="relative z-10">{children}</div>
      </div>
    </div>
  );
}
