'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { Iconly3DBadge, IconlyVector } from '@/components/icons/IconlyPro';
import {
  GoogleFormQuestionView,
  normalizeLoadedQuestions,
} from '@/components/exam/GoogleFormExamShared';
import { useLanguage } from '@/contexts/LanguageContext';
import toast from 'react-hot-toast';

function extractFormUrl(ex: any): string | null {
  const txt = `${ex?.formDescription || ''} ${ex?.syllabus || ''}`;
  const m = txt.match(/https?:\/\/[^\s]+/i);
  return m ? m[0] : null;
}

function isExamEnded(ex: any): boolean {
  if (ex?.questionPaperStatus === 'COMPLETED') return true;
  if (!ex?.examDate) return false;
  const datePart = new Date(ex.examDate).toISOString().slice(0, 10);
  const endPart = (ex.endTime || '23:59').slice(0, 5);
  const endDt = new Date(`${datePart}T${endPart}:00+06:00`);
  if (Number.isNaN(endDt.getTime())) return false;
  return Date.now() > endDt.getTime();
}

export default function StudentExaminationsPage() {
  const { isBangla, d } = useLanguage();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [activeExam, setActiveExam] = useState<any>(null);
  const [viewTab, setViewTab] = useState<'exams' | 'results' | 'all'>('exams');
  const [answers, setAnswers] = useState<Record<string, any>>({});
  const [submitting, setSubmitting] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/v1/examinations', { cache: 'no-store' });
      if (res.ok) {
        setData(await res.json());
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    if (typeof window !== 'undefined') {
      const qTab = new URLSearchParams(window.location.search).get('tab');
      if (qTab === 'results') setViewTab('results');
      else if (qTab === 'all') setViewTab('all');
      else if (qTab === 'exams') setViewTab('exams');
    }
  }, []);

  const allExams = useMemo(() => data?.onlineExams || [], [data]);
  const activeExams = useMemo(() => allExams.filter((ex: any) => !isExamEnded(ex)), [allExams]);
  const pastExams = useMemo(() => allExams.filter((ex: any) => isExamEnded(ex)), [allExams]);
  const publishedResults = useMemo(() => data?.results || [], [data]);
  const takenCount = useMemo(() => allExams.filter((ex: any) => Boolean(ex.myAttempt)).length, [allExams]);

  const handleSubmitExam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeExam) return;
    setSubmitting(true);
    try {
      const res = await fetch('/api/v1/examinations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'submit_exam_attempt',
          examinationId: activeExam.id,
          answers,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || 'Submission failed');
        return;
      }
      toast.success(json.message || (isBangla ? 'উত্তর সফলভাবে জমা হয়েছে!' : 'Exam submitted!'));
      setActiveExam(null);
      await loadData();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DashboardShell>
      <div className="space-y-4 max-w-4xl mx-auto">
        <div className="glass-3d-bento rounded-[26px] p-4 sm:p-5 flex items-center gap-3.5">
          <Iconly3DBadge name="document" tone="emerald" size="md" />
          <h1 className="text-base sm:text-xl font-extrabold text-[#0B4D2C]">
            {isBangla ? 'অনলাইন পরীক্ষা ও ফলাফল' : 'Online Exams & Results'}
          </h1>
        </div>

        {/* Three Compact Summary Boxes: Exams, Results, History */}
        <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={() => {
              setActiveExam(null);
              setViewTab('exams');
            }}
            className={`rounded-2xl p-3 sm:p-4 text-center transition cursor-pointer ${
              viewTab === 'exams'
                ? 'bg-[#0B4D2C] text-white shadow-md'
                : 'glass-3d-bento text-[#0B4D2C] hover:border-emerald-400'
            }`}
          >
            <span className={`block text-[11px] font-bold ${viewTab === 'exams' ? 'text-emerald-100' : 'text-slate-500'}`}>
              {isBangla ? 'পরীক্ষা' : 'Exams'}
            </span>
            <strong className="text-lg sm:text-xl font-black font-numeric">{d(activeExams.length)}</strong>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveExam(null);
              setViewTab('results');
            }}
            className={`rounded-2xl p-3 sm:p-4 text-center transition cursor-pointer ${
              viewTab === 'results'
                ? 'bg-[#0B4D2C] text-white shadow-md'
                : 'glass-3d-bento text-[#0B4D2C] hover:border-emerald-400'
            }`}
          >
            <span className={`block text-[11px] font-bold ${viewTab === 'results' ? 'text-emerald-100' : 'text-slate-500'}`}>
              {isBangla ? 'পরীক্ষার ফলাফল' : 'Results'}
            </span>
            <strong className="text-lg sm:text-xl font-black font-numeric">{d(publishedResults.length)}</strong>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveExam(null);
              setViewTab('all');
            }}
            className={`rounded-2xl p-3 sm:p-4 text-center transition cursor-pointer ${
              viewTab === 'all'
                ? 'bg-[#0B4D2C] text-white shadow-md'
                : 'glass-3d-bento text-[#0B4D2C] hover:border-emerald-400'
            }`}
          >
            <span className={`block text-[11px] font-bold ${viewTab === 'all' ? 'text-emerald-100' : 'text-slate-500'}`}>
              {isBangla ? 'হিস্ট্রি' : 'History'}
            </span>
            <strong className="text-lg sm:text-xl font-black font-numeric">{d(allExams.length)}</strong>
          </button>
        </div>

        {/* Active In-App Exam View (No Countdown Timer) */}
        {activeExam ? (
          <form onSubmit={handleSubmitExam} className="space-y-4">
            <div className="glass-3d-bento rounded-[24px] p-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base sm:text-lg font-extrabold text-slate-900">{activeExam.formTitle || activeExam.name}</h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  {isBangla ? activeExam.subject?.nameBn || activeExam.subject?.name : activeExam.subject?.name} •{' '}
                  {isBangla ? `জমা দেওয়ার সময়: ${activeExam.startTime} – ${activeExam.endTime}` : `${activeExam.startTime} – ${activeExam.endTime}`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveExam(null)}
                className="px-3.5 py-2 rounded-xl border border-emerald-200 text-xs font-bold text-[#0B4D2C] cursor-pointer"
              >
                {isBangla ? 'তালিকায় ফিরুন' : 'Back'}
              </button>
            </div>

            <div className="space-y-4">
              {normalizeLoadedQuestions(activeExam.questions || []).map((q, idx) => (
                <GoogleFormQuestionView
                  key={q.id}
                  question={q}
                  indexNumber={q.questionType === 'SECTION_HEADER' ? undefined : idx + 1}
                  value={answers[q.id]}
                  onChange={(val) => setAnswers((prev) => ({ ...prev, [q.id]: val }))}
                  isBangla={isBangla}
                />
              ))}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-2xl bg-gradient-to-r from-[#0B4D2C] to-[#13884D] text-white text-sm font-bold shadow-sm hover:opacity-95 cursor-pointer"
            >
              {submitting ? (isBangla ? 'জমা হচ্ছে...' : 'Submitting...') : isBangla ? 'পরীক্ষার উত্তর জমা দিন' : 'Submit Exam'}
            </button>
          </form>
        ) : viewTab === 'exams' ? (
          <div className="glass-3d-bento rounded-[26px] p-5 space-y-3">
            <h2 className="text-sm font-extrabold text-[#0B4D2C] flex items-center gap-2">
              <IconlyVector name="document" size={17} className="text-[#13884D]" />
              <span>{isBangla ? 'চলমান ও আসন্ন পরীক্ষাসমূহ' : 'Active & Upcoming Exams'}</span>
            </h2>
            {loading ? (
              <p className="text-xs text-slate-500 py-6 text-center">{isBangla ? 'লোড হচ্ছে...' : 'Loading...'}</p>
            ) : activeExams.length === 0 ? (
              <p className="text-xs text-slate-500 py-8 text-center bg-[#F3F7F5] rounded-xl font-semibold">
                {isBangla ? 'বর্তমানে কোনো পরীক্ষা নেই।' : 'No examinations right now.'}
              </p>
            ) : (
              activeExams.map((ex: any) => {
                const formUrl = extractFormUrl(ex);
                return (
                  <div key={ex.id} className="p-4 rounded-2xl border border-emerald-100 bg-[#F3F7F5] space-y-2 text-xs">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-1">
                        <p className="text-sm font-extrabold text-slate-900">{ex.formTitle || ex.name}</p>
                        <p className="text-slate-700 font-semibold">
                          {isBangla ? ex.subject?.nameBn || ex.subject?.name : ex.subject?.name}
                        </p>
                        {ex.syllabus && <p className="text-slate-600">{ex.syllabus}</p>}
                        <p className="text-[11px] text-[#0B4D2C] font-bold font-numeric">
                          {ex.examDate ? d(new Date(ex.examDate).toISOString().slice(0, 10)) : ''} •{' '}
                          {isBangla
                            ? `শুরু: ${ex.startTime} — শেষ সময়: ${ex.endTime}`
                            : `${ex.startTime} – ${ex.endTime}`}
                        </p>
                      </div>
                      {ex.myAttempt ? (
                        <span className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold">
                          {isBangla ? 'জমা সম্পন্ন' : 'Submitted'}
                        </span>
                      ) : formUrl ? (
                        <a
                          href={formUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="px-4 py-2 rounded-xl bg-[#0B4D2C] text-white text-xs font-bold hover:bg-[#13884D]"
                        >
                          {isBangla ? 'গুগল ফর্মে পরীক্ষা দিন' : 'Open Google Form'}
                        </a>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setAnswers({});
                            setActiveExam(ex);
                          }}
                          className="px-4 py-2 rounded-xl bg-[#0B4D2C] text-white text-xs font-bold hover:bg-[#13884D] cursor-pointer"
                        >
                          {isBangla ? 'পরীক্ষায় অংশ নিন' : 'Take Exam'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        ) : viewTab === 'results' ? (
          <div className="glass-3d-bento rounded-[26px] p-5 space-y-3">
            <h2 className="text-sm font-extrabold text-[#0B4D2C] flex items-center gap-2">
              <IconlyVector name="award" size={17} className="text-[#13884D]" />
              <span>{isBangla ? 'প্রকাশিত পরীক্ষার ফলাফল' : 'Published Results'}</span>
            </h2>
            {loading ? (
              <p className="text-xs text-slate-500 py-6 text-center">{isBangla ? 'লোড হচ্ছে...' : 'Loading...'}</p>
            ) : publishedResults.length === 0 ? (
              <p className="text-xs text-slate-500 py-8 text-center bg-[#F3F7F5] rounded-xl font-semibold">
                {isBangla ? 'এখনো কোনো পরীক্ষার ফলাফল প্রকাশিত হয়নি।' : 'No official exam results published yet.'}
              </p>
            ) : (
              publishedResults.map((r: any) => (
                <div key={r.id} className="p-4 rounded-2xl border border-emerald-100 bg-white space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-slate-900">{r.examination?.name}</p>
                      <p className="text-xs text-slate-500">
                        {isBangla ? r.examination?.subject?.nameBn || r.examination?.subject?.name : r.examination?.subject?.name}
                      </p>
                    </div>
                    <span
                      className={`px-3 py-1 rounded-full text-xs font-black font-numeric ${
                        r.isPassed ? 'bg-[#E8F8F0] text-[#047857]' : 'bg-rose-100 text-rose-700'
                      }`}
                    >
                      {r.grade || '-'} ({r.percentage !== null ? `${d(r.percentage)}%` : '-'})
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center pt-2 border-t border-slate-100 text-[11px]">
                    <div className="bg-slate-50 rounded-lg p-1.5">
                      <span className="text-slate-500 block">{isBangla ? 'অ্যাসাইনমেন্ট (৮০)' : 'Assignment (80)'}</span>
                      <strong className="font-numeric text-slate-800">{r.practicalMarks ?? '-'}</strong>
                    </div>
                    <div className="bg-slate-50 rounded-lg p-1.5">
                      <span className="text-slate-500 block">{isBangla ? 'পরীক্ষা (২০)' : 'Exam (20)'}</span>
                      <strong className="font-numeric text-slate-800">{r.writtenMarks ?? '-'}</strong>
                    </div>
                    <div className="bg-emerald-50 rounded-lg p-1.5">
                      <span className="text-emerald-700 block">{isBangla ? 'মোট (১০০)' : 'Total (100)'}</span>
                      <strong className="font-numeric text-[#0B4D2C]">
                        {d(r.marksObtained ?? 0)} / {d(r.examination?.totalMarks ?? 100)}
                      </strong>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {/* History Summary Bar */}
            <div className="grid grid-cols-3 gap-2.5 text-center text-xs">
              <div className="glass-3d-bento rounded-2xl p-3">
                <span className="text-slate-500 block">{isBangla ? 'মোট পরীক্ষা হয়েছে' : 'Total Held'}</span>
                <strong className="text-base font-black font-numeric text-[#0B4D2C]">{d(allExams.length)}</strong>
              </div>
              <div className="glass-3d-bento rounded-2xl p-3">
                <span className="text-slate-500 block">{isBangla ? 'পরীক্ষা দিয়েছে' : 'Taken'}</span>
                <strong className="text-base font-black font-numeric text-sky-700">{d(takenCount)}</strong>
              </div>
              <div className="glass-3d-bento rounded-2xl p-3">
                <span className="text-slate-500 block">{isBangla ? 'ফলাফল প্রকাশিত' : 'Results'}</span>
                <strong className="text-base font-black font-numeric text-emerald-700">{d(publishedResults.length)}</strong>
              </div>
            </div>

            <div className="glass-3d-bento rounded-[26px] p-5 space-y-3">
              <h2 className="text-sm font-extrabold text-[#0B4D2C]">
                {isBangla ? 'সকল পরীক্ষার বিস্তারিত হিস্ট্রি' : 'Full Examination History'}
              </h2>
              {loading ? (
                <p className="text-xs text-slate-500 py-6 text-center">{isBangla ? 'লোড হচ্ছে...' : 'Loading...'}</p>
              ) : (pastExams.length === 0 && allExams.length === 0) ? (
                <p className="text-xs text-slate-500 py-8 text-center bg-[#F3F7F5] rounded-xl font-semibold">
                  {isBangla ? 'এখনো কোনো পরীক্ষার হিস্ট্রি নেই।' : 'No examination history yet.'}
                </p>
              ) : (
                allExams.map((ex: any) => {
                  const resForExam = publishedResults.find((r: any) => r.examinationId === ex.id);
                  return (
                    <div key={ex.id} className="p-4 rounded-2xl bg-[#F3F7F5] border border-emerald-100 space-y-2 text-xs">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-extrabold text-slate-900">{ex.formTitle || ex.name}</p>
                          <p className="text-slate-600 font-semibold">
                            {isBangla ? ex.subject?.nameBn || ex.subject?.name : ex.subject?.name} •{' '}
                            {ex.examDate ? d(new Date(ex.examDate).toISOString().slice(0, 10)) : ''} ({ex.startTime}–{ex.endTime})
                          </p>
                        </div>
                        <span className="px-2.5 py-1 rounded-full bg-white border border-emerald-200 text-[#0B4D2C] text-[10.5px] font-bold shrink-0">
                          {ex.myAttempt
                            ? isBangla ? 'পরীক্ষা দিয়েছে' : 'Submitted'
                            : isExamEnded(ex)
                            ? isBangla ? 'সময় শেষ' : 'Ended'
                            : isBangla ? 'চলমান' : 'Active'}
                        </span>
                      </div>
                      {resForExam ? (
                        <div className="p-2.5 rounded-xl bg-white border border-emerald-200 flex items-center justify-between">
                          <span className="font-bold text-slate-700">{isBangla ? 'ফলাফল:' : 'Result:'}</span>
                          <span className="font-black font-numeric text-[#0B4D2C]">
                            {d(resForExam.marksObtained ?? 0)} / {d(ex.totalMarks ?? 100)} ({resForExam.grade || '-'})
                          </span>
                        </div>
                      ) : (
                        <p className="text-[11px] text-slate-500">
                          {isBangla ? 'ফলাফল এখনো প্রকাশিত হয়নি।' : 'Result not published yet.'}
                        </p>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>
    </DashboardShell>
  );
}
