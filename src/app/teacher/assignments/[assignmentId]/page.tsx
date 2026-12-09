'use client';

import React, { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { BrandedDatePicker } from '@/components/ui/BrandedCalendar';
import { AppModal } from '@/components/ui/AppModal';
import { useLanguage } from '@/contexts/LanguageContext';
import toast from 'react-hot-toast';

export default function TeacherAssignmentDetailPage() {
  const params = useParams<{ assignmentId: string }>();
  const router = useRouter();
  const assignmentId = params?.assignmentId || '';
  const { isBangla, d } = useLanguage();

  const [assignment, setAssignment] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'submitted' | 'not_submitted'>('submitted');
  const [notifying, setNotifying] = useState(false);

  // Edit state
  const [isEditing, setIsEditing] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editDueDate, setEditDueDate] = useState('');
  const [editMaxMarks, setEditMaxMarks] = useState('100');

  // Individual student grading popup
  const [gradingSub, setGradingSub] = useState<any>(null);
  const [gradeMark, setGradeMark] = useState('');
  const [gradeRemark, setGradeRemark] = useState('');
  const [savingGrade, setSavingGrade] = useState(false);

  const loadDetail = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/v1/assignments', { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        const found = (json.assignments || []).find((a: any) => a.id === assignmentId) || null;
        setAssignment(found);
        if (found) {
          setEditTitle(found.title || '');
          setEditDesc(found.description || '');
          setEditDueDate(new Date(found.dueDate).toISOString().slice(0, 10));
          setEditMaxMarks(String(found.maxMarks || 100));
        }
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const qTab = new URLSearchParams(window.location.search).get('tab');
      if (qTab === 'not_submitted' || qTab === 'submitted') setTab(qTab);
    }
    loadDetail();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assignmentId]);

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/v1/assignments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'update_assignment',
        assignmentId,
        title: editTitle.trim(),
        description: editDesc.trim(),
        dueDate: editDueDate,
        maxMarks: Number(editMaxMarks || 100),
      }),
    });
    if (res.ok) {
      toast.success(isBangla ? 'অ্যাসাইনমেন্ট আপডেট হয়েছে!' : 'Assignment updated!');
      setIsEditing(false);
      await loadDetail();
    } else {
      const err = await res.json().catch(() => ({}));
      toast.error(err.error || 'Failed');
    }
  };

  const handleDelete = async () => {
    const res = await fetch('/api/v1/assignments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'delete_assignment', assignmentId }),
    });
    if (res.ok) {
      toast.success(isBangla ? 'অ্যাসাইনমেন্ট মুছে ফেলা হয়েছে!' : 'Assignment deleted!');
      router.push('/teacher/assignments');
    } else {
      const err = await res.json().catch(() => ({}));
      toast.error(err.error || 'Failed');
    }
  };

  const handleNotifyPending = async () => {
    setNotifying(true);
    try {
      const res = await fetch('/api/v1/assignments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'notify_not_submitted', assignmentId }),
      });
      const j = await res.json();
      if (res.ok) {
        toast.success(
          isBangla
            ? `${d(j.notifiedCount || 0)} জন শিক্ষার্থীর কাছে রিমাইন্ডার পাঠানো হয়েছে!`
            : `Reminder sent to ${j.notifiedCount || 0} students!`
        );
      } else {
        toast.error(j.error || 'Failed');
      }
    } finally {
      setNotifying(false);
    }
  };

  const handleSaveGrade = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gradingSub) return;
    setSavingGrade(true);
    try {
      const res = await fetch('/api/v1/assignments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'grade_submission',
          submissionId: gradingSub.id,
          marksAwarded: Number(gradeMark || 0),
          teacherRemarks: gradeRemark.trim() || null,
          status: 'GRADED',
        }),
      });
      if (res.ok) {
        toast.success(isBangla ? 'নম্বর ও মন্তব্য সংরক্ষিত হয়েছে!' : 'Grade saved!');
        setGradingSub(null);
        await loadDetail();
      } else {
        toast.error('Failed to save grade');
      }
    } finally {
      setSavingGrade(false);
    }
  };

  const subs = assignment?.submissions || [];
  const notSubs = assignment?.notSubmittedStudents || [];
  const gradedCount = subs.filter((x: any) => x.status === 'GRADED').length;

  return (
    <DashboardShell>
      <div className="space-y-5 max-w-5xl mx-auto">
        {loading ? (
          <div className="glass-3d-bento rounded-[26px] p-8 text-center text-xs text-slate-500">
            {isBangla ? 'অ্যাসাইনমেন্টের তথ্য লোড হচ্ছে...' : 'Loading assignment details...'}
          </div>
        ) : !assignment ? (
          <div className="glass-3d-bento rounded-[26px] p-8 text-center text-xs text-slate-500">
            {isBangla ? 'অ্যাসাইনমেন্ট পাওয়া যায়নি।' : 'Assignment not found.'}
          </div>
        ) : (
          <>
            {/* Assignment Info & Summary */}
            <div className="glass-3d-bento rounded-[26px] p-5 space-y-4 text-xs">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="space-y-1">
                  <h2 className="text-base sm:text-lg font-extrabold text-slate-900">{assignment.title}</h2>
                  <p className="text-slate-600">
                    {isBangla ? assignment.subject?.nameBn || assignment.subject?.name : assignment.subject?.name} •{' '}
                    {d(new Date(assignment.createdAt || assignment.dueDate).toLocaleDateString('en-GB', { timeZone: 'Asia/Dhaka' }))} → {d(new Date(assignment.dueDate).toLocaleDateString('en-GB', { timeZone: 'Asia/Dhaka' }))} •{' '}
                    {isBangla ? 'পূর্ণমান:' : 'Max:'} {d(assignment.maxMarks)}
                  </p>
                  {assignment.description && assignment.description !== assignment.title && (
                    <p className="text-slate-600 pt-1">{assignment.description}</p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setIsEditing((v) => !v)}
                    className="px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-[#0B4D2C] font-bold hover:bg-emerald-100 cursor-pointer"
                  >
                    {isEditing ? (isBangla ? 'বাতিল' : 'Cancel') : (isBangla ? 'এডিট' : 'Edit')}
                  </button>
                  <button
                    type="button"
                    onClick={handleDelete}
                    className="px-3.5 py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-bold hover:bg-rose-100 cursor-pointer"
                  >
                    {isBangla ? 'মুছুন' : 'Delete'}
                  </button>
                </div>
              </div>

              {/* 3 Summary Stats */}
              <div className="grid grid-cols-3 gap-2.5 text-center">
                <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200">
                  <span className="text-slate-600 block">{isBangla ? 'জমা দিয়েছে' : 'Submitted'}</span>
                  <strong className="text-lg font-black font-numeric text-[#0B4D2C]">{d(subs.length)}</strong>
                </div>
                <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200">
                  <span className="text-rose-700 block">{isBangla ? 'জমা দেয়নি' : 'Pending'}</span>
                  <strong className="text-lg font-black font-numeric text-rose-700">{d(notSubs.length)}</strong>
                </div>
                <div className="p-3 rounded-2xl bg-sky-50 border border-sky-200">
                  <span className="text-sky-800 block">{isBangla ? 'মূল্যায়িত' : 'Graded'}</span>
                  <strong className="text-lg font-black font-numeric text-sky-900">{d(gradedCount)}</strong>
                </div>
              </div>

              {isEditing && (
                <form onSubmit={handleUpdate} className="space-y-3 p-4 rounded-2xl bg-[#F3F7F5] border border-emerald-100">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">{isBangla ? 'শিরোনাম' : 'Title'}</label>
                    <input
                      required
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-emerald-200 bg-white outline-none"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">{isBangla ? 'শেষ তারিখ' : 'Due Date'}</label>
                      <BrandedDatePicker value={editDueDate} onChange={(val) => setEditDueDate(val || editDueDate)} />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">{isBangla ? 'পূর্ণমান' : 'Max Marks'}</label>
                      <input
                        type="number"
                        min={1}
                        value={editMaxMarks}
                        onChange={(e) => setEditMaxMarks(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-emerald-200 bg-white font-numeric outline-none"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">{isBangla ? 'নির্দেশনা / বিবরণ' : 'Instructions'}</label>
                    <textarea
                      rows={2}
                      value={editDesc}
                      onChange={(e) => setEditDesc(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-emerald-200 bg-white outline-none"
                    />
                  </div>
                  <button type="submit" className="px-4 py-2 rounded-xl bg-[#0B4D2C] text-white font-bold hover:bg-[#13884D] cursor-pointer">
                    {isBangla ? 'আপডেট সংরক্ষণ করুন' : 'Save Changes'}
                  </button>
                </form>
              )}
            </div>

            {/* Submitted / Not Submitted Student List */}
            <div className="glass-3d-bento rounded-[26px] p-5 space-y-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex rounded-xl bg-[#F3F7F5] p-1 border border-emerald-200 font-bold">
                  <button
                    type="button"
                    onClick={() => setTab('submitted')}
                    className={`px-3.5 py-1.5 rounded-lg cursor-pointer ${tab === 'submitted' ? 'bg-[#0B4D2C] text-white' : 'text-[#0B4D2C]'}`}
                  >
                    {isBangla ? `জমা দিয়েছে (${d(subs.length)})` : `Submitted (${subs.length})`}
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('not_submitted')}
                    className={`px-3.5 py-1.5 rounded-lg cursor-pointer ${tab === 'not_submitted' ? 'bg-rose-600 text-white' : 'text-rose-700'}`}
                  >
                    {isBangla ? `জমা দেয়নি (${d(notSubs.length)})` : `Not Submitted (${notSubs.length})`}
                  </button>
                </div>

                {tab === 'not_submitted' && notSubs.length > 0 && (
                  <button
                    type="button"
                    disabled={notifying}
                    onClick={handleNotifyPending}
                    className="px-3.5 py-2 rounded-xl bg-rose-600 text-white font-bold hover:bg-rose-700 cursor-pointer disabled:opacity-50"
                  >
                    {notifying ? (isBangla ? 'পাঠানো হচ্ছে...' : 'Sending...') : isBangla ? 'বাকিদের রিমাইন্ডার পাঠান' : 'Send Reminder'}
                  </button>
                )}
              </div>

              {tab === 'submitted' ? (
                subs.length === 0 ? (
                  <p className="py-8 text-center text-slate-500 bg-[#F3F7F5] rounded-xl">
                    {isBangla ? 'এখনো কোনো শিক্ষার্থী জমা দেয়নি।' : 'No student submissions yet.'}
                  </p>
                ) : (
                  <div className="space-y-2">
                    {subs.map((sub: any) => (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => {
                          setGradingSub(sub);
                          setGradeMark(sub.marksAwarded !== null && sub.marksAwarded !== undefined ? String(sub.marksAwarded) : '');
                          setGradeRemark(sub.teacherRemarks || '');
                        }}
                        className="w-full text-left p-3.5 rounded-2xl bg-[#F3F7F5] border border-emerald-100 hover:border-emerald-400 hover:bg-white transition cursor-pointer flex items-center justify-between gap-3"
                      >
                        <span className="font-extrabold text-slate-900 truncate">
                          {sub.student?.studentIdNumber} — {sub.student?.user?.fullName}
                        </span>
                        <span
                          className={`px-3 py-1 rounded-full font-extrabold font-numeric shrink-0 ${
                            sub.status === 'GRADED' ? 'bg-emerald-100 text-[#0B4D2C]' : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {sub.status === 'GRADED'
                            ? `${d(sub.marksAwarded ?? 0)} / ${d(assignment.maxMarks)}`
                            : isBangla ? 'নম্বর দিন →' : 'Grade →'}
                        </span>
                      </button>
                    ))}
                  </div>
                )
              ) : notSubs.length === 0 ? (
                <p className="py-8 text-center text-[#0B4D2C] font-bold bg-emerald-50 rounded-xl">
                  {isBangla ? 'সবাই অ্যাসাইনমেন্ট জমা দিয়েছে!' : 'All students have submitted!'}
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {notSubs.map((st: any) => (
                    <div key={st.id} className="p-3 rounded-xl bg-rose-50/70 border border-rose-200 flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900 truncate">{st.studentIdNumber} — {st.fullName}</span>
                      <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[10px] font-bold shrink-0">
                        {isBangla ? 'বাকি' : 'Pending'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* Small Student Grading Popup */}
      <AppModal
        open={Boolean(gradingSub)}
        onClose={() => setGradingSub(null)}
        title={gradingSub ? `${gradingSub.student?.studentIdNumber} — ${gradingSub.student?.user?.fullName}` : ''}
        subtitle={
          assignment
            ? `${isBangla ? assignment.subject?.nameBn || assignment.subject?.name : assignment.subject?.name} • ${assignment.title}`
            : ''
        }
        maxWidthClass="max-w-md"
      >
        {gradingSub && assignment && (
          <form onSubmit={handleSaveGrade} className="space-y-4 text-xs">
            <div className="p-3.5 rounded-2xl bg-[#F3F7F5] border border-emerald-100 space-y-2">
              <p className="font-bold text-[#0B4D2C]">
                {isBangla ? 'শিক্ষার্থীর জমা দেওয়া অ্যাসাইনমেন্ট:' : 'Student Submission:'}
              </p>
              {gradingSub.submissionText && <p className="text-slate-800">{gradingSub.submissionText}</p>}
              {gradingSub.fileUrl ? (
                <div className="space-y-2">
                  <a
                    href={gradingSub.fileUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="block p-2.5 rounded-xl bg-white border border-emerald-200 font-mono text-[11px] text-[#0B4D2C] underline break-all hover:bg-emerald-50"
                  >
                    {gradingSub.fileUrl}
                  </a>
                  <div className="flex flex-wrap gap-2">
                    <a
                      href={gradingSub.fileUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0B4D2C] text-white font-bold hover:bg-[#13884D]"
                    >
                      {isBangla ? 'লিংকে ঢুকুন →' : 'Open Link →'}
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(gradingSub.fileUrl);
                        toast.success(isBangla ? 'লিংক কপি হয়েছে!' : 'Link copied!');
                      }}
                      className="px-3 py-2 rounded-xl bg-white border border-emerald-300 text-[#0B4D2C] font-bold hover:bg-emerald-50 cursor-pointer"
                    >
                      {isBangla ? 'কপি করুন' : 'Copy'}
                    </button>
                  </div>
                </div>
              ) : (
                <p className="text-slate-500">{isBangla ? 'কোনো লিংক যুক্ত করা হয়নি।' : 'No link attached.'}</p>
              )}
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {isBangla ? `প্রাপ্ত নম্বর (পূর্ণমান: ${d(assignment.maxMarks)})` : `Marks (Max: ${assignment.maxMarks})`}
              </label>
              <input
                type="number"
                required
                min={0}
                max={assignment.maxMarks}
                value={gradeMark}
                onChange={(e) => setGradeMark(e.target.value)}
                placeholder="0"
                className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-200 bg-white font-mono font-bold outline-none focus:border-[#0B4D2C]"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {isBangla ? 'শিক্ষকের মন্তব্য (ঐচ্ছিক)' : 'Teacher Feedback (Optional)'}
              </label>
              <textarea
                rows={2}
                value={gradeRemark}
                onChange={(e) => setGradeRemark(e.target.value)}
                placeholder={isBangla ? 'শিক্ষার্থীর কাজের ওপর মন্তব্য লিখুন...' : 'Optional feedback...'}
                className="w-full px-3.5 py-2 rounded-xl border border-emerald-200 bg-white outline-none focus:border-[#0B4D2C]"
              />
            </div>

            <button
              type="submit"
              disabled={savingGrade}
              className="w-full py-2.5 rounded-xl bg-[#0B4D2C] text-white font-bold hover:bg-[#13884D] cursor-pointer disabled:opacity-50"
            >
              {savingGrade ? (isBangla ? 'সংরক্ষণ হচ্ছে...' : 'Saving...') : isBangla ? 'নম্বর সংরক্ষণ করুন' : 'Save Marks'}
            </button>
          </form>
        )}
      </AppModal>
    </DashboardShell>
  );
}
