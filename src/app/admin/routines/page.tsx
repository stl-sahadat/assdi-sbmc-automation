'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { RoutineNavTabs } from '@/components/routines/RoutineNavTabs';
import { BrandedSelect } from '@/components/ui/BrandedSelect';
import { BrandedDatePicker } from '@/components/ui/BrandedCalendar';
import { AppModal } from '@/components/ui/AppModal';
import { ConfirmActionModal } from '@/components/ui/ConfirmActionModal';
import { useLanguage } from '@/contexts/LanguageContext';
import { formatSessionAudienceLabel, SESSION_AUDIENCE_OPTIONS } from '@/lib/group-labels';
import toast from 'react-hot-toast';

function formatAudienceLabel(aud: string, isBangla: boolean): string {
  if (aud === 'CREATIVE_A') return 'Creative A';
  if (aud === 'CREATIVE_B') return 'Creative B';
  if (aud === 'BUSINESS') return 'Business';
  return isBangla ? 'সকল শিক্ষার্থী' : 'All Students';
}

export default function AdminRoutinesPage() {
  const { isBangla, d } = useLanguage();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [selectedBatchId, setSelectedBatchId] = useState('');

  // Filters & Clean View Mode
  const [viewMode, setViewMode] = useState<'board' | 'table'>('board');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'DRAFT' | 'STEP1_APPROVED' | 'PUBLISHED' | 'CANCELLED'>('ALL');
  const [search, setSearch] = useState('');

  // Add Draft Modal State (clean modal — zero page clutter!)
  const [showAddModal, setShowAddModal] = useState(false);
  const [subjectId, setSubjectId] = useState('');
  const [topicId, setTopicId] = useState('');
  const [teacherUserId, setTeacherUserId] = useState('');
  const [audience, setAudience] = useState('BATCH_39');
  const [sessionDate, setSessionDate] = useState('');
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:30');
  const [room, setRoom] = useState('Lab-101');
  const [classType, setClassType] = useState('LECTURE');
  const [instructions, setInstructions] = useState('');

  // Edit Existing Session Modal (PATCH resets to DRAFT)
  const [editSession, setEditSession] = useState<any>(null);
  const [editSubjectId, setEditSubjectId] = useState('');
  const [editTopicId, setEditTopicId] = useState('');
  const [editTeacherId, setEditTeacherId] = useState('');
  const [editAudience, setEditAudience] = useState('ALL');
  const [editDate, setEditDate] = useState('');
  const [editStart, setEditStart] = useState('');
  const [editEnd, setEditEnd] = useState('');
  const [editRoom, setEditRoom] = useState('');
  const [editClassType, setEditClassType] = useState('LECTURE');
  const [editInstructions, setEditInstructions] = useState('');

  // Cancel / Reactivate Class Modal
  const [cancelTarget, setCancelTarget] = useState<any>(null);
  const [cancelReason, setCancelReason] = useState('');

  // Double Approval Preview State
  const [step1Preview, setStep1Preview] = useState<any>(null);
  const [confirmChecked, setConfirmChecked] = useState(false);
  const [changeSummary, setChangeSummary] = useState('SBMC ক্লাস রুটিন হালনাগাদ');

  const [confirmAction, setConfirmAction] = useState<
    | { type: 'create_draft' }
    | { type: 'step1_review' }
    | { type: 'step2_publish' }
    | { type: 'update_session' }
    | { type: 'cancel_session' }
    | { type: 'reactivate_session'; session: any }
    | null
  >(null);
  const [submitting, setSubmitting] = useState(false);

  const loadRoutines = async (bid = selectedBatchId) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/v1/routines${bid ? `?batchId=${bid}` : ''}`, { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        setData(json);
        if (!bid && json.batches?.[0]) setSelectedBatchId(json.batches[0].id);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRoutines();
  }, [selectedBatchId]);

  const sessions = useMemo(() => data?.sessions || [], [data]);
  const batches = useMemo(() => data?.batches || [], [data]);
  const subjects = useMemo(() => data?.subjects || [], [data]);
  const topics = useMemo(() => data?.topics || [], [data]);
  const teachers = useMemo(() => data?.teachers || [], [data]);
  const conflicts = useMemo(() => data?.conflicts || [], [data]);
  const versions = useMemo(() => data?.versions || [], [data]);

  const subjectOptions = useMemo(
    () => subjects.map((s: any) => ({ value: s.id, label: isBangla ? s.nameBn || s.name : s.name })),
    [subjects, isBangla]
  );
  const teacherOptions = useMemo(
    () => teachers.map((t: any) => ({ value: t.id, label: t.fullName })),
    [teachers]
  );

  const selectedBatchObj = useMemo(
    () => batches.find((b: any) => b.id === selectedBatchId) || batches[0] || null,
    [batches, selectedBatchId]
  );

  const audienceSelectOptions = useMemo(() => {
    const rollBatches: Array<{ batchNumber: string; count: number }> = selectedBatchObj?.rollBatches || [];
    const batchOpts =
      rollBatches.length > 0
        ? rollBatches.map((rb) => ({
            value: `BATCH_${rb.batchNumber}`,
            label: `SBMC ${rb.batchNumber}`,
          }))
        : SESSION_AUDIENCE_OPTIONS.filter((o) => o.value.startsWith('BATCH_')).map((o) => ({
            value: o.value,
            label: isBangla ? o.labelBn : o.labelEn,
          }));
    const cycMatch = String(selectedBatchObj?.name || '').match(/\(([^)]+)\)/);
    const cycSuffix = cycMatch ? ` (${cycMatch[1]})` : ' (39-41)';
    const trackOpts = [
      { value: 'CREATIVE_A', label: `Creative A${cycSuffix}` },
      { value: 'CREATIVE_B', label: `Creative B${cycSuffix}` },
      { value: 'BUSINESS', label: `Business${cycSuffix}` },
    ];
    const combinedLabel = selectedBatchObj?.name || 'SBMC (39-41)';
    return [{ value: 'ALL', label: combinedLabel }, ...batchOpts, ...trackOpts];
  }, [selectedBatchObj, isBangla]);

  const topicsForSubject = (subId: string) => [
    { value: '', label: isBangla ? 'নির্দিষ্ট টপিক ছাড়া (ঐচ্ছিক)' : 'No Specific Topic' },
    ...topics
      .filter((tp: any) => !subId || tp.subjectId === subId)
      .map((tp: any) => ({ value: tp.id, label: isBangla ? tp.titleBn || tp.title : tp.title })),
  ];

  const kpiStats = useMemo(() => {
    const activeSessions = sessions.filter((s: any) => s.classStatus !== 'CANCELLED');
    const draftCount = activeSessions.filter((s: any) => s.approvalStatus === 'DRAFT').length;
    const step1Count = activeSessions.filter((s: any) => s.approvalStatus === 'STEP1_APPROVED').length;
    const pubCount = activeSessions.filter((s: any) => s.approvalStatus === 'PUBLISHED').length;
    return { total: sessions.length, draftCount, step1Count, pubCount };
  }, [sessions]);

  const filteredSessions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sessions.filter((s: any) => {
      if (statusFilter === 'CANCELLED') {
        if (s.classStatus !== 'CANCELLED') return false;
      } else if (statusFilter !== 'ALL') {
        if (s.classStatus === 'CANCELLED' || s.approvalStatus !== statusFilter) return false;
      }
      if (!q) return true;
      return (
        String(s.subject?.nameBn || s.subject?.name || '').toLowerCase().includes(q) ||
        String(s.teacherUser?.fullName || '').toLowerCase().includes(q) ||
        String(s.room || '').toLowerCase().includes(q)
      );
    });
  }, [sessions, statusFilter, search]);

  const groupedByDate = useMemo(() => {
    const map = new Map<string, any[]>();
    for (const s of filteredSessions) {
      const dateStr = new Date(s.sessionDate).toISOString().slice(0, 10);
      const list = map.get(dateStr) || [];
      list.push(s);
      map.set(dateStr, list);
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [filteredSessions]);

  const executeConfirmed = async () => {
    if (!confirmAction) return;
    setSubmitting(true);
    try {
      if (confirmAction.type === 'create_draft') {
        const res = await fetch('/api/v1/routines', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'create_session',
            batchId: selectedBatchId,
            subjectId,
            topicId: topicId || null,
            teacherUserId,
            audience,
            sessionDate,
            startTime,
            endTime,
            room: room.trim(),
            classType,
            instructions: instructions.trim() || null,
          }),
        });
        if (!res.ok) {
          toast.error(isBangla ? 'খসড়া ক্লাস সংরক্ষণ করা যায়নি।' : 'Failed to create draft.');
          return;
        }
        toast.success(
          isBangla
            ? 'নতুন খসড়া (DRAFT) সেশন যুক্ত হয়েছে! প্রকাশ করতে ধাপ ১ ও ২ অনুমোদন দিন।'
            : 'Draft class created!'
        );
        setShowAddModal(false);
        setInstructions('');
        setTopicId('');
      } else if (confirmAction.type === 'step1_review') {
        const res = await fetch('/api/v1/routines', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'step1_review', batchId: selectedBatchId }),
        });
        const json = await res.json();
        if (!res.ok) {
          toast.error(json.error || 'Step 1 failed');
          return;
        }
        setStep1Preview(json);
        setConfirmChecked(false);
        toast.success(
          isBangla
            ? 'ধাপ ১ (রিভিউ ও কনফ্লিক্ট যাচাই) সম্পন্ন! নিচে তুলনা দেখে ধাপ ২ নিশ্চিত করুন।'
            : 'Step 1 Review complete!'
        );
      } else if (confirmAction.type === 'step2_publish') {
        const res = await fetch('/api/v1/routines', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'step2_confirm_publish',
            batchId: selectedBatchId,
            confirmPublication: true,
            changeSummary,
          }),
        });
        const json = await res.json();
        if (!res.ok) {
          toast.error(json.error || 'Step 2 failed');
          return;
        }
        toast.success(
          isBangla
            ? 'ধাপ ২ চূড়ান্ত অনুমোদনের মাধ্যমে রুটিন প্রকাশিত ও শিক্ষার্থীদের নোটিফাই করা হয়েছে!'
            : 'Routine published!'
        );
        setStep1Preview(null);
      } else if (confirmAction.type === 'update_session' && editSession) {
        const res = await fetch('/api/v1/routines', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: editSession.id,
            subjectId: editSubjectId,
            topicId: editTopicId || null,
            teacherUserId: editTeacherId,
            audience: editAudience,
            sessionDate: editDate,
            startTime: editStart,
            endTime: editEnd,
            room: editRoom.trim(),
            classType: editClassType,
            instructions: editInstructions.trim() || null,
          }),
        });
        if (!res.ok) {
          toast.error(isBangla ? 'সেশন আপডেট করা যায়নি।' : 'Update failed.');
          return;
        }
        toast.success(
          isBangla
            ? 'ক্লাস সেশন আপডেট হয়ে DRAFT হয়েছে! প্রকাশ করতে আবার ধাপ ১ ও ২ সম্পন্ন করুন।'
            : 'Updated & reset to DRAFT!'
        );
        setEditSession(null);
      } else if (confirmAction.type === 'cancel_session' && cancelTarget) {
        const res = await fetch('/api/v1/routines', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: cancelTarget.id,
            classStatus: 'CANCELLED',
            cancelReason: cancelReason.trim() || 'অনিবার্য কারণে ক্লাস বাতিল',
          }),
        });
        if (!res.ok) {
          toast.error(isBangla ? 'ক্লাস বাতিল করা যায়নি।' : 'Failed to cancel class.');
          return;
        }
        toast.success(
          isBangla
            ? 'ক্লাস বাতিল (CANCELLED) ও DRAFT হিসেবে রেকর্ড হয়েছে (হাজিরা ও কনফ্লিক্টে ধরা হবে না)।'
            : 'Class cancelled!'
        );
        setCancelTarget(null);
        setCancelReason('');
      } else if (confirmAction.type === 'reactivate_session') {
        const res = await fetch('/api/v1/routines', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: confirmAction.session.id,
            classStatus: 'SCHEDULED',
            cancelReason: null,
          }),
        });
        if (!res.ok) {
          toast.error(isBangla ? 'পুনরায় চালু করা যায়নি।' : 'Failed to reactivate.');
          return;
        }
        toast.success(isBangla ? 'ক্লাসটি পুনরায় DRAFT শিডিউলে ফেরত আনা হয়েছে!' : 'Class reactivated!');
      }
      setConfirmAction(null);
      await loadRoutines();
    } finally {
      setSubmitting(false);
    }
  };

  // Correctly parse proposedSnapshot (Fixed snapshotJson typo!)
  let previousSnapshotRows: any[] = [];
  if (step1Preview?.previousVersion?.proposedSnapshot) {
    try {
      previousSnapshotRows = JSON.parse(step1Preview.previousVersion.proposedSnapshot) || [];
    } catch {
      previousSnapshotRows = [];
    }
  }

  return (
    <DashboardShell>
      <div className="space-y-5">
        <RoutineNavTabs
          batches={batches}
          selectedBatchId={selectedBatchId}
          onBatchChange={setSelectedBatchId}
          sessionsCount={kpiStats.total}
          draftCount={kpiStats.draftCount}
          step1Count={kpiStats.step1Count}
          publishedCount={kpiStats.pubCount}
          conflictsCount={conflicts.length}
          versionsCount={versions.length}
          onAddSession={() => {
            if (!subjectId && subjects[0]) setSubjectId(subjects[0].id);
            if (!teacherUserId && teachers[0]) setTeacherUserId(teachers[0].id);
            setShowAddModal(true);
          }}
          onStep1Review={() => setConfirmAction({ type: 'step1_review' })}
        />

        {/* Compact Conflict Alert Strip */}
        {conflicts.length > 0 && (
          <div className="rounded-2xl border-2 border-rose-300 bg-rose-50/85 p-4 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="space-y-1">
              <strong className="text-rose-800 block">
                {isBangla
                  ? `সতর্কতা: ${d(conflicts.length)}টি সময়/রুম/শিক্ষক কনফ্লিক্ট শনাক্ত হয়েছে`
                  : `${conflicts.length} Schedule Conflicts Detected`}
              </strong>
              {conflicts.slice(0, 2).map((c: any, idx: number) => (
                <p key={idx} className="text-rose-700 font-semibold">• {c.message}</p>
              ))}
            </div>
          </div>
        )}

        {/* Step 2 Explicit Final Publication Banner with REAL Before vs After Diff */}
        {step1Preview && (
          <div className="rounded-[26px] border-2 border-[#0B4D2C] bg-emerald-50/90 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-black text-[#0B4D2C]">
                {isBangla ? 'ধাপ ২ — আগের বনাম নতুন রুটিন তুলনা ও চূড়ান্ত প্রকাশ' : 'Step 2 — Before vs After & Final Publication'}
              </h2>
              <span className="px-3 py-1 rounded-full bg-white border border-emerald-300 text-xs font-bold text-[#0B4D2C]">
                {isBangla
                  ? `রিভিউকৃত: ${d(step1Preview.reviewedCount)}টি | কনফ্লিক্ট: ${d(step1Preview.conflicts?.length || 0)}টি`
                  : `Reviewed: ${step1Preview.reviewedCount} | Conflicts: ${step1Preview.conflicts?.length || 0}`}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="p-3.5 rounded-xl bg-white border border-emerald-200 space-y-1.5">
                <strong className="text-slate-700 block">
                  {isBangla
                    ? `আগের প্রকাশিত ভার্সন (v${d(step1Preview.previousVersion?.versionNumber || 0)})`
                    : `Previous Published (v${step1Preview.previousVersion?.versionNumber || 0})`}
                </strong>
                {previousSnapshotRows.length === 0 ? (
                  <p className="text-slate-500">
                    {isBangla ? 'পূর্বে কোনো প্রকাশিত ভার্সন ছিল না।' : 'No previous published version.'}
                  </p>
                ) : (
                  <ul className="space-y-1 max-h-40 overflow-y-auto">
                    {previousSnapshotRows.map((p: any, idx: number) => (
                      <li key={idx} className="text-slate-600">
                        • {p.date} ({p.startTime}-{p.endTime}) — {p.subject} ({p.teacher}, {p.room})
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="p-3.5 rounded-xl bg-white border border-[#0B4D2C]/50 space-y-1.5">
                <strong className="text-[#0B4D2C] block">
                  {isBangla ? 'প্রস্তাবিত নতুন রুটিন' : 'Proposed Routine'}
                </strong>
                <ul className="space-y-1 max-h-40 overflow-y-auto">
                  {(step1Preview.proposedSessions || []).map((s: any) => (
                    <li key={s.id} className="text-slate-800 font-semibold">
                      • {new Date(s.sessionDate).toISOString().slice(0, 10)} ({s.startTime}-{s.endTime}) —{' '}
                      {isBangla ? s.subject?.nameBn || s.subject?.name : s.subject?.name} ({s.teacherUser?.fullName}, {s.room})
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <input
              type="text"
              value={changeSummary}
              onChange={(e) => setChangeSummary(e.target.value)}
              placeholder={isBangla ? 'পরিবর্তনের সারসংক্ষেপ লিখুন...' : 'Change summary'}
              className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-300 bg-white text-xs font-semibold outline-none"
            />
            <label className="flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={confirmChecked}
                onChange={(e) => setConfirmChecked(e.target.checked)}
                className="w-4 h-4 accent-[#0B4D2C]"
              />
              <span>
                {isBangla
                  ? 'আমি আগের ও নতুন রুটিন তুলনা ও কনফ্লিক্ট যাচাই করেছি এবং শিক্ষার্থীদের জন্য চূড়ান্ত প্রকাশনার অনুমতি দিচ্ছি।'
                  : 'I confirm final publication and notifications to students.'}
              </span>
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  if (!confirmChecked) {
                    toast.error(isBangla ? 'চূড়ান্ত প্রকাশনার চেকবক্সে টিক দিন।' : 'Check final confirmation first.');
                    return;
                  }
                  setConfirmAction({ type: 'step2_publish' });
                }}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#0B4D2C] to-[#13884D] text-white text-xs font-bold cursor-pointer shadow-xs"
              >
                {isBangla ? 'ধাপ ২: চূড়ান্ত প্রকাশ নিশ্চিত করুন' : 'Step 2: Confirm Final Publication'}
              </button>
              <button
                type="button"
                onClick={() => setStep1Preview(null)}
                className="px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
              >
                {isBangla ? 'বন্ধ' : 'Close'}
              </button>
            </div>
          </div>
        )}

        {/* Toolbar: Status Filters, View Toggle (Board vs Table), Search */}
        <div className="glass-3d-bento rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { key: 'ALL', labelBn: 'সব সেশন', labelEn: 'All' },
                { key: 'DRAFT', labelBn: 'খসড়া', labelEn: 'Draft' },
                { key: 'STEP1_APPROVED', labelBn: 'ধাপ ১ সম্পন্ন', labelEn: 'Step 1' },
                { key: 'PUBLISHED', labelBn: 'প্রকাশিত', labelEn: 'Published' },
                { key: 'CANCELLED', labelBn: 'বাতিল', labelEn: 'Cancelled' },
              ] as const
            ).map((f) => (
              <button
                key={f.key}
                type="button"
                onClick={() => setStatusFilter(f.key)}
                className={`px-3 py-1.5 rounded-xl font-bold border transition cursor-pointer ${
                  statusFilter === f.key
                    ? 'bg-[#0B4D2C] text-white border-[#0B4D2C]'
                    : 'bg-white border-emerald-200 text-slate-700 hover:border-[#0B4D2C]'
                }`}
              >
                {isBangla ? f.labelBn : f.labelEn}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl bg-emerald-50 p-0.5 border border-emerald-200 font-bold">
              <button
                type="button"
                onClick={() => setViewMode('board')}
                className={`px-3 py-1 rounded-lg cursor-pointer transition ${
                  viewMode === 'board' ? 'bg-[#0B4D2C] text-white' : 'text-[#0B4D2C]'
                }`}
              >
                {isBangla ? 'দিনভিত্তিক বোর্ড' : 'Day Board'}
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`px-3 py-1 rounded-lg cursor-pointer transition ${
                  viewMode === 'table' ? 'bg-[#0B4D2C] text-white' : 'text-[#0B4D2C]'
                }`}
              >
                {isBangla ? 'তালিকা' : 'Table'}
              </button>
            </div>

            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={isBangla ? 'বিষয়, শিক্ষক বা রুম খুঁজুন...' : 'Search subject, teacher or room...'}
              className="w-full sm:w-56 px-3.5 py-2 rounded-xl border border-emerald-200 bg-white outline-none focus:border-[#0B4D2C]"
            />
          </div>
        </div>

        {/* Full-Width Clean Routine Board OR Table */}
        <div className="glass-3d-bento rounded-[26px] p-5">
          {loading ? (
            <div className="p-10 text-center text-xs text-slate-500">{isBangla ? 'রুটিন লোড হচ্ছে...' : 'Loading routines...'}</div>
          ) : filteredSessions.length === 0 ? (
            <div className="p-10 rounded-2xl glass-emerald-card-subtle text-center space-y-3 text-xs text-slate-500">
              <p className="font-semibold">
                {isBangla ? 'এই ফিল্টারে কোনো ক্লাস সেশন নেই। ওপরে "+ নতুন ক্লাস যোগ করুন" থেকে যুক্ত করুন।' : 'No sessions found.'}
              </p>
            </div>
          ) : viewMode === 'board' ? (
            <div className="space-y-5">
              {groupedByDate.map(([dateKey, dayList]) => (
                <div key={dateKey} className="space-y-2.5">
                  <div className="flex items-center gap-2 border-b border-emerald-100 pb-2">
                    <span className="px-3 py-1 rounded-full bg-[#0B4D2C] text-white text-xs font-mono font-bold">
                      {d(dateKey)}
                    </span>
                    <span className="text-xs font-bold text-slate-500">
                      {isBangla ? `মোট ${d(dayList.length)}টি ক্লাস` : `${dayList.length} classes`}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                    {dayList.map((s: any) => {
                      const isCancelled = s.classStatus === 'CANCELLED';
                      return (
                        <div
                          key={s.id}
                          className={`rounded-2xl border-2 p-4 space-y-2.5 text-xs flex flex-col justify-between ${
                            isCancelled
                              ? 'border-rose-200 bg-rose-50/50 opacity-85'
                              : 'glass-emerald-card-subtle border-emerald-200/80'
                          }`}
                        >
                          <div className="space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="px-2.5 py-0.5 rounded-lg bg-white border border-emerald-200 font-mono font-black text-[#0B4D2C]">
                                {s.startTime} - {s.endTime}
                              </span>
                              <span
                                className={`px-2.5 py-0.5 rounded-full font-bold text-[10px] border ${
                                  isCancelled
                                    ? 'bg-rose-100 border-rose-300 text-rose-800'
                                    : s.approvalStatus === 'PUBLISHED'
                                    ? 'bg-[#E8F8F0] border-emerald-200 text-[#047857]'
                                    : s.approvalStatus === 'STEP1_APPROVED'
                                    ? 'bg-amber-50 border-amber-200 text-amber-800'
                                    : 'bg-slate-100 border-slate-200 text-slate-700'
                                }`}
                              >
                                {isCancelled ? (isBangla ? 'বাতিল' : 'CANCELLED') : `${s.approvalStatus} (v${d(s.versionNumber)})`}
                              </span>
                            </div>

                            <div>
                              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                                {isBangla ? s.subject?.nameBn || s.subject?.name : s.subject?.name}
                              </h3>
                              {s.topic && (
                                <p className="text-[11px] font-semibold text-[#0B4D2C]">
                                  {isBangla ? s.topic.titleBn || s.topic.title : s.topic.title}
                                </p>
                              )}
                            </div>

                            <div className="flex flex-wrap gap-1.5 text-[11px] text-slate-700 font-semibold">
                              <span className="px-2 py-0.5 rounded bg-white border border-slate-200">{s.teacherUser?.fullName}</span>
                              <span className="px-2 py-0.5 rounded bg-white border border-slate-200">{s.room}</span>
                              <span className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-[#0B4D2C]">
                                {formatSessionAudienceLabel(s.audience, s.batch, isBangla)}
                              </span>
                            </div>

                            {s.instructions && (
                              <p className="text-[11px] text-slate-600 bg-white/80 rounded-xl p-2 border border-slate-100">
                                <strong>{isBangla ? 'নির্দেশনা: ' : 'Note: '}</strong>
                                {s.instructions}
                              </p>
                            )}
                            {isCancelled && s.cancelReason && (
                              <p className="text-[11px] text-rose-700 bg-white/90 rounded-xl p-2 border border-rose-200">
                                <strong>{isBangla ? 'বাতিলের কারণ: ' : 'Cancelled: '}</strong>
                                {s.cancelReason}
                              </p>
                            )}
                          </div>

                          <div className="flex flex-wrap justify-end gap-1.5 pt-2 border-t border-emerald-100">
                            <button
                              type="button"
                              onClick={() => {
                                setEditSession(s);
                                setEditSubjectId(s.subjectId);
                                setEditTopicId(s.topicId || '');
                                setEditTeacherId(s.teacherUserId);
                                setEditAudience(s.audience || 'ALL');
                                setEditDate(new Date(s.sessionDate).toISOString().slice(0, 10));
                                setEditStart(s.startTime);
                                setEditEnd(s.endTime);
                                setEditRoom(s.room);
                                setEditClassType(s.classType || 'LECTURE');
                                setEditInstructions(s.instructions || '');
                              }}
                              className="px-3 py-1 rounded-lg bg-white border border-emerald-200 text-[#0B4D2C] font-bold cursor-pointer hover:bg-emerald-50"
                            >
                              {isBangla ? 'সম্পাদনা' : 'Edit'}
                            </button>
                            {isCancelled ? (
                              <button
                                type="button"
                                onClick={() => setConfirmAction({ type: 'reactivate_session', session: s })}
                                className="px-3 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-[#0B4D2C] font-bold cursor-pointer"
                              >
                                {isBangla ? 'পুনরায় চালু' : 'Reactivate'}
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setCancelReason('');
                                  setCancelTarget(s);
                                }}
                                className="px-3 py-1 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 font-bold cursor-pointer"
                              >
                                {isBangla ? 'বাতিল করুন' : 'Cancel'}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-emerald-100">
              <table className="w-full text-xs text-left">
                <thead className="bg-emerald-50/80 text-[#0B4D2C] font-extrabold">
                  <tr>
                    <th className="p-3">{isBangla ? 'তারিখ ও সময়' : 'Date & Time'}</th>
                    <th className="p-3">{isBangla ? 'বিষয় ও গ্রুপ' : 'Subject'}</th>
                    <th className="p-3">{isBangla ? 'শিক্ষক' : 'Teacher'}</th>
                    <th className="p-3">{isBangla ? 'রুম' : 'Room'}</th>
                    <th className="p-3">{isBangla ? 'অবস্থা' : 'Status'}</th>
                    <th className="p-3 text-right">{isBangla ? 'অ্যাকশন' : 'Actions'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-emerald-100/70">
                  {filteredSessions.map((s: any) => (
                    <tr key={s.id} className="hover:bg-emerald-50/35">
                      <td className="p-3 font-numeric whitespace-nowrap">
                        <strong>{d(new Date(s.sessionDate).toISOString().slice(0, 10))}</strong><br />
                        <span className="text-slate-500">{s.startTime} - {s.endTime}</span>
                      </td>
                      <td className="p-3">
                        <strong className="text-slate-900 block">{isBangla ? s.subject?.nameBn || s.subject?.name : s.subject?.name}</strong>
                        <span className="text-[10.5px] text-[#0B4D2C] font-semibold">{formatSessionAudienceLabel(s.audience, s.batch, isBangla)}</span>
                      </td>
                      <td className="p-3 font-semibold">{s.teacherUser?.fullName}</td>
                      <td className="p-3">{s.room}</td>
                      <td className="p-3">
                        <span className="px-2.5 py-0.5 rounded-full font-bold text-[10px] border bg-white border-emerald-200">
                          {s.classStatus === 'CANCELLED' ? 'CANCELLED' : `${s.approvalStatus} (v${d(s.versionNumber)})`}
                        </span>
                      </td>
                      <td className="p-3 text-right whitespace-nowrap space-x-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditSession(s);
                            setEditSubjectId(s.subjectId);
                            setEditTopicId(s.topicId || '');
                            setEditTeacherId(s.teacherUserId);
                            setEditAudience(s.audience || 'ALL');
                            setEditDate(new Date(s.sessionDate).toISOString().slice(0, 10));
                            setEditStart(s.startTime);
                            setEditEnd(s.endTime);
                            setEditRoom(s.room);
                            setEditClassType(s.classType || 'LECTURE');
                            setEditInstructions(s.instructions || '');
                          }}
                          className="px-2.5 py-1 rounded-lg bg-white border border-emerald-200 text-[#0B4D2C] font-bold cursor-pointer"
                        >
                          {isBangla ? 'সম্পাদনা' : 'Edit'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Add Draft Class Session Modal */}
      <AppModal
        open={showAddModal}
        onClose={() => setShowAddModal(false)}
        title={isBangla ? 'নতুন খসড়া (DRAFT) ক্লাস যুক্ত করুন' : 'Add Draft Class Session'}
        maxWidthClass="max-w-lg"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!subjectId || !teacherUserId || !sessionDate) {
              toast.error(isBangla ? 'বিষয়, শিক্ষক ও তারিখ নির্বাচন করুন।' : 'Fill required fields.');
              return;
            }
            setConfirmAction({ type: 'create_draft' });
          }}
          className="space-y-3 text-xs"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">{isBangla ? 'বিষয়' : 'Subject'}</label>
              <BrandedSelect ariaLabel="Subject" value={subjectId} onChange={(v) => { setSubjectId(v); setTopicId(''); }} options={subjectOptions} />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">{isBangla ? 'অধ্যায় / টপিক (ঐচ্ছিক)' : 'Topic (Optional)'}</label>
              <BrandedSelect ariaLabel="Topic" value={topicId} onChange={setTopicId} options={topicsForSubject(subjectId)} />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">{isBangla ? 'নির্ধারিত শিক্ষক' : 'Teacher'}</label>
              <BrandedSelect ariaLabel="Teacher" value={teacherUserId} onChange={setTeacherUserId} options={teacherOptions} />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">{isBangla ? 'কোন ব্যাচ / গ্রুপের ক্লাস' : 'Batch / Group'}</label>
              <BrandedSelect
                ariaLabel="Audience"
                value={audience}
                onChange={setAudience}
                options={audienceSelectOptions}
              />
            </div>
          </div>

          <BrandedDatePicker value={sessionDate} onChange={setSessionDate} label={isBangla ? 'ক্লাসের তারিখ' : 'Class Date'} />

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block font-bold text-slate-700 mb-1">{isBangla ? 'শুরু' : 'Start'}</label>
              <input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} required className="w-full px-2.5 py-2 rounded-xl border border-emerald-200 bg-white" />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">{isBangla ? 'শেষ' : 'End'}</label>
              <input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} required className="w-full px-2.5 py-2 rounded-xl border border-emerald-200 bg-white" />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">{isBangla ? 'রুম' : 'Room'}</label>
              <input type="text" value={room} onChange={(e) => setRoom(e.target.value)} required className="w-full px-2.5 py-2 rounded-xl border border-emerald-200 bg-white font-semibold" />
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">{isBangla ? 'ক্লাসের ধরন' : 'Class Type'}</label>
            <BrandedSelect
              ariaLabel="Class Type"
              value={classType}
              onChange={setClassType}
              options={[
                { value: 'LECTURE', label: isBangla ? 'লেকচার' : 'Lecture' },
                { value: 'LAB', label: isBangla ? 'প্র্যাকটিক্যাল / ল্যাব' : 'Lab' },
                { value: 'WORKSHOP', label: isBangla ? 'ওয়ার্কশপ' : 'Workshop' },
              ]}
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">{isBangla ? 'প্রাসঙ্গিক নির্দেশনা (ঐচ্ছিক)' : 'Class Instructions (Optional)'}</label>
            <textarea
              rows={2}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder={isBangla ? 'যেমন: ল্যাপটপ ও পূর্বের অ্যাসাইনমেন্ট সাথে আনবেন' : 'Special instructions...'}
              className="w-full px-3.5 py-2 rounded-xl border border-emerald-200 bg-white"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowAddModal(false)} className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 font-bold cursor-pointer">
              {isBangla ? 'বাতিল' : 'Cancel'}
            </button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#0B4D2C] to-[#13884D] text-white font-bold cursor-pointer">
              {isBangla ? 'খসড়া (DRAFT) সংরক্ষণ' : 'Save Draft'}
            </button>
          </div>
        </form>
      </AppModal>

      {/* Edit Session Modal */}
      <AppModal
        open={Boolean(editSession)}
        onClose={() => setEditSession(null)}
        title={isBangla ? 'ক্লাস সম্পাদনা ও শিক্ষক পরিবর্তন' : 'Edit Class Session'}
        maxWidthClass="max-w-lg"
      >
        {editSession && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setConfirmAction({ type: 'update_session' });
            }}
            className="space-y-3 text-xs"
          >
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 font-semibold">
              {isBangla
                ? 'সতর্কতা: পরিবর্তন করলে সেশনটি খসড়া (DRAFT) হয়ে যাবে এবং প্রকাশের জন্য পুনরায় ধাপ ১ ও ২ অনুমোদন লাগবে।'
                : 'Changes reset status to DRAFT requiring 2-Step Approval.'}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">{isBangla ? 'বিষয়' : 'Subject'}</label>
                <BrandedSelect ariaLabel="Subject" value={editSubjectId} onChange={setEditSubjectId} options={subjectOptions} />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">{isBangla ? 'শিক্ষক / বিকল্প শিক্ষক' : 'Teacher'}</label>
                <BrandedSelect ariaLabel="Teacher" value={editTeacherId} onChange={setEditTeacherId} options={teacherOptions} />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">{isBangla ? 'অধ্যায় / টপিক' : 'Topic'}</label>
                <BrandedSelect ariaLabel="Topic" value={editTopicId} onChange={setEditTopicId} options={topicsForSubject(editSubjectId)} />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">{isBangla ? 'ব্যাচ / গ্রুপ' : 'Batch / Group'}</label>
                <BrandedSelect
                  ariaLabel="Audience"
                  value={editAudience}
                  onChange={setEditAudience}
                  options={audienceSelectOptions}
                />
              </div>
            </div>
            <BrandedDatePicker value={editDate} onChange={setEditDate} label={isBangla ? 'তারিখ' : 'Date'} />
            <div className="grid grid-cols-3 gap-2">
              <input type="time" value={editStart} onChange={(e) => setEditStart(e.target.value)} required className="px-2.5 py-2 rounded-xl border border-emerald-200 bg-white" />
              <input type="time" value={editEnd} onChange={(e) => setEditEnd(e.target.value)} required className="px-2.5 py-2 rounded-xl border border-emerald-200 bg-white" />
              <input type="text" value={editRoom} onChange={(e) => setEditRoom(e.target.value)} required className="px-2.5 py-2 rounded-xl border border-emerald-200 bg-white font-semibold" />
            </div>
            <textarea
              rows={2}
              value={editInstructions}
              onChange={(e) => setEditInstructions(e.target.value)}
              placeholder={isBangla ? 'ক্লাস নির্দেশনা (ঐচ্ছিক)' : 'Instructions'}
              className="w-full px-3.5 py-2 rounded-xl border border-emerald-200 bg-white"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditSession(null)} className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 font-bold cursor-pointer">
                {isBangla ? 'বাতিল' : 'Cancel'}
              </button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-[#0B4D2C] text-white font-bold cursor-pointer">
                {isBangla ? 'হালনাগাদ করুন' : 'Update Session'}
              </button>
            </div>
          </form>
        )}
      </AppModal>

      {/* Cancel Class Modal */}
      <AppModal
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        title={isBangla ? 'ক্লাস সেশন বাতিল (CANCELLED)' : 'Cancel Class Session'}
        maxWidthClass="max-w-md"
      >
        {cancelTarget && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setConfirmAction({ type: 'cancel_session' });
            }}
            className="space-y-3 text-xs"
          >
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 font-semibold">
              {isBangla
                ? 'ক্লাসটি বাতিল হিসেবে চিহ্নিত হলে শিক্ষার্থীদের অনুপস্থিতি হিসাবে গণনা হবে না এবং কনফ্লিক্ট থেকেও বাদ যাবে।'
                : 'Cancelled classes are excluded from attendance absences and schedule conflicts.'}
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">{isBangla ? 'বাতিলের কারণ' : 'Cancellation Reason'}</label>
              <textarea
                rows={2}
                required
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder={isBangla ? 'যেমন: অনিবার্য কারণবশত আজকের ক্লাস স্থগিত' : 'Reason for cancelling...'}
                className="w-full px-3.5 py-2 rounded-xl border border-rose-200 bg-white outline-none"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setCancelTarget(null)} className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 font-bold cursor-pointer">
                {isBangla ? 'বন্ধ' : 'Close'}
              </button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-rose-600 text-white font-bold cursor-pointer">
                {isBangla ? 'বাতিল নিশ্চিত করুন →' : 'Proceed →'}
              </button>
            </div>
          </form>
        )}
      </AppModal>

      <ConfirmActionModal
        open={Boolean(confirmAction)}
        onClose={() => setConfirmAction(null)}
        onConfirm={executeConfirmed}
        loading={submitting}
        tone={confirmAction?.type === 'cancel_session' ? 'danger' : 'emerald'}
        title={isBangla ? 'রুটিন অ্যাকশন নিশ্চিতকরণ' : 'Confirm Routine Action'}
        message={
          confirmAction?.type === 'step2_publish'
            ? isBangla
              ? 'চূড়ান্ত প্রকাশ করলে সব শিক্ষার্থী এই রুটিন দেখতে ও নোটিফিকেশন পাবেন। নিশ্চিত তো?'
              : 'Publish final routine to students?'
            : isBangla
            ? 'আপনি কি এই কাজটি নিশ্চিতভাবে সম্পন্ন করতে চান?'
            : 'Proceed with this routine update?'
        }
      />
    </DashboardShell>
  );
}
