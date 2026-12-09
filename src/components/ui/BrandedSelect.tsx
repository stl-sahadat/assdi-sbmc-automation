'use client';

import React, { useMemo, useRef, useState } from 'react';
import { SmartAnchoredPopover } from './SmartAnchoredPopover';

export interface BrandedSelectOption {
  value: string;
  label: string;
  children?: BrandedSelectOption[];
}

interface BrandedSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: BrandedSelectOption[];
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
  disabled?: boolean;
  align?: 'left' | 'right';
}

/**
 * Cross-platform branded dropdown popup (renders identically on macOS, iOS, Android, Windows)
 * using our unified glass-modal-card emerald surface instead of OS-native <select> wheels/menus.
 * Supports optional nested `children` (hover on desktop, arrow toggle on mobile).
 */
export function BrandedSelect({
  value,
  onChange,
  options,
  placeholder = 'Select...',
  ariaLabel,
  className = '',
  disabled = false,
  align = 'left',
}: BrandedSelectProps) {
  const [open, setOpen] = useState(false);
  const [expandedParent, setExpandedParent] = useState<string | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const selectedOption = useMemo(() => {
    for (const opt of options) {
      if (opt.value === value) return opt;
      if (opt.children) {
        const child = opt.children.find((c) => c.value === value);
        if (child) return child;
      }
    }
    return null;
  }, [options, value]);

  const triggerWidth = triggerRef.current?.getBoundingClientRect().width || 240;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel || placeholder}
        aria-expanded={open}
        aria-haspopup="listbox"
        onClick={() => !disabled && setOpen((prev) => !prev)}
        className={`w-full px-3.5 py-2 rounded-xl border border-emerald-200/80 dark:border-slate-700 bg-white/90 dark:bg-slate-900/80 text-slate-900 dark:text-slate-100 font-semibold text-xs flex items-center justify-between gap-2 text-left transition hover:border-[#0B4D2C] focus:outline-none focus:border-[#0B4D2C] cursor-pointer disabled:opacity-50 ${className}`}
      >
        <span className="truncate">{selectedOption ? selectedOption.label : placeholder}</span>
        <svg
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={`w-3.5 h-3.5 text-slate-500 shrink-0 transition-transform duration-150 ${open ? 'rotate-180 text-[#0B4D2C]' : ''}`}
          aria-hidden="true"
        >
          <path d="M5 7.5L10 12.5L15 7.5" />
        </svg>
      </button>

      <SmartAnchoredPopover
        isOpen={open}
        anchorEl={triggerRef.current}
        onClose={() => setOpen(false)}
        preferredWidth={Math.max(220, triggerWidth)}
        minWidth={Math.min(Math.max(180, triggerWidth), 260)}
        maxHeight={340}
        align={align}
        className="glass-modal-card rounded-2xl p-1.5 shadow-2xl"
      >
        <div role="listbox" aria-label={ariaLabel || placeholder} className="space-y-0.5">
          {options.map((opt) => {
            const hasChildren = Boolean(opt.children && opt.children.length > 0);
            const isChildSelected = Boolean(opt.children?.some((c) => c.value === value));
            const isSelected = opt.value === value || isChildSelected;
            const isExpanded = expandedParent === opt.value || (isChildSelected && expandedParent === null);

            if (hasChildren && opt.children) {
              return (
                <div
                  key={opt.value || '__empty__'}
                  onMouseEnter={() => setExpandedParent(opt.value)}
                  className="rounded-xl"
                >
                  <button
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    aria-expanded={isExpanded}
                    onClick={() => setExpandedParent((prev) => (prev === opt.value ? null : opt.value))}
                    className={`w-full px-3 py-2 rounded-xl text-xs font-bold flex items-center justify-between gap-2 text-left transition cursor-pointer ${
                      isSelected
                        ? 'bg-emerald-100/90 dark:bg-emerald-950/70 text-[#0B4D2C] dark:text-emerald-200'
                        : 'text-slate-800 dark:text-slate-100 hover:bg-emerald-50 dark:hover:bg-emerald-950/60'
                    }`}
                  >
                    <span className="truncate">{opt.label}</span>
                    <svg
                      viewBox="0 0 20 20"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className={`w-3.5 h-3.5 shrink-0 transition-transform duration-150 ${isExpanded ? 'rotate-90 text-[#0B4D2C]' : 'text-slate-400'}`}
                      aria-hidden="true"
                    >
                      <path d="M7.5 5L12.5 10L7.5 15" />
                    </svg>
                  </button>
                  {isExpanded && (
                    <div className="pl-3 ml-2.5 mt-0.5 mb-1 border-l-2 border-emerald-200 dark:border-emerald-700/60 space-y-0.5">
                      {opt.children.map((child) => {
                        const childActive = child.value === value;
                        return (
                          <button
                            key={child.value}
                            type="button"
                            role="option"
                            aria-selected={childActive}
                            onClick={() => {
                              onChange(child.value);
                              setOpen(false);
                            }}
                            className={`w-full px-2.5 py-1.5 rounded-lg text-[11.5px] font-bold flex items-center justify-between gap-2 text-left transition cursor-pointer ${
                              childActive
                                ? 'bg-[#0B4D2C] text-white shadow-xs'
                                : 'text-slate-700 dark:text-slate-200 hover:bg-emerald-50 dark:hover:bg-emerald-950/60'
                            }`}
                          >
                            <span className="truncate">{child.label}</span>
                            {childActive && (
                              <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5 shrink-0" aria-hidden="true">
                                <path d="M4.5 10.5L8 14L15.5 6.5" />
                              </svg>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            }

            return (
              <button
                key={opt.value || '__empty__'}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`w-full px-3 py-2 rounded-xl text-xs font-bold flex items-center justify-between gap-2 text-left transition cursor-pointer ${
                  isSelected
                    ? 'bg-[#0B4D2C] text-white shadow-xs'
                    : 'text-slate-800 dark:text-slate-100 hover:bg-emerald-50 dark:hover:bg-emerald-950/60'
                }`}
              >
                <span className="truncate">{opt.label}</span>
                {isSelected && (
                  <svg
                    viewBox="0 0 20 20"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="w-3.5 h-3.5 shrink-0"
                    aria-hidden="true"
                  >
                    <path d="M4.5 10.5L8 14L15.5 6.5" />
                  </svg>
                )}
              </button>
            );
          })}
        </div>
      </SmartAnchoredPopover>
    </>
  );
}
