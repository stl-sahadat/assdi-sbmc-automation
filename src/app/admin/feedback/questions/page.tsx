'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { FeedbackNavTabs } from '@/components/feedback/FeedbackNavTabs';
import { ThresholdSettingsModal } from '@/components/feedback/ThresholdSettingsModal';
import { BrandedSelect } from '@/components/ui/BrandedSelect';
import { getDawahGroupKey } from '@/lib/group-labels';
import { BrandedDatePicker } from '@/components/ui/BrandedCalendar';
import { AppModal } from '@/components/ui/AppModal';
import { ConfirmActionModal } from '@/components/ui/ConfirmActionModal';
import { useLanguage } from '@/contexts/LanguageContext';
import toast from 'react-hot-toast';

export default function AdminFeedbackQuestionsPage() {
  const { isBangla, d } = useLanguage();
  const [understandingData, setUnderstandingData] = useState<any>(null);
  const [questionsData, setQuestionsData] = useState<any>(null);
  const [complaintsData, setComplaintsData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const [statusFilter, setStatusFilter] = useState<'ALL' | 'OVERDUE' | 'PENDING' | 'ANSWERED' | 'REPORTS'>('ALL');
  const [subjectFilter, setSubjectFilter] = useState('ALL');
  const [teacherFilter, setTeacherFilter] = useState('ALL');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [search, setSearch] = useState('');
  const [reassignTargets, setReassignTargets] = useState<Record<string, string>>({});

  // Detail Conversation & Admin Follow-up Modal + Reminder Modal
  const [detailQuestion, setDetailQuestion] = useState<any>(null);
  const [followupNote, setFollowupNote] = useState('');
  const [followupResolve, setFollowupResolve] = useState(false);

  const [remindTarget, setRemindTarget] = useState<any>(null);
  const [remindNote, setRemindNote] = useState('');

  // Confidential Teacher / Class Report Review Modal
  const [reviewReport, setReviewReport] = useState<any>(null);
  const [reportStatus, setReportStatus] = useState('UNDER_REVIEW');
  const [reportVerified, setReportVerified] = useState(true);
  const [reportNextSteps, setReportNextSteps] = useState('');
  const [reportResolution, setReportResolution] = useState('');

  const [showThresholds, setShowThresholds] = useState(false);

  const [confirmAction, setConfirmAction] = useState<
    | { type: 'remind'; question: any; note: string }
    | { type: 'reassign'; question: any; newTeacherId: string; teacherName: string }
    | { type: 'followup'; question: any; note: string; markResolved: boolean }
    | { type: 'review_report'; report: any }
    | null
  >(null);
  const [submitting, setSubmitting] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [uRes, qRes, cRes] = await Promise.all([
        fetch('/api/v1/understanding', { cache: 'no-store' }),
        fetch('/api/v1/questions', { cache: 'no-store' }),
        fetch('/api/v1/complaints', { cache: 'no-store' }),
      ]);
      if (uRes.ok) setUnderstandingData(await uRes.json());
      if (qRes.ok) setQuestionsData(await qRes.json());
      if (cRes.ok) setComplaintsData(await cRes.json());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const questions = useMemo(() => questionsData?.questions || [], [questionsData]);
  const complaints = useMemo(() => complaintsData?.complaints || [], [complaintsData]);
  const teachers = useMemo(() => questionsData?.teachers || [], [questionsData]);
  const subjects = useMemo(() => questionsData?.subjects || [], [questionsData]);

  const lowThreshold = understandingData?.lowThreshold ?? 50;
  const overdueHours = questionsData?.overdueHours ?? understandingData?.overdueHours ?? 24;
  const totalResponses = understandingData?.records?.length || 0;
  const belowThresholdCount = understandingData?.belowThresholdRecordsCount || 0;

  const pendingQuestionsCount = useMemo(
    () =>
      questions.filter((q: any) =>
        ['SUBMITTED', 'AWAITING_TEACHER', 'REOPENED', 'FOLLOW_UP_REQUIRED'].includes(q.status)
      ).length,
    [questions]
  );
  const overdueQuestionsCount = useMemo(
    () => questions.filter((q: any) => q.isOverdue).length,
    [questions]
  );

  const subjectOptions = useMemo(() => {
    const regularSubjects = subjects
      .filter(
        (s: any) =>
          s.department !== 'English' &&
          s.department !== 'Dawah' &&
          !String(s.name || '').toLowerCase().includes('english') &&
          !String(s.name || '').toLowerCase().includes('dawah')
      )
      .map((s: any) => ({
        value: s.id,
        label: isBangla ? s.nameBn || s.name : s.name,
      }));

    return [
      { value: 'ALL', label: isBangla ? 'সকল বিষয়' : 'All Subjects' },
      ...regularSubjects,
      {
        value: 'group:ENGLISH',
        label: isBangla ? 'ইংলিশ (English)' : 'English',
        children: [
          { value: 'dept_level:ENGLISH:LEVEL_1', label: isBangla ? 'ইংলিশ — লেভেল ১' : 'English — Level 1' },
          { value: 'dept_level:ENGLISH:LEVEL_2', label: isBangla ? 'ইংলিশ — লেভেল ২' : 'English — Level 2' },
        ],
      },
      {
        value: 'group:DAWAH',
        label: isBangla ? 'দাওয়াহ (Dawah)' : 'Dawah',
        children: [
          { value: 'dept_dawah:DAWAH:GENERAL', label: isBangla ? 'দাওয়াহ — জেনারেল' : 'Dawah — General' },
          { value: 'dept_dawah:DAWAH:ALEM', label: isBangla ? 'দাওয়াহ — আলিয়া / আলেম' : 'Dawah — Aliya / Alem' },
        ],
      },
    ];
  }, [subjects, isBangla]);

  const teacherOptions = useMemo(
    () => [
      { value: 'ALL', label: isBangla ? 'সকল শিক্ষক' : 'All Teachers' },
      ...teachers.map((t: any) => ({ value: t.id, label: t.fullName })),
    ],
    [teachers, isBangla]
  );

  const reassignDropdownOptions = useMemo(
    () => teachers.map((t: any) => ({ value: t.id, label: t.fullName })),
    [teachers]
  );

  const filteredQuestions = useMemo(() => {
    if (statusFilter === 'REPORTS') return [];
    const qLower = search.trim().toLowerCase();
    return questions.filter((q: any) => {
      if (statusFilter === 'OVERDUE' && !q.isOverdue) return false;
      if (
        statusFilter === 'PENDING' &&
        !['SUBMITTED', 'AWAITING_TEACHER', 'REOPENED', 'FOLLOW_UP_REQUIRED'].includes(q.status)
      ) {
        return false;
      }
      if (statusFilter === 'ANSWERED' && !['ANSWERED', 'RESOLVED', 'CLOSED'].includes(q.status)) {
        return false;
      }
      if (subjectFilter !== 'ALL') {
        if (subjectFilter.startsWith('dept_level:ENGLISH:')) {
          const targetLvl = subjectFilter.split(':')[2];
          const isEngSubj =
            q.subject?.department === 'English' ||
            String(q.subject?.name || '').toLowerCase().includes('english');
          if (!isEngSubj || q.student?.level !== targetLvl) return false;
        } else if (subjectFilter.startsWith('dept_dawah:DAWAH:')) {
          const targetDawah = subjectFilter.split(':')[2];
          const isDawahSubj =
            q.subject?.department === 'Dawah' ||
            String(q.subject?.name || '').toLowerCase().includes('dawah');
          if (!isDawahSubj || getDawahGroupKey(q.student?.educationBackground) !== targetDawah) {
            return false;
          }
        } else if (q.subjectId !== subjectFilter) {
          return false;
        }
      }
      if (teacherFilter !== 'ALL' && q.assignedTeacherId !== teacherFilter) return false;
      if (fromDate) {
        const dStr = new Date(q.createdAt).toISOString().slice(0, 10);
        if (dStr < fromDate) return false;
      }
      if (toDate) {
        const dStr = new Date(q.createdAt).toISOString().slice(0, 10);
        if (dStr > toDate) return false;
      }
      if (!qLower) return true;
      return (
        String(q.student?.studentIdNumber || '').toLowerCase().includes(qLower) ||
        String(q.student?.user?.fullName || '').toLowerCase().includes(qLower) ||
        String(q.unclearPart || '').toLowerCase().includes(qLower) ||
        String(q.questionText || '').toLowerCase().includes(qLower)
      );
    });
  }, [questions, statusFilter, subjectFilter, teacherFilter, fromDate, toDate, search]);

  const filteredComplaints = useMemo(() => {
    if (statusFilter !== 'REPORTS') return [];
    const qLower = search.trim().toLowerCase();
    return complaints.filter((c: any) => {
      if (fromDate && new Date(c.reportedAt).toISOString().slice(0, 10) < fromDate) return false;
      if (toDate && new Date(c.reportedAt).toISOString().slice(0, 10) > toDate) return false;
      if (!qLower) return true;
      return (
        String(c.title || '').toLowerCase().includes(qLower) ||
        String(c.description || '').toLowerCase().includes(qLower) ||
        String(c.student?.studentIdNumber || '').toLowerCase().includes(qLower) ||
        String(c.student?.user?.fullName || '').toLowerCase().includes(qLower)
      );
    });
  }, [complaints, statusFilter, fromDate, toDate, search]);

  const executeConfirmed = async () => {
    if (!confirmAction) return;
    setSubmitting(true);
    try {
      let url = '/api/v1/questions';
      let payload: any = null;

      if (confirmAction.type === 'remind') {
        payload = {
          action: 'admin_remind',
          questionId: confirmAction.question.id,
          note:
            confirmAction.note.trim() ||
            'শিক্ষার্থীর অমীমাংসিত প্রশ্নের দ্রুত উত্তর দেওয়ার জন্য অ্যাডমিনের তাগিদ।',
        };
      } else if (confirmAction.type === 'reassign') {
        payload = {
          action: 'admin_reassign',
          questionId: confirmAction.question.id,
          newTeacherId: confirmAction.newTeacherId,
          note: `অ্যাডমিন কর্তৃক ${confirmAction.teacherName}-কে পুনঃনির্ধারিত`,
        };
      } else if (confirmAction.type === 'followup') {
        payload = {
          action: 'admin_followup',
          questionId: confirmAction.question.id,
          note: confirmAction.note.trim(),
          markResolved: confirmAction.markResolved,
        };
      } else if (confirmAction.type === 'review_report') {
        url = '/api/v1/complaints';
        payload = {
          action: 'review_complaint',
          id: confirmAction.report.id,
          status: reportStatus,
          isVerified: reportVerified,
          nextSteps: reportNextSteps.trim(),
          resolution: reportResolution.trim(),
        };
      }

      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || (isBangla ? 'কাজটি সম্পন্ন করা যায়নি।' : 'Operation failed.'));
        return;
      }

      if (confirmAction.type === 'remind') {
        toast.success(
          isBangla
            ? 'শিক্ষককে রিমাইন্ডার পাঠানো হয়েছে ও অডিট লগ সংরক্ষিত হয়েছে!'
            : 'Reminder sent to teacher & audit logged!'
        );
        setRemindTarget(null);
        setRemindNote('');
      } else if (confirmAction.type === 'reassign') {
        toast.success(
          isBangla
            ? `প্রশ্নটি "${confirmAction.teacherName}"-এর কাছে পুনঃনির্ধারণ করা হয়েছে!`
            : `Reassigned to ${confirmAction.teacherName}!`
        );
      } else if (confirmAction.type === 'followup') {
        toast.success(
          isBangla
            ? confirmAction.markResolved
              ? 'প্রশ্নটি সমাধানকৃত হিসেবে রেকর্ড ও অডিট লগ সংরক্ষণ হয়েছে!'
              : 'অ্যাডমিন ফলো-আপ নোট সংরক্ষিত হয়েছে!'
            : 'Admin follow-up saved!'
        );
        setDetailQuestion(null);
        setFollowupNote('');
      } else if (confirmAction.type === 'review_report') {
        toast.success(
          isBangla ? 'গোপন রিপোর্টের অবস্থা হালনাগাদ হয়েছে!' : 'Confidential report updated!'
        );
        setReviewReport(null);
      }

      setConfirmAction(null);
      await loadAll();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DashboardShell>
      <div className="space-y-5">
        <FeedbackNavTabs
          totalResponses={totalResponses}
          belowThresholdCount={belowThresholdCount}
          pendingQuestionsCount={pendingQuestionsCount}
          overdueQuestionsCount={overdueQuestionsCount}
          lowThreshold={lowThreshold}
          overdueHours={overdueHours}
          onOpenThresholdSettings={() => setShowThresholds(true)}
        />

        {/* Filters Bar */}
        <div className="glass-3d-bento rounded-2xl p-4 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { key: 'ALL', labelBn: 'সব প্রশ্ন', labelEn: 'All Questions' },
                  { key: 'OVERDUE', labelBn: `শুধু ওভারডিউ (${d(overdueQuestionsCount)})`, labelEn: 'Overdue' },
                  { key: 'PENDING', labelBn: 'অপেক্ষমাণ', labelEn: 'Pending' },
                  { key: 'ANSWERED', labelBn: 'উত্তর দেওয়া হয়েছে', labelEn: 'Answered' },
                  {
                    key: 'REPORTS',
                    labelBn: `গোপন রিপোর্ট / অভিযোগ (${d(complaints.length)})`,
                    labelEn: `Confidential Reports (${complaints.length})`,
                  },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setStatusFilter(tab.key)}
                  className={`px-3.5 py-2 rounded-xl font-bold border transition cursor-pointer ${
                    statusFilter === tab.key
                      ? tab.key === 'OVERDUE' || tab.key === 'REPORTS'
                        ? 'bg-rose-600 text-white border-rose-600'
                        : 'bg-[#0B4D2C] text-white border-[#0B4D2C]'
                      : tab.key === 'REPORTS'
                      ? 'bg-rose-50 border-rose-200 text-rose-700 hover:bg-rose-100'
                      : 'bg-white border-emerald-200 text-slate-700 hover:border-[#0B4D2C]'
                  }`}
                >
                  {isBangla ? tab.labelBn : tab.labelEn}
                </button>
              ))}
            </div>

            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={isBangla ? 'রোল, নাম বা বিষয়বস্তু খুঁজুন...' : 'Search roll, name or topic...'}
              className="w-full sm:w-64 px-3.5 py-2 rounded-xl border border-emerald-200 bg-white outline-none focus:border-[#0B4D2C]"
            />
          </div>

          <div className="flex flex-wrap items-end gap-3 pt-1">
            {statusFilter !== 'REPORTS' && (
              <>
                <div className="w-44">
                  <BrandedSelect
                    ariaLabel="Filter by Subject"
                    value={subjectFilter}
                    onChange={setSubjectFilter}
                    options={subjectOptions}
                  />
                </div>
                <div className="w-44">
                  <BrandedSelect
                    ariaLabel="Filter by Teacher"
                    value={teacherFilter}
                    onChange={setTeacherFilter}
                    options={teacherOptions}
                  />
                </div>
              </>
            )}

            <div className="w-44">
              <BrandedDatePicker
                value={fromDate}
                onChange={setFromDate}
                label={isBangla ? 'শুরুর তারিখ থেকে' : 'From Date'}
              />
            </div>
            <div className="w-44">
              <BrandedDatePicker
                value={toDate}
                onChange={setToDate}
                label={isBangla ? 'শেষ তারিখ পর্যন্ত' : 'To Date'}
              />
            </div>
            {(fromDate || toDate || subjectFilter !== 'ALL' || teacherFilter !== 'ALL' || search) && (
              <button
                type="button"
                onClick={() => {
                  setFromDate('');
                  setToDate('');
                  setSubjectFilter('ALL');
                  setTeacherFilter('ALL');
                  setSearch('');
                }}
                className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
              >
                {isBangla ? 'ফিল্টার রিসেট' : 'Reset'}
              </button>
            )}
          </div>
        </div>

        {/* Content List: Confidential Reports Tab vs Student Questions Tab */}
        <div className="glass-3d-bento rounded-[26px] p-5 space-y-4">
          {statusFilter === 'REPORTS' ? (
            <>
              <div className="p-3.5 rounded-2xl bg-rose-50/75 border border-rose-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <strong className="text-rose-800 block">
                    {isBangla
                      ? 'গোপন রিপোর্ট ও অভিযোগ (টিচাররা এটি দেখতে পারবেন না)'
                      : 'Confidential Reports (Hidden from Teachers — Admin Only)'}
                  </strong>
                  <span className="text-rose-700">
                    {isBangla
                      ? 'শিক্ষক বা ক্লাস সংক্রান্ত কোনো অভিযোগ শিক্ষার্থী জমা দিলে তা কেবল এডমিন প্যানেলেই আসে—সংশ্লিষ্ট শিক্ষক দেখতে পান না।'
                      : 'Reports submitted against a teacher or class are restricted strictly to Administrators.'}
                  </span>
                </div>
                <span className="px-3 py-1 rounded-full bg-white border border-rose-200 text-rose-700 font-bold">
                  {isBangla ? `মোট: ${d(filteredComplaints.length)}` : `Total: ${filteredComplaints.length}`}
                </span>
              </div>

              {loading ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  {isBangla ? 'লোড হচ্ছে...' : 'Loading reports...'}
                </div>
              ) : filteredComplaints.length === 0 ? (
                <div className="p-8 rounded-2xl glass-emerald-card-subtle text-center text-xs text-slate-500">
                  {isBangla
                    ? 'কোনো গোপন রিপোর্ট বা অভিযোগ জমা পড়েনি।'
                    : 'No confidential reports submitted yet.'}
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredComplaints.map((rep: any) => (
                    <div
                      key={rep.id}
                      className="rounded-2xl border-2 border-rose-200/80 bg-white/90 p-4 space-y-2.5 text-xs"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="px-2.5 py-0.5 rounded-full bg-[#0B4D2C] text-white font-mono font-bold text-[10.5px]">
                              {rep.student?.studentIdNumber || '—'}
                            </span>
                            <strong className="text-sm text-slate-900">
                              {rep.student?.user?.fullName || '—'}
                            </strong>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold border ${
                                rep.isVerified
                                  ? 'bg-[#E8F8F0] border-emerald-200 text-[#047857]'
                                  : 'bg-amber-50 border-amber-200 text-amber-800'
                              }`}
                            >
                              {rep.isVerified
                                ? isBangla ? 'যাচাইকৃত' : 'Verified'
                                : isBangla ? 'অযাচাইকৃত অভিযোগ' : 'Unverified'}
                            </span>
                          </div>
                          <h3 className="text-sm font-black text-slate-900 mt-1.5">{rep.title}</h3>
                        </div>

                        <span className="px-3 py-1 rounded-full bg-slate-100 font-bold text-slate-700">
                          {rep.status}
                        </span>
                      </div>

                      <p className="text-slate-700 bg-rose-50/40 p-3 rounded-xl border border-rose-100 whitespace-pre-line">
                        {rep.description}
                      </p>

                      {(rep.nextSteps || rep.resolution) && (
                        <div className="text-[11px] bg-emerald-50/60 border border-emerald-200 rounded-xl p-2.5 space-y-0.5">
                          {rep.nextSteps && (
                            <div>
                              <strong>{isBangla ? 'পরবর্তী পদক্ষেপ: ' : 'Next Steps: '}</strong>
                              {rep.nextSteps}
                            </div>
                          )}
                          {rep.resolution && (
                            <div>
                              <strong>{isBangla ? 'সমাধান: ' : 'Resolution: '}</strong>
                              {rep.resolution}
                            </div>
                          )}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-100">
                        <span className="text-[11px] text-slate-500 font-mono">
                          {d(new Date(rep.reportedAt).toISOString().slice(0, 10))}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setReviewReport(rep);
                            setReportStatus(rep.status === 'PENDING' ? 'UNDER_REVIEW' : rep.status);
                            setReportVerified(Boolean(rep.isVerified));
                            setReportNextSteps(rep.nextSteps || '');
                            setReportResolution(rep.resolution || '');
                          }}
                          className="px-3.5 py-1.5 rounded-xl bg-[#0B4D2C] text-white font-bold cursor-pointer"
                        >
                          {isBangla ? 'পর্যালোচনা ও সিদ্ধান্ত নিন' : 'Review & Decide'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : loading ? (
            <div className="p-8 text-center text-xs text-slate-500">
              {isBangla ? 'প্রশ্ন তালিকা লোড হচ্ছে...' : 'Loading student questions...'}
            </div>
          ) : filteredQuestions.length === 0 ? (
            <div className="p-8 rounded-2xl glass-emerald-card-subtle text-center text-xs text-slate-500">
              {isBangla
                ? 'এই ফিল্টারে কোনো শিক্ষার্থীর প্রশ্ন পাওয়া যায়নি।'
                : 'No questions match your selected filters.'}
            </div>
          ) : (
            <div className="space-y-3.5">
              {filteredQuestions.map((q: any) => {
                const chosenTeacherId = reassignTargets[q.id] || '';
                const chosenTeacher = teachers.find((t: any) => t.id === chosenTeacherId);

                return (
                  <div
                    key={q.id}
                    className={`rounded-2xl border-2 p-4 space-y-3 text-xs ${
                      q.isOverdue
                        ? 'border-rose-300 bg-rose-50/40 dark:bg-rose-950/20'
                        : 'glass-emerald-card-subtle border-emerald-200/80'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-2.5 py-0.5 rounded-full bg-[#0B4D2C] text-white font-mono font-bold text-[10.5px]">
                            {q.student?.studentIdNumber || '—'}
                          </span>
                          <strong className="text-sm text-slate-900 dark:text-white">
                            {q.student?.user?.fullName || '—'}
                          </strong>
                          <span className="px-2 py-0.5 rounded-lg bg-white border border-emerald-200 text-[#0B4D2C] font-bold">
                            {isBangla ? q.subject?.nameBn || q.subject?.name : q.subject?.name}
                          </span>
                          {q.isOverdue && (
                            <span className="px-2.5 py-0.5 rounded-full bg-rose-600 text-white font-bold font-numeric text-[10.5px]">
                              {isBangla
                                ? `ওভারডিউ (${d(q.hoursElapsed || overdueHours)} ঘণ্টা)`
                                : `OVERDUE (${q.hoursElapsed || overdueHours}h)`}
                            </span>
                          )}
                        </div>
                        <h3 className="text-sm font-black text-slate-900 dark:text-white mt-1.5">
                          {q.unclearPart}
                        </h3>
                      </div>

                      <span className="px-3 py-1 rounded-full bg-white border border-slate-200 font-bold text-slate-700">
                        {q.status}
                      </span>
                    </div>

                    <p className="text-slate-700 dark:text-slate-200 bg-white/80 dark:bg-slate-900/60 p-3 rounded-xl border border-slate-100">
                      {q.questionText}
                    </p>

                    {q.adminFollowupNote && (
                      <div className="text-[11px] bg-emerald-50/75 border border-emerald-200 rounded-xl px-3 py-2 text-[#0B4D2C]">
                        <strong>{isBangla ? 'অ্যাডমিন ফলো-আপ: ' : 'Admin Follow-up: '}</strong>
                        {q.adminFollowupNote}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-emerald-100">
                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600 font-semibold">
                        <span>
                          {isBangla ? 'নির্ধারিত শিক্ষক: ' : 'Assigned: '}
                          <strong className="text-slate-900">
                            {q.assignedTeacher?.fullName || (isBangla ? 'নির্ধারিত নয়' : 'Unassigned')}
                          </strong>
                        </span>
                        <span className="font-numeric">
                          {isBangla ? 'উত্তর: ' : 'Responses: '}
                          <strong>{d(q.responses?.length || 0)}</strong>
                        </span>
                        {q.reminderSentAt && (
                          <span className="px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 font-numeric">
                            {isBangla ? 'রিমাইন্ডার পাঠানো হয়েছে: ' : 'Reminded: '}
                            {d(new Date(q.reminderSentAt).toISOString().slice(0, 10))}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setFollowupNote(q.adminFollowupNote || '');
                            setFollowupResolve(q.status === 'RESOLVED');
                            setDetailQuestion(q);
                          }}
                          className="px-3 py-1.5 rounded-xl bg-white border border-emerald-200 text-[#0B4D2C] font-bold cursor-pointer hover:bg-emerald-50"
                        >
                          {isBangla ? 'উত্তর ও ফলো-আপ' : 'Thread & Follow-up'}
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setRemindNote('');
                            setRemindTarget(q);
                          }}
                          className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold cursor-pointer"
                        >
                          {isBangla ? 'রিমাইন্ডার দিন' : 'Send Reminder'}
                        </button>

                        <div className="w-44">
                          <BrandedSelect
                            ariaLabel="Select New Teacher"
                            placeholder={isBangla ? 'নতুন শিক্ষক বেছে নিন' : 'Reassign Teacher...'}
                            value={chosenTeacherId}
                            onChange={(val) =>
                              setReassignTargets((prev) => ({ ...prev, [q.id]: val }))
                            }
                            options={reassignDropdownOptions}
                          />
                        </div>

                        <button
                          type="button"
                          disabled={!chosenTeacherId}
                          onClick={() => {
                            if (!chosenTeacher) return;
                            setConfirmAction({
                              type: 'reassign',
                              question: q,
                              newTeacherId: chosenTeacher.id,
                              teacherName: chosenTeacher.fullName,
                            });
                          }}
                          className="px-3.5 py-1.5 rounded-xl bg-[#0B4D2C] text-white font-bold cursor-pointer disabled:opacity-45"
                        >
                          {isBangla ? 'পুনঃনির্ধারণ' : 'Reassign'}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Modal: Question Thread, Teacher Responses & Admin Follow-up / Resolution */}
      <AppModal
        open={Boolean(detailQuestion)}
        onClose={() => setDetailQuestion(null)}
        title={
          detailQuestion
            ? `${detailQuestion.student?.user?.fullName || ''} — ${detailQuestion.unclearPart}`
            : ''
        }
        maxWidthClass="max-w-lg"
      >
        {detailQuestion && (
          <div className="space-y-4 text-xs">
            <div className="p-3 rounded-xl bg-emerald-50/75 border border-emerald-200 space-y-1">
              <div className="font-bold text-[#0B4D2C]">
                {detailQuestion.student?.studentIdNumber} •{' '}
                {isBangla
                  ? detailQuestion.subject?.nameBn || detailQuestion.subject?.name
                  : detailQuestion.subject?.name}
              </div>
              <p className="text-slate-800">{detailQuestion.questionText}</p>
            </div>

            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              <strong className="block text-slate-800">
                {isBangla ? 'শিক্ষকের উত্তরসমূহ' : 'Teacher Responses'}
              </strong>
              {(detailQuestion.responses || []).length === 0 ? (
                <p className="text-slate-500">
                  {isBangla ? 'এখনো কোনো শিক্ষক উত্তর দেননি।' : 'No teacher responses yet.'}
                </p>
              ) : (
                detailQuestion.responses.map((r: any) => (
                  <div
                    key={r.id}
                    className="p-3 rounded-xl border border-emerald-200 bg-white space-y-1"
                  >
                    <div className="flex justify-between font-bold text-[#0B4D2C]">
                      <span>{r.teacherUser?.fullName || 'Teacher'}</span>
                      <span className="font-mono text-slate-400">
                        {d(new Date(r.respondedAt).toISOString().slice(0, 10))}
                      </span>
                    </div>
                    <p className="text-slate-700">{r.responseText}</p>
                  </div>
                ))
              )}

              {(detailQuestion.followups || []).length > 0 && (
                <>
                  <strong className="block text-slate-800 pt-2">
                    {isBangla ? 'পরবর্তী ফলো-আপ বার্তা' : 'Follow-up Messages'}
                  </strong>
                  {detailQuestion.followups.map((f: any) => (
                    <div
                      key={f.id}
                      className="p-2.5 rounded-xl border border-slate-200 bg-slate-50 space-y-0.5"
                    >
                      <div className="font-bold text-slate-700">
                        {f.sender?.fullName} ({f.sender?.role})
                      </div>
                      <p className="text-slate-600">{f.messageText}</p>
                    </div>
                  ))}
                </>
              )}
            </div>

            {/* Admin Follow-up & Mark Resolved (Section 9.7) */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setConfirmAction({
                  type: 'followup',
                  question: detailQuestion,
                  note: followupNote,
                  markResolved: followupResolve,
                });
              }}
              className="border-t border-slate-100 pt-3 space-y-2.5"
            >
              <label className="block font-bold text-slate-700">
                {isBangla ? 'অ্যাডমিন ফলো-আপ নোট সংরক্ষণ' : 'Record Administrative Follow-up'}
              </label>
              <textarea
                rows={2}
                value={followupNote}
                onChange={(e) => setFollowupNote(e.target.value)}
                placeholder={isBangla ? 'সমন্বয় নোট বা ফলো-আপ তথ্য লিখুন...' : 'Enter admin follow-up note...'}
                className="w-full px-3 py-2 rounded-xl border border-emerald-200 bg-white outline-none focus:border-[#0B4D2C]"
              />
              <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={followupResolve}
                  onChange={(e) => setFollowupResolve(e.target.checked)}
                  className="rounded border-emerald-300 text-[#0B4D2C]"
                />
                <span>{isBangla ? 'সমস্যাটি সমাধান (RESOLVED) হিসেবে চিহ্নিত করুন' : 'Mark issue as RESOLVED'}</span>
              </label>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDetailQuestion(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 font-bold cursor-pointer"
                >
                  {isBangla ? 'বন্ধ' : 'Close'}
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[#0B4D2C] text-white font-bold cursor-pointer"
                >
                  {isBangla ? 'ফলো-আপ সেভ করুন' : 'Save Follow-up'}
                </button>
              </div>
            </form>
          </div>
        )}
      </AppModal>

      {/* Modal: Review Confidential Teacher / Class Report */}
      <AppModal
        open={Boolean(reviewReport)}
        onClose={() => setReviewReport(null)}
        title={isBangla ? 'গোপন রিপোর্ট পর্যালোচনা (এডমিন)' : 'Review Confidential Report'}
        maxWidthClass="max-w-md"
      >
        {reviewReport && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setConfirmAction({ type: 'review_report', report: reviewReport });
            }}
            className="space-y-3 text-xs"
          >
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {isBangla ? 'বর্তমান অবস্থা' : 'Status'}
              </label>
              <BrandedSelect
                ariaLabel="Report Status"
                value={reportStatus}
                onChange={setReportStatus}
                options={[
                  { value: 'PENDING', label: isBangla ? 'অপেক্ষমাণ (PENDING)' : 'Pending' },
                  { value: 'UNDER_REVIEW', label: isBangla ? 'তদন্তাধীন (UNDER_REVIEW)' : 'Under Review' },
                  { value: 'RESOLVED', label: isBangla ? 'সমাধান হয়েছে (RESOLVED)' : 'Resolved' },
                ]}
              />
            </div>

            <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={reportVerified}
                onChange={(e) => setReportVerified(e.target.checked)}
                className="rounded border-emerald-300 text-[#0B4D2C]"
              />
              <span>{isBangla ? 'তদন্ত সাপেক্ষে যাচাইকৃত (Verified)' : 'Mark Verified'}</span>
            </label>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {isBangla ? 'পরবর্তী পদক্ষেপ' : 'Next Steps'}
              </label>
              <input
                type="text"
                value={reportNextSteps}
                onChange={(e) => setReportNextSteps(e.target.value)}
                placeholder={isBangla ? 'যেমন: সংশ্লিষ্ট শিক্ষকের সাথে আলোচনা করা হবে' : 'Next administrative steps...'}
                className="w-full px-3.5 py-2 rounded-xl border border-emerald-200 bg-white outline-none focus:border-[#0B4D2C]"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {isBangla ? 'চূড়ান্ত সমাধান / সিদ্ধান্ত' : 'Resolution Note'}
              </label>
              <textarea
                rows={2}
                value={reportResolution}
                onChange={(e) => setReportResolution(e.target.value)}
                placeholder={isBangla ? 'সমাধান বিবরণ লিখুন...' : 'Resolution details...'}
                className="w-full px-3.5 py-2 rounded-xl border border-emerald-200 bg-white outline-none focus:border-[#0B4D2C]"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setReviewReport(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 font-bold cursor-pointer"
              >
                {isBangla ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#0B4D2C] text-white font-bold cursor-pointer"
              >
                {isBangla ? 'সংরক্ষণ করুন →' : 'Proceed →'}
              </button>
            </div>
          </form>
        )}
      </AppModal>

      {/* Modal: Custom Reminder Note */}
      <AppModal
        open={Boolean(remindTarget)}
        onClose={() => setRemindTarget(null)}
        title={isBangla ? 'শিক্ষককে রিমাইন্ডার পাঠান' : 'Send Teacher Reminder'}
        maxWidthClass="max-w-md"
      >
        {remindTarget && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setConfirmAction({ type: 'remind', question: remindTarget, note: remindNote });
            }}
            className="space-y-3 text-xs"
          >
            <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200">
              <div className="font-bold text-slate-900">
                {remindTarget.assignedTeacher?.fullName || (isBangla ? 'নির্ধারিত শিক্ষক' : 'Teacher')}
              </div>
              <div className="text-slate-600 mt-0.5">{remindTarget.unclearPart}</div>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {isBangla ? 'রিমাইন্ডার বার্তা (ঐচ্ছিক)' : 'Reminder Note (optional)'}
              </label>
              <textarea
                rows={3}
                value={remindNote}
                onChange={(e) => setRemindNote(e.target.value)}
                placeholder={
                  isBangla
                    ? 'যেমন: অনুগ্রহ করে আজকের মধ্যেই এই প্রশ্নটির উত্তর দিন।'
                    : 'Please prioritize this student question today.'
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-200 bg-white outline-none focus:border-[#0B4D2C]"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRemindTarget(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 font-bold cursor-pointer"
              >
                {isBangla ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold cursor-pointer"
              >
                {isBangla ? 'রিমাইন্ডার নিশ্চিত করুন →' : 'Proceed →'}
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
        tone="emerald"
        title={
          confirmAction?.type === 'remind'
            ? isBangla ? 'রিমাইন্ডার পাঠানো নিশ্চিতকরণ' : 'Confirm Teacher Reminder'
            : confirmAction?.type === 'reassign'
            ? isBangla ? 'শিক্ষক পুনঃনির্ধারণ নিশ্চিতকরণ' : 'Confirm Teacher Reassignment'
            : confirmAction?.type === 'followup'
            ? isBangla ? 'অ্যাডমিন ফলো-আপ নিশ্চিতকরণ' : 'Confirm Admin Follow-up'
            : isBangla ? 'গোপন রিপোর্ট আপডেট নিশ্চিতকরণ' : 'Confirm Report Review'
        }
        message={
          confirmAction?.type === 'remind'
            ? isBangla
              ? `"${confirmAction.question.assignedTeacher?.fullName || 'শিক্ষক'}"-কে রিমাইন্ডার নোটিফিকেশন ও অডিট লগ পাঠাতে চান?`
              : 'Send overdue reminder notification and audit log to teacher?'
            : confirmAction?.type === 'reassign'
            ? isBangla
              ? `এই প্রশ্নটি "${confirmAction.teacherName}"-এর কাছে পুনঃনির্ধারণ করতে চান?`
              : `Reassign this question to ${confirmAction.teacherName}?`
            : confirmAction?.type === 'followup'
            ? isBangla
              ? 'অ্যাডমিন ফলো-আপ নোট সংরক্ষণ করতে চান?'
              : 'Save administrative follow-up and status?'
            : isBangla
            ? 'গোপন রিপোর্টের সিদ্ধান্ত সংরক্ষণ করতে চান?'
            : 'Save report review decision?'
        }
      />

      <ThresholdSettingsModal
        open={showThresholds}
        onClose={() => setShowThresholds(false)}
        initialLowThreshold={lowThreshold}
        initialOverdueHours={overdueHours}
        onSaved={loadAll}
      />
    </DashboardShell>
  );
}
