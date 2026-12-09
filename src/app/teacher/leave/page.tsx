'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { Iconly3DBadge } from '@/components/icons/IconlyPro';
import { AppModal } from '@/components/ui/AppModal';
import { BrandedSelect } from '@/components/ui/BrandedSelect';
import { BrandedDatePicker } from '@/components/ui/BrandedCalendar';
import { useLanguage } from '@/contexts/LanguageContext';
import toast from 'react-hot-toast';

export default function TeacherLeavePage() {
  const { isBangla, d } = useLanguage();
  const [applications, setApplications] = useState<any[]>([]);
  const [catchUps, setCatchUps] = useState<any[]>([]);
  const [sessions, setSessions] = useState<any[]>([]);
  const [overdueReturns, setOverdueReturns] = useState<any[]>([]);
  const [summary, setSummary] = useState<any>({});
  const [loading, setLoading] = useState(true);

  const [tab, setTab] = useState<'ALL' | 'PENDING' | 'APPROVED' | 'CATCHUP'>('ALL');
  const [search, setSearch] = useState('');

  // Review Modal
  const [reviewTarget, setReviewTarget] = useState<any>(null);
  const [reviewNote, setReviewNote] = useState('');
  const [reviewBusy, setReviewBusy] = useState(false);

  // Catch-up Modal
  const [catchUpTarget, setCatchUpTarget] = useState<any>(null);
  const [cuSessionId, setCuSessionId] = useState('');
  const [cuDate, setCuDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [cuTitle, setCuTitle] = useState('');
  const [cuNotes, setCuNotes] = useState('');
  const [cuBusy, setCuBusy] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/v1/leave', { cache: 'no-store' });
      if (res.ok) {
        const j = await res.json();
        setApplications(j.applications || []);
        setCatchUps(j.catchUps || []);
        setSessions(j.sessions || []);
        setOverdueReturns(j.overdueReturns || []);
        setSummary(j.summary || {});
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const filteredApps = useMemo(() => {
    const q = search.trim().toLowerCase();
    return applications.filter((a) => {
      if (tab === 'PENDING' && a.status !== 'PENDING') return false;
      if (tab === 'APPROVED' && a.status !== 'APPROVED') return false;
      if (q) {
        const hay = `${a.student?.studentIdNumber || ''} ${a.student?.user?.fullName || ''} ${a.reason || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [applications, tab, search]);

  const filteredCatchUps = useMemo(() => {
    const q = search.trim().toLowerCase();
    return catchUps.filter((c) => {
      if (!q) return true;
      const hay = `${c.student?.studentIdNumber || ''} ${c.student?.user?.fullName || ''} ${c.activityTitle || ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [catchUps, search]);

  const handleReview = async (status: 'APPROVED' | 'REJECTED') => {
    if (!reviewTarget) return;
    setReviewBusy(true);
    try {
      const res = await fetch('/api/v1/leave', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'review_leave',
          id: reviewTarget.id,
          status,
          reviewNote: reviewNote.trim(),
        }),
      });
      if (!res.ok) {
        const err = await res.json();
        toast.error(err.error || 'Failed');
        return;
      }
      toast.success(
        status === 'APPROVED'
          ? isBangla ? 'ছুটির আবেদন অনুমোদিত হয়েছে!' : 'Leave approved!'
          : isBangla ? 'ছুটির আবেদন প্রত্যাখ্যাত হয়েছে।' : 'Leave rejected.'
      );
      setReviewTarget(null);
      setReviewNote('');
      await loadData();
    } finally {
      setReviewBusy(false);
    }
  };

  const openCatchUpModal = (app: any) => {
    setCatchUpTarget(app);
    const firstMissed = app.missedSessions?.[0];
    setCuSessionId(firstMissed?.id || '');
    setCuTitle(
      firstMissed
        ? `${firstMissed.subjectNameBn || firstMissed.subjectName} — ক্যাচ-আপ ক্লাস`
        : ''
    );
    setCuNotes('');
  };

  const handleScheduleCatchUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catchUpTarget || !cuTitle.trim()) return;
    setCuBusy(true);
    try {
      const res = await fetch('/api/v1/leave', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'schedule_catchup',
          studentId: catchUpTarget.studentId,
          leaveApplicationId: catchUpTarget.id,
          missedSessionId: cuSessionId || null,
          scheduledDate: cuDate,
          activityTitle: cuTitle.trim(),
          notes: cuNotes.trim(),
        }),
      });
      if (!res.ok) {
        const err = await res.json();
        toast.error(err.error || 'Failed');
        return;
      }
      toast.success(isBangla ? 'ক্যাচ-আপ ক্লাস নির্ধারিত হয়েছে!' : 'Catch-up class scheduled!');
      setCatchUpTarget(null);
      await loadData();
    } finally {
      setCuBusy(false);
    }
  };

  const handleCompleteCatchUp = async (id: string) => {
    const res = await fetch('/api/v1/leave', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'complete_catchup', id }),
    });
    if (res.ok) {
      toast.success(isBangla ? 'ক্যাচ-আপ ক্লাস সম্পন্ন হয়েছে!' : 'Catch-up completed!');
      await loadData();
    }
  };

  return (
    <DashboardShell>
      <div className="space-y-5 max-w-6xl mx-auto">
        <div className="glass-3d-bento rounded-[26px] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <Iconly3DBadge name="clock" tone="emerald" size="lg" />
            <div>
              <h1 className="text-lg sm:text-xl font-bold text-slate-900">
                {isBangla ? 'শিক্ষার্থীর ছুটি ও ক্যাচ-আপ ক্লাস' : 'Student Leave & Catch-up Classes'}
              </h1>
              <p className="text-xs text-slate-500">
                {isBangla
                  ? `অপেক্ষমাণ: ${d(summary.pendingLeaves || 0)} • অনুমোদিত: ${d(summary.approvedLeaves || 0)} • ক্যাচ-আপ বাকি: ${d(summary.pendingCatchUps || 0)}`
                  : `Pending: ${summary.pendingLeaves || 0} • Approved: ${summary.approvedLeaves || 0} • Catch-ups: ${summary.pendingCatchUps || 0}`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5 bg-[#F3F7F5] p-1 rounded-xl border border-emerald-200 text-xs font-bold">
            {(
              [
                { id: 'ALL', bn: 'সব আবেদন', en: 'All' },
                { id: 'PENDING', bn: `অপেক্ষমাণ (${d(summary.pendingLeaves || 0)})`, en: 'Pending' },
                { id: 'APPROVED', bn: 'অনুমোদিত', en: 'Approved' },
                { id: 'CATCHUP', bn: `ক্যাচ-আপ (${d(catchUps.length)})`, en: 'Catch-up' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`px-3 py-1.5 rounded-lg cursor-pointer ${tab === t.id ? 'bg-[#0B4D2C] text-white' : 'text-[#0B4D2C]'}`}
              >
                {isBangla ? t.bn : t.en}
              </button>
            ))}
          </div>
        </div>

        {overdueReturns.length > 0 && (
          <div className="rounded-2xl p-3.5 bg-rose-50 border border-rose-200 text-xs text-rose-800 font-bold">
            {isBangla
              ? `সতর্কতা: ${d(overdueReturns.length)} জন শিক্ষার্থীর ছুটি শেষে ফেরার নির্ধারিত সময় অতিক্রান্ত হয়েছে।`
              : `Alert: ${overdueReturns.length} student(s) are overdue from leave.`}
          </div>
        )}

        <div className="glass-3d-bento rounded-2xl p-3.5 text-xs">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={isBangla ? 'রোল, নাম বা কারণ দিয়ে খুঁজুন...' : 'Search by roll, name or reason...'}
            className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-200 bg-white outline-none focus:border-[#0B4D2C]"
          />
        </div>

        {loading ? (
          <div className="glass-3d-bento rounded-2xl p-8 text-center text-xs text-slate-500">
            {isBangla ? 'তথ্য লোড হচ্ছে...' : 'Loading leave records...'}
          </div>
        ) : tab === 'CATCHUP' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {filteredCatchUps.length === 0 ? (
              <div className="sm:col-span-2 glass-3d-bento rounded-2xl p-8 text-center text-xs text-slate-500">
                {isBangla ? 'কোনো ক্যাচ-আপ ক্লাস নির্ধারিত নেই।' : 'No catch-up classes scheduled.'}
              </div>
            ) : (
              filteredCatchUps.map((c) => (
                <div key={c.id} className="glass-3d-bento rounded-2xl p-4 space-y-2 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-extrabold text-slate-900">
                        {c.student?.studentIdNumber} — {c.student?.user?.fullName}
                      </p>
                      <p className="text-[11px] text-slate-600">{c.activityTitle}</p>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        c.status === 'COMPLETED' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {c.status}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 font-numeric">
                    {isBangla ? 'নির্ধারিত তারিখ:' : 'Date:'} {d(new Date(c.scheduledDate).toISOString().slice(0, 10))}
                  </p>
                  {c.status !== 'COMPLETED' && (
                    <button
                      type="button"
                      onClick={() => handleCompleteCatchUp(c.id)}
                      className="px-3 py-1.5 rounded-xl bg-[#0B4D2C] text-white font-bold hover:bg-[#13884D] cursor-pointer"
                    >
                      {isBangla ? 'সম্পন্ন মার্ক করুন' : 'Mark Completed'}
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {filteredApps.length === 0 ? (
              <div className="sm:col-span-2 glass-3d-bento rounded-2xl p-8 text-center text-xs text-slate-500">
                {isBangla ? 'কোনো ছুটির আবেদন পাওয়া যায়নি।' : 'No leave applications found.'}
              </div>
            ) : (
              filteredApps.map((app) => (
                <div key={app.id} className="glass-3d-bento rounded-2xl p-4 space-y-2.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-extrabold text-slate-900">
                        {app.student?.studentIdNumber} — {app.student?.user?.fullName}
                      </p>
                      <p className="text-[11px] text-slate-500">{app.student?.batch?.name}</p>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        app.status === 'APPROVED'
                          ? 'bg-emerald-100 text-emerald-800'
                          : app.status === 'REJECTED'
                          ? 'bg-rose-100 text-rose-700'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {app.status}
                    </span>
                  </div>
                  <p className="text-[11px] font-semibold text-slate-700 font-numeric">
                    {d(new Date(app.startDate).toISOString().slice(0, 10))} → {d(new Date(app.endDate).toISOString().slice(0, 10))}
                  </p>
                  <p className="text-slate-600 bg-[#F3F7F5] rounded-xl p-2.5">{app.reason}</p>
                  {(app.missedSessions || []).length > 0 && (
                    <p className="text-[11px] font-bold text-amber-800">
                      {isBangla
                        ? `মিস হওয়া ক্লাস: ${d(app.missedSessions.length)}টি`
                        : `Missed classes: ${app.missedSessions.length}`}
                    </p>
                  )}
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setReviewTarget(app);
                        setReviewNote(app.reviewNote || '');
                      }}
                      className="px-3 py-1.5 rounded-xl bg-[#0B4D2C] text-white font-bold hover:bg-[#13884D] cursor-pointer"
                    >
                      {isBangla ? 'রিভিউ / অনুমোদন' : 'Review'}
                    </button>
                    <button
                      type="button"
                      onClick={() => openCatchUpModal(app)}
                      className="px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-300 text-[#0B4D2C] font-bold hover:bg-emerald-100 cursor-pointer"
                    >
                      {isBangla ? 'ক্যাচ-আপ নির্ধারণ' : 'Schedule Catch-up'}
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {/* Review Leave Popup */}
      <AppModal
        open={Boolean(reviewTarget)}
        onClose={() => setReviewTarget(null)}
        title={isBangla ? 'ছুটির আবেদন রিভিউ' : 'Review Leave Application'}
        subtitle={reviewTarget ? `${reviewTarget.student?.studentIdNumber} — ${reviewTarget.student?.user?.fullName}` : ''}
        maxWidthClass="max-w-md"
      >
        {reviewTarget && (
          <div className="space-y-4 text-xs">
            <div className="p-3 rounded-xl bg-[#F3F7F5] border border-emerald-100 space-y-1">
              <p className="font-bold text-slate-800">{reviewTarget.reason}</p>
              <p className="text-[11px] text-slate-500 font-numeric">
                {d(new Date(reviewTarget.startDate).toISOString().slice(0, 10))} → {d(new Date(reviewTarget.endDate).toISOString().slice(0, 10))}
              </p>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {isBangla ? 'মন্তব্য / নোট (ঐচ্ছিক)' : 'Review Note (Optional)'}
              </label>
              <textarea
                rows={3}
                value={reviewNote}
                onChange={(e) => setReviewNote(e.target.value)}
                placeholder={isBangla ? 'অনুমোদন বা বাতিলের কারণ লিখুন...' : 'Optional note...'}
                className="w-full px-3 py-2 rounded-xl border border-emerald-200 bg-white outline-none focus:border-[#0B4D2C]"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={reviewBusy}
                onClick={() => handleReview('APPROVED')}
                className="flex-1 py-2.5 rounded-xl bg-[#0B4D2C] text-white font-bold hover:bg-[#13884D] cursor-pointer disabled:opacity-50"
              >
                {isBangla ? 'অনুমোদন করুন' : 'Approve'}
              </button>
              <button
                type="button"
                disabled={reviewBusy}
                onClick={() => handleReview('REJECTED')}
                className="flex-1 py-2.5 rounded-xl bg-rose-600 text-white font-bold hover:bg-rose-700 cursor-pointer disabled:opacity-50"
              >
                {isBangla ? 'প্রত্যাখ্যান করুন' : 'Reject'}
              </button>
            </div>
          </div>
        )}
      </AppModal>

      {/* Schedule Catch-up Popup */}
      <AppModal
        open={Boolean(catchUpTarget)}
        onClose={() => setCatchUpTarget(null)}
        title={isBangla ? 'ক্যাচ-আপ ক্লাস নির্ধারণ করুন' : 'Schedule Catch-up Class'}
        subtitle={catchUpTarget ? `${catchUpTarget.student?.studentIdNumber} — ${catchUpTarget.student?.user?.fullName}` : ''}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleScheduleCatchUp} className="space-y-3.5 text-xs">
          <div>
            <label className="block font-bold text-slate-700 mb-1">
              {isBangla ? 'মিস হওয়া ক্লাস (ঐচ্ছিক)' : 'Missed Session (Optional)'}
            </label>
            <BrandedSelect
              value={cuSessionId}
              onChange={setCuSessionId}
              ariaLabel={isBangla ? 'মিস হওয়া ক্লাস' : 'Missed Session'}
              options={[
                { value: '', label: isBangla ? 'সাধারণ ক্যাচ-আপ' : 'General Catch-up' },
                ...sessions.slice(0, 30).map((s) => ({
                  value: s.id,
                  label: `${isBangla ? s.subject?.nameBn || s.subject?.name : s.subject?.name} (${new Date(s.sessionDate).toISOString().slice(0, 10)})`,
                })),
              ]}
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">
              {isBangla ? 'ক্যাচ-আপের তারিখ' : 'Scheduled Date'}
            </label>
            <BrandedDatePicker value={cuDate} onChange={(val) => setCuDate(val || cuDate)} />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">
              {isBangla ? 'ক্যাচ-আপ টপিক / শিরোনাম' : 'Catch-up Topic / Title'}
            </label>
            <input
              type="text"
              required
              value={cuTitle}
              onChange={(e) => setCuTitle(e.target.value)}
              placeholder={isBangla ? 'যেমন: মিস হওয়া পাঠ রিভিশন' : 'e.g. Missed lesson revision'}
              className="w-full px-3 py-2.5 rounded-xl border border-emerald-200 bg-white outline-none focus:border-[#0B4D2C]"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">
              {isBangla ? 'নির্দেশনা / নোট (ঐচ্ছিক)' : 'Notes (Optional)'}
            </label>
            <textarea
              rows={2}
              value={cuNotes}
              onChange={(e) => setCuNotes(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-emerald-200 bg-white outline-none focus:border-[#0B4D2C]"
            />
          </div>
          <button
            type="submit"
            disabled={cuBusy}
            className="w-full py-2.5 rounded-xl bg-[#0B4D2C] text-white font-bold hover:bg-[#13884D] cursor-pointer disabled:opacity-50"
          >
            {cuBusy ? (isBangla ? 'সংরক্ষণ হচ্ছে...' : 'Saving...') : isBangla ? 'ক্যাচ-আপ সংরক্ষণ করুন' : 'Save Catch-up'}
          </button>
        </form>
      </AppModal>
    </DashboardShell>
  );
}
