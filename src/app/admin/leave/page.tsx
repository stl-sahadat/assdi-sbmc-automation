'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { LeaveNavTabs } from '@/components/leave/LeaveNavTabs';
import { BrandedSelect } from '@/components/ui/BrandedSelect';
import { StudentRollSearchInput } from '@/components/ui/StudentRollSearchInput';
import { BrandedDatePicker } from '@/components/ui/BrandedCalendar';
import { AppModal } from '@/components/ui/AppModal';
import { ConfirmActionModal } from '@/components/ui/ConfirmActionModal';
import { buildCoordinatorBatchOptions, matchesCoordinatorBatchFilter } from '@/lib/group-labels';
import { useLanguage } from '@/contexts/LanguageContext';
import toast from 'react-hot-toast';

function formatLeaveType(type: string, isBangla: boolean): string {
  if (type === 'MEDICAL') return isBangla ? 'অসুস্থতা / চিকিৎসা' : 'Medical';
  if (type === 'ACADEMIC_ONLY') return isBangla ? 'শুধু একাডেমিক' : 'Academic Only';
  if (type === 'RESIDENTIAL_ONLY') return isBangla ? 'শুধু আবাসিক' : 'Residential Only';
  return isBangla ? 'একাডেমিক ও আবাসিক' : 'Academic & Residential';
}

export default function AdminLeavePage() {
  const { isBangla, d } = useLanguage();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED'>('ALL');
  const [batchFilter, setBatchFilter] = useState('ALL');

  // Review Leave Note Modal State
  const [reviewModal, setReviewModal] = useState<{
    leave: any;
    nextStatus: 'APPROVED' | 'REJECTED';
  } | null>(null);
  const [reviewNote, setReviewNote] = useState('');

  // Admin Manual Leave Entry Modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [entryStudentId, setEntryStudentId] = useState('');
  const [entryType, setEntryType] = useState('ACADEMIC_AND_RESIDENTIAL');
  const [entryStartDate, setEntryStartDate] = useState('');
  const [entryEndDate, setEntryEndDate] = useState('');
  const [entryReason, setEntryReason] = useState('');
  const [entryAutoApprove, setEntryAutoApprove] = useState(true);

  // Unified Confirmation Modal
  const [confirmAction, setConfirmAction] = useState<
    | { type: 'review_leave'; id: string; status: 'APPROVED' | 'REJECTED'; note: string; studentName: string }
    | { type: 'create_leave' }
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

  const applications = useMemo(() => data?.applications || [], [data]);
  const batches = useMemo(() => data?.batches || [], [data]);
  const students = useMemo(() => data?.students || [], [data]);

  const batchOptions = useMemo(
    () => buildCoordinatorBatchOptions(batches, { isBangla, allValue: 'ALL' }),
    [batches, isBangla]
  );

  const studentOptions = useMemo(
    () =>
      students.map((s: any) => ({
        value: s.id,
        label: `${s.studentIdNumber} — ${s.user?.fullName || ''}${s.batch?.name ? ` (${s.batch.name})` : ''}`,
      })),
    [students]
  );

  const filteredApplications = useMemo(() => {
    const q = search.trim().toLowerCase();
    return applications.filter((lv: any) => {
      if (statusFilter !== 'ALL' && lv.status !== statusFilter) return false;
      if (
        batchFilter !== 'ALL' &&
        !matchesCoordinatorBatchFilter(batchFilter, {
          batchId: lv.student?.batchId || lv.batchId,
          studentIdNumber: lv.student?.studentIdNumber,
          trackGroup: lv.student?.trackGroup,
        })
      ) {
        return false;
      }
      if (!q) return true;
      return (
        String(lv.student?.studentIdNumber || '').toLowerCase().includes(q) ||
        String(lv.student?.user?.fullName || '').toLowerCase().includes(q) ||
        String(lv.reason || '').toLowerCase().includes(q)
      );
    });
  }, [applications, statusFilter, batchFilter, search]);

  const executeConfirmed = async () => {
    if (!confirmAction) return;
    setSubmitting(true);
    try {
      let payload: any = null;
      if (confirmAction.type === 'review_leave') {
        payload = {
          action: 'review_leave',
          id: confirmAction.id,
          status: confirmAction.status,
          reviewNote: confirmAction.note.trim(),
        };
      } else if (confirmAction.type === 'create_leave') {
        payload = {
          action: 'admin_create_leave',
          studentId: entryStudentId,
          leaveType: entryType,
          startDate: entryStartDate,
          endDate: entryEndDate,
          reason: entryReason.trim(),
          autoApprove: entryAutoApprove,
        };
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

      if (confirmAction.type === 'review_leave') {
        toast.success(
          isBangla
            ? confirmAction.status === 'APPROVED'
              ? 'ছুটির আবেদন অনুমোদিত হয়েছে ও শিক্ষার্থীকে জানানো হয়েছে!'
              : 'ছুটির আবেদন প্রত্যাখ্যান করা হয়েছে!'
            : `Leave ${confirmAction.status}`
        );
        setReviewModal(null);
        setReviewNote('');
      } else {
        toast.success(isBangla ? 'নতুন ছুটির এন্ট্রি সফলভাবে সংরক্ষিত হয়েছে!' : 'Leave entry created!');
        setShowAddModal(false);
        setEntryStudentId('');
        setEntryStartDate('');
        setEntryEndDate('');
        setEntryReason('');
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
        <LeaveNavTabs
          summary={data?.summary}
          onAddAdminLeave={() => setShowAddModal(true)}
        />

        {/* Overdue Leave-Return Alert Banner */}
        {(data?.overdueReturns?.length || 0) > 0 && (
          <div className="rounded-[22px] border-2 border-rose-300 bg-rose-50/90 dark:bg-rose-950/30 p-4 space-y-2.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-extrabold text-rose-900 dark:text-rose-200 text-sm">
                {isBangla
                  ? `নির্ধারিত সময়ে না ফেরা শিক্ষার্থীদের সতর্কতা (${d(data.overdueReturns.length)} জন)`
                  : `Overdue Leave Return Alert (${data.overdueReturns.length} Students)`}
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-rose-600 text-white font-bold text-[10.5px]">
                {isBangla ? 'মেয়াদোত্তীর্ণ ছুটি' : 'OVERDUE RETURN'}
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
              {data.overdueReturns.map((ov: any) => (
                <div
                  key={ov.id}
                  className="flex items-center justify-between gap-2 rounded-xl bg-white dark:bg-slate-900 border border-rose-200 px-3 py-2"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900 dark:text-white truncate">
                      <span className="font-mono text-[#0B4D2C] mr-1.5">{ov.studentIdNumber}</span>
                      {ov.studentName}
                    </div>
                    <div className="text-[10.5px] text-rose-700 font-semibold font-numeric">
                      {isBangla
                        ? `ফেরার তারিখ: ${d(new Date(ov.expectedReturn).toISOString().slice(0, 10))} • ${d(ov.overdueDays)} দিন বিলম্ব`
                        : `Due: ${new Date(ov.expectedReturn).toISOString().slice(0, 10)} • ${ov.overdueDays}d overdue`}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={async () => {
                      setSubmitting(true);
                      try {
                        const res = await fetch('/api/v1/leave', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ action: 'mark_return', leaveId: ov.id }),
                        });
                        if (!res.ok) {
                          toast.error(isBangla ? 'ফেরা রেকর্ড করা যায়নি।' : 'Failed to mark return.');
                          return;
                        }
                        toast.success(isBangla ? 'ক্যাম্পাসে ফেরা নিশ্চিত করা হয়েছে!' : 'Marked as returned!');
                        await loadData();
                      } finally {
                        setSubmitting(false);
                      }
                    }}
                    className="shrink-0 px-2.5 py-1.5 rounded-lg bg-[#0B4D2C] text-white font-bold text-[10.5px] cursor-pointer disabled:opacity-50"
                  >
                    {isBangla ? 'ফিরেছেন' : 'Returned'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Search & Filters Toolbar */}
        <div className="glass-3d-bento rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { key: 'ALL', labelBn: 'সব আবেদন', labelEn: 'All' },
                { key: 'PENDING', labelBn: 'অপেক্ষমাণ', labelEn: 'Pending' },
                { key: 'APPROVED', labelBn: 'অনুমোদিত', labelEn: 'Approved' },
                { key: 'REJECTED', labelBn: 'প্রত্যাখ্যাত', labelEn: 'Rejected' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setStatusFilter(tab.key)}
                className={`px-3.5 py-2 rounded-xl font-bold border transition cursor-pointer ${
                  statusFilter === tab.key
                    ? 'bg-[#0B4D2C] text-white border-[#0B4D2C]'
                    : 'bg-white dark:bg-slate-900 border-emerald-200 text-slate-700 dark:text-slate-200 hover:border-[#0B4D2C]'
                }`}
              >
                {isBangla ? tab.labelBn : tab.labelEn}
              </button>
            ))}

            <div className="w-44">
              <BrandedSelect
                ariaLabel="Filter by Batch"
                value={batchFilter}
                onChange={setBatchFilter}
                options={batchOptions}
              />
            </div>
          </div>

          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={isBangla ? 'রোল, নাম বা কারণ খুঁজুন...' : 'Search roll, name or reason...'}
            className="w-full sm:w-64 px-3.5 py-2 rounded-xl border border-emerald-200 bg-white/90 dark:bg-slate-900 outline-none focus:border-[#0B4D2C]"
          />
        </div>

        {/* Leave Applications List */}
        <div className="glass-3d-bento rounded-[26px] p-5 space-y-4">
          {loading ? (
            <div className="p-10 text-center text-xs text-slate-500">
              {isBangla ? 'ছুটির আবেদন লোড হচ্ছে...' : 'Loading leave applications...'}
            </div>
          ) : filteredApplications.length === 0 ? (
            <div className="p-10 rounded-2xl glass-emerald-card-subtle text-center space-y-2 text-xs text-slate-500">
              <p className="font-semibold">
                {isBangla
                  ? 'এই ফিল্টারে কোনো ছুটির আবেদন পাওয়া যায়নি।'
                  : 'No leave applications match the current filters.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {filteredApplications.map((lv: any) => {
                const startStr = new Date(lv.startDate).toISOString().slice(0, 10);
                const endStr = new Date(lv.endDate).toISOString().slice(0, 10);
                const missedSessions: any[] = lv.missedSessions || [];
                const linkedCatchUps: any[] = lv.catchUpClasses || [];

                return (
                  <div
                    key={lv.id}
                    className="rounded-2xl glass-emerald-card-subtle border-2 border-emerald-200/80 p-4 space-y-3 text-xs flex flex-col justify-between"
                  >
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="px-2.5 py-0.5 rounded-full bg-[#0B4D2C] text-white font-mono font-bold text-[11px]">
                              {lv.student?.studentIdNumber || '—'}
                            </span>
                            <strong className="text-sm text-slate-900 dark:text-white">
                              {lv.student?.user?.fullName || '—'}
                            </strong>
                          </div>
                          <div className="text-[11px] text-slate-500 mt-1 font-semibold">
                            {lv.student?.batch?.name || ''} • {formatLeaveType(lv.leaveType, isBangla)}
                          </div>
                        </div>

                        <span
                          className={`px-3 py-1 rounded-full text-[11px] font-bold border ${
                            lv.status === 'APPROVED'
                              ? 'bg-[#E8F8F0] border-emerald-300 text-[#047857]'
                              : lv.status === 'REJECTED'
                              ? 'bg-rose-50 border-rose-200 text-rose-700'
                              : 'bg-amber-50 border-amber-300 text-amber-800'
                          }`}
                        >
                          {lv.status === 'APPROVED'
                            ? isBangla ? 'অনুমোদিত' : 'APPROVED'
                            : lv.status === 'REJECTED'
                            ? isBangla ? 'প্রত্যাখ্যাত' : 'REJECTED'
                            : isBangla ? 'অপেক্ষমাণ' : 'PENDING'}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-[11px] font-numeric font-bold text-[#0B4D2C] bg-white/80 dark:bg-slate-900/60 border border-emerald-100 rounded-xl px-3 py-1.5">
                        <span>{isBangla ? 'সময়কাল:' : 'Dates:'}</span>
                        <span>
                          {d(startStr)} → {d(endStr)}
                        </span>
                      </div>

                      <p className="text-slate-700 dark:text-slate-200 bg-white/70 dark:bg-slate-900/50 rounded-xl p-3 border border-slate-100 leading-relaxed">
                        {lv.reason}
                      </p>

                      {lv.reviewNote && (
                        <div className="text-[11px] text-slate-600 bg-emerald-50/70 border border-emerald-200 rounded-xl px-3 py-2">
                          <strong>{isBangla ? 'অ্যাডমিন মন্তব্য: ' : 'Admin Note: '}</strong>
                          {lv.reviewNote}
                        </div>
                      )}

                      {/* Auto-detected Missed Sessions */}
                      {missedSessions.length > 0 && (
                        <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-2.5 space-y-1.5">
                          <div className="text-[11px] font-extrabold text-amber-900">
                            {isBangla
                              ? `এই ছুটিতে মিস হওয়া ক্লাস (${d(missedSessions.length)}টি):`
                              : `Missed Sessions Detected (${missedSessions.length}):`}
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {missedSessions.map((ms) => (
                              <span
                                key={ms.id}
                                className="px-2 py-0.5 rounded-lg bg-white border border-amber-200 text-[10.5px] font-semibold text-amber-900"
                              >
                                {isBangla ? ms.subjectNameBn : ms.subjectName} ({d(new Date(ms.sessionDate).toISOString().slice(0, 10))})
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Footer Actions */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-emerald-100">
                      <span className="text-[11px] font-bold text-slate-500 font-numeric">
                        {lv.actualReturn
                          ? isBangla
                            ? `ফিরেছেন: ${d(new Date(lv.actualReturn).toISOString().slice(0, 10))}`
                            : `Returned: ${new Date(lv.actualReturn).toISOString().slice(0, 10)}`
                          : lv.status === 'APPROVED'
                            ? isBangla ? 'ছুটি অনুমোদিত' : 'Approved'
                            : lv.status === 'REJECTED'
                              ? isBangla ? 'আবেদন প্রত্যাখ্যাত' : 'Rejected'
                              : isBangla ? 'অনুমোদনের অপেক্ষায়' : 'Pending Review'}
                      </span>

                      <div className="flex flex-wrap gap-2">
                        {lv.status === 'PENDING' && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setReviewNote('');
                                setReviewModal({ leave: lv, nextStatus: 'APPROVED' });
                              }}
                              className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-[#0B4D2C] to-[#13884D] text-white font-bold cursor-pointer shadow-xs"
                            >
                              {isBangla ? 'অনুমোদন করুন' : 'Approve'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setReviewNote('');
                                setReviewModal({ leave: lv, nextStatus: 'REJECTED' });
                              }}
                              className="px-3.5 py-1.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-bold cursor-pointer"
                            >
                              {isBangla ? 'প্রত্যাখ্যান' : 'Reject'}
                            </button>
                          </>
                        )}
                        {lv.status === 'APPROVED' &&
                          !lv.actualReturn &&
                          new Date(lv.expectedReturn || lv.endDate).getTime() <
                            new Date().setHours(0, 0, 0, 0) && (
                            <button
                              type="button"
                              disabled={submitting}
                              onClick={async () => {
                                setSubmitting(true);
                                try {
                                  const res = await fetch('/api/v1/leave', {
                                    method: 'POST',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({ action: 'mark_return', leaveId: lv.id }),
                                  });
                                  if (!res.ok) {
                                    toast.error(isBangla ? 'ফেরা রেকর্ড করা যায়নি।' : 'Failed to mark return.');
                                    return;
                                  }
                                  toast.success(isBangla ? 'ফেরা নিশ্চিত করা হয়েছে!' : 'Marked returned!');
                                  await loadData();
                                } finally {
                                  setSubmitting(false);
                                }
                              }}
                              className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer shadow-xs"
                            >
                              {isBangla ? 'মেয়াদোত্তীর্ণ — ফিরেছেন মার্ক করুন' : 'Overdue — Mark Returned'}
                            </button>
                          )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Review Note Modal before Final Confirmation */}
      <AppModal
        open={Boolean(reviewModal)}
        onClose={() => setReviewModal(null)}
        title={
          reviewModal
            ? reviewModal.nextStatus === 'APPROVED'
              ? isBangla ? 'ছুটির আবেদন অনুমোদন' : 'Approve Leave Request'
              : isBangla ? 'ছুটির আবেদন প্রত্যাখ্যান' : 'Reject Leave Request'
            : ''
        }
        maxWidthClass="max-w-md"
      >
        {reviewModal && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setConfirmAction({
                type: 'review_leave',
                id: reviewModal.leave.id,
                status: reviewModal.nextStatus,
                note: reviewNote,
                studentName: reviewModal.leave.student?.user?.fullName || '',
              });
            }}
            className="space-y-3 text-xs"
          >
            <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-1">
              <div className="font-mono font-bold text-[#0B4D2C]">
                {reviewModal.leave.student?.studentIdNumber}
              </div>
              <div className="font-bold text-slate-900">
                {reviewModal.leave.student?.user?.fullName}
              </div>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {isBangla ? 'অ্যাডমিন মন্তব্য / নির্দেশনা (ঐচ্ছিক)' : 'Review Note / Comment (optional)'}
              </label>
              <textarea
                rows={3}
                value={reviewNote}
                onChange={(e) => setReviewNote(e.target.value)}
                placeholder={
                  reviewModal.nextStatus === 'APPROVED'
                    ? isBangla ? 'যেমন: ফিরে এসে মিস হওয়া ক্লাসের ক্যাচ-আপ সম্পন্ন করবেন' : 'Approval note...'
                    : isBangla ? 'প্রত্যাখ্যানের কারণ উল্লেখ করুন' : 'Rejection reason...'
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-200 bg-white outline-none focus:border-[#0B4D2C]"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setReviewModal(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 font-bold cursor-pointer"
              >
                {isBangla ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="submit"
                className={`px-4 py-2 rounded-xl text-white font-bold cursor-pointer ${
                  reviewModal.nextStatus === 'APPROVED' ? 'bg-[#0B4D2C]' : 'bg-rose-600'
                }`}
              >
                {isBangla ? 'পরবর্তী ধাপ →' : 'Proceed →'}
              </button>
            </div>
          </form>
        )}
      </AppModal>

      {/* Admin Create Leave Entry Modal */}
      <AppModal
        open={showAddModal}
        onClose={() => setShowAddModal(false)}
        title={isBangla ? 'নতুন ছুটির এন্ট্রি (অ্যাডমিন)' : 'Add Admin Leave Entry'}
        maxWidthClass="max-w-lg"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!entryStudentId || !entryStartDate || !entryEndDate) {
              toast.error(isBangla ? 'শিক্ষার্থী ও তারিখ নির্বাচন করুন।' : 'Select student and dates.');
              return;
            }
            setConfirmAction({ type: 'create_leave' });
          }}
          className="space-y-3 text-xs"
        >
          <StudentRollSearchInput
            students={students}
            value={entryStudentId}
            onChange={setEntryStudentId}
            label={isBangla ? 'শিক্ষার্থীর রোল নম্বর লিখুন (নাম অটো আসবে)' : 'Search Student by Roll Number'}
          />

          <div>
            <label className="block font-bold text-slate-700 mb-1">
              {isBangla ? 'ছুটির ধরন' : 'Leave Type'}
            </label>
            <BrandedSelect
              ariaLabel="Leave Type"
              value={entryType}
              onChange={setEntryType}
              options={[
                { value: 'ACADEMIC_AND_RESIDENTIAL', label: isBangla ? 'একাডেমিক ও আবাসিক' : 'Academic & Residential' },
                { value: 'MEDICAL', label: isBangla ? 'অসুস্থতা / চিকিৎসা' : 'Medical Leave' },
                { value: 'ACADEMIC_ONLY', label: isBangla ? 'শুধু একাডেমিক' : 'Academic Only' },
                { value: 'RESIDENTIAL_ONLY', label: isBangla ? 'শুধু আবাসিক' : 'Residential Only' },
              ]}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <BrandedDatePicker
              value={entryStartDate}
              onChange={setEntryStartDate}
              label={isBangla ? 'শুরুর তারিখ' : 'Start Date'}
            />
            <BrandedDatePicker
              value={entryEndDate}
              onChange={setEntryEndDate}
              label={isBangla ? 'শেষ তারিখ' : 'End Date'}
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">
              {isBangla ? 'ছুটির কারণ' : 'Reason'}
            </label>
            <textarea
              rows={2}
              required
              value={entryReason}
              onChange={(e) => setEntryReason(e.target.value)}
              placeholder={isBangla ? 'ছুটির কারণ লিখুন...' : 'Enter leave reason...'}
              className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-200 bg-white outline-none focus:border-[#0B4D2C]"
            />
          </div>

          <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={entryAutoApprove}
              onChange={(e) => setEntryAutoApprove(e.target.checked)}
              className="rounded border-emerald-300 text-[#0B4D2C]"
            />
            <span>{isBangla ? 'সরাসরি অনুমোদিত হিসেবে সংরক্ষণ করুন' : 'Auto-approve immediately'}</span>
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowAddModal(false)}
              className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 font-bold cursor-pointer"
            >
              {isBangla ? 'বাতিল' : 'Cancel'}
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#0B4D2C] to-[#13884D] text-white font-bold cursor-pointer"
            >
              {isBangla ? 'সংরক্ষণ করুন' : 'Save Leave'}
            </button>
          </div>
        </form>
      </AppModal>

      {/* Unified ConfirmActionModal */}
      <ConfirmActionModal
        open={Boolean(confirmAction)}
        onClose={() => setConfirmAction(null)}
        onConfirm={executeConfirmed}
        loading={submitting}
        tone={confirmAction?.type === 'review_leave' && confirmAction.status === 'REJECTED' ? 'danger' : 'emerald'}
        title={
          confirmAction?.type === 'create_leave'
            ? isBangla ? 'নতুন ছুটি সংরক্ষণ নিশ্চিতকরণ' : 'Confirm New Leave Entry'
            : confirmAction?.type === 'review_leave' && confirmAction.status === 'APPROVED'
            ? isBangla ? 'ছুটি অনুমোদন নিশ্চিতকরণ' : 'Confirm Approve Leave'
            : isBangla ? 'ছুটি প্রত্যাখ্যান নিশ্চিতকরণ' : 'Confirm Reject Leave'
        }
        message={
          confirmAction?.type === 'create_leave'
            ? isBangla
              ? 'আপনি কি নির্বাচিত শিক্ষার্থীর জন্য এই ছুটির তথ্য সংরক্ষণ করতে চান?'
              : 'Save this leave entry for the selected student?'
            : confirmAction?.type === 'review_leave'
            ? isBangla
              ? `"${confirmAction.studentName}"-এর ছুটির আবেদন ${confirmAction.status === 'APPROVED' ? 'অনুমোদন' : 'প্রত্যাখ্যান'} করতে চান? শিক্ষার্থী নোটিফিকেশন পাবেন।`
              : `${confirmAction.status} leave application for "${confirmAction.studentName}"?`
            : ''
        }
      />
    </DashboardShell>
  );
}
