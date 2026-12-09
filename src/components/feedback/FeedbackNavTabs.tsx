'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Iconly3DBadge } from '@/components/icons/IconlyPro';
import { FileDownloadMenu } from '@/components/ui/FileDownloadMenu';
import { useLanguage } from '@/contexts/LanguageContext';

interface FeedbackNavTabsProps {
  totalResponses?: number;
  belowThresholdCount?: number;
  pendingQuestionsCount?: number;
  overdueQuestionsCount?: number;
  lowThreshold?: number;
  overdueHours?: number;
  onOpenThresholdSettings?: () => void;
}

export function FeedbackNavTabs({
  totalResponses = 0,
  belowThresholdCount = 0,
  pendingQuestionsCount = 0,
  overdueQuestionsCount = 0,
  lowThreshold = 50,
  overdueHours = 24,
  onOpenThresholdSettings,
}: FeedbackNavTabsProps) {
  const { isBangla, d } = useLanguage();
  const pathname = usePathname();
  const isQuestionsTab = pathname === '/admin/feedback/questions';

  const reportType = isQuestionsTab ? 'questions' : 'student_understanding';

  return (
    <div className="space-y-4">
      {/* Header Banner */}
      <div className="glass-3d-bento rounded-[26px] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 relative z-20">
        <div className="flex items-center gap-3.5">
          <Iconly3DBadge name="chat" tone="emerald" size="lg" floating />
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              {isBangla
                ? isQuestionsTab
                  ? 'শিক্ষার্থী প্রশ্ন, ওভারডিউ ও শিক্ষক সমন্বয়'
                  : 'পাঠ বোঝার হার ও সতর্কতা মনিটরিং'
                : isQuestionsTab
                ? 'Student Questions & Teacher Intervention'
                : 'Understanding & Low-Score Alert Monitor'}
            </h1>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {isBangla
                ? `সতর্কতা সীমা: <${d(lowThreshold)}% বোঝার হার | ওভারডিউ সময়সীমা: ${d(overdueHours)} ঘণ্টা (অডিট লগসহ)`
                : `Alert Threshold: <${lowThreshold}% Understanding | Overdue Window: ${overdueHours}h`}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {onOpenThresholdSettings && (
            <button
              type="button"
              onClick={onOpenThresholdSettings}
              className="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-emerald-300 text-[#0B4D2C] dark:text-emerald-300 text-xs font-bold cursor-pointer hover:bg-emerald-50"
            >
              {isBangla ? 'থ্রেশহোল্ড সেটিংস' : 'Threshold Settings'}
            </button>
          )}
          <FileDownloadMenu
            isBangla={isBangla}
            buildUrl={(fmt) => `/api/v1/reports?type=${reportType}&export=${fmt}`}
            buildCsvUrl={() => `/api/v1/reports?type=${reportType}&export=csv`}
          />
        </div>
      </div>

      {/* Live KPI Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
        <div className="glass-emerald-card-subtle rounded-2xl p-3.5 border border-emerald-200/80">
          <span className="text-[11px] font-bold text-slate-500 block">
            {isBangla ? 'মোট পাঠ বোঝার রেকর্ড' : 'Understanding Records'}
          </span>
          <strong className="text-xl font-black font-numeric text-slate-900 dark:text-white mt-0.5 block">
            {d(totalResponses)}
          </strong>
        </div>
        <div className="glass-emerald-card-subtle rounded-2xl p-3.5 border border-rose-200/80">
          <span className="text-[11px] font-bold text-slate-500 block">
            {isBangla ? `<${d(lowThreshold)}% সতর্কতা শিক্ষার্থী` : `<${lowThreshold}% Alert Students`}
          </span>
          <strong className="text-xl font-black font-numeric text-rose-600 dark:text-rose-300 mt-0.5 block">
            {d(belowThresholdCount)} {isBangla ? 'জন' : ''}
          </strong>
        </div>
        <div className="glass-emerald-card-subtle rounded-2xl p-3.5 border border-sky-200/80">
          <span className="text-[11px] font-bold text-slate-500 block">
            {isBangla ? 'উত্তর অপেক্ষমাণ প্রশ্ন' : 'Awaiting Response'}
          </span>
          <strong className="text-xl font-black font-numeric text-sky-700 dark:text-sky-300 mt-0.5 block">
            {d(pendingQuestionsCount)}
          </strong>
        </div>
        <div className="glass-emerald-card-subtle rounded-2xl p-3.5 border border-amber-200/80">
          <span className="text-[11px] font-bold text-slate-500 block">
            {isBangla ? `ওভারডিউ (>${d(overdueHours)} ঘণ্টা)` : `Overdue (>${overdueHours}h)`}
          </span>
          <strong className="text-xl font-black font-numeric text-amber-700 dark:text-amber-300 mt-0.5 block">
            {d(overdueQuestionsCount)}
          </strong>
        </div>
      </div>

      {/* Clean Slash Navigation Sub-Tabs */}
      <div className="inline-flex flex-wrap gap-2 p-1.5 rounded-2xl bg-white/80 dark:bg-slate-900/70 border border-emerald-200/80 shadow-xs text-xs font-bold">
        <Link
          href="/admin/feedback"
          className={`px-4 py-2 rounded-xl transition ${
            !isQuestionsTab
              ? 'bg-[#0B4D2C] text-white shadow-xs'
              : 'text-slate-700 dark:text-slate-300 hover:bg-emerald-50 dark:hover:bg-slate-800'
          }`}
        >
          {isBangla
            ? `পাঠ বোঝার হার ও <${d(lowThreshold)}% সতর্কতা`
            : `Understanding & Alerts (${belowThresholdCount})`}
        </Link>
        <Link
          href="/admin/feedback/questions"
          className={`px-4 py-2 rounded-xl transition ${
            isQuestionsTab
              ? 'bg-[#0B4D2C] text-white shadow-xs'
              : 'text-slate-700 dark:text-slate-300 hover:bg-emerald-50 dark:hover:bg-slate-800'
          }`}
        >
          {isBangla
            ? `প্রশ্ন, ওভারডিউ ও রিমাইন্ডার (${d(overdueQuestionsCount)} ওভারডিউ)`
            : `Questions & Overdue (${overdueQuestionsCount})`}
        </Link>
      </div>
    </div>
  );
}
