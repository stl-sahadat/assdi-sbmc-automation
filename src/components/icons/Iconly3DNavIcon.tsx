'use client';

import React, { useId, useState } from 'react';

export type Nav3DIconName =
  | 'home'
  | 'users'
  | 'registered'
  | 'category'
  | 'calendar'
  | 'award'
  | 'chat'
  | 'building'
  | 'clock'
  | 'user'
  | 'upload'
  | 'bell'
  | 'setting'
  | 'document'
  | 'chart'
  | 'scan'
  | 'video'
  | 'shield'
  | 'logout';

interface Iconly3DNavIconProps {
  name: Nav3DIconName;
  isActive?: boolean;
  size?: number;
  className?: string;
}

export function Iconly3DNavIcon({
  name,
  isActive = false,
  size = 24,
  className = '',
}: Iconly3DNavIconProps) {
  const uid = useId().replace(/:/g, '');
  const gEm = `${uid}_em`;
  const gEmSoft = `${uid}_em_soft`;
  const gGold = `${uid}_gold`;
  const gTeal = `${uid}_teal`;
  const gSky = `${uid}_sky`;
  const gRose = `${uid}_rose`;
  const gPearl = `${uid}_pearl`;
  const gSpec = `${uid}_spec`;

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 select-none transition-transform duration-150 ${
        isActive ? 'scale-110 -translate-y-0.5' : 'group-hover:scale-110 group-hover:-translate-y-0.5'
      } ${className}`}
      style={{ width: size, height: size }}
    >
      <div
        className={`absolute -inset-1 rounded-full pointer-events-none transition-opacity duration-200 ${
          isActive
            ? 'opacity-85 bg-[radial-gradient(circle,rgba(16,185,129,0.28)_0%,transparent_72%)]'
            : 'opacity-0 group-hover:opacity-65 bg-[radial-gradient(circle,rgba(16,185,129,0.22)_0%,transparent_72%)]'
        }`}
      />

      <svg
        viewBox="0 0 36 36"
        fill="none"
        className="w-full h-full relative z-10 md:drop-shadow-[0_4px_8px_rgba(11,77,44,0.20)]"
      >
        <defs>
          <linearGradient id={gEm} x1="10%" y1="5%" x2="90%" y2="95%">
            <stop offset="0%" stopColor="#4ADE80" />
            <stop offset="45%" stopColor="#10B981" />
            <stop offset="100%" stopColor="#065F46" />
          </linearGradient>
          <linearGradient id={gEmSoft} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#A7F3D0" />
            <stop offset="100%" stopColor="#34D399" />
          </linearGradient>
          <linearGradient id={gGold} x1="15%" y1="5%" x2="85%" y2="95%">
            <stop offset="0%" stopColor="#FDE047" />
            <stop offset="45%" stopColor="#F59E0B" />
            <stop offset="100%" stopColor="#B45309" />
          </linearGradient>
          <linearGradient id={gTeal} x1="10%" y1="0%" x2="90%" y2="100%">
            <stop offset="0%" stopColor="#5EEAD4" />
            <stop offset="50%" stopColor="#14B8A6" />
            <stop offset="100%" stopColor="#0F766E" />
          </linearGradient>
          <linearGradient id={gSky} x1="10%" y1="0%" x2="90%" y2="100%">
            <stop offset="0%" stopColor="#7DD3FC" />
            <stop offset="55%" stopColor="#0EA5E9" />
            <stop offset="100%" stopColor="#0369A1" />
          </linearGradient>
          <linearGradient id={gRose} x1="10%" y1="0%" x2="90%" y2="100%">
            <stop offset="0%" stopColor="#FDA4AF" />
            <stop offset="50%" stopColor="#F43F5E" />
            <stop offset="100%" stopColor="#BE123C" />
          </linearGradient>
          <linearGradient id={gPearl} x1="15%" y1="5%" x2="85%" y2="95%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="65%" stopColor="#F1F5F9" />
            <stop offset="100%" stopColor="#CBD5E1" />
          </linearGradient>
          <linearGradient id={gSpec} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="rgba(255,255,255,0.85)" />
            <stop offset="50%" stopColor="rgba(255,255,255,0.18)" />
            <stop offset="100%" stopColor="rgba(255,255,255,0)" />
          </linearGradient>
        </defs>

        {/* DASHBOARD / OVERVIEW: 3D Bento Grid Prism */}
        {name === 'home' && (
          <g>
            <rect x="4" y="4" width="13.5" height="16" rx="4.5" fill={`url(#${gEm})`} />
            <rect x="4" y="4" width="13.5" height="8" rx="4.5" fill={`url(#${gSpec})`} opacity="0.7" />
            <rect x="19.5" y="4" width="12.5" height="11.5" rx="4" fill={`url(#${gGold})`} />
            <circle cx="25.75" cy="9.75" r="2.6" fill={`url(#${gPearl})`} />
            <rect x="4" y="22" width="13.5" height="10" rx="4" fill={`url(#${gTeal})`} />
            <circle cx="10.75" cy="27" r="2.2" fill={`url(#${gPearl})`} opacity="0.9" />
            <rect x="19.5" y="17.5" width="12.5" height="14.5" rx="4.5" fill={`url(#${gEmSoft})`} />
            <path d="M22.5 25L25 22.5L27.5 24.5L29.5 21.5" stroke="#065F46" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        )}

        {/* REGISTERED STUDENTS: Verified Hologram Smart ID Card */}
        {name === 'registered' && (
          <g>
            <rect x="4" y="7.5" width="26" height="19.5" rx="5" fill={`url(#${gSky})`} />
            <rect x="4" y="7.5" width="26" height="9" rx="5" fill={`url(#${gSpec})`} opacity="0.55" />
            <rect x="7" y="11" width="8.5" height="10.5" rx="2.8" fill={`url(#${gPearl})`} />
            <circle cx="11.25" cy="14.5" r="1.9" fill={`url(#${gSky})`} />
            <path d="M8.5 19.5C8.5 17.8 9.7 17 11.25 17C12.8 17 14 17.8 14 19.5" stroke="#0284C7" strokeWidth="1.6" strokeLinecap="round" />
            <rect x="17.5" y="12" width="9" height="2.4" rx="1.2" fill={`url(#${gPearl})`} />
            <rect x="17.5" y="16.5" width="6.5" height="2.2" rx="1.1" fill={`url(#${gPearl})`} opacity="0.8" />
            <circle cx="27.5" cy="24.5" r="5.5" fill={`url(#${gEm})`} stroke="#FFFFFF" strokeWidth="1.6" />
            <path d="M25.2 24.5L26.8 26.1L30 22.8" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        )}

        {/* STUDENTS LIST: Mortarboard + Gold Tassel */}
        {name === 'users' && (
          <g>
            <path d="M9.5 17.5V24.2C9.5 27 13.3 29 18 29C22.7 29 26.5 27 26.5 24.2V17.5H9.5Z" fill={`url(#${gTeal})`} />
            <path d="M18 6L3.5 13.5L18 21L32.5 13.5L18 6Z" fill={`url(#${gEm})`} />
            <path d="M18 6L32.5 13.5L23.5 18L18 6Z" fill={`url(#${gSpec})`} opacity="0.65" />
            <ellipse cx="18" cy="13.5" rx="2.5" ry="1.4" fill={`url(#${gGold})`} />
            <path d="M18 13.5L29 15.8V24" stroke={`url(#${gGold})`} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="29" cy="25.5" r="2.2" fill={`url(#${gGold})`} />
          </g>
        )}

        {/* BATCHES & LEVELS: Isometric Stacked Books */}
        {name === 'category' && (
          <g>
            <rect x="5.5" y="22.5" width="25" height="8" rx="3" fill={`url(#${gEm})`} />
            <rect x="8.5" y="24.8" width="20" height="3.4" rx="1.5" fill={`url(#${gPearl})`} />
            <rect x="7" y="14" width="22" height="8" rx="3" fill={`url(#${gSky})`} />
            <rect x="10" y="16.3" width="17" height="3.4" rx="1.5" fill={`url(#${gPearl})`} />
            <rect x="8.5" y="5.5" width="19" height="8" rx="3" fill={`url(#${gTeal})`} />
            <rect x="11" y="7.8" width="14" height="3.4" rx="1.5" fill={`url(#${gPearl})`} />
            <path d="M21 5.5V12.5L22.8 11L24.5 12.5V5.5H21Z" fill={`url(#${gGold})`} />
          </g>
        )}

        {/* ROUTINES (2-STEP): 3D Glass Clipboard + Rings */}
        {name === 'calendar' && (
          <g>
            <rect x="6.5" y="6.5" width="23" height="25.5" rx="5" fill={`url(#${gEm})`} />
            <rect x="6.5" y="6.5" width="23" height="10" rx="5" fill={`url(#${gSpec})`} opacity="0.5" />
            <rect x="12" y="3.5" width="12" height="5.5" rx="2.5" fill={`url(#${gGold})`} stroke="#FFFFFF" strokeWidth="1" />
            <circle cx="11.5" cy="15" r="2.1" fill={`url(#${gPearl})`} />
            <rect x="15.5" y="13.8" width="10" height="2.4" rx="1.2" fill={`url(#${gPearl})`} />
            <circle cx="11.5" cy="21" r="2.1" fill={`url(#${gGold})`} />
            <rect x="15.5" y="19.8" width="10" height="2.4" rx="1.2" fill={`url(#${gPearl})`} opacity="0.9" />
            <circle cx="11.5" cy="27" r="2.1" fill={`url(#${gEmSoft})`} />
            <rect x="15.5" y="25.8" width="7" height="2.4" rx="1.2" fill={`url(#${gPearl})`} opacity="0.75" />
          </g>
        )}

        {/* EXAMS & RESULTS: Mortarboard & Gold Medal */}
        {name === 'award' && (
          <g>
            <path d="M9.5 17.5V24.2C9.5 27 13.3 29 18 29C22.7 29 26.5 27 26.5 24.2V17.5H9.5Z" fill={`url(#${gTeal})`} />
            <path d="M18 6L3.5 13.5L18 21L32.5 13.5L18 6Z" fill={`url(#${gEm})`} />
            <path d="M18 6L32.5 13.5L23.5 18L18 6Z" fill={`url(#${gSpec})`} opacity="0.65" />
            <ellipse cx="18" cy="13.5" rx="2.5" ry="1.4" fill={`url(#${gGold})`} />
            <path d="M18 13.5L29 15.8V24" stroke={`url(#${gGold})`} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="29" cy="25.5" r="2.2" fill={`url(#${gGold})`} />
          </g>
        )}

        {/* QUESTIONS & FEEDBACK: Floating 3D Speech Capsule */}
        {name === 'chat' && (
          <g>
            <path d="M6 9C6 6.2 8.2 4 11 4H25C27.8 4 30 6.2 30 9V20C30 22.8 27.8 25 25 25H14L8.5 30V25H11C8.2 25 6 22.8 6 20V9Z" fill={`url(#${gSky})`} />
            <path d="M6 9C6 6.2 8.2 4 11 4H25C27.8 4 30 6.2 30 9V14H6V9Z" fill={`url(#${gSpec})`} opacity="0.6" />
            <circle cx="13" cy="14.5" r="2" fill={`url(#${gPearl})`} />
            <circle cx="18" cy="14.5" r="2" fill={`url(#${gGold})`} />
            <circle cx="23" cy="14.5" r="2" fill={`url(#${gPearl})`} />
          </g>
        )}

        {/* RESIDENTIAL HOSTEL: 3D Portal & Campus Residence */}
        {name === 'building' && (
          <g>
            <rect x="6" y="7" width="16" height="24" rx="4" fill={`url(#${gEm})`} />
            <rect x="6" y="7" width="16" height="10" rx="4" fill={`url(#${gSpec})`} opacity="0.5" />
            <rect x="9.5" y="11" width="3.5" height="3.5" rx="1" fill={`url(#${gPearl})`} />
            <rect x="15" y="11" width="3.5" height="3.5" rx="1" fill={`url(#${gPearl})`} />
            <rect x="9.5" y="17" width="3.5" height="3.5" rx="1" fill={`url(#${gGold})`} />
            <rect x="15" y="17" width="3.5" height="3.5" rx="1" fill={`url(#${gPearl})`} />
            <rect x="20" y="13" width="10" height="18" rx="3.5" fill={`url(#${gTeal})`} />
            <rect x="23" y="17" width="4" height="4" rx="1" fill={`url(#${gPearl})`} />
            <rect x="11.5" y="24" width="5" height="7" rx="1.5" fill={`url(#${gPearl})`} />
          </g>
        )}

        {/* LEAVE & CATCH-UP: Sculpted Amber Clock */}
        {name === 'clock' && (
          <g>
            <circle cx="17" cy="18.5" r="12.5" fill={`url(#${gGold})`} />
            <path d="M8 12A12 12 0 0 1 26 12" stroke="rgba(255,255,255,0.65)" strokeWidth="2" strokeLinecap="round" />
            <circle cx="17" cy="18.5" r="8.8" fill={`url(#${gPearl})`} />
            <path d="M17 13.5V19L21 21" stroke="#B45309" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="17" cy="19" r="1.6" fill={`url(#${gGold})`} />
            <circle cx="28" cy="8.5" r="4.2" fill={`url(#${gRose})`} stroke="#FFFFFF" strokeWidth="1.5" />
          </g>
        )}

        {/* TEACHERS / MENTORS: Executive Portrait + Star Crest */}
        {name === 'user' && (
          <g>
            <circle cx="18" cy="18" r="14" fill={`url(#${gEmSoft})`} opacity="0.25" />
            <path d="M6.5 29.5C6.5 23.8 11.5 20.5 18 20.5C24.5 20.5 29.5 23.8 29.5 29.5C29.5 30.8 28.4 31.8 27 31.8H9C7.6 31.8 6.5 30.8 6.5 29.5Z" fill={`url(#${gEm})`} />
            <path d="M14.5 20.8L18 26.5L21.5 20.8" fill={`url(#${gPearl})`} />
            <path d="M18 22.5L19.4 27.5L18 29.2L16.6 27.5L18 22.5Z" fill={`url(#${gGold})`} />
            <circle cx="18" cy="12" r="6.2" fill={`url(#${gTeal})`} />
            <circle cx="16" cy="10" r="1.8" fill="rgba(255,255,255,0.55)" />
            <circle cx="26.5" cy="10.5" r="4" fill={`url(#${gGold})`} stroke="#FFFFFF" strokeWidth="1.4" />
          </g>
        )}

        {/* FILE AUTOMATION / PDF-EXCEL: Frosted Cloud Upload Sheet */}
        {name === 'upload' && (
          <g>
            <rect x="6" y="7" width="20" height="23" rx="4.5" fill={`url(#${gTeal})`} />
            <rect x="6" y="7" width="20" height="9" rx="4.5" fill={`url(#${gSpec})`} opacity="0.55" />
            <rect x="9.5" y="13" width="13" height="2.4" rx="1.2" fill={`url(#${gPearl})`} />
            <rect x="9.5" y="18" width="9" height="2.4" rx="1.2" fill={`url(#${gPearl})`} opacity="0.85" />
            <circle cx="25.5" cy="24.5" r="6.2" fill={`url(#${gEm})`} stroke="#FFFFFF" strokeWidth="1.5" />
            <path d="M25.5 27.5V21.5M25.5 21.5L22.8 24.2M25.5 21.5L28.2 24.2" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        )}

        {/* NOTICES & BREAKING NEWS: 3D Megaphone */}
        {name === 'bell' && (
          <g>
            <rect x="10.5" y="21" width="4" height="8.5" rx="2" transform="rotate(-12 12.5 25)" fill={`url(#${gTeal})`} />
            <path d="M7 14C7 12.9 7.9 12 9 12H14.5L24.5 6.5V26.5L14.5 21H9C7.9 21 7 20.1 7 19V14Z" fill={`url(#${gGold})`} />
            <path d="M14.5 12L24.5 6.5V14.5L14.5 16V12Z" fill={`url(#${gSpec})`} opacity="0.7" />
            <ellipse cx="24.5" cy="16.5" rx="2.5" ry="10" fill={`url(#${gRose})`} />
            <path d="M29 12.5C30.8 14 31.5 15.2 31.5 16.5C31.5 17.8 30.8 19 29 20.5" stroke={`url(#${gGold})`} strokeWidth="2.2" strokeLinecap="round" />
          </g>
        )}

        {/* FEATURE CONTROLS / SETTINGS: 3D Sculpted Gear */}
        {name === 'setting' && (
          <g>
            <rect x="15.2" y="3" width="5.6" height="30" rx="2.4" fill={`url(#${gTeal})`} />
            <rect x="3" y="15.2" width="30" height="5.6" rx="2.4" fill={`url(#${gTeal})`} />
            <rect x="15.2" y="3" width="5.6" height="30" rx="2.4" transform="rotate(45 18 18)" fill={`url(#${gTeal})`} />
            <rect x="15.2" y="3" width="5.6" height="30" rx="2.4" transform="rotate(-45 18 18)" fill={`url(#${gTeal})`} />
            <circle cx="18" cy="18" r="10.5" fill={`url(#${gEm})`} />
            <circle cx="18" cy="18" r="8.2" fill={`url(#${gSpec})`} opacity="0.45" />
            <circle cx="18" cy="18" r="5.2" fill={`url(#${gPearl})`} />
            <circle cx="18" cy="18" r="2.4" fill={`url(#${gGold})`} />
          </g>
        )}

        {/* REPORTS & BACKUP: Layered Ledger Cards */}
        {name === 'document' && (
          <g>
            <rect x="10" y="4" width="19" height="24" rx="4.5" transform="rotate(7 19.5 16)" fill={`url(#${gTeal})`} opacity="0.85" />
            <rect x="6" y="7" width="19" height="24" rx="4.5" fill={`url(#${gEm})`} />
            <rect x="6" y="7" width="19" height="10" rx="4.5" fill={`url(#${gSpec})`} opacity="0.5" />
            <path d="M19.5 7V11.5C19.5 12.6 20.4 13.5 21.5 13.5H25L19.5 7Z" fill={`url(#${gPearl})`} />
            <rect x="9.5" y="14.5" width="7.5" height="2.4" rx="1.2" fill={`url(#${gPearl})`} />
            <rect x="9.5" y="19.5" width="12" height="2.4" rx="1.2" fill={`url(#${gPearl})`} opacity="0.85" />
            <rect x="9.5" y="24.5" width="9.5" height="2.4" rx="1.2" fill={`url(#${gGold})`} />
          </g>
        )}

        {/* ANALYTICS / LEARNING PROGRESS: Ascending Bars */}
        {name === 'chart' && (
          <g>
            <rect x="5" y="19" width="7" height="12" rx="3" fill={`url(#${gSky})`} />
            <rect x="5" y="19" width="7" height="5" rx="3" fill={`url(#${gSpec})`} opacity="0.6" />
            <rect x="14.5" y="12.5" width="7" height="18.5" rx="3" fill={`url(#${gEm})`} />
            <rect x="14.5" y="12.5" width="7" height="7" rx="3" fill={`url(#${gSpec})`} opacity="0.6" />
            <rect x="24" y="6.5" width="7" height="24.5" rx="3" fill={`url(#${gGold})`} />
            <rect x="24" y="6.5" width="7" height="9" rx="3" fill={`url(#${gSpec})`} opacity="0.6" />
            <path d="M7.5 14L17 7.5L27.5 4" stroke="#10B981" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="27.5" cy="4" r="2.2" fill={`url(#${gPearl})`} stroke="#10B981" strokeWidth="1.4" />
          </g>
        )}

        {/* QR ATTENDANCE SCAN: Frosted Scanner Target */}
        {name === 'scan' && (
          <g>
            <rect x="5" y="5" width="26" height="26" rx="7" fill={`url(#${gEm})`} />
            <rect x="5" y="5" width="26" height="11" rx="7" fill={`url(#${gSpec})`} opacity="0.55" />
            <rect x="10" y="10" width="6" height="6" rx="1.5" fill={`url(#${gPearl})`} />
            <rect x="20" y="10" width="6" height="6" rx="1.5" fill={`url(#${gPearl})`} />
            <rect x="10" y="20" width="6" height="6" rx="1.5" fill={`url(#${gPearl})`} />
            <rect x="20" y="20" width="6" height="6" rx="1.5" fill={`url(#${gGold})`} />
            <rect x="8" y="17" width="20" height="2.2" rx="1.1" fill={`url(#${gGold})`} />
          </g>
        )}

        {/* MATERIALS & VIDEOS: Glowing Studio Frame */}
        {name === 'video' && (
          <g>
            <rect x="4" y="7" width="28" height="22" rx="6" fill={`url(#${gSky})`} />
            <rect x="4" y="7" width="28" height="10" rx="6" fill={`url(#${gSpec})`} opacity="0.55" />
            <circle cx="18" cy="18" r="6.5" fill={`url(#${gPearl})`} />
            <path d="M16 14.5L22 18L16 21.5V14.5Z" fill={`url(#${gEm})`} />
          </g>
        )}

        {/* SECURITY SHIELD */}
        {name === 'shield' && (
          <g>
            <path d="M18 4L6 9V17.5C6 25.5 11.2 31 18 33C24.8 31 30 25.5 30 17.5V9L18 4Z" fill={`url(#${gEm})`} />
            <path d="M18 4L6 9V16L18 11V4Z" fill={`url(#${gSpec})`} opacity="0.55" />
            <path d="M13.5 18.2L16.5 21.2L22.5 15.2" stroke={`url(#${gPearl})`} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        )}

        {/* LOGOUT: Ruby Power Capsule */}
        {name === 'logout' && (
          <g>
            <rect x="5" y="5" width="26" height="26" rx="8" fill={`url(#${gRose})`} />
            <rect x="5" y="5" width="26" height="12" rx="8" fill={`url(#${gSpec})`} opacity="0.55" />
            <path
              d="M13 13.5C10.8 15.2 9.5 17.8 9.5 20.5C9.5 25 13.3 28.5 18 28.5C22.7 28.5 26.5 25 26.5 20.5C26.5 17.8 25.2 15.2 23 13.5"
              stroke="#FFFFFF"
              strokeWidth="2.8"
              strokeLinecap="round"
              transform="translate(0, -1.5)"
            />
            <line x1="18" y1="8.5" x2="18" y2="17" stroke="#FFFFFF" strokeWidth="2.8" strokeLinecap="round" />
          </g>
        )}
      </svg>
    </div>
  );
}

export function Iconly3DShield({
  size = 38,
  className = '',
}: {
  size?: number;
  className?: string;
}) {
  const [isSpinning, setIsSpinning] = useState(false);
  const [spinCount, setSpinCount] = useState(0);

  const handleClick = (e: React.MouseEvent | React.TouchEvent) => {
    e.stopPropagation();
    if (isSpinning) return;
    setIsSpinning(true);
    setSpinCount((p) => p + 1);
    setTimeout(() => setIsSpinning(false), 850);
  };

  return (
    <div
      className={`relative inline-flex items-center justify-center select-none shrink-0 cursor-pointer group active:scale-95 transition-transform duration-200 ${className}`}
      style={{ width: size, height: size, perspective: '800px' }}
      onClick={handleClick}
      role="button"
      tabIndex={0}
      aria-label="As-Sunnah 3D Security Shield"
    >
      <div
        className={`absolute inset-0 rounded-2xl bg-emerald-500/25 blur-md pointer-events-none transform transition-all duration-500 ${
          isSpinning ? 'scale-150 bg-emerald-400/45' : 'scale-110 group-hover:scale-135 group-hover:bg-emerald-500/35'
        }`}
      />
      <div
        className="relative z-10 w-full h-full drop-shadow-[0_8px_16px_rgba(11,77,44,0.25)] will-change-transform"
        style={{
          transform: isSpinning ? `rotateY(${spinCount * 360}deg)` : 'rotateY(0deg)',
          transition: isSpinning ? 'transform 0.85s cubic-bezier(0.25, 1, 0.35, 1)' : 'transform 0.3s ease-out',
        }}
      >
        <Iconly3DNavIcon name="shield" isActive size={size} />
      </div>
    </div>
  );
}
