'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Iconly3DBadge } from '@/components/icons/IconlyPro';
import { BrandedSelect } from '@/components/ui/BrandedSelect';
import { FileDownloadMenu } from '@/components/ui/FileDownloadMenu';
import { useLanguage } from '@/contexts/LanguageContext';

interface RoutineNavTabsProps {
  batches: any[];
  selectedBatchId: string;
  onBatchChange: (id: string) => void;
  sessionsCount?: number;
  draftCount?: number;
  step1Count?: number;
  publishedCount?: number;
  conflictsCount?: number;
  versionsCount?: number;
  onAddSession?: () => void;
  onStep1Review?: () => void;
}

export function RoutineNavTabs({
  batches,
  selectedBatchId,
  onBatchChange,
  sessionsCount = 0,
  draftCount = 0,
  step1Count = 0,
  publishedCount = 0,
  conflictsCount = 0,
  versionsCount = 0,
  onAddSession,
  onStep1Review,
}: RoutineNavTabsProps) {
  const { isBangla, d } = useLanguage();
  const pathname = usePathname();
  const isVersionsTab = pathname === '/admin/routines/versions';

  const batchOptions = batches.map((b: any) => ({ value: b.id, label: b.name }));

  return (
    <div className="space-y-4">
      {/* Header Banner */}
      <div className="glass-3d-bento rounded-[26px] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 relative z-20">
        <div className="flex items-center gap-3.5">
          <Iconly3DBadge name="calendar" tone="emerald" size="lg" floating />
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              {isBangla
                ? isVersionsTab
                  ? 'রুটিন ভার্সন হিস্ট্রি ও কনফ্লিক্ট যাচাই'
                  : 'ক্লাস রুটিন (বাধ্যতামূলক ২-ধাপ অনুমোদন)'
                : isVersionsTab
                ? 'Routine Versions & Conflict Audit'
                : 'Class Routines & Double Approval'}
            </h1>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {isBangla
                ? isVersionsTab
                  ? 'পূর্বে প্রকাশিত প্রতিটি রুটিন ভার্সনের স্ন্যাপশট প্রিভিউ, রিস্টোর ও শিক্ষক/রুম/ব্যাচ কনফ্লিক্ট সমাধান'
                  : 'ধাপ ১ (রিভিউ ও কনফ্লিক্ট চেক) এবং ধাপ ২ (আগে-পরে তুলনাসহ চূড়ান্ত প্রকাশ) ছাড়া শিক্ষার্থীরা রুটিন দেখবে না'
                : isVersionsTab
                ? 'Preview/restore previous snapshots and inspect schedule conflicts'
                : 'Step 1 Audit + Step 2 Version Diff & Final Confirmation before students see schedules'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {batchOptions.length > 0 && (
            <div className="w-44">
              <BrandedSelect
                ariaLabel="Select Batch"
                value={selectedBatchId}
                onChange={onBatchChange}
                options={batchOptions}
              />
            </div>
          )}

          {onAddSession && (
            <button
              type="button"
              onClick={onAddSession}
              disabled={!selectedBatchId}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#0B4D2C] to-[#13884D] text-white text-xs font-bold cursor-pointer shadow-xs disabled:opacity-45"
            >
              {isBangla ? '+ নতুন ক্লাস যোগ করুন' : '+ Add Class'}
            </button>
          )}

          {onStep1Review && (
            <button
              type="button"
              onClick={onStep1Review}
              disabled={!selectedBatchId || sessionsCount === 0}
              className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold cursor-pointer disabled:opacity-45"
            >
              {isBangla ? 'ধাপ ১: রিভিউ ও যাচাই' : 'Step 1: Review & Audit'}
            </button>
          )}

          <FileDownloadMenu
            isBangla={isBangla}
            buildUrl={(fmt) =>
              `/api/v1/routines?export=${fmt}${selectedBatchId ? `&batchId=${selectedBatchId}` : ''}`
            }
            buildCsvUrl={() =>
              `/api/v1/routines?export=csv${selectedBatchId ? `&batchId=${selectedBatchId}` : ''}`
            }
          />
        </div>
      </div>

      {/* 4 Clean KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
        <div className="glass-emerald-card-subtle rounded-2xl p-3.5 border border-emerald-200/80">
          <span className="text-[11px] font-bold text-slate-500 block">
            {isBangla ? 'মোট ক্লাস সেশন' : 'Total Sessions'}
          </span>
          <strong className="text-xl font-black font-numeric text-slate-900 dark:text-white mt-0.5 block">
            {d(sessionsCount)}
          </strong>
        </div>
        <div className="glass-emerald-card-subtle rounded-2xl p-3.5 border border-amber-200/80">
          <span className="text-[11px] font-bold text-slate-500 block">
            {isBangla ? 'খসড়া / ধাপ ১ সম্পন্ন' : 'Draft / Step 1'}
          </span>
          <strong className="text-xl font-black font-numeric text-amber-700 mt-0.5 block">
            {d(draftCount)} / {d(step1Count)}
          </strong>
        </div>
        <div className="glass-emerald-card-subtle rounded-2xl p-3.5 border border-emerald-300">
          <span className="text-[11px] font-bold text-slate-500 block">
            {isBangla ? 'প্রকাশিত (PUBLISHED)' : 'Published'}
          </span>
          <strong className="text-xl font-black font-numeric text-[#0B4D2C] mt-0.5 block">
            {d(publishedCount)}
          </strong>
        </div>
        <div
          className={`glass-emerald-card-subtle rounded-2xl p-3.5 border ${
            conflictsCount > 0 ? 'border-rose-300' : 'border-emerald-200/80'
          }`}
        >
          <span className="text-[11px] font-bold text-slate-500 block">
            {isBangla ? 'শনাক্ত কনফ্লিক্ট' : 'Conflicts'}
          </span>
          <strong
            className={`text-xl font-black font-numeric mt-0.5 block ${
              conflictsCount > 0 ? 'text-rose-600' : 'text-[#0B4D2C]'
            }`}
          >
            {d(conflictsCount)} {isBangla ? 'টি' : ''}
          </strong>
        </div>
      </div>

      {/* Clean Slash Navigation Sub-Tabs */}
      <div className="inline-flex flex-wrap gap-2 p-1.5 rounded-2xl bg-white/80 dark:bg-slate-900/70 border border-emerald-200/80 shadow-xs text-xs font-bold">
        <Link
          href="/admin/routines"
          className={`px-4 py-2 rounded-xl transition ${
            !isVersionsTab
              ? 'bg-[#0B4D2C] text-white shadow-xs'
              : 'text-slate-700 dark:text-slate-300 hover:bg-emerald-50'
          }`}
        >
          {isBangla
            ? `রুটিন বোর্ড ও অনুমোদন (${d(sessionsCount)})`
            : `Routine Board & Approval (${sessionsCount})`}
        </Link>
        <Link
          href="/admin/routines/versions"
          className={`px-4 py-2 rounded-xl transition ${
            isVersionsTab
              ? 'bg-[#0B4D2C] text-white shadow-xs'
              : 'text-slate-700 dark:text-slate-300 hover:bg-emerald-50'
          }`}
        >
          {isBangla
            ? `ভার্সন হিস্ট্রি ও কনফ্লিক্ট (${d(versionsCount)})`
            : `Versions & Conflicts (${versionsCount})`}
        </Link>
      </div>
    </div>
  );
}
