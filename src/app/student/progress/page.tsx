'use client';

import React, { useEffect, useState } from 'react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { Iconly3DBadge } from '@/components/icons/IconlyPro';
import { useLanguage } from '@/contexts/LanguageContext';

export default function StudentLearningProgressPage() {
  const { isBangla, d } = useLanguage();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/v1/dashboard', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => setData(j))
      .finally(() => setLoading(false));
  }, []);

  const progressList = data?.subjectLearningProgress || [];
  const overallPct = data?.overallLearningPct;

  return (
    <DashboardShell>
      <div className="space-y-6 max-w-5xl mx-auto">
        <div className="glass-3d-bento rounded-[26px] p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <Iconly3DBadge name="chart" tone="emerald" size="lg" />
            <div>
              <h1 className="text-xl font-bold text-slate-900">
                {isBangla ? 'আমার শিখন প্রগতি' : 'My Learning Progress'}
              </h1>
              <p className="text-xs text-slate-500 mt-1">
                {isBangla
                  ? 'ক্লাস শেষের ফিডব্যাক, অ্যাসাইনমেন্ট জমা ও প্রকাশিত পরীক্ষার ফলাফলের ওপর ভিত্তি করে স্বয়ংক্রিয়ভাবে হিসাবকৃত।'
                  : 'Automatically calculated from post-class feedback, assignments, and published exam results (read-only).'}
              </p>
            </div>
          </div>

          <div className="px-4 py-2.5 rounded-2xl bg-[#EDF7F2] border border-emerald-200 text-center shrink-0">
            <span className="block text-[10.5px] font-bold text-slate-500">
              {isBangla ? 'সামগ্রিক অর্জন' : 'Overall Progress'}
            </span>
            <strong className="text-xl font-black font-numeric text-[#0B4D2C]">
              {overallPct !== null && overallPct !== undefined ? `${d(overallPct)}%` : '—'}
            </strong>
          </div>
        </div>

        {loading ? (
          <div className="glass-3d-bento rounded-[26px] p-10 text-center text-xs text-slate-500">
            {isBangla ? 'শিখন প্রগতি হিসাব করা হচ্ছে...' : 'Calculating learning progress...'}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {progressList.map((item: any) => {
              const pct = item.overallPct;
              const barColor =
                pct === null ? 'bg-slate-300' : pct < 50 ? 'bg-rose-500' : pct < 75 ? 'bg-amber-500' : 'bg-[#13884D]';
              const textColor =
                pct === null ? 'text-slate-400' : pct < 50 ? 'text-rose-600' : pct < 75 ? 'text-amber-600' : 'text-[#0B4D2C]';

              return (
                <div key={item.subjectId} className="glass-3d-bento rounded-[24px] p-5 space-y-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className="text-[10.5px] font-bold uppercase px-2 py-0.5 rounded-md bg-emerald-50 text-[#0B4D2C] border border-emerald-200">
                        {item.department}
                      </span>
                      <h2 className="text-base font-extrabold text-slate-900 mt-1.5">
                        {isBangla ? item.subjectNameBn || item.subjectName : item.subjectName}
                      </h2>
                    </div>
                    <div className={`text-2xl font-black font-numeric ${textColor}`}>
                      {pct !== null ? `${d(pct)}%` : '—'}
                    </div>
                  </div>

                  <div className="w-full h-2.5 rounded-full bg-slate-100 overflow-hidden">
                    <div className={`h-full rounded-full transition-all ${barColor}`} style={{ width: `${pct ?? 0}%` }} />
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-1 text-[11px] text-center">
                    <div className="p-2 rounded-xl bg-[#F3F7F5] border border-emerald-100">
                      <span className="block text-slate-500">{isBangla ? 'ক্লাস ফিডব্যাক' : 'Class Feedback'}</span>
                      <strong className="font-numeric text-slate-900">
                        {item.feedbackPct !== null ? `${d(item.feedbackPct)}%` : '—'}
                      </strong>
                    </div>
                    <div className="p-2 rounded-xl bg-[#F3F7F5] border border-emerald-100">
                      <span className="block text-slate-500">
                        {isBangla
                          ? `অ্যাসাইনমেন্ট (${d(item.assignmentsSubmitted)}/${d(item.assignmentsTotal)})`
                          : `Assign (${item.assignmentsSubmitted}/${item.assignmentsTotal})`}
                      </span>
                      <strong className="font-numeric text-slate-900">
                        {item.assignmentPct !== null ? `${d(item.assignmentPct)}%` : '—'}
                      </strong>
                    </div>
                    <div className="p-2 rounded-xl bg-[#F3F7F5] border border-emerald-100">
                      <span className="block text-slate-500">{isBangla ? 'পরীক্ষার ফলাফল' : 'Exam Result'}</span>
                      <strong className="font-numeric text-[#0B4D2C]">
                        {item.examPct !== null ? `${d(item.examPct)}%` : '—'}
                      </strong>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Feedback History Section */}
        {!loading && (
          <div className="glass-3d-bento rounded-[26px] p-5 space-y-3">
            <h2 className="text-sm sm:text-base font-extrabold text-[#0B4D2C]">
              {isBangla ? 'ফিডব্যাক হিস্ট্রি' : 'Feedback History'}
            </h2>
            {(data?.learningFeedbacks || []).length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center bg-[#F3F7F5] rounded-xl">
                {isBangla ? 'এখনো কোনো ক্লাস ফিডব্যাক জমা দেওয়া হয়নি।' : 'No class feedback submitted yet.'}
              </p>
            ) : (
              <div className="space-y-2 text-xs">
                {(data?.learningFeedbacks || []).map((fb: any) => {
                  const sub = progressList.find((p: any) => p.subjectId === fb.subjectId);
                  return (
                    <div key={fb.id} className="p-3 rounded-xl bg-[#F3F7F5] border border-emerald-100 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900 truncate">
                          {isBangla ? sub?.subjectNameBn || sub?.subjectName || 'ক্লাস' : sub?.subjectName || 'Class'}
                        </p>
                        {fb.comment && <p className="text-[11px] text-slate-600 truncate">{fb.comment}</p>}
                        <p className="text-[10.5px] text-slate-400 font-numeric">
                          {fb.submittedAt ? d(new Date(fb.submittedAt).toISOString().slice(0, 10)) : ''}
                        </p>
                      </div>
                      <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-[#0B4D2C] font-black font-numeric shrink-0">
                        {d(fb.understandingPercent)}%
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </DashboardShell>
  );
}
