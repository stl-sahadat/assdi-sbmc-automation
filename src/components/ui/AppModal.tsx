'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';

interface AppModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidthClass?: string;
  children: React.ReactNode;
}

/**
 * Portal-rendered centered modal overlay so popups always sit cleanly centered
 * within the full viewport (`document.body`), never trapped behind sidebar or header.
 */
export function AppModal({
  open,
  onClose,
  title,
  subtitle,
  maxWidthClass = 'max-w-xl',
  children,
}: AppModalProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    const count = Number(document.body.dataset.modalLockCount || '0') + 1;
    document.body.dataset.modalLockCount = String(count);
    if (count === 1) {
      document.body.dataset.prevOverflow = document.body.style.overflow || '';
      document.body.style.overflow = 'hidden';
    }
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('keydown', handleKey);
      const next = Math.max(0, Number(document.body.dataset.modalLockCount || '1') - 1);
      document.body.dataset.modalLockCount = String(next);
      if (next === 0) {
        document.body.style.overflow = document.body.dataset.prevOverflow || '';
        delete document.body.dataset.prevOverflow;
        delete document.body.dataset.modalLockCount;
      }
    };
  }, [open, onClose]);

  if (!mounted) return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-[250] bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6 overflow-y-auto overscroll-contain modal-scroll-clean"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ type: 'spring', stiffness: 320, damping: 26 }}
            onMouseDown={(e) => e.stopPropagation()}
            className={`glass-modal-card rounded-[26px] sm:rounded-[30px] ${maxWidthClass} w-full max-h-[calc(100dvh-2.5rem)] overflow-hidden flex flex-col my-auto relative shadow-[0_28px_70px_rgba(6,56,31,0.36)]`}
          >
            {/* Unified As-Sunnah Deep Emerald Modal Header */}
            <div className="px-5 py-4 bg-gradient-to-r from-[#06381F] via-[#0B4D2C] to-[#12633D] text-white flex items-center justify-between gap-3 border-b border-white/15 shrink-0">
              <div className="min-w-0">
                <h2 className="font-black text-base sm:text-lg text-white leading-tight truncate">
                  {title}
                </h2>
                {subtitle && (
                  <p className="text-[11px] sm:text-xs text-emerald-100/90 mt-0.5 truncate">
                    {subtitle}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center text-xs font-bold border border-white/25 cursor-pointer shrink-0 transition active:scale-90"
              >
                <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" className="w-4 h-4">
                  <path d="M5 5L15 15M15 5L5 15" />
                </svg>
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="p-4 sm:p-5 overflow-y-auto overscroll-contain flex-1 text-xs modal-scroll-clean">
              {children}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
