'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { ResidentialNavTabs } from '@/components/residential/ResidentialNavTabs';
import { BrandedDatePicker } from '@/components/ui/BrandedCalendar';
import { BrandedSelect } from '@/components/ui/BrandedSelect';
import { AppModal } from '@/components/ui/AppModal';
import { ConfirmActionModal } from '@/components/ui/ConfirmActionModal';
import { useLanguage } from '@/contexts/LanguageContext';
import toast from 'react-hot-toast';

const ATT_STATUSES = [
  { key: 'PRESENT', bn: 'উপস্থিত', en: 'Present', activeCls: 'bg-[#0B4D2C] text-white border-[#0B4D2C]' },
  { key: 'ABSENT', bn: 'অনুপস্থিত', en: 'Absent', activeCls: 'bg-rose-600 text-white border-rose-600' },
  { key: 'ON_APPROVED_LEAVE', bn: 'অনুমোদিত ছুটি', en: 'On Leave', activeCls: 'bg-sky-700 text-white border-sky-700' },
  { key: 'LATE_RETURN', bn: 'দেরিতে ফেরা', en: 'Late Return', activeCls: 'bg-amber-600 text-white border-amber-600' },
];

export default function ResidentialAttendancePage() {
  const { isBangla, d } = useLanguage();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [activeSection, setActiveSection] = useState<'hub' | 'attendance' | 'leave'>('hub');

  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [sessionType, setSessionType] = useState('NIGHT_ROLL_CALL');
  const [search, setSearch] = useState('');

  const [draftStatuses, setDraftStatuses] = useState<Record<string, { status: string; remarks: string }>>({});

  // Log Leave Exit modal
  const [showLeaveModal, setShowLeaveModal] = useState(false);
  const [leaveStudentId, setLeaveStudentId] = useState('');
  const [leaveStart, setLeaveStart] = useState(() => new Date().toISOString().slice(0, 10));
  const [leaveExpectedReturn, setLeaveExpectedReturn] = useState(() => new Date().toISOString().slice(0, 10));
  const [leaveReason, setLeaveReason] = useState('');

  // Confirm modal
  const [confirmAction, setConfirmAction] = useState<
    | { type: 'save_attendance' }
    | { type: 'log_exit' }
    | { type: 'mark_return'; leaveId: string; studentName: string }
    | null
  >(null);
  const [submitting, setSubmitting] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/v1/residential?date=${encodeURIComponent(selectedDate)}`, { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        setData(json);
        const existingMap: Record<string, { status: string; remarks: string }> = {};
        for (const rec of json.dateAttendances || []) {
          if (rec.sessionType === sessionType) {
            existingMap[rec.studentId] = { status: rec.status, remarks: rec.remarks || '' };
          }
        }
        setDraftStatuses(existingMap);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedDate, sessionType]);

  const students = useMemo(() => data?.students || [], [data]);
  const residentStudents = useMemo(
    () => students.filter((st: any) => Boolean(st.seatId)),
    [students]
  );

  const rosterList = useMemo(() => {
    const base = residentStudents.length > 0 ? residentStudents : students;
    const q = search.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (st: any) =>
        st.studentIdNumber.toLowerCase().includes(q) ||
        (st.user?.fullName || '').toLowerCase().includes(q) ||
        (st.seatLabel || '').toLowerCase().includes(q)
    );
  }, [residentStudents, students, search]);

  const leaveMovements = useMemo(() => data?.leaveMovements || [], [data]);

  const markAllPresent = () => {
    const next: Record<string, { status: string; remarks: string }> = { ...draftStatuses };
    for (const st of rosterList) {
      next[st.id] = { status: 'PRESENT', remarks: next[st.id]?.remarks || '' };
    }
    setDraftStatuses(next);
  };

  const executeConfirmed = async () => {
    if (!confirmAction) return;
    setSubmitting(true);
    try {
      let payload: any = null;
      if (confirmAction.type === 'save_attendance') {
        const records = rosterList
          .filter((st: any) => Boolean(draftStatuses[st.id]?.status))
          .map((st: any) => ({
            studentId: st.id,
            status: draftStatuses[st.id].status,
            remarks: draftStatuses[st.id]?.remarks || '',
          }));
        if (records.length === 0) {
          toast.error(isBangla ? 'কমপক্ষে একজন শিক্ষার্থীর হাজিরা সিলেক্ট করুন।' : 'Mark at least one student.');
          setConfirmAction(null);
          return;
        }
        payload = {
          action: 'record_bulk_res_attendance',
          date: selectedDate,
          sessionType,
          records,
        };
      } else if (confirmAction.type === 'log_exit') {
        payload = {
          action: 'log_leave_exit',
          studentId: leaveStudentId,
          startDate: leaveStart,
          expectedReturn: leaveExpectedReturn,
          reason: leaveReason,
        };
      } else if (confirmAction.type === 'mark_return') {
        payload = {
          action: 'mark_leave_return',
          leaveId: confirmAction.leaveId,
        };
      }

      const res = await fetch('/api/v1/residential', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || (isBangla ? 'সংরক্ষণ করা যায়নি।' : 'Failed to save.'));
        return;
      }

      if (confirmAction.type === 'save_attendance') {
        toast.success(isBangla ? 'আবাসিক হাজিরা সফলভাবে সংরক্ষিত হয়েছে!' : 'Residential attendance saved!');
      } else if (confirmAction.type === 'log_exit') {
        toast.success(isBangla ? 'ছুটিতে যাওয়ার তথ্য যুক্ত হয়েছে!' : 'Leave exit recorded!');
        setShowLeaveModal(false);
        setLeaveStudentId('');
        setLeaveReason('');
      } else if (confirmAction.type === 'mark_return') {
        toast.success(isBangla ? 'ক্যাম্পাসে ফেরা নিশ্চিত করা হয়েছে!' : 'Campus return confirmed!');
      }

      setConfirmAction(null);
      await loadData();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DashboardShell>
      <div className="space-y-5">
        <ResidentialNavTabs
          summary={data?.summary}
          clearanceEnabled={data?.clearanceEnabled}
          reportType="attendance"
          dateParam={selectedDate}
        />

        {activeSection === 'hub' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <button
              type="button"
              onClick={() => setActiveSection('attendance')}
              className="text-left glass-3d-bento rounded-[26px] p-6 border-2 border-emerald-200/80 hover:border-[#0B4D2C] transition cursor-pointer space-y-3 group"
            >
              <div className="flex items-center justify-between">
                <span className="px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-[#0B4D2C]">
                  {isBangla ? 'দৈনিক রুম-সিট রোল-কল' : 'Daily Room-Seat Roll-Call'}
                </span>
                <span className="text-xs font-bold font-numeric text-[#0B4D2C]">
                  {d(residentStudents.length > 0 ? residentStudents.length : students.length)} {isBangla ? 'জন' : 'Students'}
                </span>
              </div>
              <h2 className="text-lg font-black text-slate-900 dark:text-white group-hover:text-[#0B4D2C] transition">
                {isBangla ? 'দৈনিক রুম-সিট হাজিরা (রোল-কল)' : 'Daily Room-Seat Roll-Call Attendance'}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {isBangla
                  ? 'রুম ও সিট বরাদ্দ অনুযায়ী কোন শিক্ষার্থী ক্লাস/ক্যাম্পাস রোল-কলে উপস্থিত বা অনুপস্থিত আছেন তা মার্ক ও সেভ করুন।'
                  : 'Mark and save daily morning or session roll-call attendance by assigned room seats.'}
              </p>
              <div className="pt-1 text-xs font-extrabold text-[#0B4D2C]">
                {isBangla ? 'হাজিরা তালিকায় প্রবেশ করুন →' : 'Open Attendance Roster →'}
              </div>
            </button>

            <button
              type="button"
              onClick={() => setActiveSection('leave')}
              className="text-left glass-3d-bento rounded-[26px] p-6 border-2 border-emerald-200/80 hover:border-[#0B4D2C] transition cursor-pointer space-y-3 group"
            >
              <div className="flex items-center justify-between">
                <span className="px-3 py-1 rounded-full bg-sky-50 border border-sky-200 text-[11px] font-bold text-sky-800">
                  {isBangla ? 'ক্যাম্পাস প্রস্থান ও প্রত্যাবর্তন' : 'Leave Exit & Return'}
                </span>
                <span className="text-xs font-bold font-numeric text-amber-700">
                  {isBangla
                    ? `বাইরে: ${d(data?.summary?.currentlyOutOnLeaveCount || 0)} জন${(data?.summary?.overdueReturnCount || 0) > 0 ? ` • মেয়াদোত্তীর্ণ: ${d(data.summary.overdueReturnCount)}` : ''}`
                    : `Out: ${data?.summary?.currentlyOutOnLeaveCount || 0}${(data?.summary?.overdueReturnCount || 0) > 0 ? ` • Overdue: ${data.summary.overdueReturnCount}` : ''}`}
                </span>
              </div>
              <h2 className="text-lg font-black text-slate-900 dark:text-white group-hover:text-[#0B4D2C] transition">
                {isBangla ? 'ছুটিতে যাওয়া ও ক্যাম্পাসে ফেরার ট্র্যাকিং' : 'Campus Leave Exit & Return Tracker'}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {isBangla
                  ? 'অনুমোদিত ছুটি নিয়ে কে কবে ক্যাম্পাস ছেড়েছেন, প্রত্যাশিত ফেরার তারিখ অতিক্রম হয়েছে কি না এবং কবে ফিরেছেন তা ট্র্যাক করুন।'
                  : 'Log approved student leave exits, highlight overdue returns, and confirm campus check-ins.'}
              </p>
              <div className="pt-1 text-xs font-extrabold text-[#0B4D2C]">
                {isBangla ? 'ছুটি ও ফেরার তালিকায় প্রবেশ করুন →' : 'Open Leave & Return Tracker →'}
              </div>
            </button>
          </div>
        )}

        {/* 1. Daily Room-Seat Roll-Call Attendance */}
        {activeSection === 'attendance' && (
        <div className="glass-3d-bento rounded-[26px] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 pb-2">
            <button
              type="button"
              onClick={() => setActiveSection('hub')}
              className="px-3.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-emerald-200 text-[#0B4D2C] dark:text-emerald-300 text-xs font-bold cursor-pointer hover:bg-emerald-50"
            >
              {isBangla ? '← ফিরে যান' : '← Back'}
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('leave')}
              className="px-3 py-1.5 rounded-xl bg-sky-50 border border-sky-200 text-sky-800 text-xs font-bold cursor-pointer"
            >
              {isBangla ? 'ছুটি ও ফেরা তালিকায় যান →' : 'Switch to Leave & Return →'}
            </button>
          </div>
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-emerald-100/80 dark:border-slate-700 pb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {isBangla ? 'দৈনিক আবাসিক হাজিরা (রোল-কল)' : 'Daily Residential Roll-Call Attendance'}
              </h2>
              <p className="text-xs text-slate-500">
                {residentStudents.length === 0
                  ? isBangla
                    ? 'সিট বরাদ্দ হলে আবাসিক শিক্ষার্থীরা দেখাবে (বর্তমানে সকল সক্রিয় শিক্ষার্থী প্রদর্শিত)'
                    : 'Resident students appear once seats are assigned (showing active students)'
                  : isBangla
                  ? `সিট বরাদ্দকৃত মোট আবাসিক শিক্ষার্থী: ${d(residentStudents.length)} জন`
                  : `Assigned residents: ${residentStudents.length}`}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <BrandedDatePicker value={selectedDate} onChange={setSelectedDate} />
              <div className="w-44">
                <BrandedSelect
                  ariaLabel="Session"
                  value={sessionType}
                  onChange={setSessionType}
                  options={[
                    { value: 'NIGHT_ROLL_CALL', label: isBangla ? 'রাতের রোল-কল' : 'Night Roll-Call' },
                    { value: 'MORNING', label: isBangla ? 'সকালের রোল-কল' : 'Morning Roll-Call' },
                  ]}
                />
              </div>
              <button
                type="button"
                onClick={markAllPresent}
                className="px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-[#0B4D2C] font-bold cursor-pointer"
              >
                {isBangla ? 'সবাই উপস্থিত' : 'Mark All Present'}
              </button>
              <button
                type="button"
                disabled={rosterList.filter((st: any) => Boolean(draftStatuses[st.id]?.status)).length === 0}
                onClick={() => setConfirmAction({ type: 'save_attendance' })}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#0B4D2C] to-[#13884D] text-white font-bold cursor-pointer disabled:opacity-50"
              >
                {isBangla
                  ? `হাজিরা সংরক্ষণ (${d(rosterList.filter((st: any) => Boolean(draftStatuses[st.id]?.status)).length)})`
                  : `Save Marked (${rosterList.filter((st: any) => Boolean(draftStatuses[st.id]?.status)).length})`}
              </button>
            </div>
          </div>

          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={isBangla ? 'নাম, রোল বা রুম/সিট লিখলেই অটো সার্চ হবে...' : 'Search by name, roll or room/seat...'}
            className="w-full sm:w-80 px-3.5 py-2 rounded-xl border border-emerald-200/80 dark:border-slate-700 bg-white/85 dark:bg-slate-900/70 text-xs outline-none focus:border-[#0B4D2C]"
          />

          {loading ? (
            <p className="text-xs text-slate-500 py-8 text-center">
              {isBangla ? 'তথ্য লোড হচ্ছে...' : 'Loading roster...'}
            </p>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-emerald-100 dark:border-slate-700">
              <table className="w-full text-xs text-left min-w-[680px]">
                <thead className="bg-emerald-50/70 dark:bg-emerald-950/50 text-[#0B4D2C] dark:text-emerald-200 font-extrabold">
                  <tr>
                    <th className="p-3">{isBangla ? 'রোল' : 'Roll'}</th>
                    <th className="p-3">{isBangla ? 'শিক্ষার্থী' : 'Student'}</th>
                    <th className="p-3">{isBangla ? 'রুম / সিট' : 'Room / Seat'}</th>
                    <th className="p-3">{isBangla ? 'অবস্থা' : 'Status'}</th>
                    <th className="p-3">{isBangla ? 'মন্তব্য' : 'Remarks'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-emerald-100/70 dark:divide-slate-800">
                  {rosterList.slice(0, 80).map((st: any) => {
                    const entry = draftStatuses[st.id] || { status: '', remarks: '' };
                    return (
                      <tr key={st.id} className="hover:bg-emerald-50/30">
                        <td className="p-3 font-mono font-bold text-[#0B4D2C]">{st.studentIdNumber}</td>
                        <td className="p-3 font-bold text-slate-900 dark:text-white">{st.user?.fullName}</td>
                        <td className="p-3 text-slate-600 dark:text-slate-300 font-semibold">
                          {st.seatLabel || (isBangla ? 'সিট বরাদ্দ হয়নি' : 'Unassigned')}
                        </td>
                        <td className="p-3">
                          <div className="flex flex-wrap gap-1">
                            {ATT_STATUSES.map((opt) => {
                              const active = entry.status === opt.key;
                              return (
                                <button
                                  key={opt.key}
                                  type="button"
                                  onClick={() =>
                                    setDraftStatuses((prev) => ({
                                      ...prev,
                                      [st.id]: { ...entry, status: opt.key },
                                    }))
                                  }
                                  className={`px-2 py-1 rounded-lg border text-[11px] font-bold cursor-pointer transition ${
                                    active
                                      ? opt.activeCls
                                      : 'bg-white dark:bg-slate-900 text-slate-600 border-slate-200 hover:border-[#0B4D2C]'
                                  }`}
                                >
                                  {isBangla ? opt.bn : opt.en}
                                </button>
                              );
                            })}
                          </div>
                        </td>
                        <td className="p-3">
                          <input
                            type="text"
                            value={entry.remarks}
                            onChange={(e) =>
                              setDraftStatuses((prev) => ({
                                ...prev,
                                [st.id]: { ...entry, remarks: e.target.value },
                              }))
                            }
                            placeholder={isBangla ? 'নোট লিখুন...' : 'Note...'}
                            className="w-full px-2.5 py-1.5 rounded-lg border border-emerald-200/70 bg-white dark:bg-slate-900 text-[11px]"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
        )}

        {/* 2. Leave Exit & Campus Return Tracking */}
        {activeSection === 'leave' && (
        <div className="glass-3d-bento rounded-[26px] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 pb-2">
            <button
              type="button"
              onClick={() => setActiveSection('hub')}
              className="px-3.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-emerald-200 text-[#0B4D2C] dark:text-emerald-300 text-xs font-bold cursor-pointer hover:bg-emerald-50"
            >
              {isBangla ? '← ফিরে যান' : '← Back'}
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('attendance')}
              className="px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-[#0B4D2C] text-xs font-bold cursor-pointer"
            >
              {isBangla ? 'রুম-সিট হাজিরায় যান →' : 'Switch to Attendance →'}
            </button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {isBangla ? 'ছুটিতে যাওয়া ও ক্যাম্পাসে ফেরার ট্র্যাকিং' : 'Campus Leave Exit & Return Tracker'}
              </h2>
              <p className="text-xs text-slate-500">
                {isBangla
                  ? 'ছুটি নিয়ে কে কবে বের হয়েছেন, প্রত্যাশিত ফেরার তারিখ ও ক্যাম্পাসে ফিরেছেন কি না তার লাইভ রেকর্ড'
                  : 'Track students leaving campus on approved leave, overdue alerts, and confirmed check-ins'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowLeaveModal(true)}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#0B4D2C] to-[#13884D] text-white text-xs font-bold cursor-pointer"
            >
              {isBangla ? '+ ছুটিতে প্রস্থান রেকর্ড করুন' : '+ Log Leave Exit'}
            </button>
          </div>

          {leaveMovements.some(
            (lv: any) =>
              !lv.actualReturn &&
              lv.status === 'APPROVED' &&
              new Date(lv.expectedReturn || lv.endDate).getTime() < new Date().setHours(0, 0, 0, 0)
          ) && (
            <div className="rounded-2xl border-2 border-rose-300 bg-rose-50/90 px-4 py-3 text-xs font-bold text-rose-800">
              {isBangla
                ? 'সতর্কতা: নিচে লাল রঙে চিহ্নিত শিক্ষার্থীদের ছুটির প্রত্যাশিত ফেরার তারিখ অতিক্রম হয়ে গেছে।'
                : 'Alert: Highlighted students below have exceeded their expected return date.'}
            </div>
          )}

          {leaveMovements.length === 0 ? (
            <p className="text-xs text-slate-500 py-4 text-center">
              {isBangla ? 'এখনো কোনো ছুটি প্রস্থান/ফেরার রেকর্ড নেই।' : 'No leave movements recorded yet.'}
            </p>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-emerald-100 dark:border-slate-700">
              <table className="w-full text-xs text-left min-w-[660px]">
                <thead className="bg-emerald-50/70 dark:bg-emerald-950/50 text-[#0B4D2C] dark:text-emerald-200 font-extrabold">
                  <tr>
                    <th className="p-3">{isBangla ? 'রোল ও নাম' : 'Roll & Student'}</th>
                    <th className="p-3">{isBangla ? 'রুম / সিট' : 'Seat'}</th>
                    <th className="p-3">{isBangla ? 'প্রস্থান ও সম্ভাব্য ফেরা' : 'Exit & Expected Return'}</th>
                    <th className="p-3">{isBangla ? 'কারণ' : 'Reason'}</th>
                    <th className="p-3">{isBangla ? 'অবস্থা' : 'Status'}</th>
                    <th className="p-3 text-right">{isBangla ? 'অ্যাকশন' : 'Action'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-emerald-100/70 dark:divide-slate-800">
                  {leaveMovements.map((lv: any) => {
                    const seat = lv.student?.residentialAssigns?.[0]?.seat;
                    const seatStr = seat
                      ? `${seat.room.floor.building.code} • R-${seat.room.roomNumber} • ${seat.seatNumber}`
                      : '—';
                    const returned = Boolean(lv.actualReturn);
                    const isOverdue =
                      !returned &&
                      lv.status === 'APPROVED' &&
                      new Date(lv.expectedReturn || lv.endDate).getTime() < new Date().setHours(0, 0, 0, 0);
                    return (
                      <tr key={lv.id} className={isOverdue ? 'bg-rose-50/80 dark:bg-rose-950/30' : ''}>
                        <td className="p-3">
                          <span className="font-mono font-bold text-[#0B4D2C]">{lv.student?.studentIdNumber}</span>
                          <div className="font-bold text-slate-900 dark:text-white">{lv.student?.user?.fullName}</div>
                        </td>
                        <td className="p-3 text-slate-600 font-semibold">{seatStr}</td>
                        <td className="p-3 font-numeric text-slate-700 dark:text-slate-200">
                          {d(String(lv.startDate).slice(0, 10))} — {d(String(lv.expectedReturn || lv.endDate).slice(0, 10))}
                        </td>
                        <td className="p-3 text-slate-600">{lv.reason}</td>
                        <td className="p-3">
                          {returned ? (
                            <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-[#0B4D2C] text-[10.5px] font-bold">
                              {isBangla ? `ফিরেছেন (${d(String(lv.actualReturn).slice(0, 10))})` : `Returned`}
                            </span>
                          ) : isOverdue ? (
                            <span className="px-2.5 py-0.5 rounded-full bg-rose-600 text-white text-[10.5px] font-bold">
                              {isBangla ? 'মেয়াদোত্তীর্ণ — ফেরেননি' : 'OVERDUE RETURN'}
                            </span>
                          ) : (
                            <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10.5px] font-bold">
                              {isBangla ? 'ক্যাম্পাসের বাইরে (ছুটিতে)' : 'Out on Leave'}
                            </span>
                          )}
                        </td>
                        <td className="p-3 text-right">
                          {!returned && lv.status === 'APPROVED' && (
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmAction({
                                  type: 'mark_return',
                                  leaveId: lv.id,
                                  studentName: lv.student?.user?.fullName || lv.student?.studentIdNumber,
                                })
                              }
                              className="px-3 py-1 rounded-lg bg-[#0B4D2C] text-white font-bold cursor-pointer"
                            >
                              {isBangla ? 'ক্যাম্পাসে ফিরেছেন' : 'Mark Returned'}
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
        )}
      </div>

      {/* Modal: Log Leave Exit */}
      <AppModal
        open={showLeaveModal}
        onClose={() => setShowLeaveModal(false)}
        title={isBangla ? 'ছুটি ও প্রস্থান রেকর্ড' : 'Log Leave Exit'}
        maxWidthClass="max-w-md"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!leaveStudentId) {
              toast.error(isBangla ? 'শিক্ষার্থী নির্বাচন করুন।' : 'Choose student.');
              return;
            }
            setConfirmAction({ type: 'log_exit' });
          }}
          className="space-y-3 text-xs"
        >
          <BrandedSelect
            ariaLabel={isBangla ? 'শিক্ষার্থী' : 'Student'}
            placeholder={isBangla ? 'শিক্ষার্থী নির্বাচন করুন' : 'Select Student'}
            value={leaveStudentId}
            onChange={setLeaveStudentId}
            options={students.map((st: any) => ({
              value: st.id,
              label: `${st.studentIdNumber} — ${st.user?.fullName}`,
            }))}
          />
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block font-bold mb-1">{isBangla ? 'যাওয়ার তারিখ' : 'Exit Date'}</label>
              <BrandedDatePicker value={leaveStart} onChange={setLeaveStart} />
            </div>
            <div>
              <label className="block font-bold mb-1">{isBangla ? 'সম্ভাব্য ফেরা' : 'Expected Return'}</label>
              <BrandedDatePicker value={leaveExpectedReturn} onChange={setLeaveExpectedReturn} />
            </div>
          </div>
          <input
            type="text"
            value={leaveReason}
            onChange={(e) => setLeaveReason(e.target.value)}
            required
            placeholder={isBangla ? 'ছুটির কারণ (যেমন: পারিবারিক জরুরি কাজ)' : 'Reason for leave'}
            className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-200 bg-white dark:bg-slate-900 font-semibold"
          />
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowLeaveModal(false)}
              className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 font-bold cursor-pointer"
            >
              {isBangla ? 'বাতিল' : 'Cancel'}
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#0B4D2C] to-[#13884D] text-white font-bold cursor-pointer"
            >
              {isBangla ? 'সংরক্ষণ করুন' : 'Save Exit'}
            </button>
          </div>
        </form>
      </AppModal>

      <ConfirmActionModal
        open={Boolean(confirmAction)}
        onClose={() => setConfirmAction(null)}
        onConfirm={executeConfirmed}
        loading={submitting}
        title={
          confirmAction?.type === 'save_attendance'
            ? isBangla ? 'আবাসিক হাজিরা সংরক্ষণ নিশ্চিতকরণ' : 'Confirm Save Attendance'
            : confirmAction?.type === 'mark_return'
            ? isBangla ? 'ক্যাম্পাসে ফেরা নিশ্চিতকরণ' : 'Confirm Campus Return'
            : isBangla ? 'ছুটিতে প্রস্থান নিশ্চিতকরণ' : 'Confirm Leave Exit'
        }
        message={
          confirmAction?.type === 'save_attendance'
            ? isBangla
              ? `${d(selectedDate)} তারিখের (${d(rosterList.filter((st: any) => Boolean(draftStatuses[st.id]?.status)).length)} জন চিহ্নিত শিক্ষার্থীর) আবাসিক হাজিরা সংরক্ষণ করতে চান?`
              : `Save residential attendance for ${selectedDate}?`
            : confirmAction?.type === 'mark_return'
            ? isBangla
              ? `আপনি কি নিশ্চিতভাবে "${confirmAction.studentName}"-এর ক্যাম্পাসে ফেরা নিশ্চিত করতে চান?`
              : `Mark "${confirmAction.studentName}" as returned to campus?`
            : isBangla
            ? 'নির্বাচিত শিক্ষার্থীর আবাসিক ছুটিতে প্রস্থান রেকর্ড সংরক্ষণ করতে চান?'
            : 'Save residential leave exit record?'
        }
      />
    </DashboardShell>
  );
}
