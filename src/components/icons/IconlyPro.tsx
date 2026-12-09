'use client';

import React from 'react';
import { motion } from 'framer-motion';

export type IconlyName =
  | 'home'
  | 'users'
  | 'user'
  | 'calendar'
  | 'chart'
  | 'shield'
  | 'bell'
  | 'document'
  | 'video'
  | 'chat'
  | 'setting'
  | 'building'
  | 'category'
  | 'folder'
  | 'download'
  | 'upload'
  | 'scan'
  | 'tick'
  | 'info'
  | 'logout'
  | 'award'
  | 'book'
  | 'clock'
  | 'phone';

interface IconlyVectorProps {
  name: IconlyName;
  size?: number;
  className?: string;
}

/**
 * Iconly Pro Duo-Tone / Bulk Vector Icon Set (Zero Emoji Policy).
 * Uses layered translucent base paths + crisp foreground accents.
 */
export function IconlyVector({ name, size = 20, className = '' }: IconlyVectorProps) {
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    xmlns: 'http://www.w3.org/2000/svg',
    className: `shrink-0 ${className}`,
  };

  switch (name) {
    case 'home':
      return (
        <svg {...common}>
          <path
            d="M9.08 2.82L3.63 7.06C2.73 7.76 2 9.23 2 10.36V17.77C2 20.09 3.89 21.99 6.21 21.99H17.79C20.11 21.99 22 20.09 22 17.78V10.5C22 9.29 21.19 7.74 20.2 7.05L14.02 2.72C12.62 1.74 10.37 1.79 9.08 2.82Z"
            fill="currentColor"
            fillOpacity="0.22"
          />
          <path
            d="M12 18V15M9.08 2.82L3.63 7.06C2.73 7.76 2 9.23 2 10.36V17.77C2 20.09 3.89 21.99 6.21 21.99H17.79C20.11 21.99 22 20.09 22 17.78V10.5C22 9.29 21.19 7.74 20.2 7.05L14.02 2.72C12.62 1.74 10.37 1.79 9.08 2.82Z"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'users':
      return (
        <svg {...common}>
          <circle cx="9" cy="7" r="4" fill="currentColor" fillOpacity="0.24" stroke="currentColor" strokeWidth="1.75" />
          <path d="M2 20C2 16.69 5.13 14 9 14C12.87 14 16 16.69 16 20" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
          <path d="M16 4.2A4 4 0 0 1 16 11.8M18.5 14.3C20.55 15.1 22 17.15 22 20" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
        </svg>
      );
    case 'user':
      return (
        <svg {...common}>
          <circle cx="12" cy="7.5" r="4" fill="currentColor" fillOpacity="0.24" stroke="currentColor" strokeWidth="1.75" />
          <path d="M4.5 20.5C4.5 16.9 7.86 14.5 12 14.5C16.14 14.5 19.5 16.9 19.5 20.5" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
        </svg>
      );
    case 'calendar':
      return (
        <svg {...common}>
          <rect x="3" y="4.5" width="18" height="16.5" rx="4" fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="1.75" />
          <path d="M8 2.5V6M16 2.5V6M3 9.5H21" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
          <circle cx="8.5" cy="14" r="1.2" fill="currentColor" />
          <circle cx="12" cy="14" r="1.2" fill="currentColor" />
          <circle cx="15.5" cy="14" r="1.2" fill="currentColor" />
        </svg>
      );
    case 'chart':
      return (
        <svg {...common}>
          <rect x="2.5" y="2.5" width="19" height="19" rx="5" fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="1.75" />
          <path d="M7.5 16V11.5M12 16V8M16.5 16V13" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'shield':
      return (
        <svg {...common}>
          <path
            d="M12 2.5L4.5 5.6V11.2C4.5 16.1 7.7 20.5 12 21.8C16.3 20.5 19.5 16.1 19.5 11.2V5.6L12 2.5Z"
            fill="currentColor"
            fillOpacity="0.22"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinejoin="round"
          />
          <path d="M9 12.2L11 14.2L15.5 9.7" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'bell':
      return (
        <svg {...common}>
          <path
            d="M12 3C8.69 3 6 5.69 6 9V13.5L4.3 16.1C3.9 16.7 4.33 17.5 5.05 17.5H18.95C19.67 17.5 20.1 16.7 19.7 16.1L18 13.5V9C18 5.69 15.31 3 12 3Z"
            fill="currentColor"
            fillOpacity="0.22"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinejoin="round"
          />
          <path d="M9.5 18.5C9.9 19.8 10.86 20.7 12 20.7C13.14 20.7 14.1 19.8 14.5 18.5" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
        </svg>
      );
    case 'document':
      return (
        <svg {...common}>
          <path
            d="M14.5 2.5H7.5C5.29 2.5 3.5 4.29 3.5 6.5V17.5C3.5 19.71 5.29 21.5 7.5 21.5H16.5C18.71 21.5 20.5 19.71 20.5 17.5V8.5L14.5 2.5Z"
            fill="currentColor"
            fillOpacity="0.18"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinejoin="round"
          />
          <path d="M14 2.5V9H20.5M8 13H16M8 17H13" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
        </svg>
      );
    case 'video':
      return (
        <svg {...common}>
          <rect x="2.5" y="5" width="14" height="14" rx="4" fill="currentColor" fillOpacity="0.22" stroke="currentColor" strokeWidth="1.75" />
          <path d="M16.5 10L21.5 7.2V16.8L16.5 14V10Z" fill="currentColor" fillOpacity="0.3" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" />
        </svg>
      );
    case 'chat':
      return (
        <svg {...common}>
          <path
            d="M12 21C16.97 21 21 16.97 21 12C21 7.03 16.97 3 12 3C7.03 3 3 7.03 3 12C3 13.7 3.47 15.29 4.29 16.65L3.3 20.7L7.35 19.71C8.71 20.53 10.3 21 12 21Z"
            fill="currentColor"
            fillOpacity="0.2"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinejoin="round"
          />
          <circle cx="8.5" cy="12" r="1.1" fill="currentColor" />
          <circle cx="12" cy="12" r="1.1" fill="currentColor" />
          <circle cx="15.5" cy="12" r="1.1" fill="currentColor" />
        </svg>
      );
    case 'setting':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="7.5" fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="1.75" strokeDasharray="3 2.5" />
          <circle cx="12" cy="12" r="3" fill="currentColor" fillOpacity="0.35" stroke="currentColor" strokeWidth="1.75" />
        </svg>
      );
    case 'building':
      return (
        <svg {...common}>
          <path d="M3 21H21M5 21V5.5C5 4.1 6.1 3 7.5 3H16.5C17.9 3 19 4.1 19 5.5V21" fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
          <path d="M9 7.5H10.5M13.5 7.5H15M9 11.5H10.5M13.5 11.5H15M10.5 21V16.5H13.5V21" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
        </svg>
      );
    case 'category':
      return (
        <svg {...common}>
          <rect x="3" y="3" width="8" height="8" rx="2.5" fill="currentColor" fillOpacity="0.25" stroke="currentColor" strokeWidth="1.75" />
          <rect x="13" y="3" width="8" height="8" rx="2.5" stroke="currentColor" strokeWidth="1.75" />
          <rect x="3" y="13" width="8" height="8" rx="2.5" stroke="currentColor" strokeWidth="1.75" />
          <rect x="13" y="13" width="8" height="8" rx="2.5" fill="currentColor" fillOpacity="0.25" stroke="currentColor" strokeWidth="1.75" />
        </svg>
      );
    case 'folder':
      return (
        <svg {...common}>
          <path
            d="M3 7C3 4.8 4.8 3 7 3H9.5C10.5 3 11.4 3.5 12 4.3L13 5.7C13.4 6.2 14 6.5 14.6 6.5H17C19.2 6.5 21 8.3 21 10.5V17C21 19.2 19.2 21 17 21H7C4.8 21 3 19.2 3 17V7Z"
            fill="currentColor"
            fillOpacity="0.2"
            stroke="currentColor"
            strokeWidth="1.75"
          />
          <path d="M8 14H16" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
        </svg>
      );
    case 'download':
      return (
        <svg {...common}>
          <rect x="3" y="3" width="18" height="18" rx="5" fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeWidth="1.75" />
          <path d="M12 7.5V15.5M12 15.5L8.8 12.3M12 15.5L15.2 12.3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'upload':
      return (
        <svg {...common}>
          <rect x="3" y="3" width="18" height="18" rx="5" fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeWidth="1.75" />
          <path d="M12 16V8M12 8L8.8 11.2M12 8L15.2 11.2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'scan':
      return (
        <svg {...common}>
          <path d="M3 8V6C3 4.3 4.3 3 6 3H8M16 3H18C19.7 3 21 4.3 21 6V8M21 16V18C21 19.7 19.7 21 18 21H16M8 21H6C4.3 21 3 19.7 3 18V16" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          <rect x="7" y="7" width="4" height="4" rx="1" fill="currentColor" fillOpacity="0.35" stroke="currentColor" strokeWidth="1.5" />
          <rect x="13" y="7" width="4" height="4" rx="1" stroke="currentColor" strokeWidth="1.5" />
          <rect x="7" y="13" width="4" height="4" rx="1" stroke="currentColor" strokeWidth="1.5" />
          <path d="M13 13H17V17H13" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
    case 'tick':
      return (
        <svg {...common}>
          <rect x="3" y="3" width="18" height="18" rx="5" fill="currentColor" fillOpacity="0.22" stroke="currentColor" strokeWidth="1.75" />
          <path d="M8.5 12.2L10.8 14.5L15.8 9.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'phone':
      return (
        <svg {...common}>
          <path
            d="M5.5 4.2C5.5 3.5 6.1 3 6.8 3H9.3C9.9 3 10.4 3.4 10.6 4L11.4 6.8C11.5 7.3 11.3 7.9 10.9 8.2L9.4 9.3C10.4 11.5 12.2 13.3 14.4 14.3L15.5 12.8C15.8 12.4 16.4 12.2 16.9 12.3L19.7 13.1C20.3 13.3 20.7 13.8 20.7 14.4V16.9C20.7 17.6 20.2 18.2 19.5 18.2C11.8 18.2 5.5 11.9 5.5 4.2Z"
            fill="currentColor"
            fillOpacity="0.22"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'info':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9.5" fill="currentColor" fillOpacity="0.2" stroke="currentColor" strokeWidth="1.75" />
          <path d="M12 8V12.5M12 16H12.01" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'logout':
      return (
        <svg {...common}>
          <path d="M14 4H8C5.8 4 4 5.8 4 8V16C4 18.2 5.8 20 8 20H14" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
          <path d="M9 12H20M20 12L17 9M20 12L17 15" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'award':
      return (
        <svg {...common}>
          <circle cx="12" cy="9" r="6" fill="currentColor" fillOpacity="0.22" stroke="currentColor" strokeWidth="1.75" />
          <path d="M8.5 14L7 21L12 18.5L17 21L15.5 14" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" />
        </svg>
      );
    case 'book':
      return (
        <svg {...common}>
          <path d="M4 5.5C4 4.1 5.1 3 6.5 3H12V19.5H6.5C5.1 19.5 4 20.4 4 21V5.5Z" fill="currentColor" fillOpacity="0.2" stroke="currentColor" strokeWidth="1.75" />
          <path d="M20 5.5C20 4.1 18.9 3 17.5 3H12V19.5H17.5C18.9 19.5 20 20.4 20 21V5.5Z" stroke="currentColor" strokeWidth="1.75" />
        </svg>
      );
    case 'clock':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9.5" fill="currentColor" fillOpacity="0.2" stroke="currentColor" strokeWidth="1.75" />
          <path d="M12 7.5V12.5L15 14" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" />
        </svg>
      );
  }
}

interface Iconly3DBadgeProps {
  name: IconlyName;
  tone?: 'emerald' | 'navy' | 'amber' | 'rose' | 'sky';
  floating?: boolean;
  size?: 'sm' | 'md' | 'lg';
  delay?: number;
}

const TONE_MAP = {
  emerald: {
    bg: 'from-[#1AB166] via-[#13884D] to-[#0B5A31]',
    glow: 'rgba(19, 136, 77, 0.28)',
    ring: 'border-emerald-300/40',
  },
  navy: {
    bg: 'from-[#1D4E89] via-[#0B2545] to-[#061529]',
    glow: 'rgba(11, 37, 69, 0.28)',
    ring: 'border-sky-300/35',
  },
  amber: {
    bg: 'from-[#F59E0B] via-[#D97706] to-[#92400E]',
    glow: 'rgba(217, 119, 6, 0.28)',
    ring: 'border-amber-200/45',
  },
  rose: {
    bg: 'from-[#FB7185] via-[#E11D48] to-[#9F1239]',
    glow: 'rgba(225, 29, 72, 0.28)',
    ring: 'border-rose-200/45',
  },
  sky: {
    bg: 'from-[#38BDF8] via-[#0284C7] to-[#075985]',
    glow: 'rgba(2, 132, 199, 0.28)',
    ring: 'border-sky-200/45',
  },
};

/**
 * Iconly Pro 3D Glossy Clay/Glass Animated Badge with Framer Motion spring physics.
 */
export function Iconly3DBadge({
  name,
  tone = 'emerald',
  floating = false,
  size = 'md',
  delay = 0,
}: Iconly3DBadgeProps) {
  const palette = TONE_MAP[tone];
  const dims = size === 'lg' ? 'w-12 h-12 rounded-2xl' : size === 'sm' ? 'w-8 h-8 rounded-xl' : 'w-10 h-10 rounded-xl';
  const iconPx = size === 'lg' ? 24 : size === 'sm' ? 16 : 20;

  return (
    <motion.div
      animate={floating ? { y: [0, -4, 0], rotateZ: [-1, 1.5, -1] } : undefined}
      transition={floating ? { duration: 3.6, repeat: Infinity, ease: 'easeInOut', delay } : undefined}
      whileHover={{ scale: 1.09, rotateY: 12, rotateX: -8, transition: { type: 'spring', stiffness: 380, damping: 18 } }}
      whileTap={{ scale: 0.94 }}
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${dims}`}
      style={{
        boxShadow: `0 10px 22px -6px ${palette.glow}`,
      }}
    >
      <div
        className={`w-full h-full rounded-[inherit] bg-gradient-to-br ${palette.bg} border ${palette.ring} flex items-center justify-center text-white relative overflow-hidden`}
      >
        <div className="absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/30 to-transparent pointer-events-none" />
        <IconlyVector name={name} size={iconPx} className="relative z-10 drop-shadow-xs" />
      </div>
    </motion.div>
  );
}
