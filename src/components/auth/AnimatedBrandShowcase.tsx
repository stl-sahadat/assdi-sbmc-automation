'use client';

import React from 'react';
import { motion } from 'framer-motion';
import { IconlyVector } from '@/components/icons/IconlyPro';
import { AnimatedEmeraldGlassCard } from './AnimatedEmeraldGlassCard';

interface AnimatedBrandShowcaseProps {
  isBangla: boolean;
}

/**
 * Clean minimal institutional showcase on Desktop /login:
 * Animated green glass backdrop + floating As-Sunnah PNG emblem + Institution name + Campus address.
 */
export function AnimatedBrandShowcase({ isBangla }: AnimatedBrandShowcaseProps) {
  return (
    <motion.section
      initial={{ opacity: 0, x: -18 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ type: 'spring', stiffness: 250, damping: 24 }}
      className="hidden lg:flex lg:col-span-6 justify-end"
    >
      <AnimatedEmeraldGlassCard
        className="w-full max-w-[440px]"
        innerClassName="px-9 py-12 flex flex-col items-center text-center"
        beamDurationSeconds={9}
      >
        {/* Soft glowing backdrop behind pure PNG logo */}
        <div className="relative flex items-center justify-center mb-6">
          <motion.div
            aria-hidden="true"
            animate={{ scale: [0.95, 1.08, 0.95], opacity: [0.65, 0.95, 0.65] }}
            transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut' }}
            className="absolute w-44 h-44 rounded-full pointer-events-none"
            style={{
              background:
                'radial-gradient(circle, rgba(255,255,255,0.88) 0%, rgba(16,185,129,0.22) 52%, transparent 74%)',
            }}
          />
          <motion.img
            src="/images/as-sunnah-hd-logo.png"
            alt="আস-সুন্নাহ"
            animate={{ y: [-7, 7, -7], rotate: [-1.4, 1.4, -1.4] }}
            transition={{ duration: 4.8, repeat: Infinity, ease: 'easeInOut' }}
            className="relative z-10 w-36 h-36 object-contain drop-shadow-[0_16px_28px_rgba(11,77,44,0.22)]"
          />
        </div>

        {/* Institution Name Only */}
        <h1 className="text-[22px] leading-snug font-black tracking-tight text-[#0B4D2C]">
          {isBangla ? 'আস-সুন্নাহ স্কিল ডেভেলপমেন্ট ইনস্টিটিউট' : 'As-Sunnah Skill Development Institute'}
        </h1>

        {/* Integrated Campus Address */}
        <div className="w-full mt-7 pt-5 border-t border-emerald-200/70 flex items-center justify-center gap-2 text-xs font-bold text-[#0B4D2C]/90">
          <IconlyVector name="shield" size={15} className="text-[#13884D] shrink-0" />
          <span>
            {isBangla
              ? 'কাজীবাড়ি ক্যাম্পাস, উত্তর বাড্ডা, ঢাকা'
              : 'Kazi Bari Campus, North Badda, Dhaka'}
          </span>
        </div>
      </AnimatedEmeraldGlassCard>
    </motion.section>
  );
}
