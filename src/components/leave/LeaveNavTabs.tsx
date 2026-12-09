'use client';

import React from 'react';
import { Iconly3DBadge } from '@/components/icons/IconlyPro';
import { FileDownloadMenu } from '@/components/ui/FileDownloadMenu';
import { useLanguage } from '@/contexts/LanguageContext';

interface LeaveNavTabsProps {
  summary?: {
    totalApplications?: number;
    pendingLeaves?: number;
    approvedLeaves?: number;
    rejectedLeaves?: number;
    totalCatchUps?: number;
    pendingCatchUps?: number;
    completedCatchUps?: number;
  };
  onAddAdminLeave?: () => void;
}

export function LeaveNavTabs({ summary = {}, onAddAdminLeave }: LeaveNavTabsProps) {
  const { isBangla, d } = useLanguage();

  return (
    <div className="space-y-4">
      {/* Header Banner */}
      <div className="glass-3d-bento rounded-[26px] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 relative z-20">
        <div className="flex items-center gap-3.5">
          <Iconly3DBadge name="clock" tone="emerald" size="lg" floating />
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              {isBangla ? 'ছুটির আবেদন ও অনুমোদন' : 'Leave Applications & Approvals'}
            </h1>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {isBangla
                ? 'শিক্ষার্থীদের ছুটির আবেদন পর্যালোচনা, অনুমোদন/প্রত্যাখ্যান ও প্রত্যাবর্তন ব্যবস্থাপনা'
                : 'Review, approve/reject student leave requests and track returns'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {onAddAdminLeave && (
            <button
              type="button"
              onClick={onAddAdminLeave}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#0B4D2C] to-[#13884D] text-white text-xs font-bold cursor-pointer shadow-xs"
            >
              {isBangla ? '+ অ্যাডমিন ছুটি এন্ট্রি' : '+ Add Leave Entry'}
            </button>
          )}
          <FileDownloadMenu
            isBangla={isBangla}
            buildUrl={(fmt) => `/api/v1/leave?export=${fmt}&report=leave`}
            buildCsvUrl={() => `/api/v1/leave?export=csv&report=leave`}
          />
        </div>
      </div>

      {/* Live Leave KPI Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
        <div className="glass-emerald-card-subtle rounded-2xl p-3.5 border border-emerald-200/80">
          <span className="text-[11px] font-bold text-slate-500 block">
            {isBangla ? 'মোট আবেদন' : 'Total Requests'}
          </span>
          <strong className="text-xl font-black font-numeric text-slate-900 dark:text-white mt-0.5 block">
            {d(summary.totalApplications || 0)}
          </strong>
        </div>
        <div className="glass-emerald-card-subtle rounded-2xl p-3.5 border border-amber-200/80">
          <span className="text-[11px] font-bold text-slate-500 block">
            {isBangla ? 'অপেক্ষমাণ আবেদন' : 'Pending Requests'}
          </span>
          <strong className="text-xl font-black font-numeric text-amber-700 dark:text-amber-300 mt-0.5 block">
            {d(summary.pendingLeaves || 0)}
          </strong>
        </div>
        <div className="glass-emerald-card-subtle rounded-2xl p-3.5 border border-emerald-200/80">
          <span className="text-[11px] font-bold text-slate-500 block">
            {isBangla ? 'অনুমোদিত ছুটি' : 'Approved Leaves'}
          </span>
          <strong className="text-xl font-black font-numeric text-[#0B4D2C] dark:text-emerald-300 mt-0.5 block">
            {d(summary.approvedLeaves || 0)}
          </strong>
        </div>
        <div className="glass-emerald-card-subtle rounded-2xl p-3.5 border border-rose-200/80">
          <span className="text-[11px] font-bold text-slate-500 block">
            {isBangla ? 'বাতিলকৃত ছুটি' : 'Rejected Leaves'}
          </span>
          <strong className="text-xl font-black font-numeric text-rose-700 dark:text-rose-300 mt-0.5 block">
            {d(summary.rejectedLeaves || 0)}
          </strong>
        </div>
      </div>
    </div>
  );
}
