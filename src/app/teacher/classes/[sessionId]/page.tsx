'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import { QRCodeSVG } from 'qrcode.react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { Iconly3DBadge, IconlyVector } from '@/components/icons/IconlyPro';
import { AppModal } from '@/components/ui/AppModal';
import { BrandedSelect } from '@/components/ui/BrandedSelect';
import { formatDawahLabel, formatEnglishLevelLabel, formatSessionAudienceLabel, formatTrackLabel } from '@/lib/group-labels';
import { useLanguage } from '@/contexts/LanguageContext';
import toast from 'react-hot-toast';

export default function TeacherClassDetailPage() {
  const params = useParams<{ sessionId: string }>();
  const sessionId = params?.sessionId || '';
  const { isBangla, d } = useLanguage();

  const [session, setSession] = useState<any>(null);
  const [roster, setRoster] = useState<any[]>([]);
  const [statuses, setStatuses] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [timerBusy, setTimerBusy] = useState(false);

  // QR Attendance state
  const [showQrPanel, setShowQrPanel] = useState(false);
  const [durationValue, setDurationValue] = useState<number>(45);
  const [durationUnit, setDurationUnit] = useState<'SECONDS' | 'MINUTES'>('SECONDS');
  const [generatingQr, setGeneratingQr] = useState(false);
  const [qrData, setQrData] = useState<{ token: string; expiresAt: string; remainingSeconds: number } | null>(null);
  const [studentQrInput, setStudentQrInput] = useState('');
  const [scanningStudentQr, setScanningStudentQr] = useState(false);
  const [savingManual, setSavingManual] = useState(false);

  // Student Details Modal
  const [selectedStudent, setSelectedStudent] = useState<any>(null);
  const [blockModal, setBlockModal] = useState<{ studentId: string; studentName: string; roll: string; reason: string } | null>(null);
  const [blockingBusyId, setBlockingBusyId] = useState<string | null>(null);

  const handleBlockAction = async (studentId: string, action: 'block_student' | 'unblock_student', reason?: string) => {
    setBlockingBusyId(studentId);
    try {
      const res = await fetch('/api/v1/attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, studentId, reason }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || 'Failed');
        return;
      }
      toast.success(
        action === 'block_student'
          ? isBangla ? 'শিক্ষার্থীর হাজিরা ব্লক করা হয়েছে।' : 'Student attendance blocked.'
          : isBangla ? 'শিক্ষার্থীর হাজিরা আনব্লক করা হয়েছে।' : 'Student attendance unblocked.'
      );
      setBlockModal(null);
      setRoster((prev) =>
        prev.map((st) =>
          st.id === studentId
            ? {
                ...st,
                attendanceBlocked: action === 'block_student',
                attendanceBlockReason: action === 'block_student' ? reason || 'অনুপস্থিতির কারণে হাজিরা ব্লক' : null,
              }
            : st
        )
      );
    } finally {
      setBlockingBusyId(null);
    }
  };
  const [studentHistory, setStudentHistory] = useState<any>(null);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const loadSessionData = async () => {
    if (!sessionId) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/v1/attendance?sessionId=${sessionId}`, { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        setSession(json.session || null);
        setRoster(json.roster || []);
        const map: Record<string, string> = {};
        for (const st of json.roster || []) {
          map[st.id] = st.attendances?.[0]?.status || 'PRESENT';
        }
        setStatuses(map);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSessionData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId]);

  useEffect(() => {
    if (!qrData) return;
    const id = setInterval(() => {
      setQrData((prev) => {
        if (!prev) return null;
        const left = Math.max(0, Math.round((new Date(prev.expiresAt).getTime() - Date.now()) / 1000));
        return left <= 0 ? null : { ...prev, remainingSeconds: left };
      });
    }, 1000);
    return () => clearInterval(id);
  }, [qrData?.token]);

  const handleClassTimer = async (action: 'start_class' | 'finish_class') => {
    if (!sessionId) return;
    setTimerBusy(true);
    try {
      const res = await fetch('/api/v1/routines', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, sessionId }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || 'Failed');
        return;
      }
      toast.success(
        action === 'start_class'
          ? isBangla ? 'ক্লাস শুরু হয়েছে!' : 'Class started!'
          : isBangla ? `ক্লাস সমাপ্ত! (${d(json.session?.actualDurationMinutes || 0)} মিনিট)` : 'Class finished!'
      );
      await loadSessionData();
    } finally {
      setTimerBusy(false);
    }
  };

  const handleGenerateQr = async () => {
    const rawNum = Math.max(1, Number(durationValue || 45));
    const totalSeconds = Math.min(3600, Math.max(10, durationUnit === 'MINUTES' ? rawNum * 60 : rawNum));
    setGeneratingQr(true);
    try {
      const res = await fetch(`/api/v1/attendance?qrForSession=${sessionId}&durationSeconds=${totalSeconds}`, {
        cache: 'no-store',
      });
      const qJson = await res.json();
      if (!res.ok) {
        toast.error(qJson.error || 'Failed to generate QR');
        return;
      }
      setQrData({
        token: qJson.token,
        expiresAt: qJson.expiresAt,
        remainingSeconds: qJson.expiresInSeconds || totalSeconds,
      });
      toast.success(isBangla ? 'নতুন কিউআর কোড তৈরি হয়েছে!' : 'QR generated!');
    } finally {
      setGeneratingQr(false);
    }
  };

  const handleScanStudentIdQr = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentQrInput.trim()) return;
    setScanningStudentQr(true);
    try {
      const res = await fetch('/api/v1/attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'mark_by_student_qr',
          classSessionId: sessionId,
          studentQrToken: studentQrInput.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || 'Failed');
        return;
      }
      toast.success(
        isBangla
          ? `${json.studentName} (${json.studentIdNumber}) উপস্থিত মার্ক হয়েছে!`
          : `Marked ${json.studentName} Present!`
      );
      setStudentQrInput('');
      await loadSessionData();
    } finally {
      setScanningStudentQr(false);
    }
  };

  const handleSaveManual = async () => {
    if (roster.length === 0) return;
    setSavingManual(true);
    try {
      const entries = roster.map((st) => ({ studentId: st.id, status: statuses[st.id] || 'PRESENT' }));
      const res = await fetch('/api/v1/attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'mark_manual', classSessionId: sessionId, entries }),
      });
      if (res.ok) {
        toast.success(isBangla ? 'হাজিরা সংরক্ষিত হয়েছে!' : 'Attendance saved!');
        await loadSessionData();
      } else {
        toast.error('Failed to save attendance.');
      }
    } finally {
      setSavingManual(false);
    }
  };

  const handleOpenStudent = async (st: any) => {
    setSelectedStudent(st);
    setStudentHistory(null);
    setLoadingHistory(true);
    try {
      const res = await fetch(`/api/v1/students/${st.id}/history`, { cache: 'no-store' });
      if (res.ok) setStudentHistory(await res.json());
    } finally {
      setLoadingHistory(false);
    }
  };

  const displayedRoster = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return roster;
    return roster.filter(
      (st) =>
        String(st.studentIdNumber || '').toLowerCase().includes(q) ||
        String(st.user?.fullName || '').toLowerCase().includes(q)
    );
  }, [roster, search]);

  const counts = useMemo(() => {
    const c = { PRESENT: 0, ABSENT: 0, EXCUSED: 0, LATE: 0 };
    for (const st of roster) {
      const val = (statuses[st.id] || 'PRESENT') as keyof typeof c;
      if (val in c) c[val] += 1;
    }
    return c;
  }, [roster, statuses]);

  const getStatusSelectClass = (statusVal: string) => {
    if (statusVal === 'PRESENT') return 'bg-emerald-50 text-emerald-700 border-emerald-300';
    if (statusVal === 'ABSENT') return 'bg-rose-50 text-rose-700 border-rose-300';
    if (statusVal === 'EXCUSED') return 'bg-amber-50 text-amber-700 border-amber-300';
    if (statusVal === 'LATE') return 'bg-sky-50 text-sky-700 border-sky-300';
    return 'bg-white text-slate-800 border-slate-200';
  };

  return (
    <DashboardShell>
      <div className="space-y-5 max-w-6xl mx-auto">
        {loading ? (
          <div className="glass-3d-bento rounded-[26px] p-8 text-center text-xs text-slate-500">
            {isBangla ? 'ক্লাস ও হাজিরার তথ্য লোড হচ্ছে...' : 'Loading class details...'}
          </div>
        ) : !session ? (
          <div className="glass-3d-bento rounded-[26px] p-8 text-center text-xs text-slate-500">
            {isBangla ? 'ক্লাস পাওয়া যায়নি।' : 'Class session not found.'}
          </div>
        ) : (
          <>
            {/* Class Full Details + Start/Finish Timer */}
            <div className="glass-3d-bento rounded-[26px] p-5 space-y-4">
              <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                <div className="flex items-start gap-3.5">
                  <Iconly3DBadge name="calendar" tone="emerald" size="lg" />
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-lg bg-[#0B4D2C] text-white text-[11px] font-bold">
                        {formatSessionAudienceLabel(session.audience, session.batch, isBangla)}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-[#0B4D2C] text-[11px] font-bold">
                        {isBangla ? `শিক্ষার্থী: ${d(roster.length)} জন` : `Students: ${roster.length}`}
                      </span>
                      {session.actualDurationMinutes != null && (
                        <span className="px-2.5 py-0.5 rounded-full bg-sky-100 text-sky-800 text-[11px] font-bold font-numeric">
                          {isBangla ? `সময়কাল: ${d(session.actualDurationMinutes)} মিনিট` : `Duration: ${session.actualDurationMinutes}m`}
                        </span>
                      )}
                    </div>
                    <h1 className="text-lg sm:text-xl font-extrabold text-[#0B4D2C]">
                      {formatSessionAudienceLabel(session.audience, session.batch, isBangla)}
                    </h1>
                    <p className="text-xs text-slate-600 font-numeric font-semibold">
                      {d(new Date(session.sessionDate).toISOString().slice(0, 10))} • {session.startTime} – {session.endTime} •{' '}
                      {(() => {
                        const m = String(session.room || '').replace(/[০-৯]/g, (c) => String('০১২৩৪৫৬৭৮৯'.indexOf(c))).match(/(\d+)/);
                        return m ? (isBangla ? `ল্যাব নং ${d(m[1])}` : `Lab ${m[1]}`) : session.room;
                      })()}
                    </p>
                    {session.instructions && (
                      <div className="mt-2 px-3 py-2 rounded-xl bg-emerald-50/85 border border-emerald-200 text-xs text-[#0B4D2C]">
                        <span className="font-bold">{isBangla ? 'অ্যাডমিনের নির্দেশনা: ' : 'Admin Note: '}</span>
                        <span>{session.instructions}</span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {!session.actualStartedAt ? (
                    <button
                      type="button"
                      disabled={timerBusy}
                      onClick={() => handleClassTimer('start_class')}
                      className="px-4 py-2.5 rounded-xl bg-[#0B4D2C] text-white text-xs font-bold hover:bg-[#13884D] cursor-pointer"
                    >
                      {isBangla ? 'ক্লাস শুরু করুন' : 'Start Class'}
                    </button>
                  ) : !session.actualEndedAt ? (
                    <button
                      type="button"
                      disabled={timerBusy}
                      onClick={() => handleClassTimer('finish_class')}
                      className="px-4 py-2.5 rounded-xl bg-amber-600 text-white text-xs font-bold hover:bg-amber-700 cursor-pointer"
                    >
                      {isBangla ? 'ক্লাস সমাপ্ত করুন' : 'Finish Class'}
                    </button>
                  ) : (
                    <span className="px-3.5 py-2 rounded-xl bg-emerald-100 text-[#0B4D2C] text-xs font-bold">
                      {isBangla ? 'ক্লাস সম্পন্ন হয়েছে' : 'Completed'}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowQrPanel((v) => !v)}
                    className="px-4 py-2.5 rounded-xl bg-emerald-50 border border-emerald-300 text-[#0B4D2C] text-xs font-bold hover:bg-emerald-100 cursor-pointer"
                  >
                    {showQrPanel ? (isBangla ? 'কিউআর বন্ধ করুন' : 'Hide QR') : isBangla ? 'লাইভ কিউআর হাজিরা' : 'Live QR Attendance'}
                  </button>
                </div>
              </div>

              {/* Optional Collapsible QR Generator & Scanner */}
              {showQrPanel && (
                <div className="pt-4 border-t border-emerald-100 grid grid-cols-1 md:grid-cols-2 gap-4 items-center text-xs">
                  <div className="p-4 rounded-2xl bg-[#F3F7F5] border border-emerald-100 space-y-3">
                    <label className="block font-bold text-[#0B4D2C]">
                      {isBangla ? 'কিউআর কোডের মেয়াদ:' : 'QR Validity:'}
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={1}
                        max={durationUnit === 'MINUTES' ? 60 : 3600}
                        value={durationValue}
                        onChange={(e) => setDurationValue(Math.max(1, Number(e.target.value)))}
                        className="w-24 px-3 py-2 rounded-xl border border-emerald-200 bg-white font-mono font-bold outline-none"
                      />
                      <div className="flex-1">
                        <BrandedSelect
                          value={durationUnit}
                          onChange={(val) => setDurationUnit(val as 'SECONDS' | 'MINUTES')}
                          ariaLabel="Unit"
                          options={[
                            { value: 'SECONDS', label: isBangla ? 'সেকেন্ড' : 'Seconds' },
                            { value: 'MINUTES', label: isBangla ? 'মিনিট' : 'Minutes' },
                          ]}
                        />
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={generatingQr}
                      onClick={handleGenerateQr}
                      className="w-full py-2.5 rounded-xl bg-[#0B4D2C] text-white font-bold hover:bg-[#13884D] cursor-pointer"
                    >
                      {generatingQr ? (isBangla ? 'তৈরি হচ্ছে...' : 'Generating...') : isBangla ? 'কিউআর কোড তৈরি করুন' : 'Generate QR Code'}
                    </button>
                    <form onSubmit={handleScanStudentIdQr} className="flex gap-1.5 pt-2 border-t border-emerald-200/60">
                      <input
                        type="text"
                        value={studentQrInput}
                        onChange={(e) => setStudentQrInput(e.target.value)}
                        placeholder="SBMC:ID:3901 / 3901"
                        className="flex-1 px-3 py-2 rounded-xl border border-emerald-200 bg-white font-mono outline-none"
                      />
                      <button
                        type="submit"
                        disabled={scanningStudentQr}
                        className="px-3.5 py-2 rounded-xl bg-[#0B4D2C] text-white font-bold cursor-pointer"
                      >
                        {isBangla ? 'মার্ক' : 'Mark'}
                      </button>
                    </form>
                  </div>

                  <div className="flex flex-col items-center justify-center p-4 rounded-2xl bg-white border border-emerald-100 min-h-[200px]">
                    {qrData ? (
                      <div className="flex flex-col items-center space-y-2 text-center">
                        <QRCodeSVG value={qrData.token} size={170} />
                        <span className="px-3 py-1 rounded-full bg-emerald-100 text-[#0B4D2C] font-extrabold font-numeric">
                          {isBangla ? `অবশিষ্ট: ${d(qrData.remainingSeconds)} সে.` : `Expires in: ${qrData.remainingSeconds}s`}
                        </span>
                      </div>
                    ) : (
                      <p className="text-slate-500 text-center">
                        {isBangla ? 'কিউআর কোড দেখতে "কিউআর কোড তৈরি করুন" বাটনে ক্লিক করুন।' : 'Click Generate QR Code to display QR.'}
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Attendance Roster with Previous Absent Details */}
            <div className="glass-3d-bento rounded-[26px] p-5 space-y-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-base font-extrabold text-[#0B4D2C] flex items-center gap-2">
                    <IconlyVector name="users" size={18} className="text-[#13884D]" />
                    <span>{isBangla ? 'শিক্ষার্থীর হাজিরা' : 'Student Attendance'}</span>
                  </h2>
                  <span className="px-3 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-[#0B4D2C] text-xs font-black font-numeric">
                    {isBangla ? `${d(displayedRoster.length)} জন` : `${displayedRoster.length} Students`}
                  </span>
                </div>

                <div className="grid grid-cols-4 gap-2 sm:gap-3 text-center text-xs">
                  <div className="px-3 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900">
                    <span className="block font-bold text-[11px] sm:text-xs">{isBangla ? 'উপস্থিত' : 'Present'}</span>
                    <strong className="block font-numeric text-sm sm:text-base font-black mt-0.5">{d(counts.PRESENT)}</strong>
                  </div>
                  <div className="px-3 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-900">
                    <span className="block font-bold text-[11px] sm:text-xs">{isBangla ? 'অনুপস্থিত' : 'Absent'}</span>
                    <strong className="block font-numeric text-sm sm:text-base font-black mt-0.5">{d(counts.ABSENT)}</strong>
                  </div>
                  <div className="px-3 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900">
                    <span className="block font-bold text-[11px] sm:text-xs">{isBangla ? 'ছুটি' : 'Excused'}</span>
                    <strong className="block font-numeric text-sm sm:text-base font-black mt-0.5">{d(counts.EXCUSED)}</strong>
                  </div>
                  <div className="px-3 py-2.5 rounded-xl bg-sky-50 border border-sky-200 text-sky-900">
                    <span className="block font-bold text-[11px] sm:text-xs">{isBangla ? 'বিলম্ব' : 'Late'}</span>
                    <strong className="block font-numeric text-sm sm:text-base font-black mt-0.5">{d(counts.LATE)}</strong>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 w-full justify-between sm:justify-end pt-1">
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={isBangla ? 'রোল বা নাম খুঁজুন...' : 'Search roll or name...'}
                    className="flex-1 sm:w-52 px-3.5 py-2 rounded-xl border border-emerald-200 bg-white text-xs outline-none focus:border-[#0B4D2C]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const next: Record<string, string> = {};
                      for (const st of roster) next[st.id] = 'PRESENT';
                      setStatuses(next);
                    }}
                    className="px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-800 text-xs font-bold cursor-pointer"
                  >
                    {isBangla ? 'সবাই উপস্থিত' : 'All Present'}
                  </button>
                  <button
                    type="button"
                    disabled={savingManual}
                    onClick={handleSaveManual}
                    className="px-4 py-2 rounded-xl bg-[#0B4D2C] text-white text-xs font-bold hover:bg-[#13884D] cursor-pointer disabled:opacity-50"
                  >
                    {savingManual ? (isBangla ? 'সংরক্ষণ হচ্ছে...' : 'Saving...') : isBangla ? 'হাজিরা সংরক্ষণ' : 'Save Attendance'}
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto max-h-[560px] modal-scroll-clean rounded-2xl border border-emerald-100">
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#EAF7EE] text-[#0B4D2C] font-extrabold sticky top-0 z-10">
                    <tr>
                      <th className="p-3">{isBangla ? 'রোল' : 'Roll'}</th>
                      <th className="p-3">{isBangla ? 'শিক্ষার্থীর নাম ও পূর্বের অনুপস্থিতি' : 'Student & Prior Absences'}</th>
                      <th className="p-3">{isBangla ? 'হাজিরা' : 'Status'}</th>
                      <th className="p-3 text-right">{isBangla ? 'বিস্তারিত' : 'Details'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-emerald-100/70 bg-white/85">
                    {displayedRoster.map((st) => {
                      const val = statuses[st.id] || 'PRESENT';
                      const prevAbs = st.previousAbsentCount || 0;
                      return (
                        <tr key={st.id} className="hover:bg-emerald-50/40">
                          <td className="p-3 font-mono font-bold text-[#0B4D2C]">{st.studentIdNumber}</td>
                          <td className="p-3">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="font-bold text-slate-900">{st.user?.fullName}</p>
                              {st.attendanceBlocked && (
                                <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-bold">
                                  {isBangla ? 'হাজিরা ব্লকড' : 'Blocked'}
                                </span>
                              )}
                            </div>
                            {st.attendanceBlocked && st.attendanceBlockReason && (
                              <p className="text-[10px] text-rose-700 mt-0.5">{st.attendanceBlockReason}</p>
                            )}
                            <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                              {formatTrackLabel(st.trackGroup, null, isBangla) && (
                                <span className="text-[10px] font-semibold text-slate-500">
                                  {formatTrackLabel(st.trackGroup, null, isBangla)}
                                </span>
                              )}
                              {prevAbs > 0 && (
                                <span className="px-2 py-0.5 rounded-full bg-rose-50 border border-rose-200 text-rose-700 text-[10px] font-bold font-numeric">
                                  {isBangla ? `আগে ${d(prevAbs)} দিন অনুপস্থিত` : `${prevAbs} prior absent`}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="p-3">
                            <select
                              value={val}
                              onChange={(e) => setStatuses({ ...statuses, [st.id]: e.target.value })}
                              className={`px-2.5 py-1.5 rounded-xl border font-bold text-xs outline-none cursor-pointer ${getStatusSelectClass(val)}`}
                            >
                              <option value="PRESENT">{isBangla ? 'উপস্থিত' : 'Present'}</option>
                              <option value="ABSENT">{isBangla ? 'অনুপস্থিত' : 'Absent'}</option>
                              <option value="EXCUSED">{isBangla ? 'ছুটি' : 'Excused'}</option>
                              <option value="LATE">{isBangla ? 'বিলম্ব' : 'Late'}</option>
                            </select>
                          </td>
                          <td className="p-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              {st.attendanceBlocked ? (
                                <button
                                  type="button"
                                  disabled={blockingBusyId === st.id}
                                  onClick={() => handleBlockAction(st.id, 'unblock_student')}
                                  className="px-2.5 py-1.5 rounded-xl bg-emerald-600 text-white text-[11px] font-bold hover:bg-emerald-700 cursor-pointer disabled:opacity-50"
                                >
                                  {isBangla ? 'আনব্লক করুন' : 'Unblock'}
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  disabled={blockingBusyId === st.id}
                                  onClick={() =>
                                    setBlockModal({
                                      studentId: st.id,
                                      studentName: st.user?.fullName || '',
                                      roll: st.studentIdNumber,
                                      reason:
                                        prevAbs >= 2
                                          ? isBangla
                                            ? `পরপর ${d(prevAbs)} ক্লাসে অনুপস্থিতির কারণে হাজিরা ব্লক`
                                            : `Blocked due to ${prevAbs} absences`
                                          : isBangla
                                          ? 'অনুপস্থিতির কারণে সাময়িকভাবে হাজিরা ব্লক'
                                          : 'Temporarily blocked by teacher',
                                    })
                                  }
                                  className="px-2.5 py-1.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-bold hover:bg-rose-100 cursor-pointer disabled:opacity-50"
                                >
                                  {isBangla ? 'ব্লক করুন' : 'Block'}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleOpenStudent(st)}
                                className="px-2.5 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-[#0B4D2C] text-[11px] font-bold hover:bg-emerald-100 cursor-pointer"
                              >
                                {isBangla ? 'বিস্তারিত' : 'Details'}
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Block Attendance Modal */}
      <AppModal
        open={Boolean(blockModal)}
        onClose={() => setBlockModal(null)}
        title={isBangla ? 'শিক্ষার্থীর হাজিরা ব্লক করুন' : 'Block Student Attendance'}
        subtitle={blockModal ? `${blockModal.roll} • ${blockModal.studentName}` : ''}
        maxWidthClass="max-w-md"
      >
        {blockModal && (
          <div className="space-y-3 text-xs">
            <p className="text-slate-600">
              {isBangla
                ? 'ব্লক করা থাকলে শিক্ষার্থী নিজে QR স্ক্যান করে হাজিরা দিতে পারবে না। শিক্ষক বা অ্যাডমিন যেকোনো সময় আনব্লক করতে পারবেন।'
                : 'Blocked students cannot submit QR attendance until unblocked by a teacher or admin.'}
            </p>
            <div>
              <label className="block font-bold text-[#0B4D2C] mb-1">
                {isBangla ? 'ব্লক করার কারণ' : 'Block Reason'}
              </label>
              <input
                type="text"
                value={blockModal.reason}
                onChange={(e) => setBlockModal({ ...blockModal, reason: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-emerald-200 bg-white outline-none focus:border-[#0B4D2C]"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setBlockModal(null)}
                className="px-3.5 py-2 rounded-xl border border-slate-200 text-slate-600 font-bold cursor-pointer"
              >
                {isBangla ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={blockingBusyId === blockModal.studentId}
                onClick={() => handleBlockAction(blockModal.studentId, 'block_student', blockModal.reason)}
                className="px-4 py-2 rounded-xl bg-rose-600 text-white font-bold hover:bg-rose-700 cursor-pointer disabled:opacity-50"
              >
                {blockingBusyId === blockModal.studentId
                  ? isBangla ? 'ব্লক হচ্ছে...' : 'Blocking...'
                  : isBangla ? 'নিশ্চিত ব্লক করুন' : 'Confirm Block'}
              </button>
            </div>
          </div>
        )}
      </AppModal>

      {/* Student Details Popup */}
      <AppModal
        open={Boolean(selectedStudent)}
        onClose={() => setSelectedStudent(null)}
        title={selectedStudent ? `${selectedStudent.studentIdNumber} — ${selectedStudent.user?.fullName}` : ''}
        subtitle={
          selectedStudent
            ? [
                formatTrackLabel(selectedStudent.trackGroup, null, isBangla),
                formatEnglishLevelLabel(selectedStudent.level, null, isBangla),
                formatDawahLabel(selectedStudent.educationBackground, null, isBangla),
              ]
                .filter(Boolean)
                .join(' • ')
            : ''
        }
        maxWidthClass="max-w-lg"
      >
        {loadingHistory ? (
          <p className="text-xs text-slate-500 py-6 text-center">{isBangla ? 'তথ্য লোড হচ্ছে...' : 'Loading...'}</p>
        ) : studentHistory ? (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200">
                <span className="text-[10.5px] text-slate-600 block">{isBangla ? 'উপস্থিতি' : 'Attendance'}</span>
                <strong className="text-sm font-black font-numeric text-[#0B4D2C]">
                  {d(studentHistory.summary?.attendancePercentage ?? 0)}%
                </strong>
              </div>
              <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200">
                <span className="text-[10.5px] text-slate-600 block">{isBangla ? 'মোট অনুপস্থিত' : 'Absences'}</span>
                <strong className="text-sm font-black font-numeric text-rose-700">
                  {d(selectedStudent?.previousAbsentCount || 0)}
                </strong>
              </div>
              <div className="p-2.5 rounded-xl bg-sky-50 border border-sky-200">
                <span className="text-[10.5px] text-slate-600 block">{isBangla ? 'ফোন' : 'Phone'}</span>
                <strong className="text-[11px] font-numeric text-sky-900">{selectedStudent?.user?.phone || '—'}</strong>
              </div>
            </div>
            {(studentHistory.attendanceHistory || []).length > 0 && (
              <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                <p className="font-bold text-[#0B4D2C]">{isBangla ? 'সাম্প্রতিক হাজিরার ইতিহাস:' : 'Recent Attendance:'}</p>
                {studentHistory.attendanceHistory.slice(0, 12).map((a: any) => (
                  <div key={a.id} className="p-2 rounded-xl bg-[#F3F7F5] border border-emerald-100 flex items-center justify-between">
                    <span className="truncate">{a.classSession?.subject?.nameBn || a.classSession?.subject?.name}</span>
                    <span className="font-bold font-numeric shrink-0">{a.status}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : null}
      </AppModal>
    </DashboardShell>
  );
}
