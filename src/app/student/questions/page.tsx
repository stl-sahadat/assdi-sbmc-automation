'use client';

import React, { useEffect, useState } from 'react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { Iconly3DBadge, IconlyVector } from '@/components/icons/IconlyPro';
import { BrandedSelect } from '@/components/ui/BrandedSelect';
import { useLanguage } from '@/contexts/LanguageContext';
import toast from 'react-hot-toast';

export default function StudentQuestionsPage() {
  const { isBangla, d } = useLanguage();
  const [questions, setQuestions] = useState<any[]>([]);
  const [subjects, setSubjects] = useState<any[]>([]);
  const [complaints, setComplaints] = useState<any[]>([]);
  const [teachers, setTeachers] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState<'questions' | 'history' | 'report'>('questions');

  const [subjectId, setSubjectId] = useState('');
  const [unclearPart, setUnclearPart] = useState('');
  const [questionText, setQuestionText] = useState('');
  const [reportedUnderstanding, setReportedUnderstanding] = useState(50);
  const [submitting, setSubmitting] = useState(false);

  // Confidential Teacher / Class Report State (Never visible to Teachers!)
  const [reportCategory, setReportCategory] = useState('TEACHER_COMPLAINT');
  const [reportTeacherName, setReportTeacherName] = useState('');
  const [reportTitle, setReportTitle] = useState('');
  const [reportDescription, setReportDescription] = useState('');

  const [followupDrafts, setFollowupDrafts] = useState<Record<string, string>>({});

  const loadData = async () => {
    const [qRes, uRes, cRes] = await Promise.all([
      fetch('/api/v1/questions', { cache: 'no-store' }),
      fetch('/api/v1/understanding', { cache: 'no-store' }),
      fetch('/api/v1/complaints', { cache: 'no-store' }),
    ]);
    if (qRes.ok) {
      const qData = await qRes.json();
      setQuestions(qData.questions || []);
    }
    if (uRes.ok) {
      const uData = await uRes.json();
      setSubjects(uData.subjects || []);
    }
    if (cRes.ok) {
      const cData = await cRes.json();
      setComplaints(cData.complaints || []);
      setTeachers(cData.teachers || []);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSubmit = async (e: React.FormEvent, asDraft = false) => {
    e.preventDefault();
    if (!subjectId || !unclearPart.trim() || !questionText.trim()) {
      toast.error(isBangla ? 'বিষয়, অস্পষ্ট অংশ এবং প্রশ্ন লিখুন।' : 'Please fill in all required fields.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/v1/questions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create',
          subjectId,
          unclearPart,
          questionText,
          reportedUnderstanding,
          isDraft: asDraft,
        }),
      });
      if (!res.ok) throw new Error('Failed to submit');
      toast.success(
        asDraft
          ? isBangla ? 'প্রশ্নটি খসড়া (Draft) হিসেবে সংরক্ষিত হয়েছে!' : 'Question saved as draft!'
          : isBangla ? 'প্রশ্ন শিক্ষকের কাছে পাঠানো হয়েছে!' : 'Question submitted to assigned teacher!'
      );
      setUnclearPart('');
      setQuestionText('');
      await loadData();
    } catch {
      toast.error('Submission error.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAction = async (questionId: string, action: string, extra?: Record<string, any>) => {
    const res = await fetch('/api/v1/questions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, questionId, ...extra }),
    });
    if (res.ok) {
      toast.success(isBangla ? 'স্ট্যাটাস আপডেট হয়েছে।' : 'Updated successfully.');
      await loadData();
    }
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportTitle.trim() || !reportDescription.trim()) {
      toast.error(isBangla ? 'রিপোর্টের বিষয় ও বিবরণ লিখুন।' : 'Please enter report title & description.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/v1/complaints', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'submit_complaint',
          category: reportCategory,
          targetTeacherName: reportTeacherName,
          title: reportTitle,
          description: reportDescription,
        }),
      });
      if (!res.ok) throw new Error('Failed to submit report');
      toast.success(
        isBangla
          ? 'আপনার গোপন রিপোর্ট সরাসরি অ্যাডমিন প্যানেলে পাঠানো হয়েছে (কোনো শিক্ষক এটি দেখবেন না)।'
          : 'Confidential report sent to Admin Panel only.'
      );
      setReportTitle('');
      setReportDescription('');
      setReportTeacherName('');
      await loadData();
    } catch {
      toast.error(isBangla ? 'রিপোর্ট পাঠানো যায়নি।' : 'Failed to submit report.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DashboardShell>
      <div className="space-y-6">
        <div className="glass-3d-bento rounded-[26px] p-4 sm:p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <Iconly3DBadge name="chat" tone="emerald" size="md" />
            <h1 className="text-base sm:text-xl font-extrabold text-[#0B4D2C]">
              {isBangla ? 'শিক্ষককে প্রশ্ন করুন' : 'Ask My Teacher'}
            </h1>
          </div>

          <div className="grid grid-cols-3 sm:inline-flex rounded-xl bg-emerald-50 p-1 border border-emerald-200 text-xs font-bold gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('questions')}
              className={`px-3 py-2 rounded-lg cursor-pointer transition ${
                activeTab === 'questions' ? 'bg-[#0B4D2C] text-white' : 'text-[#0B4D2C]'
              }`}
            >
              {isBangla ? 'প্রশ্ন করুন' : 'Ask'}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className={`px-3 py-2 rounded-lg cursor-pointer transition ${
                activeTab === 'history' ? 'bg-[#0B4D2C] text-white' : 'text-[#0B4D2C]'
              }`}
            >
              {isBangla ? `প্রশ্নের হিস্ট্রি (${d(questions.length)})` : `History (${questions.length})`}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('report')}
              className={`px-3 py-2 rounded-lg cursor-pointer transition ${
                activeTab === 'report' ? 'bg-rose-600 text-white' : 'text-rose-700'
              }`}
            >
              {isBangla ? 'গোপন রিপোর্ট' : 'Report'}
            </button>
          </div>
        </div>

        {activeTab === 'report' ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form onSubmit={handleReportSubmit} className="lg:col-span-5 glass-3d-bento rounded-[26px] border-rose-200 p-5 shadow-xs space-y-4 h-fit">
              <h2 className="text-base font-bold text-rose-800">
                {isBangla ? 'শিক্ষক বা ক্লাস বিষয়ে গোপন রিপোর্ট' : 'Confidential Report to Admin'}
              </h2>
              <p className="text-[11px] text-rose-700 bg-rose-50 border border-rose-100 rounded-xl p-2.5">
                {isBangla
                  ? 'এই রিপোর্ট কোনো শিক্ষক দেখতে পাবেন না—শুধুমাত্র অ্যাডমিন দেখতে ও ব্যবস্থা নিতে পারবেন।'
                  : 'Teachers cannot view these reports. Strictly visible to Admin Panel.'}
              </p>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {isBangla ? 'রিপোর্টের ধরন' : 'Category'}
                </label>
                <BrandedSelect
                  value={reportCategory}
                  onChange={setReportCategory}
                  ariaLabel={isBangla ? 'রিপোর্টের ধরন' : 'Category'}
                  options={[
                    { value: 'TEACHER_COMPLAINT', label: isBangla ? 'শিক্ষক সংক্রান্ত অভিযোগ' : 'Report Against Teacher' },
                    { value: 'CLASS_ISSUE', label: isBangla ? 'ক্লাস বা পরিবেশগত সমস্যা' : 'Class / Environment Issue' },
                    { value: 'COMPLAINT', label: isBangla ? 'অন্যান্য গোপন অভিযোগ' : 'Other Confidential Complaint' },
                  ]}
                />
              </div>
              {teachers.length > 0 && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {isBangla ? 'সংশ্লিষ্ট শিক্ষক (ঐচ্ছিক)' : 'Related Teacher (optional)'}
                  </label>
                  <BrandedSelect
                    value={reportTeacherName}
                    onChange={setReportTeacherName}
                    ariaLabel={isBangla ? 'সংশ্লিষ্ট শিক্ষক' : 'Related Teacher'}
                    placeholder={isBangla ? '-- নির্ধারিত নয় --' : '-- Optional --'}
                    options={[
                      { value: '', label: isBangla ? '-- নির্ধারিত নয় --' : '-- Optional --' },
                      ...teachers.map((t) => ({ value: t.fullName, label: t.fullName })),
                    ]}
                  />
                </div>
              )}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {isBangla ? 'সংক্ষিপ্ত বিষয়' : 'Subject / Summary'}
                </label>
                <input
                  type="text"
                  required
                  value={reportTitle}
                  onChange={(e) => setReportTitle(e.target.value)}
                  placeholder={isBangla ? 'অভিযোগের সংক্ষিপ্ত শিরোনাম লিখুন...' : 'Report summary...'}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm outline-none focus:border-rose-500"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {isBangla ? 'বিস্তারিত বিবরণ' : 'Detailed Description'}
                </label>
                <textarea
                  rows={4}
                  required
                  value={reportDescription}
                  onChange={(e) => setReportDescription(e.target.value)}
                  placeholder={isBangla ? 'পুরো বিষয়টি বিস্তারিত লিখুন...' : 'Describe the issue...'}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm outline-none focus:border-rose-500"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-sm transition cursor-pointer disabled:opacity-60"
              >
                {submitting ? (isBangla ? 'পাঠানো হচ্ছে...' : 'Sending...') : isBangla ? 'গোপন রিপোর্ট অ্যাডমিনের কাছে পাঠান' : 'Submit to Admin Only'}
              </button>
            </form>

            <div className="lg:col-span-7 space-y-3">
              {complaints.length === 0 ? (
                <div className="glass-3d-bento rounded-[26px] p-8 text-center text-sm text-slate-500">
                  {isBangla ? 'আপনি এখনো কোনো গোপন রিপোর্ট জমা দেননি।' : 'No confidential reports submitted.'}
                </div>
              ) : (
                complaints.map((c) => (
                  <div key={c.id} className="glass-3d-bento rounded-[26px] border-rose-200/80 p-5 shadow-xs space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <strong className="text-sm text-slate-900">{c.title}</strong>
                      <span className="px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-700 font-bold">{c.status}</span>
                    </div>
                    <p className="text-slate-700 bg-slate-50 p-3 rounded-xl whitespace-pre-line">{c.description}</p>
                    {c.resolution && (
                      <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-[#0B4D2C]">
                        <strong>{isBangla ? 'অ্যাডমিন সমাধান: ' : 'Admin Resolution: '}</strong>
                        {c.resolution}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        ) : activeTab === 'questions' ? (
        <div className="max-w-xl mx-auto">
          {/* Submit Problem Form */}
          <form onSubmit={handleSubmit} className="glass-3d-bento rounded-[26px] p-5 shadow-xs space-y-4">
            <h2 className="text-base font-bold text-slate-900">
              {isBangla ? 'নতুন প্রশ্ন জমা দিন' : 'Submit New Question'}
            </h2>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">{isBangla ? 'বিষয় নির্বাচন করুন' : 'Select Subject'}</label>
              <BrandedSelect
                value={subjectId}
                onChange={setSubjectId}
                ariaLabel={isBangla ? 'বিষয় নির্বাচন করুন' : 'Select Subject'}
                placeholder={isBangla ? '-- বিষয় বাছাই করুন --' : '-- Choose Subject --'}
                options={[
                  { value: '', label: isBangla ? '-- বিষয় বাছাই করুন --' : '-- Choose Subject --' },
                  ...subjects.map((s) => ({
                    value: s.id,
                    label: isBangla ? s.nameBn || s.name : s.name,
                  })),
                ]}
              />
              {subjectId && (() => {
                const subObj = subjects.find((s) => s.id === subjectId);
                const teacherNames = Array.from(
                  new Set(
                    (subObj?.teacherAssignments || [])
                      .map((ta: any) => ta.teacherUser?.fullName)
                      .filter(Boolean)
                  )
                ) as string[];
                return (
                  <p className="mt-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-[#0B4D2C]">
                    {isBangla ? 'নির্ধারিত শিক্ষক: ' : 'Assigned Teacher: '}
                    {teacherNames.length > 0
                      ? teacherNames.join(', ')
                      : isBangla
                      ? 'এখনো নির্ধারিত হয়নি (অ্যাডমিন প্যানেল থেকে যুক্ত করা হবে)'
                      : 'Not assigned yet'}
                  </p>
                );
              })()}
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">{isBangla ? 'যে অংশটি বুঝতে পারেননি' : 'Part Not Understood'}</label>
              <input
                type="text"
                value={unclearPart}
                onChange={(e) => setUnclearPart(e.target.value)}
                required
                placeholder={isBangla ? 'যেমন: লেজার ব্যালেন্সিং বা VLOOKUP ফর্মুলা' : 'e.g. Ledger balancing or VLOOKUP formula'}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm outline-none focus:border-[#13884D]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">{isBangla ? 'বিস্তারিত প্রশ্ন' : 'Describe Your Question'}</label>
              <textarea
                rows={4}
                value={questionText}
                onChange={(e) => setQuestionText(e.target.value)}
                required
                placeholder={isBangla ? 'আপনার নিজের ভাষায় সমস্যাটি লিখুন...' : 'Explain the difficulty in your own words...'}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm outline-none focus:border-[#13884D]"
              />
            </div>
            <div>
              <div className="flex justify-between text-xs font-bold text-slate-700 mb-1">
                <span>{isBangla ? 'টপিকটি কতটুকু বুঝেছেন?' : 'Topic Understanding %'}</span>
                <span className="font-numeric text-[#13884D]">{d(reportedUnderstanding)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={reportedUnderstanding}
                onChange={(e) => setReportedUnderstanding(Number(e.target.value))}
                className="w-full accent-[#13884D]"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={submitting}
                onClick={(e) => handleSubmit(e, true)}
                className="py-3 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800 font-bold text-xs transition cursor-pointer disabled:opacity-60"
              >
                {isBangla ? 'ড্রাফট' : 'Draft'}
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="py-3 rounded-xl bg-[#13884D] hover:bg-[#0F7642] text-white font-bold text-xs transition cursor-pointer disabled:opacity-60"
              >
                {submitting ? (isBangla ? 'পাঠানো হচ্ছে...' : 'Submitting...') : isBangla ? 'প্রশ্ন পাঠান' : 'Submit'}
              </button>
            </div>
          </form>
        </div>
        ) : (
          /* Dedicated Question & Answer History Tab */
          <div className="max-w-3xl mx-auto space-y-4">
            {questions.length === 0 ? (
              <div className="glass-3d-bento rounded-[26px] p-8 text-center text-sm text-slate-500">
                {isBangla ? 'আপনি এখনো কোনো প্রশ্ন জমা দেননি।' : 'You have not submitted any questions yet.'}
              </div>
            ) : (
              questions.map((q) => (
                <div key={q.id} className="glass-3d-bento rounded-[26px] p-5 shadow-xs space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#EDF7F2] text-[#13884D]">
                        {isBangla ? q.subject?.nameBn : q.subject?.name}
                      </span>
                      <h3 className="text-base font-bold text-slate-900 mt-1">{q.unclearPart}</h3>
                    </div>
                    <span className="px-3 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-800">
                      {(q.responses || []).length > 0 ? (isBangla ? 'উত্তর দেওয়া হয়েছে' : 'Answered') : q.status.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <p className="text-sm text-slate-700 bg-slate-50 p-3 rounded-xl border border-slate-100">{q.questionText}</p>
                  <p className="text-xs text-slate-500">
                    {isBangla ? 'নির্ধারিত শিক্ষক:' : 'Assigned Teacher:'} <strong>{q.assignedTeacher?.fullName || 'Pending'}</strong>
                  </p>

                  {/* Teacher Responses */}
                  {(q.responses || []).length === 0 ? (
                    <p className="text-xs text-amber-700 font-semibold bg-amber-50/70 border border-amber-200 rounded-xl px-3 py-2">
                      {isBangla ? 'শিক্ষক এখনো উত্তর দেননি।' : 'Teacher has not replied yet.'}
                    </p>
                  ) : (
                    (q.responses || []).map((r: any) => (
                      <div key={r.id} className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-1">
                        <div className="flex items-center justify-between text-xs font-bold text-[#0F7642]">
                          <span>{r.teacherUser?.fullName}</span>
                          <span>{new Date(r.respondedAt).toLocaleString('en-GB', { timeZone: 'Asia/Dhaka' })}</span>
                        </div>
                        <p className="text-sm text-slate-800">{r.responseText}</p>
                        {r.attachedFileUrl && (
                          <a
                            href={r.attachedFileUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-block text-xs font-bold text-[#0B4D2C] underline"
                          >
                            {r.attachedFileName || r.attachedFileUrl}
                          </a>
                        )}
                      </div>
                    ))
                  )}

                  {/* Followups */}
                  {(q.followups || []).map((f: any) => (
                    <div key={f.id} className="p-2.5 rounded-xl bg-sky-50 border border-sky-100 text-xs text-slate-700">
                      <strong>{f.sender?.fullName} ({f.senderRole}):</strong> {f.messageText}
                    </div>
                  ))}

                  {/* Follow-up & Resolution Confirmation Actions */}
                  {q.status === 'DRAFT' && (
                    <div className="pt-2 border-t border-slate-100 flex justify-end">
                      <button
                        type="button"
                        onClick={() => handleAction(q.id, 'submit_draft')}
                        className="px-4 py-2 rounded-xl bg-[#13884D] text-white text-xs font-bold cursor-pointer"
                      >
                        {isBangla ? 'খসড়া থেকে শিক্ষকের কাছে পাঠান' : 'Publish Draft to Teacher'}
                      </button>
                    </div>
                  )}
                  {q.status !== 'RESOLVED' && q.status !== 'DRAFT' && (
                    <div className="pt-2 border-t border-slate-100 space-y-2">
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={followupDrafts[q.id] || ''}
                          onChange={(e) => setFollowupDrafts({ ...followupDrafts, [q.id]: e.target.value })}
                          placeholder={isBangla ? 'ফলো-আপ প্রশ্ন লিখুন...' : 'Write a follow-up question...'}
                          className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-xs outline-none focus:border-[#13884D]"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const txt = followupDrafts[q.id];
                            if (!txt?.trim()) return;
                            handleAction(q.id, 'student_followup', { messageText: txt });
                            setFollowupDrafts({ ...followupDrafts, [q.id]: '' });
                          }}
                          className="px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
                        >
                          {isBangla ? 'পাঠান' : 'Send'}
                        </button>
                      </div>
                      {q.responses?.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => handleAction(q.id, 'mark_understood')}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#13884D] text-white text-xs font-bold cursor-pointer"
                          >
                            <IconlyVector name="tick" size={14} />
                            <span>{isBangla ? 'বুঝতে পেরেছি (সমাধান নিশ্চিত)' : 'Mark as Understood'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleAction(q.id, 'mark_unclear')}
                            className="px-3.5 py-1.5 rounded-xl border border-amber-300 bg-amber-50 text-amber-800 text-xs font-bold cursor-pointer"
                          >
                            {isBangla ? 'এখনো অস্পষ্ট (পুনরায় খুলুন)' : 'Still Unclear'}
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </DashboardShell>
  );
}
