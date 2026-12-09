'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import { Iconly3DBadge } from '@/components/icons/IconlyPro';
import { FileDownloadMenu } from '@/components/ui/FileDownloadMenu';
import { useLanguage } from '@/contexts/LanguageContext';

interface ResidentialNavTabsProps {
  summary?: {
    totalBuildings?: number;
    totalSeats?: number;
    occupiedSeats?: number;
    availableSeats?: number;
    totalStudents?: number;
    assignedStudentsCount?: number;
    unassignedStudentsCount?: number;
    pendingMaintenanceCount?: number;
    currentlyOutOnLeaveCount?: number;
    openIncidentsCount?: number;
    confirmedClearancesCount?: number;
  };
  clearanceEnabled?: boolean;
  reportType?: 'seats' | 'attendance' | 'clearance';
  dateParam?: string;
  onOpenSeatHistory?: () => void;
  seatHistoryActive?: boolean;
  savedPlansCount?: number;
  onOpenUnassigned?: () => void;
}

export function ResidentialNavTabs({
  summary = {},
  clearanceEnabled = true,
  reportType = 'seats',
  dateParam,
  onOpenSeatHistory,
  seatHistoryActive = false,
  savedPlansCount = 0,
  onOpenUnassigned,
}: ResidentialNavTabsProps) {
  const { isBangla, d } = useLanguage();
  const pathname = usePathname();

  const headerMeta =
    pathname === '/admin/residential/attendance'
      ? {
          titleBn: 'দৈনিক রুম-সিট হাজিরা ও ছুটি-ফেরত',
          titleEn: 'Room-Seat Roll Call & Leave Return',
          subBn: 'রুম-সিট ভিত্তিক দৈনিক উপস্থিতি এবং ছুটিতে যাওয়া ও ক্যাম্পাসে ফেরার লাইভ ট্র্যাকিং',
          subEn: 'Daily room-seat roll-call attendance and campus leave exit & overdue return tracking',
        }
      : pathname === '/admin/residential/maintenance'
      ? {
          titleBn: 'অভিযোগ ও মেইনটেন্যান্স',
          titleEn: 'Incidents & Maintenance Tickets',
          subBn: 'ক্লাসরুম ও সিটের মেরামত টিকেট, অগ্রগতি পরিচালনা এবং অযাচাইকৃত অভিযোগ যাচাই ও সমাধান',
          subEn: 'Manage room & seat repair tickets and verify/resolve unverified student complaints',
        }
      : pathname === '/admin/residential/clearance'
      ? {
          titleBn: 'কোর্স-শেষ ক্লিয়ারেন্স',
          titleEn: 'Course-End Residential Clearance',
          subBn: 'আগের ডেটা না মুছে ক্লিয়ারেন্স চালু/বন্ধ এবং রুম খালি ও মালামাল ফেরত চেকলিস্ট',
          subEn: 'Toggle clearance non-destructively and verify room/item handoff checklists',
        }
      : {
          titleBn: 'রুম, সিট ও ট্রান্সফার',
          titleEn: 'Rooms, Seats & Transfer',
          subBn: 'ভবন, ফ্লোর, রুম ও সিট, ধারণক্ষমতা ও ডাবল-সিট সতর্কতা এবং ট্রান্সফার হিস্ট্রি',
          subEn: 'Buildings, floors, rooms & seats, capacity & double-seat guards, and transfer history',
        };

  const buildReportUrl = (fmt: 'pdf' | 'docx' | 'xlsx' | 'csv') => {
    const qs = new URLSearchParams({ export: fmt, report: reportType });
    if (dateParam) qs.set('date', dateParam);
    return `/api/v1/residential?${qs.toString()}`;
  };

  return (
    <div className="space-y-4">
      {/* Header Banner */}
      <div className="glass-3d-bento rounded-[26px] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 relative z-20">
        <div className="flex items-center gap-3.5">
          <Iconly3DBadge name="building" tone="emerald" size="lg" floating />
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              {isBangla ? headerMeta.titleBn : headerMeta.titleEn}
            </h1>
            {(isBangla ? headerMeta.subBn : headerMeta.subEn) && (
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {isBangla ? headerMeta.subBn : headerMeta.subEn}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border ${
              clearanceEnabled
                ? 'bg-emerald-50 border-emerald-200 text-[#0B4D2C]'
                : 'bg-slate-100 border-slate-200 text-slate-600'
            }`}
          >
            {isBangla
              ? `ক্লিয়ারেন্স: ${clearanceEnabled ? 'চালু' : 'বন্ধ'}`
              : `Clearance: ${clearanceEnabled ? 'ENABLED' : 'DISABLED'}`}
          </span>
          <FileDownloadMenu
            isBangla={isBangla}
            buildUrl={(fmt) => buildReportUrl(fmt)}
            buildCsvUrl={() => buildReportUrl('csv')}
          />
        </div>
      </div>

      {/* 4 or 5 Live Summary KPI Pills */}
      <div className={`grid grid-cols-2 ${onOpenSeatHistory ? 'sm:grid-cols-5' : 'sm:grid-cols-4'} gap-3 text-xs`}>
        <div className="glass-emerald-card-subtle rounded-2xl p-3.5 border border-emerald-200/70">
          <span className="text-[11px] font-bold text-slate-500 block">
            {isBangla ? 'মোট সিট / বরাদ্দ' : 'Total / Occupied Seats'}
          </span>
          <strong className="text-xl font-black font-numeric text-slate-900 dark:text-white mt-0.5 block">
            {d(summary.occupiedSeats || 0)} / {d(summary.totalSeats || 0)}
          </strong>
          {typeof summary.totalStudents === 'number' && summary.totalStudents > 0 && (
            <span className="text-[10px] font-semibold text-slate-500 block mt-0.5">
              {isBangla
                ? `সিট পেয়েছে ${d(summary.assignedStudentsCount || 0)} / ${d(summary.totalStudents)} জন`
                : `Assigned ${summary.assignedStudentsCount || 0} / ${summary.totalStudents}`}
            </span>
          )}
        </div>
        <div className="glass-emerald-card-subtle rounded-2xl p-3.5 border border-emerald-200/70">
          <span className="text-[11px] font-bold text-slate-500 block">
            {isBangla ? 'খালি সিট' : 'Available Seats'}
          </span>
          <strong className="text-xl font-black font-numeric text-[#0B4D2C] dark:text-emerald-300 mt-0.5 block">
            {d(summary.availableSeats || 0)}
          </strong>
        </div>
        <button
          type="button"
          onClick={onOpenUnassigned}
          disabled={!onOpenUnassigned}
          className={`text-left glass-emerald-card-subtle rounded-2xl p-3.5 border transition ${
            onOpenUnassigned ? 'cursor-pointer hover:border-amber-400' : 'cursor-default'
          } ${(summary.unassignedStudentsCount || 0) > 0 ? 'border-amber-300/80' : 'border-emerald-200/70'}`}
        >
          <span className="text-[11px] font-bold text-slate-500 block">
            {isBangla ? 'সিট দেওয়া হয়নি' : 'Unassigned Students'}
          </span>
          <strong
            className={`text-xl font-black font-numeric mt-0.5 block ${
              (summary.unassignedStudentsCount || 0) > 0
                ? 'text-amber-700 dark:text-amber-300'
                : 'text-[#0B4D2C] dark:text-emerald-300'
            }`}
          >
            {d(summary.unassignedStudentsCount || 0)} {isBangla ? 'জন' : ''}
          </strong>
        </button>
        <div className="glass-emerald-card-subtle rounded-2xl p-3.5 border border-emerald-200/70">
          <span className="text-[11px] font-bold text-slate-500 block">
            {isBangla ? 'ছুটিতে / মেইনটেন্যান্স' : 'On Leave / Maintenance'}
          </span>
          <strong className="text-xl font-black font-numeric text-sky-700 dark:text-sky-300 mt-0.5 block">
            {d(summary.currentlyOutOnLeaveCount || 0)} / {d((summary.pendingMaintenanceCount || 0) + (summary.openIncidentsCount || 0))}
          </strong>
        </div>
        {onOpenSeatHistory && (
          <button
            type="button"
            onClick={onOpenSeatHistory}
            className={`text-left rounded-2xl p-3.5 border-2 transition cursor-pointer ${
              seatHistoryActive
                ? 'bg-[#0B4D2C] text-white border-[#0B4D2C] shadow-sm'
                : 'glass-emerald-card-subtle border-emerald-300 hover:border-[#0B4D2C]'
            }`}
          >
            <span className={`text-[11px] font-bold block ${seatHistoryActive ? 'text-emerald-100' : 'text-slate-500'}`}>
              {isBangla ? 'সিট হিস্ট্রি' : 'Seat History'}
            </span>
            <strong className={`text-lg font-black font-numeric mt-0.5 block ${seatHistoryActive ? 'text-white' : 'text-[#0B4D2C] dark:text-emerald-300'}`}>
              {isBangla ? `${d(savedPlansCount)} ব্যাচ →` : `${savedPlansCount} Batches →`}
            </strong>
          </button>
        )}
      </div>
    </div>
  );
}
