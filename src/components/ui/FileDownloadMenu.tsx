'use client';

import React, { useEffect, useRef, useState } from 'react';
import { IconlyVector } from '@/components/icons/IconlyPro';

interface FileDownloadMenuProps {
  isBangla: boolean;
  buildUrl: (format: 'pdf' | 'docx' | 'xlsx') => string;
  buildCsvUrl?: () => string;
  bulkZipUrl?: string;
}

export function FileFormatBadgeIcon({ format }: { format: 'pdf' | 'docx' | 'xlsx' | 'csv' | 'zip' | 'png' }) {
  if (format === 'pdf') {
    return (
      <span className="w-7 h-7 rounded-lg bg-rose-50 border border-rose-200/80 text-rose-600 flex items-center justify-center shrink-0">
        <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4" aria-hidden="true">
          <path d="M14 2.5H7.5A2.5 2.5 0 0 0 5 5v14a2.5 2.5 0 0 0 2.5 2.5h9A2.5 2.5 0 0 0 19 19V7.5L14 2.5Z" fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" />
          <path d="M14 2.5V7.5H19" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" />
          <path d="M8.5 14.5H15.5M8.5 17.5H13" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
        </svg>
      </span>
    );
  }
  if (format === 'docx') {
    return (
      <span className="w-7 h-7 rounded-lg bg-sky-50 border border-sky-200/80 text-sky-600 flex items-center justify-center shrink-0">
        <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4" aria-hidden="true">
          <path d="M14 2.5H7.5A2.5 2.5 0 0 0 5 5v14a2.5 2.5 0 0 0 2.5 2.5h9A2.5 2.5 0 0 0 19 19V7.5L14 2.5Z" fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" />
          <path d="M14 2.5V7.5H19" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" />
          <path d="M8.5 12H15.5M8.5 15H15.5M8.5 18H12.5" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
        </svg>
      </span>
    );
  }
  if (format === 'csv') {
    return (
      <span className="w-7 h-7 rounded-lg bg-teal-50 border border-teal-200/80 text-teal-700 flex items-center justify-center shrink-0">
        <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4" aria-hidden="true">
          <rect x="4" y="3.5" width="16" height="17" rx="2.5" fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeWidth="1.75" />
          <path d="M8 9.5h8M8 13.5h8M8 17.5h5" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" />
        </svg>
      </span>
    );
  }
  if (format === 'zip') {
    return (
      <span className="w-7 h-7 rounded-lg bg-amber-50 border border-amber-200/80 text-amber-700 flex items-center justify-center shrink-0">
        <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4" aria-hidden="true">
          <path d="M4 6.5A2.5 2.5 0 0 1 6.5 4H10l2 2h5.5A2.5 2.5 0 0 1 20 8.5v9A2.5 2.5 0 0 1 17.5 20h-11A2.5 2.5 0 0 1 4 17.5v-11Z" fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" />
          <path d="M12 10v6M9.5 13.5 12 16l2.5-2.5" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
    );
  }
  if (format === 'png') {
    return (
      <span className="w-7 h-7 rounded-lg bg-violet-50 border border-violet-200/80 text-violet-700 flex items-center justify-center shrink-0">
        <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4" aria-hidden="true">
          <rect x="3.5" y="4.5" width="17" height="15" rx="2.5" fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeWidth="1.75" />
          <circle cx="9" cy="10" r="1.5" fill="currentColor" />
          <path d="M4.5 17l4.5-4.5 3.5 3.5 2.5-2.5 4.5 3.5" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
    );
  }
  return (
    <span className="w-7 h-7 rounded-lg bg-emerald-50 border border-emerald-200/80 text-[#0F7642] flex items-center justify-center shrink-0">
      <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4" aria-hidden="true">
        <rect x="4" y="3.5" width="16" height="17" rx="2.5" fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeWidth="1.75" />
        <path d="M4 9H20M4 14.5H20M10.5 9V20.5" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" />
      </svg>
    </span>
  );
}

/**
 * Unified "ফাইল ডাউনলোড" dropdown offering PDF, DOCX, XLSX, optional CSV, and Batch Media ZIP.
 */
export function FileDownloadMenu({ isBangla, buildUrl, buildCsvUrl, bulkZipUrl }: FileDownloadMenuProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const options: Array<{ fmt: 'pdf' | 'docx' | 'xlsx' | 'csv' | 'zip'; label: string; href: string }> = [
    { fmt: 'pdf', label: 'PDF', href: buildUrl('pdf') },
    { fmt: 'docx', label: 'DOCX', href: buildUrl('docx') },
    { fmt: 'xlsx', label: 'XLSX', href: buildUrl('xlsx') },
  ];

  if (buildCsvUrl) {
    options.push({ fmt: 'csv', label: 'CSV', href: buildCsvUrl() });
  }
  if (bulkZipUrl) {
    options.push({
      fmt: 'zip',
      label: isBangla ? 'বাল্ক (ছবি ও ভিডিও ZIP)' : 'Bulk Media (ZIP)',
      href: bulkZipUrl,
    });
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-[#EDF7F2] dark:bg-emerald-950/60 text-[#0B4D2C] dark:text-emerald-300 text-xs font-bold hover:bg-emerald-100 transition cursor-pointer"
      >
        <IconlyVector name="download" size={15} />
        <span>{isBangla ? 'ফাইল ডাউনলোড' : 'File Download'}</span>
        <svg
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={`w-3.5 h-3.5 transition-transform ${open ? 'rotate-180' : ''}`}
        >
          <path d="M5 7.5L10 12.5L15 7.5" />
        </svg>
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-56 rounded-2xl bg-white dark:bg-slate-900 border border-emerald-200/80 dark:border-emerald-500/30 shadow-xl py-1.5 z-40">
          {options.map((opt) => (
            <a
              key={opt.fmt}
              href={opt.href}
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 px-3 py-2 text-xs font-bold text-slate-800 dark:text-slate-200 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 hover:text-[#0B4D2C] transition"
            >
              <FileFormatBadgeIcon format={opt.fmt} />
              <span>{opt.label}</span>
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
