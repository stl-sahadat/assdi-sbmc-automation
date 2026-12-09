'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { BrandedSelect } from '@/components/ui/BrandedSelect';
import { formatSessionAudienceLabel } from '@/lib/group-labels';
import { useLanguage } from '@/contexts/LanguageContext';

export default function TeacherClassesPage() {
  const { isBangla, d } = useLanguage();
  const [sessions, setSessions] = useState<any[]>([]);
  const [batches, setBatches] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterTab, setFilterTab] = useState<'today' | 'upcoming' | 'all' | 'history'>('today');
  const [batchFilter, setBatchFilter] = useState('ALL');

  useEffect(() => {
    setLoading(true);
    fetch('/api/v1/routines', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (!json) return;
        const list = (json.sessions || []).filter(
          (s: any) => s.classStatus !== 'CANCELLED' && s.approvalStatus === 'PUBLISHED'
        );
        setSessions(list);
        setBatches(json.batches || []);
        if (typeof window !== 'undefined') {
          const urlTab = new URLSearchParams(window.location.search).get('tab');
          if (urlTab === 'upcoming' || urlTab === 'all' || urlTab === 'history' || urlTab === 'today') {
            setFilterTab(urlTab);
          }
        }
      })
      .finally(() => setLoading(false));
  }, []);

  const uniqueBatches = useMemo(() => {
    const map = new Map<string, any>();
    for (const s of sessions) {
      if (s.batch?.id) map.set(s.batch.id, s.batch);
    }
    return Array.from(map.values());
  }, [sessions]);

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

  const batchScopedSessions = useMemo(() => {
    if (batchFilter === 'ALL') return sessions;
    if (batchFilter === 'CREATIVE_A' || batchFilter === 'CREATIVE_B' || batchFilter === 'BUSINESS') {
      return sessions.filter((s) => s.audience === batchFilter || s.audience === 'ALL');
    }
    if (batchFilter.startsWith('BATCH_')) {
      const batchNum = batchFilter.replace('BATCH_', '');
      return sessions.filter((s) => {
        if (s.audience === batchFilter || s.audience === 'ALL') return true;
        if (s.audience === 'CREATIVE_A' || s.audience === 'CREATIVE_B' || s.audience === 'BUSINESS') return true;
        return String(s.batch?.name || '').includes(batchNum) || String(s.batch?.code || '').includes(batchNum);
      });
    }
    return sessions.filter((s) => s.batchId === batchFilter);
  }, [sessions, batchFilter]);

  const todayStr = new Date().toISOString().slice(0, 10);

  const todaySessions = useMemo(
    () => batchScopedSessions.filter((s) => new Date(s.sessionDate).toISOString().slice(0, 10) === todayStr),
    [batchScopedSessions, todayStr]
  );

  const upcomingSessions = useMemo(
    () => batchScopedSessions.filter((s) => new Date(s.sessionDate).toISOString().slice(0, 10) >= todayStr),
    [batchScopedSessions, todayStr]
  );

  const completedHistory = useMemo(
    () =>
      batchScopedSessions
        .filter((s) => s.classStatus === 'COMPLETED')
        .sort((a, b) => new Date(b.sessionDate).getTime() - new Date(a.sessionDate).getTime()),
    [batchScopedSessions]
  );

  const displayedSessions = useMemo(() => {
    if (filterTab === 'today') return todaySessions;
    if (filterTab === 'upcoming') return upcomingSessions;
    if (filterTab === 'history') return completedHistory;
    return batchScopedSessions;
  }, [filterTab, todaySessions, upcomingSessions, completedHistory, batchScopedSessions]);

  return (
    <DashboardShell>
      <div className="space-y-5 max-w-6xl mx-auto">
        {/* Top KPI Summary Boxes + Dynamic Batch Selector (Questions / Understanding Style) */}
        <div className="glass-3d-bento rounded-2xl p-4 space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center text-[11px]">
            <button
              type="button"
              onClick={() => setFilterTab('today')}
              className={`px-3 py-2.5 rounded-xl border transition cursor-pointer ${filterTab === 'today' ? 'bg-[#0B4D2C] text-white border-[#0B4D2C]' : 'bg-emerald-50 border-emerald-200 text-[#0B4D2C] hover:bg-emerald-100'}`}
            >
              <span className="block font-bold truncate">{isBangla ? 'আজকের ক্লাস' : "Today's Classes"}</span>
              <strong className="block text-base font-black font-numeric mt-0.5">{d(todaySessions.length)}</strong>
            </button>
            <button
              type="button"
              onClick={() => setFilterTab('upcoming')}
              className={`px-3 py-2.5 rounded-xl border transition cursor-pointer ${filterTab === 'upcoming' ? 'bg-sky-700 text-white border-sky-700' : 'bg-sky-50 border-sky-200 text-sky-900 hover:bg-sky-100'}`}
            >
              <span className="block font-bold truncate">{isBangla ? 'আসন্ন ক্লাস' : 'Upcoming'}</span>
              <strong className="block text-base font-black font-numeric mt-0.5">{d(upcomingSessions.length)}</strong>
            </button>
            <button
              type="button"
              onClick={() => setFilterTab('all')}
              className={`px-3 py-2.5 rounded-xl border transition cursor-pointer ${filterTab === 'all' ? 'bg-slate-800 text-white border-slate-800' : 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-slate-100'}`}
            >
              <span className="block font-bold truncate">{isBangla ? 'সকল ক্লাস' : 'All Classes'}</span>
              <strong className="block text-base font-black font-numeric mt-0.5">{d(batchScopedSessions.length)}</strong>
            </button>
            <button
              type="button"
              onClick={() => setFilterTab('history')}
              className={`px-3 py-2.5 rounded-xl border transition cursor-pointer ${filterTab === 'history' ? 'bg-amber-600 text-white border-amber-600' : 'bg-amber-50 border-amber-200 text-amber-900 hover:bg-amber-100'}`}
            >
              <span className="block font-bold truncate">{isBangla ? 'ক্লাস হিস্ট্রি' : 'Class History'}</span>
              <strong className="block text-base font-black font-numeric mt-0.5">{d(completedHistory.length)}</strong>
            </button>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-emerald-100">
            <span className="text-[11px] font-bold text-[#0B4D2C]">
              {isBangla ? 'যেকোনো ক্লাস কার্ডে ক্লিক করে হাজিরা ও বিস্তারিত দেখুন' : 'Tap any class card for attendance & details'}
            </span>
            <div className="w-full sm:w-56">
              <BrandedSelect
                value={batchFilter}
                onChange={setBatchFilter}
                ariaLabel={isBangla ? 'ব্যাচ নির্বাচন করুন' : 'Select Batch'}
                options={batchOptions}
              />
            </div>
          </div>
        </div>

        {filterTab === 'history' && (
          <div className="glass-3d-bento rounded-2xl p-4 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold text-[#0B4D2C]">
              {isBangla
                ? `নির্বাচিত ব্যাচে সম্পন্ন ক্লাস ও টপিক: ${d(completedHistory.length)}টি`
                : `Completed classes & topics: ${completedHistory.length}`}
            </span>
            <span className="text-slate-500">
              {isBangla ? 'যেকোনো টপিকে ক্লিক করে সেদিনের হাজিরা ও বিস্তারিত দেখুন' : 'Click any topic to view attendance'}
            </span>
          </div>
        )}

        {/* Serial Bento Class Boxes */}
        {loading ? (
          <div className="glass-3d-bento rounded-2xl p-8 text-center text-xs text-slate-500">
            {isBangla ? 'ক্লাস তালিকা লোড হচ্ছে...' : 'Loading classes...'}
          </div>
        ) : displayedSessions.length === 0 ? (
          <div className="glass-3d-bento rounded-2xl p-8 text-center text-xs text-slate-500">
            {isBangla ? 'এই ফিল্টারে কোনো ক্লাস পাওয়া যায়নি।' : 'No classes found in this filter.'}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {displayedSessions.map((s) => {
              const isDone = s.classStatus === 'COMPLETED';
              const topicTitle = isBangla ? s.topic?.titleBn || s.topic?.title : s.topic?.title;
              const rawRoom = String(s.room || '');
              const roomNumMatch = rawRoom.replace(/[০-৯]/g, (c) => String('০১২৩৪৫৬৭৮৯'.indexOf(c))).match(/(\d+)/);
              const labLabel = roomNumMatch
                ? isBangla ? `ল্যাব নং ${d(roomNumMatch[1])}` : `Lab ${roomNumMatch[1]}`
                : rawRoom || (isBangla ? 'ল্যাব' : 'Lab');
              const cardHref = batchFilter.startsWith('BATCH_') ? `/teacher/classes/${s.id}?batch=${batchFilter}` : `/teacher/classes/${s.id}`;
              return (
                <Link
                  key={s.id}
                  href={cardHref}
                  className="glass-3d-bento rounded-2xl p-4 hover:border-emerald-400 hover:bg-white/95 hover:shadow-md active:scale-[0.99] transition-all space-y-2.5 block"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2.5 py-0.5 rounded-lg bg-emerald-100/85 text-[#0B4D2C] border border-emerald-200/80 text-[10.5px] font-bold">
                      {formatSessionAudienceLabel(s.audience, s.batch, isBangla)}
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                        isDone
                          ? 'bg-emerald-100 text-emerald-800'
                          : s.actualStartedAt
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-white text-slate-600 border border-slate-200'
                      }`}
                    >
                      {isDone
                        ? isBangla ? `সম্পন্ন • ${d(s.actualDurationMinutes ?? 0)} মি.` : `Done (${s.actualDurationMinutes ?? 0}m)`
                        : s.actualStartedAt
                        ? isBangla ? 'চলমান' : 'Live'
                        : isBangla ? 'নির্ধারিত' : 'Scheduled'}
                    </span>
                  </div>

                  <div>
                    <h2 className="text-sm font-extrabold text-slate-900 line-clamp-1">
                      {isBangla ? s.subject?.nameBn || s.subject?.name : s.subject?.name}
                    </h2>
                    {(topicTitle || s.notes) && (
                      <p className="text-[11px] font-semibold text-[#0B4D2C] line-clamp-1 mt-0.5">
                        {topicTitle || s.notes}
                      </p>
                    )}
                  </div>

                  <div className="pt-2 border-t border-emerald-100/80 flex items-center justify-between text-[11px] text-slate-600 font-semibold font-numeric">
                    <span>{d(new Date(s.sessionDate).toISOString().slice(0, 10))}</span>
                    <span>{s.startTime} – {s.endTime}</span>
                  </div>
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-600 font-semibold">{labLabel}</span>
                    <span className="font-bold text-[#13884D]">
                      {isBangla ? 'হাজিরা ও বিস্তারিত →' : 'Attendance & Details →'}
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </DashboardShell>
  );
}
