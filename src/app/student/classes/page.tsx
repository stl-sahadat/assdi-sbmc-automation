'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { Iconly3DBadge } from '@/components/icons/IconlyPro';
import { AppModal } from '@/components/ui/AppModal';
import { formatSessionAudienceLabel } from '@/lib/group-labels';
import { useLanguage } from '@/contexts/LanguageContext';
import toast from 'react-hot-toast';

type ClassesTab = 'routine' | 'subjects' | 'history';

function formatClassStatusBn(status: string, isBangla: boolean): string {
  if (status === 'COMPLETED') return isBangla ? 'সম্পন্ন হয়েছে' : 'Completed';
  if (status === 'IN_PROGRESS' || status === 'ONGOING') return isBangla ? 'চলমান' : 'Ongoing';
  if (status === 'CANCELLED') return isBangla ? 'বাতিল' : 'Cancelled';
  return isBangla ? 'এখনো হয়নি' : 'Upcoming';
}

export default function StudentClassesPage() {
  const { isBangla, d } = useLanguage();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<ClassesTab>('routine');
  const [selectedSession, setSelectedSession] = useState<any>(null);

  // Unified post-class understanding + optional question inside Class History modal
  const [histPct, setHistPct] = useState(100);
  const [histNote, setHistNote] = useState('');
  const [histQuestion, setHistQuestion] = useState('');
  const [submittingHist, setSubmittingHist] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/v1/dashboard', { cache: 'no-store' });
      if (res.ok) setData(await res.json());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const allSessions = useMemo(() => data?.allPublishedSessions || [], [data]);
  const upcomingSessions = useMemo(
    () => allSessions.filter((s: any) => s.classStatus !== 'COMPLETED'),
    [allSessions]
  );
  const completedHistory = useMemo(() => data?.completedClassHistory || [], [data]);
  const subjects = useMemo(() => data?.subjects || [], [data]);

  const batchDefaultRoom =
    data?.student?.residentialAssigns?.[0]?.seat?.room?.roomNumber
      ? `${isBangla ? 'ব্যাচের নির্ধারিত কক্ষ' : 'Batch Room'}`
      : isBangla
      ? 'ব্যাচের নির্ধারিত কক্ষ'
      : 'Assigned Batch Room';

  const handleSubmitHistoryFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSession) return;
    const effectiveNote = histNote.trim() || histQuestion.trim();
    if (histPct < 100 && effectiveNote.length < 2) {
      toast.error(isBangla ? '১০০%-এর কম দিলে কোন অংশটি বোঝেননি তা লিখুন।' : 'Please note what was unclear.');
      return;
    }
    setSubmittingHist(true);
    try {
      const res = await fetch('/api/v1/understanding', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subjectId: selectedSession.subjectId,
          classSessionId: selectedSession.id,
          understandingPercentage: histPct,
          notes: effectiveNote,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed');
      if (histPct < 100 && histQuestion.trim()) {
        await fetch('/api/v1/questions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'create',
            subjectId: selectedSession.subjectId,
            classSessionId: selectedSession.id,
            unclearPart: isBangla ? 'ক্লাস পরবর্তী প্রশ্ন' : 'Post-class question',
            questionText: histQuestion.trim(),
            reportedUnderstanding: histPct,
          }),
        });
      }
      toast.success(isBangla ? 'আপনার ফিডব্যাক সংরক্ষিত হয়েছে!' : 'Feedback submitted!');
      setHistNote('');
      setHistQuestion('');
      setHistPct(100);
      await loadData();
    } catch (err: any) {
      toast.error(err?.message || (isBangla ? 'জমা দেওয়া যায়নি।' : 'Failed to submit.'));
    } finally {
      setSubmittingHist(false);
    }
  };

  const tabs: Array<{ key: ClassesTab; labelBn: string; labelEn: string }> = [
    { key: 'routine', labelBn: 'ক্লাস রুটিন', labelEn: 'Class Routine' },
    { key: 'subjects', labelBn: 'বিষয়সূচি', labelEn: 'Subjects' },
    { key: 'history', labelBn: 'ক্লাস হিস্ট্রি', labelEn: 'Class History' },
  ];

  return (
    <DashboardShell>
      <div className="space-y-4 max-w-5xl mx-auto">
        <div className="glass-3d-bento rounded-[26px] p-4 sm:p-5 flex items-center gap-3.5">
          <Iconly3DBadge name="calendar" tone="emerald" size="md" />
          <h1 className="text-base sm:text-xl font-extrabold text-[#0B4D2C]">
            {isBangla ? 'ক্লাস রুটিন ও বিষয়ভিত্তিক ক্লাস' : 'Class Routine & Subject Classes'}
          </h1>
        </div>

        {/* Clean Box Tabs */}
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          {tabs.map((t) => {
            const active = activeTab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setActiveTab(t.key)}
                className={`rounded-2xl px-3 py-3 text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  active
                    ? 'bg-[#0B4D2C] text-white shadow-md'
                    : 'glass-3d-bento text-[#0B4D2C] hover:border-emerald-400'
                }`}
              >
                <span className="truncate">{isBangla ? t.labelBn : t.labelEn}</span>
                {active && (
                  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5 shrink-0" aria-hidden="true">
                    <path d="M5 7.5L10 12.5L15 7.5" />
                  </svg>
                )}
              </button>
            );
          })}
        </div>

        {/* Active Tab Content */}
        {activeTab === 'routine' && (
          <div className="glass-3d-bento rounded-[26px] p-4 sm:p-5 space-y-3">
            <h2 className="text-sm font-extrabold text-[#0B4D2C]">
              {isBangla ? `ক্লাস রুটিন (${d(upcomingSessions.length)}টি)` : `Class Routine (${upcomingSessions.length})`}
            </h2>
            {loading ? (
              <p className="text-xs text-slate-500 py-6 text-center">{isBangla ? 'লোড হচ্ছে...' : 'Loading...'}</p>
            ) : upcomingSessions.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center bg-[#F3F7F5] rounded-xl">
                {isBangla ? 'এই মুহূর্তে কোনো নির্ধারিত আসন্ন ক্লাস নেই।' : 'No upcoming scheduled classes.'}
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                {upcomingSessions.map((s: any) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setSelectedSession(s)}
                    className="text-left p-4 rounded-2xl bg-[#F3F7F5] border border-emerald-100 hover:border-[#0B4D2C] transition cursor-pointer space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2 py-0.5 rounded bg-[#0B4D2C] text-white text-[10px] font-bold">
                        {formatSessionAudienceLabel(s.audience, s.batch, isBangla)}
                      </span>
                      <span className="font-numeric font-bold text-[#13884D]">
                        {d(new Date(s.sessionDate).toISOString().slice(0, 10))}
                      </span>
                    </div>
                    <p className="text-sm font-extrabold text-slate-900">
                      {isBangla ? s.subject?.nameBn || s.subject?.name : s.subject?.name}
                    </p>
                    <p className="text-[11px] text-slate-600 font-semibold">
                      {isBangla ? 'শিক্ষক:' : 'Teacher:'} {s.teacherUser?.fullName || '—'}
                    </p>
                    <div className="flex items-center justify-between text-[11px] text-slate-500 font-numeric pt-1">
                      <span>{s.startTime} – {s.endTime}</span>
                      <span>{s.room || batchDefaultRoom}</span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'subjects' && (
          <div className="glass-3d-bento rounded-[26px] p-4 sm:p-5 space-y-3">
            <h2 className="text-sm font-extrabold text-[#0B4D2C]">
              {isBangla ? `কোর্সের বিষয়সূচি (${d(subjects.length)}টি)` : `Course Subjects (${subjects.length})`}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
              {subjects.map((sub: any, idx: number) => (
                <div key={sub.id} className="p-3.5 rounded-2xl bg-[#F3F7F5] border border-emerald-100 flex items-center gap-3">
                  <span className="w-7 h-7 rounded-full bg-[#0B4D2C] text-white text-[11px] font-bold font-numeric flex items-center justify-center shrink-0">
                    {d(idx + 1)}
                  </span>
                  <p className="font-extrabold text-slate-900">{isBangla ? sub.nameBn || sub.name : sub.name}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'history' && (
          <div className="glass-3d-bento rounded-[26px] p-4 sm:p-5 space-y-3">
            <h2 className="text-sm font-extrabold text-[#0B4D2C]">
              {isBangla ? `সম্পন্ন ক্লাসের হিস্ট্রি (${d(completedHistory.length)}টি)` : `Completed Class History (${completedHistory.length})`}
            </h2>
            {completedHistory.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center bg-[#F3F7F5] rounded-xl">
                {isBangla ? 'এখনো কোনো সম্পন্ন ক্লাস নেই।' : 'No completed classes yet.'}
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                {completedHistory.map((cs: any) => (
                  <button
                    key={cs.id}
                    type="button"
                    onClick={() => setSelectedSession({ ...cs, classStatus: 'COMPLETED' })}
                    className="text-left p-3.5 rounded-2xl bg-[#F3F7F5] border border-emerald-100 hover:border-[#0B4D2C] flex items-center justify-between gap-2 cursor-pointer transition"
                  >
                    <div>
                      <p className="font-extrabold text-slate-900">{isBangla ? cs.subject?.nameBn || cs.subject?.name : cs.subject?.name}</p>
                      <p className="text-[11px] text-slate-500">{cs.teacherUser?.fullName || '—'}</p>
                    </div>
                    <span className="font-numeric font-bold text-[#0B4D2C] shrink-0">
                      {d(new Date(cs.sessionDate).toISOString().slice(0, 10))} • {d(cs.actualDurationMinutes ?? 0)} {isBangla ? 'মি.' : 'm'}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Class Details Modal (Question allowed ONLY after class is COMPLETED) */}
        <AppModal
          open={Boolean(selectedSession)}
          onClose={() => setSelectedSession(null)}
          title={selectedSession ? (isBangla ? selectedSession.subject?.nameBn || selectedSession.subject?.name : selectedSession.subject?.name) : ''}
          subtitle={selectedSession ? `${isBangla ? 'শিক্ষক:' : 'Instructor:'} ${selectedSession.teacherUser?.fullName || '—'}` : ''}
          maxWidthClass="max-w-lg"
        >
          {selectedSession && (
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3 p-3.5 rounded-2xl bg-[#F3F7F5] border border-emerald-100">
                <div>
                  <span className="text-slate-500 block">{isBangla ? 'কে পড়াবেন' : 'Teacher'}</span>
                  <strong className="text-slate-900">{selectedSession.teacherUser?.fullName || '—'}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block">{isBangla ? 'তারিখ ও সময়' : 'Date & Time'}</span>
                  <strong className="font-numeric text-slate-900">
                    {d(new Date(selectedSession.sessionDate).toISOString().slice(0, 10))} ({selectedSession.startTime}–{selectedSession.endTime})
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block">{isBangla ? 'কক্ষ / রুম' : 'Room'}</span>
                  <strong className="text-slate-900">{selectedSession.room || batchDefaultRoom}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block">{isBangla ? 'অবস্থা' : 'Status'}</span>
                  <strong className="text-[#0B4D2C]">{formatClassStatusBn(selectedSession.classStatus, isBangla)}</strong>
                </div>
              </div>

              {selectedSession.instructions && (
                <p className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 text-slate-700">
                  <strong>{isBangla ? 'নির্দেশনা:' : 'Note:'}</strong> {selectedSession.instructions}
                </p>
              )}

              {selectedSession.classStatus === 'COMPLETED' ? (
                <div className="space-y-3 pt-2 border-t border-emerald-100">
                  {(() => {
                    const myFb = (data?.learningFeedbacks || []).find(
                      (lf: any) => lf.classSessionId === selectedSession.id
                    );
                    const myQuestions = (data?.questions || []).filter(
                      (q: any) => q.classSessionId === selectedSession.id
                    );
                    if (!myFb) {
                      return (
                        <form onSubmit={handleSubmitHistoryFeedback} className="space-y-3 p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200">
                          <div className="flex items-center justify-between">
                            <span className="font-extrabold text-[#0B4D2C]">
                              {isBangla ? 'এই ক্লাসটি কতটুকু বুঝেছেন?' : 'How well did you understand?'}
                            </span>
                            <span className="text-base font-black font-numeric text-[#0B4D2C]">{d(histPct)}%</span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={100}
                            step={5}
                            value={histPct}
                            onChange={(e) => setHistPct(Number(e.target.value))}
                            className="w-full accent-[#0B4D2C] cursor-pointer"
                          />
                          <input
                            type="text"
                            value={histNote}
                            onChange={(e) => setHistNote(e.target.value)}
                            placeholder={isBangla ? 'মন্তব্য (ঐচ্ছিক)' : 'Optional note...'}
                            className="w-full px-3 py-2 rounded-xl border border-emerald-200 bg-white"
                          />
                          {histPct < 100 && (
                            <textarea
                              rows={2}
                              value={histQuestion}
                              onChange={(e) => setHistQuestion(e.target.value)}
                              placeholder={isBangla ? 'কোন অংশটি বুঝতে পারেননি বা প্রশ্ন থাকলে লিখুন...' : 'Write what was unclear or ask a question...'}
                              className="w-full px-3 py-2 rounded-xl border border-amber-200 bg-white"
                            />
                          )}
                          <button
                            type="submit"
                            disabled={submittingHist}
                            className="w-full py-2.5 rounded-xl bg-[#0B4D2C] text-white font-bold hover:bg-[#13884D] disabled:opacity-50 cursor-pointer"
                          >
                            {submittingHist ? (isBangla ? 'জমা হচ্ছে...' : 'Saving...') : isBangla ? 'জমা দিন' : 'Submit'}
                          </button>
                        </form>
                      );
                    }
                    return (
                      <div className="space-y-2.5">
                        <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-1">
                          <p className="font-extrabold text-[#0B4D2C]">
                            {isBangla ? 'আপনার জমা দেওয়া ফিডব্যাক' : 'Your Submitted Feedback'}
                          </p>
                          <p className="text-slate-800 font-bold font-numeric">
                            {isBangla ? 'বোঝার হার:' : 'Understanding:'} {d(myFb.understandingPercent)}%
                          </p>
                          {myFb.comment && (
                            <p className="text-slate-600">{isBangla ? 'মন্তব্য:' : 'Note:'} {myFb.comment}</p>
                          )}
                        </div>

                        {myQuestions.length > 0 && (
                          <div className="space-y-2">
                            <p className="font-extrabold text-slate-900">
                              {isBangla ? 'আপনার প্রশ্ন ও শিক্ষকের উত্তর' : 'Your Questions & Teacher Reply'}
                            </p>
                            {myQuestions.map((q: any) => (
                              <div key={q.id} className="p-3 rounded-xl bg-[#F3F7F5] border border-emerald-100 space-y-1.5">
                                <p className="font-bold text-slate-900">{q.questionText}</p>
                                {(q.responses || []).length > 0 ? (
                                  q.responses.map((resp: any) => (
                                    <div key={resp.id} className="p-2.5 rounded-lg bg-white border border-emerald-200 text-slate-800">
                                      <span className="font-bold text-[#0B4D2C] block">
                                        {resp.teacherUser?.fullName || (isBangla ? 'শিক্ষকের উত্তর:' : 'Teacher Reply:')}
                                      </span>
                                      <p>{resp.responseText}</p>
                                    </div>
                                  ))
                                ) : (
                                  <p className="text-amber-700 font-semibold">
                                    {isBangla ? 'শিক্ষক এখনো কোনো উত্তর দেননি।' : 'Teacher has not replied yet.'}
                                  </p>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 text-amber-900 font-semibold text-center">
                  {isBangla
                    ? 'ক্লাস সম্পন্ন হওয়ার পর এই ক্লাস সম্পর্কে শিক্ষককে প্রশ্ন করতে পারবেন।'
                    : 'You can ask questions to the teacher after the class is completed.'}
                </div>
              )}
            </div>
          )}
        </AppModal>
      </div>
    </DashboardShell>
  );
}
