'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { Iconly3DNavIcon } from '@/components/icons/Iconly3DNavIcon';
import { AppModal } from '@/components/ui/AppModal';
import { BrandedDateRangePicker } from '@/components/ui/BrandedCalendar';
import { BrandedSelect } from '@/components/ui/BrandedSelect';
import { FileDownloadMenu } from '@/components/ui/FileDownloadMenu';
import { StudentDetailsModal } from '@/components/students/StudentDetailsModal';
import {
  buildCoordinatorBatchOptions,
  formatSessionAudienceLabel,
} from '@/lib/group-labels';
import { useLanguage } from '@/contexts/LanguageContext';
import toast from 'react-hot-toast';

type ClassFilterTab = 'today' | 'upcoming' | 'all' | 'completed' | 'date';

function toDhakaDateKey(raw: string | Date): string {
  const dt = new Date(raw);
  if (isNaN(dt.getTime())) return '';
  return dt.toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' });
}

function formatLabLabel(rawRoom: string | null | undefined, isBangla: boolean): string {
  const raw = String(rawRoom || '').trim();
  if (!raw) return isBangla ? 'ল্যাব নির্ধারিত নয়' : 'Lab TBD';
  const m = raw.replace(/[০-৯]/g, (c) => String('০১২৩৪৫৬৭৮৯'.indexOf(c))).match(/(\d+)/);
  if (m) return isBangla ? `ল্যাব নং ${m[1]}` : `Lab ${m[1]}`;
  return raw;
}

function formatEnglishTime(iso?: string | null): string {
  if (!iso) return '';
  const dt = new Date(iso);
  if (isNaN(dt.getTime())) return '';
  return dt.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Dhaka' });
}

function getSessionDurationMinutes(sess: any): number | null {
  if (sess?.actualDurationMinutes !== null && sess?.actualDurationMinutes !== undefined) {
    return Number(sess.actualDurationMinutes);
  }
  if (sess?.actualStartedAt && sess?.actualEndedAt) {
    const startMs = new Date(sess.actualStartedAt).getTime();
    const endMs = new Date(sess.actualEndedAt).getTime();
    if (!isNaN(startMs) && !isNaN(endMs) && endMs >= startMs) {
      return Math.max(1, Math.round((endMs - startMs) / 60000));
    }
  }
  return null;
}

export default function AdminDailyAttendancePage() {
  const { isBangla } = useLanguage();
  const todayStr = useMemo(() => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' }), []);

  const [startDate, setStartDate] = useState<string | null>(null);
  const [endDate, setEndDate] = useState<string | null>(null);
  const [filterTab, setFilterTab] = useState<ClassFilterTab>('today');
  const [search, setSearch] = useState('');
  const [batches, setBatches] = useState<any[]>([]);
  const [batchId, setBatchId] = useState('');
  const [rollPrefix, setRollPrefix] = useState('');
  const [trackGroup, setTrackGroup] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [selectedSessionId, setSelectedSessionId] = useState('');

  const [loading, setLoading] = useState(true);
  const hasLoadedRef = useRef(false);
  const [allSessions, setAllSessions] = useState<any[]>([]);
  const [students, setStudents] = useState<any[]>([]);
  const [blockedStudents, setBlockedStudents] = useState<any[]>([]);
  const [unblockingId, setUnblockingId] = useState<string | null>(null);
  const [counts, setCounts] = useState({
    total: 0,
    present: 0,
    late: 0,
    absent: 0,
    excused: 0,
    sick: 0,
    onLeave: 0,
    notMarked: 0,
  });

  const [detailStudent, setDetailStudent] = useState<any | null>(null);
  const [showAdminQrModal, setShowAdminQrModal] = useState(false);
  const [qrSessionId, setQrSessionId] = useState('');
  const [qrDurationSeconds, setQrDurationSeconds] = useState(45);
  const [adminQrData, setAdminQrData] = useState<{ token: string; expiresInSeconds: number } | null>(null);
  const [adminStudentQr, setAdminStudentQr] = useState('');

  useEffect(() => {
    fetch('/api/v1/batches', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (j?.batches) setBatches(j.batches);
      });
  }, []);

  const loadAttendanceData = async (silent = false) => {
    const showSpinner = !silent && !hasLoadedRef.current;
    if (showSpinner) setLoading(true);
    const qs = new URLSearchParams({
      view: 'daily',
      allDates: '1',
      date: filterTab === 'date' && startDate ? startDate : todayStr,
    });
    if (selectedSessionId) {
      if (search.trim()) qs.set('search', search.trim());
      if (statusFilter) qs.set('status', statusFilter);
      qs.set('sessionId', selectedSessionId);
    }
    if (batchId) qs.set('batchId', batchId);
    if (rollPrefix) qs.set('rollPrefix', rollPrefix);
    if (trackGroup) qs.set('trackGroup', trackGroup);

    try {
      const res = await fetch(`/api/v1/attendance?${qs.toString()}`, { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        setAllSessions(json.sessions || []);
        setBlockedStudents(json.blockedStudents || []);
        setStudents(json.students || []);
        if (json.counts) setCounts(json.counts);
        hasLoadedRef.current = true;
      }
    } finally {
      if (showSpinner) setLoading(false);
    }
  };

  useEffect(() => {
    loadAttendanceData(hasLoadedRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [batchId, rollPrefix, trackGroup, statusFilter, selectedSessionId]);

  useEffect(() => {
    if (!hasLoadedRef.current || filterTab !== 'date') return;
    loadAttendanceData(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startDate, endDate, filterTab]);

  useEffect(() => {
    if (!selectedSessionId) return;
    const timer = setTimeout(() => {
      loadAttendanceData(true);
    }, 180);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  useEffect(() => {
    if (!showAdminQrModal) return;
    const targetSid = qrSessionId || selectedSessionId || allSessions[0]?.id || '';
    if (!targetSid) return;
    if (!qrSessionId) setQrSessionId(targetSid);
    const loadQr = () =>
      fetch(`/api/v1/attendance?qrForSession=${targetSid}&durationSeconds=${qrDurationSeconds}`, { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .then((q) => q?.token && setAdminQrData({ token: q.token, expiresInSeconds: q.expiresInSeconds }));
    loadQr();
    const id = setInterval(loadQr, 15000);
    return () => clearInterval(id);
  }, [showAdminQrModal, qrSessionId, selectedSessionId, allSessions, qrDurationSeconds]);

  const combinedBatchValue = useMemo(() => {
    if (trackGroup) return `track:${trackGroup}`;
    const targetBatchId = batchId || batches[0]?.id || '';
    if (rollPrefix && targetBatchId) return `roll:${targetBatchId}:${rollPrefix}`;
    if (batchId) return `batch:${batchId}`;
    return '';
  }, [batchId, rollPrefix, trackGroup, batches]);

  const handleBatchChange = (val: string) => {
    if (!val) {
      setBatchId('');
      setRollPrefix('');
      setTrackGroup('');
      return;
    }
    if (val.startsWith('batch:')) {
      setBatchId(val.slice(6));
      setRollPrefix('');
      setTrackGroup('');
    } else if (val.startsWith('roll:')) {
      const [, bId, rPref] = val.split(':');
      setBatchId(bId || '');
      setRollPrefix(rPref || '');
      setTrackGroup('');
    } else if (val.startsWith('track:')) {
      setTrackGroup(val.slice(6));
      setBatchId('');
      setRollPrefix('');
    }
  };

  const scopedSessions = useMemo(() => {
    return allSessions.filter((s) => {
      if (trackGroup && s.audience !== 'ALL' && s.audience !== trackGroup) return false;
      if (rollPrefix && s.audience !== 'ALL' && s.audience !== `BATCH_${rollPrefix}` && !['CREATIVE_A', 'CREATIVE_B', 'BUSINESS'].includes(s.audience)) {
        return false;
      }
      return true;
    });
  }, [allSessions, trackGroup, rollPrefix]);

  const todaySessions = useMemo(
    () => scopedSessions.filter((s) => toDhakaDateKey(s.sessionDate) === todayStr),
    [scopedSessions, todayStr]
  );

  const upcomingSessions = useMemo(
    () => scopedSessions.filter((s) => toDhakaDateKey(s.sessionDate) >= todayStr && s.classStatus !== 'COMPLETED'),
    [scopedSessions, todayStr]
  );

  const completedSessions = useMemo(
    () => scopedSessions.filter((s) => s.classStatus === 'COMPLETED'),
    [scopedSessions]
  );

  const dateSessions = useMemo(() => {
    if (!startDate) return todaySessions;
    return scopedSessions.filter((s) => {
      const k = toDhakaDateKey(s.sessionDate);
      if (endDate) return k >= startDate && k <= endDate;
      return k === startDate;
    });
  }, [scopedSessions, startDate, endDate, todaySessions]);

  const batchFilterOptions = useMemo(
    () =>
      buildCoordinatorBatchOptions(batches, {
        isBangla,
        allValue: '',
        allLabelBn: 'সকল ব্যাচ ও গ্রুপ',
        allLabelEn: 'All Batches & Groups',
      }),
    [batches, isBangla]
  );

  const displayedSessions = useMemo(() => {
    if (filterTab === 'today') return todaySessions;
    if (filterTab === 'upcoming') return upcomingSessions;
    if (filterTab === 'completed') return completedSessions;
    if (filterTab === 'date') return dateSessions;
    return scopedSessions;
  }, [filterTab, todaySessions, upcomingSessions, completedSessions, dateSessions, scopedSessions]);

  const selectedSession = useMemo(
    () => allSessions.find((s) => s.id === selectedSessionId) || null,
    [allSessions, selectedSessionId]
  );

  const buildExportUrl = (fmt: 'pdf' | 'docx' | 'xlsx' | 'csv') => {
    const targetDate = selectedSession
      ? toDhakaDateKey(selectedSession.sessionDate)
      : filterTab === 'date' && startDate
        ? startDate
        : todayStr;
    const qs = new URLSearchParams({ view: 'daily', date: targetDate || todayStr, export: fmt });
    if (!selectedSessionId) {
      qs.set('allDates', '1');
      qs.set('tab', filterTab);
      if (filterTab === 'date' && endDate) {
        qs.set('endDate', endDate);
      }
    }
    if (search.trim()) qs.set('search', search.trim());
    if (batchId) qs.set('batchId', batchId);
    if (rollPrefix) qs.set('rollPrefix', rollPrefix);
    if (trackGroup) qs.set('trackGroup', trackGroup);
    if (statusFilter) qs.set('status', statusFilter);
    if (selectedSessionId) qs.set('sessionId', selectedSessionId);
    return `/api/v1/attendance?${qs.toString()}`;
  };

  const renderStatusBadge = (row: any) => {
    if (row.isSick) {
      return (
        <span className="px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-200 text-[10.5px] font-bold whitespace-nowrap">
          {isBangla ? 'অসুস্থতায় ছুটি' : 'Sick Leave'}
        </span>
      );
    }
    if (row.attendanceStatus === 'PRESENT') {
      return (
        <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-[#0B4D2C] border border-emerald-200 text-[10.5px] font-bold whitespace-nowrap">
          {isBangla ? 'উপস্থিত' : 'Present'}
        </span>
      );
    }
    if (row.attendanceStatus === 'LATE') {
      return (
        <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200 text-[10.5px] font-bold whitespace-nowrap">
          {isBangla ? 'দেরিতে উপস্থিত' : 'Late'}
        </span>
      );
    }
    if (row.attendanceStatus === 'EXCUSED' || row.isOnLeave) {
      return (
        <span className="px-2.5 py-0.5 rounded-full bg-sky-100 text-sky-800 border border-sky-200 text-[10.5px] font-bold whitespace-nowrap">
          {isBangla ? 'অনুমোদিত ছুটি' : 'Approved Leave'}
        </span>
      );
    }
    if (row.attendanceStatus === 'ABSENT') {
      return (
        <span className="px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-200 text-[10.5px] font-bold whitespace-nowrap">
          {isBangla ? 'অনুপস্থিত' : 'Absent'}
        </span>
      );
    }
    return (
      <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200 text-[10.5px] font-bold whitespace-nowrap">
        {isBangla ? 'হাজিরা বাকি' : 'Not Marked'}
      </span>
    );
  };

  const renderSessionStatusBadge = (sess: any) => {
    const isDone = sess.classStatus === 'COMPLETED';
    const isLive = sess.classStatus === 'IN_PROGRESS' || (Boolean(sess.actualStartedAt) && !sess.actualEndedAt);
    if (isDone) {
      return (
        <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-[#0B4D2C] border border-emerald-200 text-[10.5px] font-bold shrink-0">
          {isBangla ? 'ক্লাস শেষ' : 'Completed'}
        </span>
      );
    }
    if (isLive) {
      return (
        <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200 text-[10.5px] font-bold shrink-0">
          {isBangla ? 'চলমান' : 'Live'}
        </span>
      );
    }
    return (
      <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 text-[10.5px] font-bold shrink-0">
        {isBangla ? 'ক্লাস হয়নি' : 'Pending'}
      </span>
    );
  };

  const handleAdminUnblock = async (studentId: string) => {
    setUnblockingId(studentId);
    try {
      const res = await fetch('/api/v1/attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'unblock_student', studentId }),
      });
      if (res.ok) {
        toast.success(isBangla ? 'শিক্ষার্থীর হাজিরা আনব্লক করা হয়েছে!' : 'Student unblocked!');
        await loadAttendanceData(true);
      } else {
        toast.error('Failed');
      }
    } finally {
      setUnblockingId(null);
    }
  };

  const openClassDetails = (sessId: string) => {
    setSelectedSessionId(sessId);
    setStatusFilter('');
    setSearch('');
  };

  return (
    <DashboardShell>
      <div className="space-y-5">
        {blockedStudents.length > 0 && (
          <div className="glass-3d-bento rounded-2xl p-4 border border-rose-300 bg-rose-50/75 space-y-2.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-extrabold text-rose-800">
                {isBangla
                  ? `শিক্ষক কর্তৃক হাজিরা ব্লককৃত শিক্ষার্থী (${blockedStudents.length} জন)`
                  : `Blocked Students (${blockedStudents.length})`}
              </h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {blockedStudents.map((bs: any) => (
                <div key={bs.id} className="p-3 rounded-xl bg-white border border-rose-200 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900 truncate">
                      {bs.studentIdNumber} • {bs.user?.fullName || '-'}
                    </p>
                    <p className="text-[11px] text-rose-700 truncate">
                      {bs.attendanceBlockReason || (isBangla ? 'অনুপস্থিতির কারণে ব্লক' : 'Blocked')}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={unblockingId === bs.id}
                    onClick={() => handleAdminUnblock(bs.id)}
                    className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white font-bold text-[11px] hover:bg-emerald-700 cursor-pointer shrink-0 disabled:opacity-50"
                  >
                    {unblockingId === bs.id ? '...' : isBangla ? 'আনব্লক' : 'Unblock'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* STAGE 1: ALL CLASSES AS SERIAL BENTO BOXES (NO STUDENT ROSTER UNTIL A CLASS IS CLICKED) */}
        {!selectedSession && (
          <>
            {/* Header */}
            <div className="glass-3d-bento rounded-[26px] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 relative z-20">
              <div className="flex items-center gap-3.5">
                <Iconly3DNavIcon name="scan" isActive size={40} />
                <div>
                  <h1 className="text-xl font-bold text-slate-900 dark:text-white">
                    {isBangla ? 'আজকের ক্লাস ও উপস্থিতি' : "Today's Classes & Attendance"}
                  </h1>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    {isBangla
                      ? 'প্রতিটি ক্লাস বক্স আকারে দেখুন এবং যেকোনো ক্লাসে ক্লিক করে শিক্ষার্থীদের বিস্তারিত ও উপস্থিতি দেখুন'
                      : 'Browse scheduled classes as boxes and tap any class to view full student attendance details'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setQrSessionId(displayedSessions[0]?.id || allSessions[0]?.id || '');
                    setShowAdminQrModal(true);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-[#0B4D2C] text-white text-xs font-bold cursor-pointer hover:bg-[#13884D] transition"
                >
                  {isBangla ? 'লাইভ ক্লাস QR / স্ক্যান' : 'Live QR / Scan'}
                </button>
                <BrandedDateRangePicker
                  startDate={startDate}
                  endDate={endDate}
                  onChange={(s, e) => {
                    setStartDate(s);
                    setEndDate(e);
                    setFilterTab(s ? 'date' : 'today');
                  }}
                />
                <FileDownloadMenu
                  isBangla={isBangla}
                  buildUrl={buildExportUrl}
                  buildCsvUrl={() => buildExportUrl('csv')}
                />
              </div>
            </div>

            {/* 4 Serial Top Filter Boxes + Batch Selector (Matching Teacher "My Classes & Students") */}
            <div className="glass-3d-bento rounded-2xl p-4 space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center text-xs">
                <button
                  type="button"
                  onClick={() => setFilterTab('today')}
                  className={`px-3 py-2.5 rounded-xl border transition cursor-pointer ${
                    filterTab === 'today'
                      ? 'bg-[#0B4D2C] text-white border-[#0B4D2C] shadow-sm'
                      : 'bg-emerald-50 border-emerald-200 text-[#0B4D2C] hover:bg-emerald-100'
                  }`}
                >
                  <span className="block font-bold truncate">{isBangla ? 'আজকের ক্লাস' : "Today's Classes"}</span>
                  <strong className="block text-lg font-black font-numeric mt-0.5">{todaySessions.length}</strong>
                </button>
                <button
                  type="button"
                  onClick={() => setFilterTab('upcoming')}
                  className={`px-3 py-2.5 rounded-xl border transition cursor-pointer ${
                    filterTab === 'upcoming'
                      ? 'bg-sky-700 text-white border-sky-700 shadow-sm'
                      : 'bg-sky-50 border-sky-200 text-sky-900 hover:bg-sky-100'
                  }`}
                >
                  <span className="block font-bold truncate">{isBangla ? 'আসন্ন ক্লাস' : 'Upcoming'}</span>
                  <strong className="block text-lg font-black font-numeric mt-0.5">{upcomingSessions.length}</strong>
                </button>
                <button
                  type="button"
                  onClick={() => setFilterTab('all')}
                  className={`px-3 py-2.5 rounded-xl border transition cursor-pointer ${
                    filterTab === 'all'
                      ? 'bg-slate-800 text-white border-slate-800 shadow-sm'
                      : 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-slate-100'
                  }`}
                >
                  <span className="block font-bold truncate">{isBangla ? 'সকল ক্লাস' : 'All Classes'}</span>
                  <strong className="block text-lg font-black font-numeric mt-0.5">{scopedSessions.length}</strong>
                </button>
                <button
                  type="button"
                  onClick={() => setFilterTab('completed')}
                  className={`px-3 py-2.5 rounded-xl border transition cursor-pointer ${
                    filterTab === 'completed'
                      ? 'bg-amber-600 text-white border-amber-600 shadow-sm'
                      : 'bg-amber-50 border-amber-200 text-amber-900 hover:bg-amber-100'
                  }`}
                >
                  <span className="block font-bold truncate">{isBangla ? 'সম্পন্ন ক্লাস' : 'Completed'}</span>
                  <strong className="block text-lg font-black font-numeric mt-0.5">{completedSessions.length}</strong>
                </button>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2.5 border-t border-emerald-100/80 dark:border-slate-700">
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold text-[#0B4D2C] dark:text-emerald-300">
                  <span>
                    {filterTab === 'date' && startDate
                      ? isBangla
                        ? `তারিখের ক্লাস: ${new Date(startDate + 'T00:00:00').toLocaleDateString('en-GB')}${endDate ? ` — ${new Date(endDate + 'T00:00:00').toLocaleDateString('en-GB')}` : ''} (${displayedSessions.length}টি)`
                        : `Classes on ${startDate}${endDate ? ` — ${endDate}` : ''} (${displayedSessions.length})`
                      : isBangla
                        ? 'যেকোনো ক্লাস বক্সে ক্লিক করে শিক্ষার্থীদের বিস্তারিত ও হাজিরা দেখুন'
                        : 'Click any class box to open student roster and attendance'}
                  </span>
                </div>
                <div className="w-full sm:w-64">
                  <BrandedSelect
                    ariaLabel={isBangla ? 'সকল ব্যাচ ও গ্রুপ' : 'All Batches & Groups'}
                    placeholder={isBangla ? 'সকল ব্যাচ ও গ্রুপ' : 'All Batches & Groups'}
                    value={combinedBatchValue}
                    onChange={handleBatchChange}
                    options={batchFilterOptions}
                  />
                </div>
              </div>
            </div>

            {/* Serial Bento Grid of Classes */}
            {loading && allSessions.length === 0 ? (
              <div className="glass-3d-bento rounded-2xl p-10 text-center text-xs font-semibold text-slate-500">
                {isBangla ? 'ক্লাসের তালিকা লোড হচ্ছে...' : 'Loading classes...'}
              </div>
            ) : displayedSessions.length === 0 ? (
              <div className="glass-3d-bento rounded-2xl p-10 text-center space-y-3 text-xs font-semibold text-slate-500">
                <p>
                  {isBangla
                    ? 'নির্বাচিত ফিল্টার বা তারিখে কোনো ক্লাস নির্ধারিত নেই।'
                    : 'No classes found for the selected tab or date.'}
                </p>
                {filterTab !== 'all' && scopedSessions.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setFilterTab('all')}
                    className="px-4 py-2 rounded-xl bg-[#0B4D2C] text-white font-bold cursor-pointer hover:bg-[#13884D] transition"
                  >
                    {isBangla
                      ? `সকল ক্লাস দেখুন (${scopedSessions.length}টি) →`
                      : `View All Classes (${scopedSessions.length}) →`}
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {displayedSessions.map((sess) => {
                  const formattedDate = new Date(sess.sessionDate).toLocaleDateString('en-GB', {
                    timeZone: 'Asia/Dhaka',
                  });
                  const isDone = sess.classStatus === 'COMPLETED';
                  const durationMin = getSessionDurationMinutes(sess);
                  return (
                    <button
                      key={sess.id}
                      type="button"
                      onClick={() => openClassDetails(sess.id)}
                      className="glass-3d-bento rounded-2xl p-4 text-left hover:border-[#0B4D2C] hover:bg-white/95 dark:hover:bg-slate-800/80 hover:shadow-md transition-colors cursor-pointer flex flex-col justify-between space-y-3"
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="px-2.5 py-0.5 rounded-lg bg-emerald-100/85 text-[#0B4D2C] border border-emerald-200/80 text-[10.5px] font-bold font-numeric">
                            {formatSessionAudienceLabel(
                              sess.audience,
                              { name: sess.batchName, code: sess.batchCode },
                              false
                            )}
                          </span>
                          {renderSessionStatusBadge(sess)}
                        </div>

                        <h2 className="text-sm font-black text-slate-900 dark:text-white line-clamp-1">
                          {isBangla ? sess.subjectName : sess.subjectNameEn}
                        </h2>

                        <div className="space-y-1 text-[11px] text-slate-600 dark:text-slate-300 font-semibold">
                          <p className="truncate">
                            <span className="text-slate-500">{isBangla ? 'শিক্ষক: ' : 'Teacher: '}</span>
                            <span className="font-bold text-slate-800 dark:text-slate-100">{sess.teacherName}</span>
                          </p>
                          <p className="font-numeric">
                            {isBangla ? 'তারিখ: ' : 'Date: '}
                            {formattedDate} • {sess.startTime} – {sess.endTime}
                          </p>
                        </div>
                      </div>

                      <div className="pt-2.5 border-t border-emerald-100/80 dark:border-slate-700 space-y-2">
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="px-2.5 py-0.5 rounded-lg bg-emerald-50 border border-emerald-200 text-[#0B4D2C] font-bold font-numeric">
                            {formatLabLabel(sess.room, isBangla)}
                            {isDone && durationMin != null ? ` • ${durationMin}m` : ''}
                          </span>
                          <span className="font-bold text-[#13884D]">
                            {isBangla ? 'বিস্তারিত →' : 'Open Class →'}
                          </span>
                        </div>
                        {isDone && (
                          <div className="flex flex-wrap gap-2.5 text-[10.5px] font-bold font-numeric">
                            <span className="text-[#0B4D2C]">{isBangla ? 'উপস্থিত' : 'P'}: {sess.presentCount}</span>
                            <span className="text-amber-700">{isBangla ? 'দেরি' : 'L'}: {sess.lateCount}</span>
                            <span className="text-rose-700">{isBangla ? 'অনুপস্থিত' : 'A'}: {sess.absentCount}</span>
                            <span className="text-sky-700">{isBangla ? 'ছুটি' : 'E'}: {sess.excusedCount}</span>
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </>
        )}

        {/* STAGE 2: CLICKED CLASS DETAILS & THAT CLASS'S STUDENTS */}
        {selectedSession && (
          <>
            {/* Top Back Bar & Class Actions */}
            <div className="glass-3d-bento rounded-2xl p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3 relative z-20">
              <button
                type="button"
                onClick={() => {
                  setSelectedSessionId('');
                  setStatusFilter('');
                  setSearch('');
                }}
                className="px-4 py-2 bg-emerald-50 hover:bg-emerald-100 text-[#0B4D2C] border border-emerald-200 rounded-full text-xs font-bold transition flex items-center gap-2 cursor-pointer"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.4" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
                </svg>
                <span>{isBangla ? 'সকল ক্লাসে ফিরুন' : 'Back to All Classes'}</span>
              </button>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setQrSessionId(selectedSession.id);
                    setShowAdminQrModal(true);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-[#0B4D2C] text-white text-xs font-bold cursor-pointer hover:bg-[#13884D] transition"
                >
                  {isBangla ? 'লাইভ ক্লাস QR / স্ক্যান' : 'Live QR / Scan'}
                </button>
                <FileDownloadMenu
                  isBangla={isBangla}
                  buildUrl={buildExportUrl}
                  buildCsvUrl={() => buildExportUrl('csv')}
                />
              </div>
            </div>

            {/* Selected Class Metadata Card (Group, Teacher, Date, Lab, Start-End & Duration) */}
            {(() => {
              const startStr = formatEnglishTime(selectedSession.actualStartedAt);
              const endStr = formatEnglishTime(selectedSession.actualEndedAt);
              const durationMin = getSessionDurationMinutes(selectedSession);
              return (
                <div className="glass-3d-bento rounded-[24px] p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2.5 py-0.5 rounded-lg bg-emerald-100/85 text-[#0B4D2C] border border-emerald-200 text-[11px] font-bold font-numeric">
                          {formatSessionAudienceLabel(
                            selectedSession.audience,
                            { name: selectedSession.batchName, code: selectedSession.batchCode },
                            false
                          )}
                        </span>
                        {renderSessionStatusBadge(selectedSession)}
                      </div>
                      <h1 className="text-xl font-black text-slate-900 dark:text-white pt-1">
                        {isBangla ? selectedSession.subjectName : selectedSession.subjectNameEn}
                      </h1>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
                    <div className="p-3 rounded-xl bg-white/80 dark:bg-slate-800/60 border border-emerald-100 dark:border-slate-700">
                      <span className="text-[10.5px] font-bold text-slate-500 block">{isBangla ? 'শিক্ষকের নাম' : 'Teacher'}</span>
                      <span className="font-extrabold text-slate-900 dark:text-white mt-0.5 block">{selectedSession.teacherName}</span>
                    </div>
                    <div className="p-3 rounded-xl bg-white/80 dark:bg-slate-800/60 border border-emerald-100 dark:border-slate-700">
                      <span className="text-[10.5px] font-bold text-slate-500 block">{isBangla ? 'তারিখ ও সময়সূচি' : 'Date & Schedule'}</span>
                      <span className="font-extrabold font-numeric text-slate-900 dark:text-white mt-0.5 block">
                        {new Date(selectedSession.sessionDate).toLocaleDateString('en-GB', { timeZone: 'Asia/Dhaka' })} • {selectedSession.startTime} – {selectedSession.endTime}
                      </span>
                    </div>
                    <div className="p-3 rounded-xl bg-white/80 dark:bg-slate-800/60 border border-emerald-100 dark:border-slate-700">
                      <span className="text-[10.5px] font-bold text-slate-500 block">{isBangla ? 'ল্যাব নাম্বার' : 'Lab Number'}</span>
                      <span className="font-extrabold font-numeric text-[#0B4D2C] dark:text-emerald-300 mt-0.5 block">
                        {formatLabLabel(selectedSession.room, isBangla)}
                      </span>
                    </div>
                    <div className="p-3 rounded-xl bg-white/80 dark:bg-slate-800/60 border border-emerald-100 dark:border-slate-700">
                      <span className="text-[10.5px] font-bold text-slate-500 block">{isBangla ? 'ক্লাস টাইম (শুরু ও শেষ)' : 'Class Time (Start -> End)'}</span>
                      <span className="font-extrabold font-numeric text-[#0B4D2C] dark:text-emerald-300 mt-0.5 block">
                        {startStr
                          ? `${startStr} → ${endStr || (isBangla ? 'চলমান' : 'Live')}`
                          : isBangla
                            ? 'শুরু হয়নি'
                            : 'Not started'}
                      </span>
                    </div>
                    <div className="p-3 rounded-xl bg-white/80 dark:bg-slate-800/60 border border-emerald-100 dark:border-slate-700">
                      <span className="text-[10.5px] font-bold text-slate-500 block">{isBangla ? 'মোট ক্লাস সময়' : 'Class Duration'}</span>
                      <span className="font-extrabold font-numeric text-[#0B4D2C] dark:text-emerald-300 mt-0.5 block">
                        {durationMin !== null ? (isBangla ? `${durationMin} মিনিট` : `${durationMin} min`) : '—'}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Summary Cards (Click to filter class students) */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
              {[
                { key: '', labelBn: 'মোট শিক্ষার্থী', labelEn: 'Total Students', val: counts.total, tone: 'bg-white/90 text-slate-900 border-emerald-200' },
                { key: 'PRESENT', labelBn: 'উপস্থিত', labelEn: 'Present', val: counts.present, tone: 'bg-emerald-50/90 text-[#0B4D2C] border-emerald-200' },
                { key: 'LATE', labelBn: 'দেরিতে', labelEn: 'Late', val: counts.late, tone: 'bg-amber-50/90 text-amber-800 border-amber-200' },
                { key: 'ABSENT', labelBn: 'অনুপস্থিত', labelEn: 'Absent', val: counts.absent, tone: 'bg-rose-50/90 text-rose-800 border-rose-200' },
                { key: 'SICK', labelBn: 'অসুস্থ', labelEn: 'Sick', val: counts.sick, tone: 'bg-orange-50/90 text-orange-800 border-orange-200' },
                { key: 'LEAVE', labelBn: 'ছুটিতে', labelEn: 'On Leave', val: counts.onLeave, tone: 'bg-sky-50/90 text-sky-800 border-sky-200' },
              ].map((card) => (
                <button
                  key={card.key || 'all'}
                  type="button"
                  onClick={() => setStatusFilter(statusFilter === card.key ? '' : card.key)}
                  className={`p-3.5 rounded-2xl border text-left transition cursor-pointer ${card.tone} ${
                    statusFilter === card.key ? 'ring-2 ring-[#0B4D2C] shadow-md' : 'hover:border-[#0B4D2C]'
                  }`}
                >
                  <span className="text-[11px] font-bold opacity-80 block">
                    {isBangla ? card.labelBn : card.labelEn}
                  </span>
                  <span className="text-xl font-black font-numeric mt-1 block">{card.val}</span>
                </button>
              ))}
            </div>

            {/* Clean Auto-Search + Count */}
            <div className="glass-3d-bento rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-12 gap-2.5 text-xs items-center">
              <div className="relative sm:col-span-10">
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={isBangla ? 'নাম, রোল/ID বা ফোন লিখলেই এই ক্লাসের শিক্ষার্থী অটো সার্চ হবে...' : 'Search student Name, Roll/ID or Phone...'}
                  className="w-full px-3.5 py-2 pr-8 rounded-xl border border-emerald-200/80 dark:border-slate-700 bg-white/85 dark:bg-slate-900/70 outline-none focus:border-[#13884D]"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    aria-label={isBangla ? 'সার্চ মুছুন' : 'Clear search'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 font-bold cursor-pointer"
                  >
                    ×
                  </button>
                )}
              </div>
              <div className="sm:col-span-2 flex items-center justify-center px-2.5 py-2 rounded-xl bg-emerald-50/90 dark:bg-emerald-950/50 border border-emerald-200/80 text-[#0B4D2C] dark:text-emerald-200 font-extrabold font-numeric whitespace-nowrap">
                {students.length} {isBangla ? 'জন' : 'Students'}
              </div>
            </div>

            {/* Class Student Attendance Roster Table */}
            <div className="glass-3d-bento rounded-[26px] overflow-hidden">
              {loading && students.length === 0 ? (
                <div className="p-10 text-center text-xs font-semibold text-slate-500">
                  {isBangla ? 'শিক্ষার্থীদের উপস্থিতির তথ্য লোড হচ্ছে...' : 'Loading attendance roster...'}
                </div>
              ) : students.length === 0 ? (
                <div className="p-10 text-center text-xs font-semibold text-slate-500">
                  {isBangla ? 'নির্বাচিত ফিল্টারে কোনো শিক্ষার্থী পাওয়া যায়নি।' : 'No matching students found for this filter.'}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-emerald-50/70 dark:bg-emerald-950/50 text-slate-700 dark:text-emerald-200 border-b border-emerald-200/60">
                      <tr>
                        <th className="p-3">{isBangla ? 'রোল' : 'Roll'}</th>
                        <th className="p-3">{isBangla ? 'শিক্ষার্থী ও ফোন' : 'Student & Phone'}</th>
                        <th className="p-3 text-center">{isBangla ? 'ব্যাচ' : 'Batch'}</th>
                        <th className="p-3 text-center">{isBangla ? 'উপস্থিতির অবস্থা' : 'Attendance Status'}</th>
                        <th className="p-3">{isBangla ? 'অসুস্থতা / ছুটির কারণ / মন্তব্য' : 'Sick / Leave Reason / Remarks'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-emerald-100/70 dark:divide-emerald-500/15">
                      {students.map((st) => (
                        <tr key={st.id} className="hover:bg-emerald-50/40 dark:hover:bg-slate-800/40">
                          <td className="p-3 font-numeric font-bold text-[#0B4D2C] dark:text-emerald-300">
                            <button
                              type="button"
                              onClick={() =>
                                setDetailStudent({
                                  id: st.id,
                                  studentIdNumber: st.studentIdNumber,
                                  trackGroup: st.trackGroup,
                                  level: st.level,
                                  educationBackground: st.educationBackground,
                                  user: { fullName: st.fullName, phone: st.phone },
                                  batch: { name: st.batchName },
                                })
                              }
                              className="hover:underline cursor-pointer font-bold"
                            >
                              {st.studentIdNumber}
                            </button>
                          </td>
                          <td className="p-3">
                            <button
                              type="button"
                              onClick={() =>
                                setDetailStudent({
                                  id: st.id,
                                  studentIdNumber: st.studentIdNumber,
                                  trackGroup: st.trackGroup,
                                  level: st.level,
                                  educationBackground: st.educationBackground,
                                  user: { fullName: st.fullName, phone: st.phone },
                                  batch: { name: st.batchName },
                                })
                              }
                              className="font-bold text-slate-900 dark:text-white hover:text-[#0B4D2C] hover:underline cursor-pointer text-left"
                            >
                              {st.fullName}
                            </button>
                            <div className="text-[11px] text-slate-500 font-numeric">{st.phone || '—'}</div>
                          </td>
                          <td className="p-3 whitespace-nowrap text-center">
                            <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-[#0B4D2C] border border-emerald-200/70 text-[11px] font-bold font-numeric">
                              {st.rollBatch ? `SBMC ${st.rollBatch}` : st.batchName}
                            </span>
                          </td>
                          <td className="p-3 text-center">{renderStatusBadge(st)}</td>
                          <td className="p-3 text-slate-600 dark:text-slate-300 max-w-xs">
                            {st.reasonText || '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}

        {/* Live QR Projector & Scanner Modal */}
        <AppModal
          open={showAdminQrModal}
          onClose={() => setShowAdminQrModal(false)}
          title={isBangla ? 'লাইভ ক্লাস QR প্রজেক্টর ও শিক্ষার্থী স্ক্যান' : 'Live Attendance QR Projector & Scanner'}
          maxWidthClass="max-w-md"
        >
          <div className="space-y-4 text-xs">
            <div className="flex gap-2">
              <select
                value={qrSessionId || selectedSessionId || allSessions[0]?.id || ''}
                onChange={(e) => setQrSessionId(e.target.value)}
                className="flex-1 px-3 py-2 rounded-xl border border-emerald-200 bg-white font-bold"
              >
                {allSessions.length === 0 ? (
                  <option value="">{isBangla ? 'কোনো প্রকাশিত ক্লাস নেই' : 'No published classes'}</option>
                ) : (
                  allSessions.map((s: any) => (
                    <option key={s.id} value={s.id}>
                      {s.batchCode || s.batchName} • {isBangla ? s.subjectName : s.subjectNameEn} ({s.startTime})
                    </option>
                  ))
                )}
              </select>
              <select
                value={qrDurationSeconds}
                onChange={(e) => setQrDurationSeconds(Number(e.target.value))}
                className="px-2.5 py-2 rounded-xl border border-emerald-200 bg-white font-bold text-[#0B4D2C]"
              >
                {[30, 45, 60, 90, 120, 300].map((sec) => (
                  <option key={sec} value={sec}>
                    {isBangla ? `${sec} সে.` : `${sec}s`}
                  </option>
                ))}
              </select>
            </div>
            {adminQrData ? (
              <div className="flex flex-col items-center p-4 rounded-2xl bg-emerald-50/60 border border-emerald-200 space-y-2">
                <QRCodeSVG value={adminQrData.token} size={180} />
                <p className="font-mono text-[10.5px] break-all text-slate-700 text-center">{adminQrData.token}</p>
                <span className="font-bold text-[#0B4D2C]">
                  {isBangla ? `মেয়াদ: ~${adminQrData.expiresInSeconds} সেকেন্ড` : `Expires ~${adminQrData.expiresInSeconds}s`}
                </span>
              </div>
            ) : (
              <p className="text-center text-slate-500 py-4">{isBangla ? 'QR তৈরির জন্য একটি সেশন বাছাই করুন' : 'Select a class session'}</p>
            )}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const sid = qrSessionId || selectedSessionId || allSessions[0]?.id || '';
                if (!sid || !adminStudentQr.trim()) return;
                const res = await fetch('/api/v1/attendance', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ action: 'mark_by_student_qr', classSessionId: sid, studentQrToken: adminStudentQr.trim() }),
                });
                const json = await res.json();
                if (!res.ok) {
                  toast.error(json.error || 'Failed');
                  return;
                }
                toast.success(`${json.studentName} (${json.studentIdNumber}) Present`);
                setAdminStudentQr('');
                await loadAttendanceData(true);
              }}
              className="flex gap-2 pt-2 border-t border-slate-100"
            >
              <input
                type="text"
                value={adminStudentQr}
                onChange={(e) => setAdminStudentQr(e.target.value)}
                placeholder="SBMC:ID:3901 / 3901"
                className="flex-1 px-3 py-2 rounded-xl border border-emerald-200 bg-white font-mono"
              />
              <button type="submit" className="px-3.5 py-2 rounded-xl bg-[#0B4D2C] text-white font-bold cursor-pointer">
                {isBangla ? 'হাজিরা দিন' : 'Mark'}
              </button>
            </form>
          </div>
        </AppModal>
      </div>

      <StudentDetailsModal student={detailStudent} onClose={() => setDetailStudent(null)} />
    </DashboardShell>
  );
}
