'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { LeaveNavTabs } from '@/components/leave/LeaveNavTabs';
import { BrandedSelect } from '@/components/ui/BrandedSelect';
import { StudentRollSearchInput } from '@/components/ui/StudentRollSearchInput';
import { BrandedDatePicker } from '@/components/ui/BrandedCalendar';
import { AppModal } from '@/components/ui/AppModal';
import { ConfirmActionModal } from '@/components/ui/ConfirmActionModal';
import { useLanguage } from '@/contexts/LanguageContext';
import toast from 'react-hot-toast';

function CatchUpContent() {
  const { isBangla, d } = useLanguage();
  const searchParams = useSearchParams();
  const preStudentId = searchParams.get('studentId') || '';
  const preLeaveId = searchParams.get('leaveId') || '';

  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  // Schedule Form State
  const [studentId, setStudentId] = useState(preStudentId);
  const [leaveId, setLeaveId] = useState(preLeaveId);
  const [missedSessionId, setMissedSessionId] = useState('');
  const [scheduledDate, setScheduledDate] = useState('');
  const [activityTitle, setActivityTitle] = useState('');
  const [notes, setNotes] = useState('');

  // List Filter State
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'COMPLETED'>('ALL');

  // Edit Modal State
  const [editingItem, setEditingItem] = useState<any>(null);
  const [editDate, setEditDate] = useState('');
  const [editTitle, setEditTitle] = useState('');
  const [editNotes, setEditNotes] = useState('');

  // Unified Confirmation Modal
  const [confirmAction, setConfirmAction] = useState<
    | { type: 'schedule' }
    | { type: 'complete'; id: string; title: string }
    | { type: 'update' }
    | { type: 'delete'; id: string; title: string }
    | null
  >(null);
  const [submitting, setSubmitting] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/v1/leave', { cache: 'no-store' });
      if (res.ok) setData(await res.json());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (preStudentId) setStudentId(preStudentId);
    if (preLeaveId) setLeaveId(preLeaveId);
  }, [preStudentId, preLeaveId]);

  const students = useMemo(() => data?.students || [], [data]);
  const applications = useMemo(() => data?.applications || [], [data]);
  const sessions = useMemo(() => data?.sessions || [], [data]);
  const catchUps = useMemo(() => data?.catchUps || [], [data]);

  const studentOptions = useMemo(
    () =>
      students.map((s: any) => ({
        value: s.id,
        label: `${s.studentIdNumber} — ${s.user?.fullName || ''}${s.batch?.name ? ` (${s.batch.name})` : ''}`,
      })),
    [students]
  );

  const leaveOptionsForStudent = useMemo(() => {
    const filtered = studentId
      ? applications.filter((a: any) => a.studentId === studentId)
      : applications;
    return [
      { value: '', label: isBangla ? 'নির্দিষ্ট ছুটি ছাড়াই (সাধারণ ক্যাচ-আপ)' : 'No Specific Leave Link' },
      ...filtered.map((a: any) => ({
        value: a.id,
        label: `${a.student?.studentIdNumber || ''} • ${new Date(a.startDate).toISOString().slice(0, 10)} → ${new Date(a.endDate).toISOString().slice(0, 10)} (${a.missedSessions?.length || 0} ক্লাস)`,
      })),
    ];
  }, [applications, studentId, isBangla]);

  const sessionOptions = useMemo(() => {
    const activeLeave = leaveId ? applications.find((a: any) => a.id === leaveId) : null;
    const missedIds = new Set<string>(
      (activeLeave?.missedSessions || []).map((ms: any) => ms.id)
    );
    const chosenStudent = students.find((s: any) => s.id === studentId);
    const batchFiltered = chosenStudent?.batchId
      ? sessions.filter((s: any) => s.batchId === chosenStudent.batchId)
      : sessions;
    const listToShow = batchFiltered.length > 0 ? batchFiltered : sessions;

    const missedList = (activeLeave?.missedSessions || []).map((ms: any) => ({
      value: ms.id,
      label: `[ছুটিতে মিস হওয়া] ${isBangla ? ms.subjectNameBn : ms.subjectName} (${new Date(ms.sessionDate).toISOString().slice(0, 10)})`,
    }));

    const regularList = listToShow
      .filter((s: any) => !missedIds.has(s.id))
      .slice(0, 40)
      .map((s: any) => ({
        value: s.id,
        label: `${isBangla ? s.subject?.nameBn || s.subject?.name : s.subject?.name} (${new Date(s.sessionDate).toISOString().slice(0, 10)}${s.startTime ? ` • ${s.startTime}` : ''})`,
      }));

    return [
      { value: '', label: isBangla ? 'মিস হওয়া মূল ক্লাস নির্বাচন করুন (ঐচ্ছিক)' : 'Select Missed Class (Optional)' },
      ...missedList,
      ...regularList,
    ];
  }, [applications, leaveId, students, studentId, sessions, isBangla]);

  const filteredCatchUps = useMemo(() => {
    const q = search.trim().toLowerCase();
    return catchUps.filter((c: any) => {
      if (statusFilter === 'PENDING' && c.status === 'COMPLETED') return false;
      if (statusFilter === 'COMPLETED' && c.status !== 'COMPLETED') return false;
      if (!q) return true;
      return (
        String(c.activityTitle || '').toLowerCase().includes(q) ||
        String(c.student?.studentIdNumber || '').toLowerCase().includes(q) ||
        String(c.student?.user?.fullName || '').toLowerCase().includes(q)
      );
    });
  }, [catchUps, statusFilter, search]);

  const executeConfirmed = async () => {
    if (!confirmAction) return;
    setSubmitting(true);
    try {
      let payload: any = null;
      if (confirmAction.type === 'schedule') {
        payload = {
          action: 'schedule_catchup',
          studentId,
          leaveApplicationId: leaveId || null,
          missedSessionId: missedSessionId || null,
          scheduledDate,
          activityTitle: activityTitle.trim(),
          notes: notes.trim(),
        };
      } else if (confirmAction.type === 'complete') {
        payload = { action: 'complete_catchup', id: confirmAction.id };
      } else if (confirmAction.type === 'update') {
        payload = {
          action: 'update_catchup',
          id: editingItem.id,
          scheduledDate: editDate,
          activityTitle: editTitle.trim(),
          notes: editNotes.trim(),
        };
      } else if (confirmAction.type === 'delete') {
        payload = { action: 'delete_catchup', id: confirmAction.id };
      }

      const res = await fetch('/api/v1/leave', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || (isBangla ? 'কাজটি সম্পন্ন করা যায়নি।' : 'Operation failed.'));
        return;
      }

      if (confirmAction.type === 'schedule') {
        toast.success(
          isBangla
            ? 'ক্যাচ-আপ ক্লাস নির্ধারিত হয়েছে ও শিক্ষার্থীকে নোটিফিকেশন পাঠানো হয়েছে!'
            : 'Catch-up scheduled & student notified!'
        );
        setActivityTitle('');
        setNotes('');
        setMissedSessionId('');
      } else if (confirmAction.type === 'complete') {
        toast.success(isBangla ? 'ক্যাচ-আপ ক্লাস সম্পন্ন হিসেবে চিহ্নিত হয়েছে!' : 'Catch-up marked completed!');
      } else if (confirmAction.type === 'update') {
        toast.success(isBangla ? 'ক্যাচ-আপ ক্লাসের তথ্য হালনাগাদ হয়েছে!' : 'Catch-up updated!');
        setEditingItem(null);
      } else if (confirmAction.type === 'delete') {
        toast.success(isBangla ? 'ক্যাচ-আপ এন্ট্রি মুছে ফেলা হয়েছে!' : 'Catch-up deleted!');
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
        <LeaveNavTabs summary={data?.summary} />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Schedule Form */}
          <div className="lg:col-span-5">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!studentId || !scheduledDate || !activityTitle.trim()) {
                  toast.error(isBangla ? 'শিক্ষার্থী, তারিখ ও টপিক অবশ্যই দিন।' : 'Fill required fields.');
                  return;
                }
                setConfirmAction({ type: 'schedule' });
              }}
              className="glass-3d-bento rounded-[26px] p-5 space-y-3.5 text-xs"
            >
              <div className="space-y-1">
                <h2 className="text-base font-black text-slate-900 dark:text-white">
                  {isBangla ? 'মিস হওয়া ক্লাস পূরণের বিকল্প সিডিউল (ক্যাচ-আপ)' : 'Schedule Recovery / Catch-up Class'}
                </h2>
                <p className="text-[11px] text-slate-500">
                  {isBangla
                    ? 'ক্যাচ-আপ মানে হলো: ছুটিতে থাকার কারণে কোনো মূল ক্লাস মিস হলে পরে কোন তারিখে সেই ক্লাসটি করে নেওয়া হবে তা ঠিক করা।'
                    : 'Catch-up means scheduling a recovery session for classes missed during approved leave.'}
                </p>
              </div>

              <StudentRollSearchInput
                students={students}
                value={studentId}
                onChange={(val) => {
                  setStudentId(val);
                  setLeaveId('');
                  setMissedSessionId('');
                }}
                label={isBangla ? 'শিক্ষার্থীর রোল নম্বর লিখুন (নাম অটো আসবে)' : 'Search Student by Roll Number'}
              />

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {isBangla ? 'সংশ্লিষ্ট ছুটি (মিস ক্লাস ধরতে)' : 'Linked Leave Application'}
                </label>
                <BrandedSelect
                  ariaLabel="Linked Leave"
                  value={leaveId}
                  onChange={(val) => {
                    setLeaveId(val);
                    setMissedSessionId('');
                  }}
                  options={leaveOptionsForStudent}
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {isBangla ? 'মিস হওয়া ক্লাস / সেশন' : 'Missed Class Session'}
                </label>
                <BrandedSelect
                  ariaLabel="Missed Session"
                  value={missedSessionId}
                  onChange={setMissedSessionId}
                  options={sessionOptions}
                />
              </div>

              <BrandedDatePicker
                value={scheduledDate}
                onChange={setScheduledDate}
                label={isBangla ? 'ক্যাচ-আপ ক্লাসের তারিখ' : 'Catch-up Date'}
              />

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {isBangla ? 'ক্যাচ-আপ টপিক / কার্যক্রম' : 'Catch-up Topic / Activity'}
                </label>
                <input
                  type="text"
                  required
                  value={activityTitle}
                  onChange={(e) => setActivityTitle(e.target.value)}
                  placeholder={isBangla ? 'যেমন: মিস হওয়া ল্যাব ও রিভিশন সেশন' : 'e.g. Lab recovery session'}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-200 bg-white dark:bg-slate-900 font-semibold outline-none focus:border-[#0B4D2C]"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {isBangla ? 'নির্দেশনা / নোট (ঐচ্ছিক)' : 'Instructions / Notes'}
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={isBangla ? 'সময়, রুম বা শিক্ষকের নির্দেশনা লিখুন...' : 'Time, room or notes...'}
                  className="w-full px-3.5 py-2 rounded-xl border border-emerald-200 bg-white dark:bg-slate-900 outline-none focus:border-[#0B4D2C]"
                />
              </div>

              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#0B4D2C] to-[#13884D] text-white font-bold cursor-pointer shadow-xs"
              >
                {isBangla ? 'ক্যাচ-আপ নির্ধারণ ও নোটিফাই করুন' : 'Schedule & Notify Student'}
              </button>
            </form>
          </div>

          {/* Right: Scheduled Catch-ups List */}
          <div className="lg:col-span-7 glass-3d-bento rounded-[26px] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { key: 'ALL', labelBn: 'সব', labelEn: 'All' },
                    { key: 'PENDING', labelBn: 'চলমান', labelEn: 'Pending' },
                    { key: 'COMPLETED', labelBn: 'সম্পন্ন', labelEn: 'Completed' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => setStatusFilter(f.key)}
                    className={`px-3 py-1.5 rounded-xl font-bold border transition cursor-pointer ${
                      statusFilter === f.key
                        ? 'bg-[#0B4D2C] text-white border-[#0B4D2C]'
                        : 'bg-white border-emerald-200 text-slate-700'
                    }`}
                  >
                    {isBangla ? f.labelBn : f.labelEn}
                  </button>
                ))}
              </div>

              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={isBangla ? 'টপিক, রোল বা নাম খুঁজুন...' : 'Search topic, roll or name...'}
                className="w-full sm:w-56 px-3 py-1.5 rounded-xl border border-emerald-200 bg-white outline-none focus:border-[#0B4D2C]"
              />
            </div>

            {loading ? (
              <div className="p-8 text-center text-xs text-slate-500">
                {isBangla ? 'তালিকা লোড হচ্ছে...' : 'Loading scheduled catch-ups...'}
              </div>
            ) : filteredCatchUps.length === 0 ? (
              <div className="p-8 rounded-2xl glass-emerald-card-subtle text-center text-xs text-slate-500">
                {isBangla ? 'কোনো ক্যাচ-আপ ক্লাস পাওয়া যায়নি।' : 'No catch-up classes found.'}
              </div>
            ) : (
              <div className="space-y-3">
                {filteredCatchUps.map((c: any) => (
                  <div
                    key={c.id}
                    className="p-4 rounded-2xl glass-emerald-card-subtle border border-emerald-200/80 space-y-2.5 text-xs"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-2 py-0.5 rounded-full bg-[#0B4D2C] text-white font-mono font-bold text-[10.5px]">
                            {c.student?.studentIdNumber || '—'}
                          </span>
                          <strong className="text-sm text-slate-900 dark:text-white">
                            {c.activityTitle}
                          </strong>
                        </div>
                        <p className="text-[11px] text-slate-600 mt-1 font-semibold">
                          {c.student?.user?.fullName} • {c.student?.batch?.name || ''}
                          {c.missedSession?.subject
                            ? ` • ${isBangla ? 'মিস ক্লাস: ' : 'Missed: '}${isBangla ? c.missedSession.subject.nameBn || c.missedSession.subject.name : c.missedSession.subject.name}`
                            : ''}
                        </p>
                      </div>

                      <span
                        className={`px-2.5 py-1 rounded-full text-[10.5px] font-bold border ${
                          c.status === 'COMPLETED'
                            ? 'bg-[#E8F8F0] border-emerald-300 text-[#047857]'
                            : 'bg-amber-50 border-amber-200 text-amber-800'
                        }`}
                      >
                        {c.status === 'COMPLETED'
                          ? isBangla ? 'সম্পন্ন' : 'COMPLETED'
                          : isBangla ? 'চলমান' : 'PENDING'}
                      </span>
                    </div>

                    {c.notes && (
                      <p className="text-[11px] text-slate-600 bg-white/75 rounded-lg px-3 py-1.5 border border-emerald-100">
                        {c.notes}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-emerald-100">
                      <span className="font-mono font-bold text-[#0B4D2C]">
                        {isBangla ? 'তারিখ: ' : 'Date: '}
                        {d(new Date(c.scheduledDate).toISOString().slice(0, 10))}
                      </span>

                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingItem(c);
                            setEditDate(new Date(c.scheduledDate).toISOString().slice(0, 10));
                            setEditTitle(c.activityTitle || '');
                            setEditNotes(c.notes || '');
                          }}
                          className="px-3 py-1 rounded-lg bg-white border border-emerald-200 text-[#0B4D2C] font-bold cursor-pointer"
                        >
                          {isBangla ? 'এডিট' : 'Edit'}
                        </button>
                        {c.status !== 'COMPLETED' && (
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmAction({ type: 'complete', id: c.id, title: c.activityTitle })
                            }
                            className="px-3 py-1 rounded-lg bg-[#0B4D2C] text-white font-bold cursor-pointer"
                          >
                            {isBangla ? 'সম্পন্ন করুন' : 'Mark Done'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmAction({ type: 'delete', id: c.id, title: c.activityTitle })
                          }
                          className="px-2.5 py-1 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 font-bold cursor-pointer"
                        >
                          {isBangla ? 'মুছুন' : 'Delete'}
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Edit Catch-Up Modal */}
      <AppModal
        open={Boolean(editingItem)}
        onClose={() => setEditingItem(null)}
        title={isBangla ? 'ক্যাচ-আপ ক্লাস সম্পাদনা' : 'Edit Catch-up Class'}
        maxWidthClass="max-w-md"
      >
        {editingItem && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setConfirmAction({ type: 'update' });
            }}
            className="space-y-3 text-xs"
          >
            <BrandedDatePicker
              value={editDate}
              onChange={setEditDate}
              label={isBangla ? 'নতুন তারিখ' : 'New Date'}
            />
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {isBangla ? 'টপিক / শিরোনাম' : 'Activity Title'}
              </label>
              <input
                type="text"
                required
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-200 bg-white font-semibold"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {isBangla ? 'নোট' : 'Notes'}
              </label>
              <textarea
                rows={2}
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-emerald-200 bg-white"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 font-bold cursor-pointer"
              >
                {isBangla ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#0B4D2C] text-white font-bold cursor-pointer"
              >
                {isBangla ? 'সংরক্ষণ করুন' : 'Update'}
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
        tone={confirmAction?.type === 'delete' ? 'danger' : 'emerald'}
        title={
          confirmAction?.type === 'schedule'
            ? isBangla ? 'ক্যাচ-আপ নির্ধারণ নিশ্চিতকরণ' : 'Confirm Schedule Catch-up'
            : confirmAction?.type === 'complete'
            ? isBangla ? 'ক্যাচ-আপ সম্পন্ন নিশ্চিতকরণ' : 'Confirm Mark Completed'
            : confirmAction?.type === 'update'
            ? isBangla ? 'ক্যাচ-আপ হালনাগাদ নিশ্চিতকরণ' : 'Confirm Update Catch-up'
            : isBangla ? 'ক্যাচ-আপ মুছে ফেলা নিশ্চিতকরণ' : 'Confirm Delete Catch-up'
        }
        message={
          confirmAction?.type === 'schedule'
            ? isBangla
              ? `"${activityTitle}" ক্যাচ-আপ ক্লাসটি নির্ধারণ করে শিক্ষার্থীকে নোটিফিকেশন পাঠাতে চান?`
              : `Schedule "${activityTitle}" and notify student?`
            : confirmAction?.type === 'complete'
            ? isBangla
              ? `"${confirmAction.title}" ক্যাচ-আপ ক্লাসটি সম্পন্ন হিসেবে চিহ্নিত করতে চান?`
              : `Mark "${confirmAction.title}" as completed?`
            : confirmAction?.type === 'update'
            ? isBangla
              ? 'পরিবর্তিত ক্যাচ-আপ তথ্য সংরক্ষণ করতে চান?'
              : 'Save updated catch-up details?'
            : confirmAction?.type === 'delete'
            ? isBangla
              ? `আপনি কি নিশ্চিতভাবে "${confirmAction.title}" ক্যাচ-আপ এন্ট্রিটি মুছে ফেলতে চান?`
              : `Delete "${confirmAction.title}"?`
            : ''
        }
      />
    </DashboardShell>
  );
}

export default function AdminLeaveCatchUpPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-xs text-slate-500">লোড হচ্ছে...</div>}>
      <CatchUpContent />
    </Suspense>
  );
}
