'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { AppModal } from '@/components/ui/AppModal';
import { BrandedSelect } from '@/components/ui/BrandedSelect';
import { formatSessionAudienceLabel, inferRollBatchNumber } from '@/lib/group-labels';
import Link from 'next/link';
import { useLanguage } from '@/contexts/LanguageContext';
import toast from 'react-hot-toast';

export default function TeacherAttendancePage() {
  const { isBangla, d } = useLanguage();
  const [sessions, setSessions] = useState<any[]>([]);
  const [batches, setBatches] = useState<any[]>([]);
  const [attTab, setAttTab] = useState<'live' | 'history'>('live');
  const [batchFilter, setBatchFilter] = useState('ALL');
  const [selectedSessionId, setSelectedSessionId] = useState('');

  // On-demand QR configuration (NO auto-generation on load; never repeats!)
  const [durationValue, setDurationValue] = useState<number>(45);
  const [durationUnit, setDurationUnit] = useState<'SECONDS' | 'MINUTES'>('SECONDS');
  const [generatingQr, setGeneratingQr] = useState(false);
  const [qrData, setQrData] = useState<{ token: string; expiresAt: string; remainingSeconds: number } | null>(null);

  const [timerBusy, setTimerBusy] = useState(false);
  const [roster, setRoster] = useState<any[]>([]);
  const [statuses, setStatuses] = useState<Record<string, string>>({});
  const [rosterSearch, setRosterSearch] = useState('');
  const [onlyBlocked, setOnlyBlocked] = useState(false);
  const [studentQrInput, setStudentQrInput] = useState('');
  const [scanningStudentQr, setScanningStudentQr] = useState(false);
  const [savingManual, setSavingManual] = useState(false);
  const [correctionModal, setCorrectionModal] = useState<{ studentName: string; roll: string; logs: any[] } | null>(null);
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
          ? isBangla ? 'শিক্ষার্থীর হাজিরা সাময়িকভাবে ব্লক করা হয়েছে।' : 'Student attendance blocked.'
          : isBangla ? 'শিক্ষার্থীর হাজিরা আনব্লক করা হয়েছে।' : 'Student attendance unblocked.'
      );
      setBlockModal(null);
      await loadRoster(selectedSessionId);
    } finally {
      setBlockingBusyId(null);
    }
  };

  useEffect(() => {
    fetch('/api/v1/routines', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        const list = (j?.sessions || []).filter((s: any) => s.approvalStatus === 'PUBLISHED');
        setSessions(list);
        setBatches(j?.batches || []);
        const urlSid =
          typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('sessionId') || '' : '';
        if (urlSid && list.some((s: any) => s.id === urlSid)) {
          setSelectedSessionId(urlSid);
        } else if (list[0]) {
          setSelectedSessionId(list[0].id);
        }
      });
  }, []);

  const loadRoster = async (sid: string) => {
    if (!sid) return;
    const rRes = await fetch(`/api/v1/attendance?sessionId=${sid}`, { cache: 'no-store' });
    if (rRes.ok) {
      const rJson = await rRes.json();
      setRoster(rJson.roster || []);
      const map: Record<string, string> = {};
      for (const st of rJson.roster || []) {
        map[st.id] = st.attendances?.[0]?.status || 'PRESENT';
      }
      setStatuses(map);
    }
  };

  useEffect(() => {
    setQrData(null);
    if (selectedSessionId) {
      loadRoster(selectedSessionId);
    }
  }, [selectedSessionId]);

  useEffect(() => {
    if (!qrData) return;
    const id = setInterval(() => {
      setQrData((prev) => {
        if (!prev) return null;
        const left = Math.max(0, Math.round((new Date(prev.expiresAt).getTime() - Date.now()) / 1000));
        if (left <= 0) {
          return null;
        }
        return { ...prev, remainingSeconds: left };
      });
    }, 1000);
    return () => clearInterval(id);
  }, [qrData?.token]);

  const handleGenerateQr = async () => {
    if (!selectedSessionId) {
      toast.error(isBangla ? 'প্রথমে একটি ক্লাস সেশন নির্বাচন করুন।' : 'Select a class session first.');
      return;
    }
    const rawNum = Math.max(1, Number(durationValue || 45));
    const totalSeconds = Math.min(3600, Math.max(10, durationUnit === 'MINUTES' ? rawNum * 60 : rawNum));
    setGeneratingQr(true);
    try {
      const res = await fetch(
        `/api/v1/attendance?qrForSession=${selectedSessionId}&durationSeconds=${totalSeconds}`,
        { cache: 'no-store' }
      );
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
      toast.success(isBangla ? 'নতুন অনন্য কিউআর কোড তৈরি হয়েছে!' : 'New unique QR generated!');
    } finally {
      setGeneratingQr(false);
    }
  };

  const batchOptions = useMemo(() => {
    const opts: { value: string; label: string }[] = [
      { value: 'ALL', label: isBangla ? 'সকল ব্যাচ' : 'All Batches' },
    ];
    const seenLabels = new Set<string>();
    for (const b of batches) {
      if (b?.id && b?.name) {
        opts.push({ value: b.id, label: b.name });
        seenLabels.add(String(b.name).toLowerCase());
      }
    }
    const rollNums = new Set<string>();
    for (const b of batches) {
      for (const rb of b?.rollBatches || []) {
        const num = String(rb?.batchNumber || '');
        if (/^\d{2}$/.test(num)) rollNums.add(num);
      }
      for (const st of b?.students || []) {
        const num = String(st?.studentIdNumber || '').slice(0, 2);
        if (/^\d{2}$/.test(num)) rollNums.add(num);
      }
    }
    for (const num of Array.from(rollNums).sort()) {
      const label = `SBMC ${num}`;
      if (!seenLabels.has(label.toLowerCase())) {
        opts.push({ value: `BATCH_${num}`, label });
      }
    }
    const cycleMatch = String(batches[0]?.name || '').match(/\(([^)]+)\)/);
    const cycleSuffix = cycleMatch ? ` (${cycleMatch[1]})` : '';
    opts.push(
      { value: 'CREATIVE_A', label: `Creative A${cycleSuffix}` },
      { value: 'CREATIVE_B', label: `Creative B${cycleSuffix}` },
      { value: 'BUSINESS', label: `Business${cycleSuffix}` }
    );
    return opts;
  }, [batches, isBangla]);

  const filteredSessions = useMemo(() => {
    const valid = sessions.filter((x) => x.classStatus !== 'CANCELLED');
    if (batchFilter === 'ALL') return valid;
    if (batchFilter === 'CREATIVE_A' || batchFilter === 'CREATIVE_B' || batchFilter === 'BUSINESS') {
      return valid.filter((x) => x.audience === batchFilter || x.audience === 'ALL');
    }
    if (batchFilter.startsWith('BATCH_')) {
      const batchNum = batchFilter.replace('BATCH_', '');
      return valid.filter((x) => {
        if (x.audience === batchFilter || x.audience === 'ALL') return true;
        if (x.audience === 'CREATIVE_A' || x.audience === 'CREATIVE_B' || x.audience === 'BUSINESS') return true;
        return String(x.batch?.name || '').includes(batchNum) || String(x.batch?.code || '').includes(batchNum);
      });
    }
    return valid.filter((x) => x.batchId === batchFilter);
  }, [sessions, batchFilter]);

  const completedHistorySessions = useMemo(
    () =>
      filteredSessions
        .filter((x) => x.classStatus === 'COMPLETED')
        .sort((a, b) => new Date(b.sessionDate).getTime() - new Date(a.sessionDate).getTime()),
    [filteredSessions]
  );

  const activeSession = filteredSessions.find((s) => s.id === selectedSessionId) || filteredSessions[0] || null;

  const handleSessionTimer = async (action: 'start_class' | 'finish_class') => {
    if (!selectedSessionId) return;
    setTimerBusy(true);
    try {
      const res = await fetch('/api/v1/routines', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, sessionId: selectedSessionId }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || 'Failed');
        return;
      }
      setSessions((prev) => prev.map((s) => (s.id === selectedSessionId ? { ...s, ...json.session } : s)));
      toast.success(
        action === 'start_class'
          ? isBangla
            ? 'ক্লাস শুরু হয়েছে!'
            : 'Class started!'
          : isBangla
          ? `ক্লাস সমাপ্ত! সময়কাল: ${d(json.session?.actualDurationMinutes || 0)} মিনিট`
          : `Class finished! Duration: ${json.session?.actualDurationMinutes || 0} mins`
      );
    } finally {
      setTimerBusy(false);
    }
  };

  const handleScanStudentIdQr = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSessionId || !studentQrInput.trim()) return;
    setScanningStudentQr(true);
    try {
      const res = await fetch('/api/v1/attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'mark_by_student_qr',
          classSessionId: selectedSessionId,
          studentQrToken: studentQrInput.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || 'Failed to mark attendance');
        return;
      }
      toast.success(
        isBangla
          ? `${json.studentName} (${json.studentIdNumber}) উপস্থিত মার্ক হয়েছে!`
          : `Marked ${json.studentName} (${json.studentIdNumber}) Present!`
      );
      setStudentQrInput('');
      await loadRoster(selectedSessionId);
    } finally {
      setScanningStudentQr(false);
    }
  };

  const handleSaveManual = async () => {
    if (!selectedSessionId || filteredRoster.length === 0) return;
    setSavingManual(true);
    try {
      const entries = filteredRoster.map((st) => ({ studentId: st.id, status: statuses[st.id] || 'PRESENT' }));
      const res = await fetch('/api/v1/attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'mark_manual', classSessionId: selectedSessionId, entries }),
      });
      if (res.ok) {
        toast.success(isBangla ? 'হাজিরা সংরক্ষিত হয়েছে!' : 'Attendance saved!');
        await loadRoster(selectedSessionId);
      } else {
        toast.error('Failed to save attendance.');
      }
    } finally {
      setSavingManual(false);
    }
  };

  const filteredRoster = useMemo(() => {
    const batchNum = batchFilter.startsWith('BATCH_') ? batchFilter.replace('BATCH_', '') : null;
    const isTrack = batchFilter === 'CREATIVE_A' || batchFilter === 'CREATIVE_B' || batchFilter === 'BUSINESS';
    const q = rosterSearch.trim().toLowerCase();
    return roster.filter((st) => {
      if (batchNum && inferRollBatchNumber(st.studentIdNumber) !== batchNum) return false;
      if (isTrack && st.trackGroup !== batchFilter) return false;
      if (onlyBlocked && !st.attendanceBlocked) return false;
      if (!q) return true;
      return (
        String(st.studentIdNumber || '').toLowerCase().includes(q) ||
        String(st.user?.fullName || '').toLowerCase().includes(q)
      );
    });
  }, [roster, rosterSearch, batchFilter, onlyBlocked]);

  const setAllPresent = () => {
    const next: Record<string, string> = { ...statuses };
    for (const st of filteredRoster) next[st.id] = 'PRESENT';
    setStatuses(next);
  };

  const counts = useMemo(() => {
    const c = { PRESENT: 0, ABSENT: 0, EXCUSED: 0, LATE: 0 };
    for (const st of filteredRoster) {
      const val = (statuses[st.id] || 'PRESENT') as keyof typeof c;
      if (val in c) c[val] += 1;
    }
    return c;
  }, [filteredRoster, statuses]);

  const formatRemaining = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return m > 0 ? `${d(m)}:${String(s).padStart(2, '0')}` : `${d(s)} ${isBangla ? 'সে.' : 's'}`;
  };

  const getStatusSelectClass = (statusVal: string) => {
    if (statusVal === 'PRESENT') return 'bg-emerald-50/90 text-emerald-700 border-emerald-300';
    if (statusVal === 'ABSENT') return 'bg-rose-50/90 text-rose-700 border-rose-300';
    if (statusVal === 'EXCUSED') return 'bg-amber-50/90 text-amber-700 border-amber-300';
    if (statusVal === 'LATE') return 'bg-sky-50/90 text-sky-700 border-sky-300';
    return 'bg-white text-slate-800 border-slate-200';
  };

  return (
    <DashboardShell>
      <div className="space-y-6">
        <div className="glass-3d-bento rounded-2xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-xl bg-[#F3F7F5] p-1 border border-emerald-200 text-xs font-bold">
              <button
                type="button"
                onClick={() => setAttTab('live')}
                className={`px-3.5 py-1.5 rounded-lg cursor-pointer ${attTab === 'live' ? 'bg-[#0B4D2C] text-white' : 'text-[#0B4D2C]'}`}
              >
                {isBangla ? 'হাজিরা ও কিউআর' : 'Live Attendance'}
              </button>
              <button
                type="button"
                onClick={() => setAttTab('history')}
                className={`px-3.5 py-1.5 rounded-lg cursor-pointer ${attTab === 'history' ? 'bg-[#0B4D2C] text-white' : 'text-[#0B4D2C]'}`}
              >
                <span className="inline-flex items-center gap-1.5">
                  <span>{isBangla ? 'হাজিরার হিস্ট্রি' : 'Attendance History'}</span>
                  <span className="px-1.5 py-0.5 rounded-full bg-emerald-100 text-[#0B4D2C] text-[10px] font-black font-numeric">
                    {d(completedHistorySessions.length)}
                  </span>
                </span>
              </button>
            </div>

            {attTab === 'live' && activeSession && !activeSession.actualStartedAt && (
              <button
                type="button"
                disabled={timerBusy}
                onClick={() => handleSessionTimer('start_class')}
                className="px-3.5 py-2 rounded-xl bg-[#0B4D2C] text-white text-xs font-bold hover:bg-[#13884D] disabled:opacity-50 cursor-pointer"
              >
                {isBangla ? 'ক্লাস শুরু' : 'Start Class'}
              </button>
            )}
            {attTab === 'live' && activeSession && activeSession.actualStartedAt && !activeSession.actualEndedAt && (
              <button
                type="button"
                disabled={timerBusy}
                onClick={() => handleSessionTimer('finish_class')}
                className="px-3.5 py-2 rounded-xl bg-amber-600 text-white text-xs font-bold hover:bg-amber-700 disabled:opacity-50 cursor-pointer"
              >
                {isBangla ? 'ক্লাস সমাপ্ত করুন' : 'Finish Class'}
              </button>
            )}
            {attTab === 'live' && activeSession?.actualEndedAt && (
              <span className="px-3 py-1.5 rounded-xl bg-emerald-100 text-[#0B4D2C] text-xs font-bold font-numeric">
                {isBangla ? `সমাপ্ত: ${d(activeSession.actualDurationMinutes ?? 0)} মি.` : `Done: ${activeSession.actualDurationMinutes ?? 0}m`}
              </span>
            )}
          </div>

          <div className={`grid gap-2 pt-2 border-t border-emerald-100 ${attTab === 'live' ? 'grid-cols-2' : 'grid-cols-1 sm:w-64'}`}>
            <BrandedSelect
              value={batchFilter}
              onChange={setBatchFilter}
              ariaLabel={isBangla ? 'ব্যাচ নির্বাচন করুন' : 'Select Batch'}
              options={batchOptions}
            />
            {attTab === 'live' && (
              <BrandedSelect
                value={selectedSessionId}
                onChange={setSelectedSessionId}
                ariaLabel={isBangla ? 'বিষয় ও সময় নির্বাচন করুন' : 'Select Subject & Time'}
                options={filteredSessions.map((s) => ({
                  value: s.id,
                  label: `${isBangla ? s.subject?.nameBn || s.subject?.name : s.subject?.name} • ${d(s.startTime)}`,
                }))}
              />
            )}
          </div>
        </div>

        {attTab === 'history' ? (
          <div className="glass-3d-bento rounded-[26px] p-5 space-y-3">
            <h2 className="text-sm sm:text-base font-extrabold text-[#0B4D2C]">
              {isBangla ? `সম্পন্ন ক্লাস ও হাজিরার হিস্ট্রি (${d(completedHistorySessions.length)}টি)` : `Completed Attendance History (${completedHistorySessions.length})`}
            </h2>
            {completedHistorySessions.length === 0 ? (
              <p className="text-xs text-slate-500 py-8 text-center bg-[#F3F7F5] rounded-xl">
                {isBangla ? 'এখনো কোনো সম্পন্ন ক্লাসের হাজিরা হিস্ট্রি নেই।' : 'No completed attendance history yet.'}
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {completedHistorySessions.map((s) => (
                  <Link
                    key={s.id}
                    href={`/teacher/classes/${s.id}`}
                    className="p-4 rounded-2xl bg-white border border-emerald-100 hover:border-emerald-400 hover:shadow-sm transition space-y-2 text-xs block"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2.5 py-0.5 rounded-lg bg-[#0B4D2C] text-white text-[10.5px] font-bold">
                        {formatSessionAudienceLabel(s.audience, s.batch, isBangla)}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-[#0B4D2C] text-[10px] font-bold font-numeric">
                        {d(s.actualDurationMinutes ?? 0)} {isBangla ? 'মি.' : 'm'}
                      </span>
                    </div>
                    <p className="text-sm font-extrabold text-slate-900 line-clamp-1">
                      {isBangla ? s.subject?.nameBn || s.subject?.name : s.subject?.name}
                    </p>
                    <div className="flex items-center justify-between text-[11px] text-slate-500 font-numeric">
                      <span>{d(new Date(s.sessionDate).toISOString().slice(0, 10))}</span>
                      <span className="font-bold text-[#13884D]">{isBangla ? 'হাজিরা দেখুন →' : 'View Attendance →'}</span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: On-Demand Unique QR Generator */}
          <div className="lg:col-span-4 glass-3d-bento rounded-[26px] p-6 flex flex-col items-center text-center space-y-4">
            <h2 className="text-base font-bold text-slate-900 dark:text-white self-start">
              {isBangla ? 'ক্লাস কিউআর কোড' : 'Classroom Attendance QR'}
            </h2>

            <div className="w-full p-3 rounded-2xl bg-[#F3F7F5] border border-emerald-100 space-y-2 text-left text-xs">
              <label className="block font-bold text-[#0B4D2C]">
                {isBangla ? 'কিউআর মেয়াদ নির্ধারণ করুন:' : 'Set QR Validity Duration:'}
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  max={durationUnit === 'MINUTES' ? 60 : 3600}
                  value={durationValue}
                  onChange={(e) => setDurationValue(Math.max(1, Number(e.target.value)))}
                  className="w-24 px-3 py-2 rounded-xl border border-emerald-200 bg-white font-mono font-bold text-slate-900 outline-none focus:border-[#0B4D2C]"
                />
                <div className="flex-1">
                  <BrandedSelect
                    value={durationUnit}
                    onChange={(val) => setDurationUnit(val as 'SECONDS' | 'MINUTES')}
                    ariaLabel={isBangla ? 'সময়ের একক' : 'Duration Unit'}
                    options={[
                      { value: 'SECONDS', label: isBangla ? 'সেকেন্ড' : 'Seconds' },
                      { value: 'MINUTES', label: isBangla ? 'মিনিট' : 'Minutes' },
                    ]}
                  />
                </div>
              </div>
            </div>

            {qrData ? (
              <div className="w-full flex flex-col items-center space-y-3">
                <div className="p-4 rounded-2xl bg-white border-2 border-[#13884D] shadow-xs">
                  <QRCodeSVG value={qrData.token} size={200} />
                </div>
                <div className="px-3.5 py-1.5 rounded-full bg-emerald-100 text-[#0B4D2C] text-xs font-extrabold font-numeric">
                  {isBangla
                    ? `অবশিষ্ট সময়: ${formatRemaining(qrData.remainingSeconds)}`
                    : `Expires in: ${formatRemaining(qrData.remainingSeconds)}`}
                </div>
                <p className="text-[10.5px] font-mono bg-white/90 px-3 py-1.5 rounded-lg break-all text-slate-600 border border-emerald-100 w-full">
                  {qrData.token}
                </p>
                <button
                  type="button"
                  disabled={generatingQr}
                  onClick={handleGenerateQr}
                  className="w-full py-2.5 rounded-xl bg-emerald-50 border border-emerald-300 text-[#0B4D2C] text-xs font-bold hover:bg-emerald-100 cursor-pointer"
                >
                  {generatingQr ? (isBangla ? 'তৈরি হচ্ছে...' : 'Generating...') : isBangla ? 'নতুন অনন্য কিউআর কোড তৈরি করুন' : 'Generate New Unique QR'}
                </button>
              </div>
            ) : (
              <div className="w-full py-6 px-4 rounded-2xl border-2 border-dashed border-emerald-200 bg-emerald-50/40 space-y-3">
                <button
                  type="button"
                  disabled={generatingQr || !selectedSessionId}
                  onClick={handleGenerateQr}
                  className="w-full py-3 rounded-xl bg-gradient-to-r from-[#0B4D2C] to-[#13884D] text-white text-xs font-extrabold shadow-sm hover:opacity-95 cursor-pointer disabled:opacity-50"
                >
                  {generatingQr
                    ? isBangla ? 'কিউআর তৈরি হচ্ছে...' : 'Generating...'
                    : isBangla ? 'কিউআর কোড তৈরি করুন' : 'Generate QR Code'}
                </button>
              </div>
            )}

            <form onSubmit={handleScanStudentIdQr} className="w-full pt-3 border-t border-emerald-100 space-y-2 text-left text-xs">
              <label className="block font-bold text-[#0B4D2C]">
                {isBangla ? 'শিক্ষার্থীর আইডি QR / রোল দিয়ে হাজিরা' : 'Scan Student ID QR or Roll'}
              </label>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={studentQrInput}
                  onChange={(e) => setStudentQrInput(e.target.value)}
                  placeholder="SBMC:ID:3901 / 3901"
                  className="flex-1 px-3 py-2 rounded-xl border border-emerald-200 bg-white/90 font-mono outline-none focus:border-[#13884D]"
                />
                <button
                  type="submit"
                  disabled={scanningStudentQr || !selectedSessionId}
                  className="px-3.5 py-2 rounded-xl bg-[#0B4D2C] text-white font-bold cursor-pointer disabled:opacity-50"
                >
                  {isBangla ? 'মার্ক' : 'Mark'}
                </button>
              </div>
            </form>
          </div>

          {/* Right: Color-Coded Dropdown Attendance Roster */}
          <div className="lg:col-span-8 glass-3d-bento rounded-[26px] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-base font-extrabold text-[#0B4D2C]">
                    {isBangla ? 'শিক্ষার্থীর হাজিরা' : 'Student Attendance'}
                  </h2>
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-[#0B4D2C] text-xs font-black font-numeric">
                    {isBangla ? `${d(filteredRoster.length)} জন` : `${filteredRoster.length} Students`}
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-1.5 mt-2 text-center text-[11px]">
                  <div className="px-2.5 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900">
                    <span className="block font-bold">{isBangla ? 'উপস্থিত' : 'Present'}</span>
                    <strong className="font-numeric text-xs font-black">{d(counts.PRESENT)}</strong>
                  </div>
                  <div className="px-2.5 py-1.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-900">
                    <span className="block font-bold">{isBangla ? 'অনুপস্থিত' : 'Absent'}</span>
                    <strong className="font-numeric text-xs font-black">{d(counts.ABSENT)}</strong>
                  </div>
                  <div className="px-2.5 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900">
                    <span className="block font-bold">{isBangla ? 'ছুটি' : 'Excused'}</span>
                    <strong className="font-numeric text-xs font-black">{d(counts.EXCUSED)}</strong>
                  </div>
                  <div className="px-2.5 py-1.5 rounded-xl bg-sky-50 border border-sky-200 text-sky-900">
                    <span className="block font-bold">{isBangla ? 'বিলম্ব' : 'Late'}</span>
                    <strong className="font-numeric text-xs font-black">{d(counts.LATE)}</strong>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={rosterSearch}
                  onChange={(e) => setRosterSearch(e.target.value)}
                  placeholder={isBangla ? 'রোল বা নাম খুঁজুন...' : 'Search roll or name...'}
                  className="px-3.5 py-2 rounded-xl border border-emerald-200 bg-white text-xs outline-none focus:border-[#0B4D2C]"
                />
                <button
                  type="button"
                  onClick={() => setOnlyBlocked((v) => !v)}
                  className={`px-3 py-2 rounded-xl border text-xs font-bold cursor-pointer ${
                    onlyBlocked
                      ? 'bg-rose-600 text-white border-rose-600'
                      : 'bg-rose-50 border-rose-200 text-rose-700 hover:bg-rose-100'
                  }`}
                >
                  {isBangla ? `ব্লকড তালিকা (${d(roster.filter((s) => s.attendanceBlocked).length)})` : `Blocked (${roster.filter((s) => s.attendanceBlocked).length})`}
                </button>
                <button
                  type="button"
                  onClick={setAllPresent}
                  className="px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-800 text-xs font-bold hover:bg-emerald-100 cursor-pointer"
                >
                  {isBangla ? 'সবাই উপস্থিত' : 'All Present'}
                </button>
                <button
                  type="button"
                  disabled={savingManual}
                  onClick={handleSaveManual}
                  className="px-4 py-2 rounded-xl bg-[#0B4D2C] hover:bg-[#13884D] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {savingManual ? (isBangla ? 'সংরক্ষণ হচ্ছে...' : 'Saving...') : isBangla ? 'হাজিরা সংরক্ষণ করুন' : 'Save Attendance'}
                </button>
              </div>
            </div>

            <div className="overflow-x-auto max-h-[540px] modal-scroll-clean rounded-2xl border border-emerald-100">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#EAF7EE] text-[#0B4D2C] font-extrabold sticky top-0 z-10">
                  <tr>
                    <th className="p-2.5">{isBangla ? 'রোল' : 'Roll'}</th>
                    <th className="p-2.5">{isBangla ? 'শিক্ষার্থীর নাম' : 'Student Name'}</th>
                    <th className="p-2.5">{isBangla ? 'হাজিরার অবস্থা' : 'Status'}</th>
                    <th className="p-2.5 text-right">{isBangla ? 'ব্লক / হিস্ট্রি' : 'Block / Log'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white/85">
                  {filteredRoster.map((st) => {
                    const currentStatus = statuses[st.id] || 'PRESENT';
                    return (
                      <tr key={st.id} className="hover:bg-emerald-50/30">
                        <td className="p-2.5 font-numeric font-bold text-[#0B4D2C] whitespace-nowrap">{st.studentIdNumber}</td>
                        <td className="p-2.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold text-slate-800">{st.user?.fullName}</span>
                            {st.attendanceBlocked && (
                              <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-bold">
                                {isBangla ? 'হাজিরা ব্লকড' : 'Blocked'}
                              </span>
                            )}
                          </div>
                          {st.attendanceBlocked && st.attendanceBlockReason && (
                            <p className="text-[10px] text-rose-700 mt-0.5">{st.attendanceBlockReason}</p>
                          )}
                          {st.previousAbsentCount > 0 && (
                            <span className="inline-block mt-0.5 px-2 py-0.5 rounded-full bg-rose-50 border border-rose-200 text-rose-700 text-[10px] font-bold font-numeric">
                              {isBangla ? `আগে অনুপস্থিত: ${d(st.previousAbsentCount)} ক্লাস` : `Prev Absent: ${st.previousAbsentCount}`}
                            </span>
                          )}
                        </td>
                        <td className="p-2.5">
                          <div className="w-28">
                            <BrandedSelect
                              value={currentStatus}
                              onChange={(val) => setStatuses({ ...statuses, [st.id]: val })}
                              ariaLabel="Attendance Status"
                              options={[
                                { value: 'PRESENT', label: 'PRESENT' },
                                { value: 'LATE', label: 'LATE' },
                                { value: 'ABSENT', label: 'ABSENT' },
                                { value: 'EXCUSED', label: 'EXCUSED' },
                              ]}
                            />
                          </div>
                        </td>
                        <td className="p-2.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {st.attendanceBlocked ? (
                              <button
                                type="button"
                                disabled={blockingBusyId === st.id}
                                onClick={() => handleBlockAction(st.id, 'unblock_student')}
                                className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold text-[11px] cursor-pointer hover:bg-emerald-700 disabled:opacity-50"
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
                                      st.previousAbsentCount >= 2
                                        ? isBangla
                                          ? `পরপর ${d(st.previousAbsentCount)} ক্লাসে অনুপস্থিতির কারণে হাজিরা ব্লক`
                                          : `Blocked due to ${st.previousAbsentCount} absences`
                                        : isBangla
                                        ? 'অনুপস্থিতির কারণে সাময়িকভাবে হাজিরা ব্লক'
                                        : 'Temporarily blocked by teacher',
                                  })
                                }
                                className="px-2.5 py-1 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 font-bold text-[11px] cursor-pointer hover:bg-rose-100 disabled:opacity-50"
                              >
                                {isBangla ? 'ব্লক করুন' : 'Block'}
                              </button>
                            )}
                            {st.attendances?.[0]?.corrections?.length ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setCorrectionModal({
                                    studentName: st.user?.fullName || '',
                                    roll: st.studentIdNumber,
                                    logs: st.attendances[0].corrections,
                                  })
                                }
                                className="px-2 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 font-bold text-[11px] cursor-pointer hover:bg-amber-100"
                              >
                                {d(st.attendances[0].corrections.length)} {isBangla ? 'টি লগ' : 'logs'}
                              </button>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
        )}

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

        <AppModal
          open={Boolean(correctionModal)}
          onClose={() => setCorrectionModal(null)}
          title={isBangla ? 'হাজিরা সংশোধনের অডিট ইতিহাস' : 'Attendance Correction Audit Log'}
          subtitle={correctionModal ? `${correctionModal.roll} • ${correctionModal.studentName}` : ''}
          maxWidthClass="max-w-lg"
        >
          <div className="space-y-2.5 max-h-80 overflow-y-auto text-xs">
            {(correctionModal?.logs || []).map((log: any, idx: number) => (
              <div key={log.id || idx} className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                <div className="flex items-center justify-between font-bold">
                  <span className="text-[#0B4D2C]">
                    {log.previousStatus} → {log.newStatus}
                  </span>
                  <span className="text-[10.5px] text-slate-500 font-numeric">
                    {log.correctedAt ? new Date(log.correctedAt).toLocaleString('en-GB', { timeZone: 'Asia/Dhaka' }) : ''}
                  </span>
                </div>
                <p className="text-slate-700">{log.reason || (isBangla ? 'কারণ উল্লিখিত হয়নি' : 'No reason noted')}</p>
              </div>
            ))}
          </div>
        </AppModal>
      </div>
    </DashboardShell>
  );
}
