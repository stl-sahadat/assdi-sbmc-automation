'use client';

import React, { useEffect, useRef, useState } from 'react';
import { AppModal } from '@/components/ui/AppModal';
import { SmartAnchoredPopover } from '@/components/ui/SmartAnchoredPopover';
import { IconlyVector } from '@/components/icons/IconlyPro';
import { useLanguage } from '@/contexts/LanguageContext';

const BENGALI_MONTHS = [
  'জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন',
  'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর',
];

const ENGLISH_MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const BENGALI_DAYS = ['রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহঃ', 'শুক্র', 'শনি'];
const ENGLISH_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function formatBrandedDate(isoDate: string | null | undefined, isBangla: boolean, d: (v: string | number) => string): string {
  if (!isoDate) return '';
  const parts = isoDate.split('-');
  if (parts.length < 3) return isoDate;
  const y = parts[0];
  const m = parseInt(parts[1], 10) - 1;
  const day = parseInt(parts[2], 10);
  if (isNaN(m) || isNaN(day) || m < 0 || m > 11) return isoDate;
  if (isBangla) {
    return `${d(day)} ${BENGALI_MONTHS[m]} ${d(y)}`;
  }
  return `${day} ${ENGLISH_MONTHS[m]} ${y}`;
}

function getTodayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

interface CalendarGridProps {
  year: number;
  month: number;
  onChangeMonth: (nextYear: number, nextMonth: number) => void;
  startDate: string | null;
  endDate?: string | null;
  onSelectDay: (isoDate: string) => void;
  headerSubtitle?: string;
}

function CalendarGrid({
  year,
  month,
  onChangeMonth,
  startDate,
  endDate = null,
  onSelectDay,
  headerSubtitle,
}: CalendarGridProps) {
  const { isBangla, d } = useLanguage();
  const [showYearGrid, setShowYearGrid] = useState(false);

  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const todayIso = getTodayIso();

  const handlePrevMonth = () => {
    if (month === 0) onChangeMonth(year - 1, 11);
    else onChangeMonth(year, month - 1);
  };

  const handleNextMonth = () => {
    if (month === 11) onChangeMonth(year + 1, 0);
    else onChangeMonth(year, month + 1);
  };

  return (
    <div className="space-y-3">
      {/* As-Sunnah Deep Emerald Month & Year Navigation Bar */}
      <div className="bg-gradient-to-r from-[#06381F] via-[#0B4D2C] to-[#12633D] text-white px-3 py-2.5 rounded-2xl flex items-center justify-between gap-2 shadow-xs">
        <button
          type="button"
          onClick={handlePrevMonth}
          aria-label={isBangla ? 'পূর্ববর্তী মাস' : 'Previous month'}
          className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center font-bold transition cursor-pointer active:scale-95"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.4" d="M15 19l-7-7 7-7" />
          </svg>
        </button>

        <div className="text-center flex-1">
          <button
            type="button"
            onClick={() => setShowYearGrid((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl hover:bg-white/15 transition cursor-pointer font-extrabold text-sm"
            title={isBangla ? 'বছর নির্বাচন করতে ক্লিক করুন' : 'Click to select year'}
          >
            <span>
              {isBangla ? BENGALI_MONTHS[month] : ENGLISH_MONTHS[month]} {d(year)}
            </span>
            <svg
              className={`w-3.5 h-3.5 text-emerald-200 transition-transform ${showYearGrid ? 'rotate-180' : ''}`}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.4" d="M19 9l-7 7-7-7" />
            </svg>
          </button>
          {headerSubtitle && (
            <div className="text-[10px] text-emerald-100/90 font-semibold mt-0.5">{headerSubtitle}</div>
          )}
        </div>

        <button
          type="button"
          onClick={handleNextMonth}
          aria-label={isBangla ? 'পরবর্তী মাস' : 'Next month'}
          className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center font-bold transition cursor-pointer active:scale-95"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.4" d="M9 5l7 7-7 7" />
          </svg>
        </button>
      </div>

      {/* Year Quick-Pick Grid */}
      {showYearGrid ? (
        <div className="grid grid-cols-3 gap-1.5 p-2 rounded-2xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-slate-700 max-h-52 overflow-y-auto">
          {Array.from({ length: 15 }, (_, idx) => 2022 + idx).map((y) => (
            <button
              key={y}
              type="button"
              onClick={() => {
                onChangeMonth(y, month);
                setShowYearGrid(false);
              }}
              className={`py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                y === year
                  ? 'bg-[#0B4D2C] text-white font-black shadow-xs'
                  : 'text-slate-700 dark:text-slate-200 hover:bg-emerald-50 dark:hover:bg-slate-800'
              }`}
            >
              {d(y)}
            </button>
          ))}
        </div>
      ) : (
        <>
          {/* Weekday Headers */}
          <div className="grid grid-cols-7 text-center text-[11px] font-extrabold text-emerald-900/75 dark:text-emerald-300 px-1">
            {(isBangla ? BENGALI_DAYS : ENGLISH_DAYS).map((dayName) => (
              <span key={dayName}>{dayName}</span>
            ))}
          </div>

          {/* Calendar Day Cells */}
          <div className="grid grid-cols-7 gap-1 px-1">
            {Array.from({ length: firstDay }).map((_, idx) => (
              <div key={`blank-${idx}`} className="h-9" />
            ))}
            {Array.from({ length: daysInMonth }, (_, idx) => idx + 1).map((day) => {
              const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
              const isStart = startDate === iso;
              const isEnd = endDate === iso;
              const inRange = Boolean(startDate && endDate && iso > startDate && iso < endDate);
              const isToday = iso === todayIso;

              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() => onSelectDay(iso)}
                  className={`h-9 rounded-xl text-xs font-bold flex items-center justify-center transition cursor-pointer ${
                    isStart || isEnd
                      ? 'bg-gradient-to-br from-[#06381F] to-[#13884D] text-white shadow-sm font-black'
                      : inRange
                      ? 'bg-emerald-100/90 text-[#0B4D2C] font-extrabold'
                      : isToday
                      ? 'bg-emerald-50 text-[#0B4D2C] border border-emerald-400 font-extrabold'
                      : 'text-slate-800 dark:text-slate-200 hover:bg-emerald-50 dark:hover:bg-slate-800 hover:text-[#0B4D2C]'
                  }`}
                >
                  {d(day)}
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

/* ============================================================================
 * 1. SINGLE-DATE OR DATE-RANGE PICKER MODAL (Exact Teacher Agent Format)
 * Clicking once selects a single specific date; clicking twice selects a range.
 * ============================================================================ */
interface BrandedDateRangePickerProps {
  startDate: string | null;
  endDate: string | null;
  onChange: (startDate: string | null, endDate: string | null) => void;
  placeholderBn?: string;
  placeholderEn?: string;
}

export function BrandedDateRangePicker({
  startDate,
  endDate,
  onChange,
  placeholderBn = 'তারিখ নির্বাচন করুন',
  placeholderEn = 'Select Date',
}: BrandedDateRangePickerProps) {
  const { isBangla, d } = useLanguage();
  const [open, setOpen] = useState(false);

  const [draftStart, setDraftStart] = useState<string | null>(startDate);
  const [draftEnd, setDraftEnd] = useState<string | null>(endDate);
  const [viewYear, setViewYear] = useState<number>(() => new Date().getFullYear());
  const [viewMonth, setViewMonth] = useState<number>(() => new Date().getMonth());

  useEffect(() => {
    if (open) {
      setDraftStart(startDate);
      setDraftEnd(endDate);
      const base = startDate ? new Date(startDate) : new Date();
      if (!isNaN(base.getTime())) {
        setViewYear(base.getFullYear());
        setViewMonth(base.getMonth());
      }
    }
  }, [open, startDate, endDate]);

  const handleDayClick = (iso: string) => {
    if (!draftStart || (draftStart && draftEnd)) {
      setDraftStart(iso);
      setDraftEnd(null);
    } else if (iso < draftStart) {
      setDraftEnd(draftStart);
      setDraftStart(iso);
    } else if (iso === draftStart) {
      setDraftEnd(null);
    } else {
      setDraftEnd(iso);
    }
  };

  const displayLabel = startDate
    ? endDate
      ? `${formatBrandedDate(startDate, isBangla, d)} — ${formatBrandedDate(endDate, isBangla, d)}`
      : formatBrandedDate(startDate, isBangla, d)
    : isBangla
    ? placeholderBn
    : placeholderEn;

  return (
    <>
      <div className="inline-flex items-center gap-1">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-white/90 dark:bg-slate-900 border border-emerald-200 dark:border-slate-700 hover:border-[#0B4D2C] text-xs font-bold text-slate-800 dark:text-slate-100 shadow-2xs transition cursor-pointer"
          title={isBangla ? 'ক্যালেন্ডার খুলুন ও তারিখ নির্বাচন করুন' : 'Open calendar to select date or range'}
        >
          <IconlyVector name="calendar" size={15} className="text-[#0B4D2C] dark:text-emerald-300 shrink-0" />
          <span className="truncate max-w-[240px]">{displayLabel}</span>
          {!startDate && (
            <svg className="w-3.5 h-3.5 text-slate-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" d="M19 9l-7 7-7-7" />
            </svg>
          )}
        </button>

        {startDate && (
          <button
            type="button"
            onClick={() => onChange(null, null)}
            aria-label={isBangla ? 'তারিখ রিসেট' : 'Clear date'}
            className="w-7 h-7 rounded-full bg-slate-100 hover:bg-rose-50 text-slate-500 hover:text-rose-600 border border-slate-200 flex items-center justify-center transition cursor-pointer"
            title={isBangla ? 'সকল তারিখ দেখুন' : 'Reset to all dates'}
          >
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        )}
      </div>

      <AppModal
        open={open}
        onClose={() => setOpen(false)}
        title={isBangla ? 'তারিখ নির্বাচন করুন' : 'Select Date or Range'}
        subtitle={
          draftStart
            ? draftEnd
              ? `${formatBrandedDate(draftStart, isBangla, d)} — ${formatBrandedDate(draftEnd, isBangla, d)}`
              : `${formatBrandedDate(draftStart, isBangla, d)} (${isBangla ? 'আরও একটি তারিখ দিন রেঞ্জের জন্য' : 'click another date for range'})`
            : isBangla
            ? 'একটি নির্দিষ্ট তারিখ অথবা শুরু থেকে শেষ তারিখ নির্বাচন করুন'
            : 'Click once for a single date, or click two dates for a range'
        }
        maxWidthClass="max-w-sm"
      >
        <div className="space-y-4">
          <CalendarGrid
            year={viewYear}
            month={viewMonth}
            onChangeMonth={(y, m) => {
              setViewYear(y);
              setViewMonth(m);
            }}
            startDate={draftStart}
            endDate={draftEnd}
            onSelectDay={handleDayClick}
          />

          <div className="pt-3 border-t border-emerald-100 dark:border-slate-700 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                setDraftStart(null);
                setDraftEnd(null);
                onChange(null, null);
                setOpen(false);
              }}
              className="px-3 py-2 rounded-xl text-xs font-bold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer transition"
            >
              {isBangla ? 'রিসেট' : 'Reset'}
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const today = getTodayIso();
                  onChange(today, null);
                  setOpen(false);
                }}
                className="px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-[#0B4D2C] border border-emerald-200 text-xs font-bold cursor-pointer transition"
              >
                {isBangla ? 'আজ' : 'Today'}
              </button>
              <button
                type="button"
                onClick={() => {
                  onChange(draftStart, draftEnd);
                  setOpen(false);
                }}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#06381F] to-[#13884D] text-white text-xs font-extrabold shadow-xs cursor-pointer transition"
              >
                {isBangla ? 'প্রয়োগ করুন' : 'Apply'}
              </button>
            </div>
          </div>
        </div>
      </AppModal>
    </>
  );
}

/* ============================================================================
 * 2. SINGLE-FIELD BRANDED CALENDAR PICKER (Replaces native <input type="date">)
 * ============================================================================ */
interface BrandedDatePickerProps {
  value: string;
  onChange: (isoDate: string) => void;
  placeholderBn?: string;
  placeholderEn?: string;
  label?: string;
  className?: string;
}

export function BrandedDatePicker({
  value,
  onChange,
  placeholderBn = 'তারিখ নির্বাচন করুন',
  placeholderEn = 'Select Date',
  label,
  className = '',
}: BrandedDatePickerProps) {
  const { isBangla, d } = useLanguage();
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const [viewYear, setViewYear] = useState<number>(() => new Date().getFullYear());
  const [viewMonth, setViewMonth] = useState<number>(() => new Date().getMonth());

  useEffect(() => {
    if (open) {
      const base = value ? new Date(value) : new Date();
      if (!isNaN(base.getTime())) {
        setViewYear(base.getFullYear());
        setViewMonth(base.getMonth());
      }
    }
  }, [open, value]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={`w-full px-3 py-2.5 rounded-xl border bg-white dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-white flex items-center justify-between gap-2 transition cursor-pointer ${
          open
            ? 'border-[#0B4D2C] ring-2 ring-emerald-500/20'
            : 'border-emerald-200 dark:border-slate-700 hover:border-emerald-400'
        } ${className}`}
      >
        <span className="flex items-center gap-2 min-w-0">
          <span className="w-6 h-6 rounded-lg bg-[#EAF7EE] dark:bg-emerald-950/60 text-[#0B4D2C] dark:text-emerald-300 flex items-center justify-center shrink-0">
            <IconlyVector name="calendar" size={14} />
          </span>
          <span className={`truncate ${!value ? 'text-slate-400 font-semibold' : ''}`}>
            {value ? formatBrandedDate(value, isBangla, d) : isBangla ? placeholderBn : placeholderEn}
          </span>
        </span>
        <svg
          className={`w-3.5 h-3.5 text-emerald-700 transition-transform shrink-0 ${open ? 'rotate-180' : ''}`}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.4" d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      <SmartAnchoredPopover
        isOpen={open}
        anchorEl={triggerRef.current}
        onClose={() => setOpen(false)}
        preferredWidth={312}
        minWidth={276}
        maxHeight={410}
        align="left"
        className="bg-[#F4FAF6] dark:bg-slate-900 rounded-2xl border border-emerald-300 dark:border-emerald-700 shadow-[0_24px_65px_rgba(6,56,31,0.3)] p-3 font-['SolaimanLipi','Kalpurush',sans-serif]"
      >
        <CalendarGrid
          year={viewYear}
          month={viewMonth}
          onChangeMonth={(y, m) => {
            setViewYear(y);
            setViewMonth(m);
          }}
          startDate={value || null}
          headerSubtitle={label}
          onSelectDay={(iso) => {
            onChange(iso);
            setOpen(false);
          }}
        />

        <div className="pt-2.5 mt-2.5 border-t border-emerald-200/70 dark:border-slate-700 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              onChange(getTodayIso());
              setOpen(false);
            }}
            className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 hover:bg-emerald-50 text-[#0B4D2C] dark:text-emerald-300 border border-emerald-200 text-[11px] font-bold cursor-pointer"
          >
            {isBangla ? 'আজকের তারিখ' : 'Today'}
          </button>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="px-3 py-1.5 rounded-lg bg-slate-800 text-white text-[11px] font-bold cursor-pointer"
          >
            {isBangla ? 'বন্ধ করুন' : 'Close'}
          </button>
        </div>
      </SmartAnchoredPopover>
    </>
  );
}
