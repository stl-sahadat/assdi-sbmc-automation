'use client';

import React from 'react';

interface AsSunnahBrandBackgroundProps {
  className?: string;
  watermarkOpacity?: string;
  showWatermark?: boolean;
}

export function AsSunnahBrandBackground({
  className = '',
  watermarkOpacity = 'opacity-[0.18] sm:opacity-[0.20] md:opacity-[0.22] dark:opacity-[0.14]',
  showWatermark = true,
}: AsSunnahBrandBackgroundProps) {
  return (
    <div
      aria-hidden="true"
      style={{
        transform: 'translate3d(0, 0, 0)',
        backfaceVisibility: 'hidden',
        WebkitBackfaceVisibility: 'hidden',
        contain: 'strict',
      }}
      className={`fixed top-0 left-0 w-full h-[100lvh] pointer-events-none select-none overflow-hidden z-0 ${className}`}
    >
      {/* 0. Soft Full-Canvas Ambient Emerald Wash (Gentle Top-to-Bottom Blend) */}
      <div
        className="absolute inset-0 pointer-events-none select-none bg-[radial-gradient(ellipse_at_top,rgba(167,243,208,0.28)_0%,transparent_58%),radial-gradient(ellipse_at_bottom,rgba(110,231,183,0.26)_0%,transparent_60%),radial-gradient(ellipse_at_center,rgba(209,250,229,0.22)_0%,transparent_72%)] dark:bg-[radial-gradient(ellipse_at_top,rgba(6,78,59,0.28)_0%,transparent_58%),radial-gradient(ellipse_at_bottom,rgba(6,95,70,0.24)_0%,transparent_60%)]"
      />

      {/* 1. Soft Blurred Four-Corner Organic As-Sunnah Emerald Waves */}
      <div
        style={{ contain: 'strict' }}
        className="absolute inset-0 filter blur-[14px] pointer-events-none select-none"
      >
        {/* Top-Left Wave */}
        <svg
          className="absolute -top-8 -left-8 w-[380px] sm:w-[500px] md:w-[640px] h-[260px] sm:h-[350px] md:h-[430px] pointer-events-none select-none opacity-90 dark:opacity-35"
          viewBox="0 0 600 410"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <linearGradient id="tlWaveGrad1" x1="0" y1="0" x2="420" y2="380" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#0B4D2C" stopOpacity="0.72" />
              <stop offset="45%" stopColor="#059669" stopOpacity="0.52" />
              <stop offset="85%" stopColor="#10B981" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#10B981" stopOpacity="0.0" />
            </linearGradient>
            <linearGradient id="tlWaveGrad2" x1="20" y1="40" x2="480" y2="320" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#10B981" stopOpacity="0.60" />
              <stop offset="50%" stopColor="#34D399" stopOpacity="0.36" />
              <stop offset="85%" stopColor="#6EE7B7" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#A7F3D0" stopOpacity="0.0" />
            </linearGradient>
            <linearGradient id="tlWaveGrad3" x1="0" y1="0" x2="380" y2="300" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#A7F3D0" stopOpacity="0.80" />
              <stop offset="60%" stopColor="#CDEED8" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#F4FAF6" stopOpacity="0.0" />
            </linearGradient>
          </defs>
          <path d="M0 0C130 75 210 165 315 185C420 205 510 155 600 220V0H0Z" fill="url(#tlWaveGrad3)" />
          <path d="M0 0C150 55 245 135 370 195C470 250 540 210 580 285L0 260V0Z" fill="url(#tlWaveGrad2)" />
          <path d="M0 30C100 100 190 175 275 235C355 290 430 310 490 355H0V30Z" fill="url(#tlWaveGrad1)" />
        </svg>

        {/* Top-Right Wave */}
        <svg
          className="absolute -top-8 -right-8 w-[380px] sm:w-[520px] md:w-[660px] h-[260px] sm:h-[350px] md:h-[430px] pointer-events-none select-none opacity-85 dark:opacity-35"
          viewBox="0 0 640 410"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <linearGradient id="trWaveGrad1" x1="640" y1="0" x2="220" y2="390" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#0B4D2C" stopOpacity="0.65" />
              <stop offset="55%" stopColor="#059669" stopOpacity="0.42" />
              <stop offset="100%" stopColor="#10B981" stopOpacity="0.0" />
            </linearGradient>
            <linearGradient id="trWaveGrad2" x1="620" y1="40" x2="140" y2="350" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#10B981" stopOpacity="0.55" />
              <stop offset="50%" stopColor="#34D399" stopOpacity="0.32" />
              <stop offset="85%" stopColor="#6EE7B7" stopOpacity="0.14" />
              <stop offset="100%" stopColor="#A7F3D0" stopOpacity="0.0" />
            </linearGradient>
            <linearGradient id="trWaveGrad3" x1="550" y1="0" x2="260" y2="310" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#A7F3D0" stopOpacity="0.72" />
              <stop offset="60%" stopColor="#CDEED8" stopOpacity="0.42" />
              <stop offset="100%" stopColor="#F4FAF6" stopOpacity="0.0" />
            </linearGradient>
          </defs>
          <path d="M640 0C525 70 440 165 330 185C215 205 110 155 0 225V0H640Z" fill="url(#trWaveGrad3)" />
          <path d="M640 0C500 60 395 135 260 195C160 255 75 215 18 290L640 265V0Z" fill="url(#trWaveGrad2)" />
          <path d="M640 30C545 105 460 185 375 245C290 305 205 325 140 370H640V30Z" fill="url(#trWaveGrad1)" />
        </svg>

        {/* Bottom-Left Wave */}
        <svg
          className="absolute -bottom-8 -left-8 w-[400px] sm:w-[540px] md:w-[700px] h-[280px] sm:h-[380px] md:h-[480px] pointer-events-none select-none opacity-90 dark:opacity-35"
          viewBox="0 0 680 460"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <linearGradient id="blWaveGrad1" x1="0" y1="460" x2="400" y2="120" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#0B4D2C" stopOpacity="0.72" />
              <stop offset="35%" stopColor="#059669" stopOpacity="0.52" />
              <stop offset="75%" stopColor="#10B981" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#10B981" stopOpacity="0.0" />
            </linearGradient>
            <linearGradient id="blWaveGrad2" x1="30" y1="440" x2="480" y2="200" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#10B981" stopOpacity="0.60" />
              <stop offset="50%" stopColor="#34D399" stopOpacity="0.36" />
              <stop offset="85%" stopColor="#6EE7B7" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#A7F3D0" stopOpacity="0.0" />
            </linearGradient>
            <linearGradient id="blWaveGrad3" x1="0" y1="410" x2="550" y2="220" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#A7F3D0" stopOpacity="0.80" />
              <stop offset="55%" stopColor="#CDEED8" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#F4FAF6" stopOpacity="0.0" />
            </linearGradient>
          </defs>
          <path d="M0 460V90C110 145 200 180 320 170C430 160 540 230 680 310L680 460H0Z" fill="url(#blWaveGrad3)" />
          <path d="M0 460V180C120 215 230 280 340 270C450 260 540 340 620 395L570 460H0Z" fill="url(#blWaveGrad2)" />
          <path d="M0 460V270C90 295 180 360 270 370C360 380 430 415 490 460H0Z" fill="url(#blWaveGrad1)" />
        </svg>

        {/* Bottom-Right Wave */}
        <svg
          className="absolute -bottom-10 -right-10 w-[440px] sm:w-[600px] md:w-[800px] h-[320px] sm:h-[420px] md:h-[540px] pointer-events-none select-none opacity-85 dark:opacity-35"
          viewBox="0 0 780 520"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <linearGradient id="brWaveGrad1" x1="780" y1="520" x2="320" y2="130" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#0B4D2C" stopOpacity="0.74" />
              <stop offset="35%" stopColor="#059669" stopOpacity="0.54" />
              <stop offset="75%" stopColor="#10B981" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#10B981" stopOpacity="0.0" />
            </linearGradient>
            <linearGradient id="brWaveGrad2" x1="740" y1="490" x2="200" y2="220" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#10B981" stopOpacity="0.60" />
              <stop offset="50%" stopColor="#34D399" stopOpacity="0.36" />
              <stop offset="85%" stopColor="#6EE7B7" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#A7F3D0" stopOpacity="0.0" />
            </linearGradient>
            <linearGradient id="brWaveGrad3" x1="780" y1="460" x2="40" y2="260" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#A7F3D0" stopOpacity="0.80" />
              <stop offset="55%" stopColor="#CDEED8" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#F4FAF6" stopOpacity="0.0" />
            </linearGradient>
          </defs>
          <path d="M780 520V110C660 170 550 200 410 190C260 180 130 260 0 340L0 520H780Z" fill="url(#brWaveGrad3)" />
          <path d="M780 520V220C640 250 530 320 390 310C260 300 170 380 60 450L110 520H780Z" fill="url(#brWaveGrad2)" />
          <path d="M780 520V320C680 340 590 410 480 420C390 430 320 460 250 520H780Z" fill="url(#brWaveGrad1)" />
        </svg>
      </div>

      {/* 2. Exact Stationary Center HD As-Sunnah Foundation Watermark */}
      {showWatermark && (
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none select-none">
          <div
            className="w-[300px] sm:w-[420px] h-[300px] sm:h-[420px] rounded-full absolute -z-10"
            style={{
              background: 'radial-gradient(circle, rgba(16,185,129,0.12) 0%, rgba(16,185,129,0) 70%)',
            }}
          />
          <img
            src="/images/as-sunnah-hd-logo.png"
            alt="As-Sunnah Foundation Watermark"
            className={`w-[260px] sm:w-[350px] md:w-[420px] max-w-[70vw] max-h-[70vh] object-contain ${watermarkOpacity} md:drop-shadow-[0_10px_25px_rgba(11,77,44,0.16)] select-none pointer-events-none`}
          />
        </div>
      )}
    </div>
  );
}
