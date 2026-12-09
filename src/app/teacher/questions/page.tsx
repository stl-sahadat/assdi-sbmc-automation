'use client';

import React, { useEffect, useState } from 'react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { IconlyVector } from '@/components/icons/IconlyPro';
import { BrandedSelect } from '@/components/ui/BrandedSelect';
import { BrandedDatePicker } from '@/components/ui/BrandedCalendar';
import { getDawahGroupKey, inferRollBatchNumber } from '@/lib/group-labels';
import { useLanguage } from '@/contexts/LanguageContext';
import toast from 'react-hot-toast';

export default function TeacherQuestionsPage() {
  const { isBangla, d } = useLanguage();
  const [questions, setQuestions] = useState<any[]>([]);
  const [subjects, setSubjects] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [subjectFilter, setSubjectFilter] = useState('ALL');
  const [subOptionFilter, setSubOptionFilter] = useState<'ALL' | 'LEVEL_1' | 'LEVEL_2' | 'ALEM' | 'GENERAL'>('ALL');
  const [batchFilter, setBatchFilter] = useState('ALL');
  const [dateFilter, setDateFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [replyAttachmentUrls, setReplyAttachmentUrls] = useState<Record<string, string>>({});
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [expandedQuestionId, setExpandedQuestionId] = useState<string | null>(null);

  const loadQuestions = async () => {
    const res = await fetch('/api/v1/questions', { cache: 'no-store' });
    if (res.ok) {
      const json = await res.json();
      setQuestions(json.questions || []);
      setSubjects(json.subjects || []);
    }
  };

  useEffect(() => {
    loadQuestions();
  }, []);

  const handleReply = async (questionId: string, requestClarification = false) => {
    const text = replyDrafts[questionId]?.trim();
    if (!text) {
      toast.error(isBangla ? 'উত্তর বা ব্যাখ্যা লিখুন।' : 'Please write a response.');
      return;
    }
    setSendingId(questionId);
    try {
      const res = await fetch('/api/v1/questions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'teacher_reply',
          questionId,
          responseText: text,
          attachedFileUrl: replyAttachmentUrls[questionId]?.trim() || null,
          attachedFileName: replyAttachmentUrls[questionId]?.trim() ? 'Supporting Resource' : null,
          requestClarification,
        }),
      });
      if (!res.ok) throw new Error('Reply failed');
      toast.success(isBangla ? 'উত্তর সফলভাবে পাঠানো হয়েছে।' : 'Response recorded and sent.');
      setReplyDrafts({ ...replyDrafts, [questionId]: '' });
      setReplyAttachmentUrls({ ...replyAttachmentUrls, [questionId]: '' });
      await loadQuestions();
    } catch {
      toast.error('Failed to send reply.');
    } finally {
      setSendingId(null);
    }
  };

  const selectedSubjectObj = subjects.find((sub) => sub.id === subjectFilter) || null;
  const subOptionMode = (() => {
    if (!selectedSubjectObj) return null;
    const hay = `${selectedSubjectObj.code || ''} ${selectedSubjectObj.department || ''} ${selectedSubjectObj.name || ''}`.toLowerCase();
    if (hay.includes('eng') || hay.includes('spoken')) return 'ENGLISH';
    if (hay.includes('dawah') || hay.includes('দাওয়াহ')) return 'DAWAH';
    return null;
  })();

  const batchGroupOptions = [
    { value: 'ALL', label: isBangla ? 'সকল ব্যাচ ও বিভাগ' : 'All Batches & Groups' },
    { value: 'ROLL:39', label: 'SBMC 39' },
    { value: 'ROLL:40', label: 'SBMC 40' },
    { value: 'ROLL:41', label: 'SBMC 41' },
    { value: 'TRACK:CREATIVE_A', label: 'Creative A (39-41)' },
    { value: 'TRACK:CREATIVE_B', label: 'Creative B (39-41)' },
    { value: 'TRACK:BUSINESS', label: 'Business (39-41)' },
  ];

  const visible = questions.filter((q) => {
    if (statusFilter === 'OVERDUE' && !q.isOverdue) return false;
    else if (statusFilter === 'AWAITING_TEACHER' && !['SUBMITTED', 'AWAITING_TEACHER', 'REOPENED'].includes(q.status)) return false;
    else if (statusFilter === 'HISTORY' && !['ANSWERED', 'RESOLVED'].includes(q.status)) return false;
    else if (!['ALL', 'OVERDUE', 'AWAITING_TEACHER', 'HISTORY'].includes(statusFilter) && q.status !== statusFilter) return false;
    if (subjectFilter !== 'ALL' && q.subjectId !== subjectFilter) return false;
    if (batchFilter.startsWith('ROLL:')) {
      if (inferRollBatchNumber(q.student?.studentIdNumber) !== batchFilter.slice(5)) return false;
    } else if (batchFilter.startsWith('TRACK:')) {
      if (q.student?.trackGroup !== batchFilter.slice(6)) return false;
    }
    if (subOptionFilter === 'LEVEL_1' || subOptionFilter === 'LEVEL_2') {
      if (q.student?.level !== subOptionFilter) return false;
    } else if (subOptionFilter === 'ALEM' || subOptionFilter === 'GENERAL') {
      if (getDawahGroupKey(q.student?.educationBackground) !== subOptionFilter) return false;
    }
    if (dateFilter && new Date(q.createdAt).toISOString().slice(0, 10) !== dateFilter) return false;
    if (searchQuery.trim()) {
      const sq = searchQuery.trim().toLowerCase();
      const hay = `${q.student?.user?.fullName || ''} ${q.student?.studentIdNumber || ''} ${q.unclearPart || ''} ${q.questionText || ''}`.toLowerCase();
      if (!hay.includes(sq)) return false;
    }
    return true;
  });

  const stats = {
    total: questions.length,
    awaiting: questions.filter((q) => ['SUBMITTED', 'AWAITING_TEACHER', 'REOPENED'].includes(q.status)).length,
    answered: questions.filter((q) => q.status === 'ANSWERED').length,
    followup: questions.filter((q) => q.status === 'FOLLOW_UP_REQUIRED').length,
    resolved: questions.filter((q) => q.status === 'RESOLVED').length,
    overdue: questions.filter((q) => q.isOverdue).length,
  };

  return (
    <DashboardShell>
      <div className="space-y-6">
        <div className="glass-3d-bento rounded-[26px] p-5 shadow-xs space-y-4">
          <div className="flex flex-col gap-3">

            <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 text-center text-[10.5px] shrink-0">
              <button
                type="button"
                onClick={() => setStatusFilter('ALL')}
                className={`px-2.5 py-1.5 rounded-xl border transition cursor-pointer ${statusFilter === 'ALL' ? 'bg-slate-800 text-white border-slate-800' : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'}`}
              >
                <span className="block truncate">{isBangla ? 'মোট' : 'Total'}</span>
                <strong className="font-numeric">{d(stats.total)}</strong>
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('AWAITING_TEACHER')}
                className={`px-2.5 py-1.5 rounded-xl border transition cursor-pointer ${statusFilter === 'AWAITING_TEACHER' ? 'bg-amber-600 text-white border-amber-600' : 'bg-amber-50 border-amber-200 text-amber-900 hover:bg-amber-100'}`}
              >
                <span className="block truncate">{isBangla ? 'অপেক্ষমাণ' : 'Awaiting'}</span>
                <strong className="font-numeric">{d(stats.awaiting)}</strong>
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('ANSWERED')}
                className={`px-2.5 py-1.5 rounded-xl border transition cursor-pointer ${statusFilter === 'ANSWERED' ? 'bg-sky-600 text-white border-sky-600' : 'bg-sky-50 border-sky-200 text-sky-900 hover:bg-sky-100'}`}
              >
                <span className="block truncate">{isBangla ? 'উত্তরিত' : 'Answered'}</span>
                <strong className="font-numeric">{d(stats.answered)}</strong>
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('FOLLOW_UP_REQUIRED')}
                className={`px-2.5 py-1.5 rounded-xl border transition cursor-pointer ${statusFilter === 'FOLLOW_UP_REQUIRED' ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-indigo-50 border-indigo-200 text-indigo-900 hover:bg-indigo-100'}`}
              >
                <span className="block truncate">{isBangla ? 'ফলো-আপ' : 'Follow-up'}</span>
                <strong className="font-numeric">{d(stats.followup)}</strong>
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('RESOLVED')}
                className={`px-2.5 py-1.5 rounded-xl border transition cursor-pointer ${statusFilter === 'RESOLVED' ? 'bg-[#0B4D2C] text-white border-[#0B4D2C]' : 'bg-emerald-50 border-emerald-200 text-[#0B4D2C] hover:bg-emerald-100'}`}
              >
                <span className="block truncate">{isBangla ? 'সমাধান' : 'Resolved'}</span>
                <strong className="font-numeric">{d(stats.resolved)}</strong>
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('OVERDUE')}
                className={`px-2.5 py-1.5 rounded-xl border transition cursor-pointer ${statusFilter === 'OVERDUE' ? 'bg-rose-600 text-white border-rose-600' : 'bg-rose-50 border-rose-200 text-rose-800 hover:bg-rose-100'}`}
              >
                <span className="block truncate">{isBangla ? 'মেয়াদোত্তীর্ণ' : 'Overdue'}</span>
                <strong className="font-numeric">{d(stats.overdue)}</strong>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={isBangla ? 'রোল, নাম বা টপিক খুঁজুন...' : 'Search student, roll, topic...'}
              className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white outline-none focus:border-[#13884D]"
            />
            <BrandedSelect
              value={batchFilter}
              onChange={setBatchFilter}
              ariaLabel={isBangla ? 'সকল ব্যাচ ও বিভাগ' : 'All Batches & Groups'}
              options={batchGroupOptions}
            />
            <BrandedSelect
              value={subjectFilter}
              onChange={(val) => {
                setSubjectFilter(val);
                setSubOptionFilter('ALL');
              }}
              ariaLabel={isBangla ? 'সকল বিষয়' : 'All Subjects'}
              options={[
                { value: 'ALL', label: isBangla ? 'আমার সকল বিষয়' : 'All My Subjects' },
                ...subjects.map((sub: any) => {
                  const hay = `${sub.code || ''} ${sub.department || ''}`.toLowerCase();
                  const hasSub = hay.includes('eng') || hay.includes('dawah');
                  const lbl = isBangla ? sub.nameBn || sub.name : sub.name;
                  return { value: sub.id, label: hasSub ? `${lbl} ▸` : lbl };
                }),
              ]}
            />
            <BrandedDatePicker value={dateFilter} onChange={setDateFilter} />

          </div>

          {subOptionMode === 'ENGLISH' && (
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-emerald-100 text-xs">
              <span className="font-bold text-[#0B4D2C]">
                {isBangla ? 'ইংলিশ লেভেল:' : 'English Level:'}
              </span>
              {(['ALL', 'LEVEL_1', 'LEVEL_2'] as const).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setSubOptionFilter(opt)}
                  className={`px-3 py-1 rounded-full font-bold border cursor-pointer ${
                    subOptionFilter === opt
                      ? 'bg-[#0B4D2C] text-white border-[#0B4D2C]'
                      : 'bg-white text-[#0B4D2C] border-emerald-200 hover:bg-emerald-50'
                  }`}
                >
                  {opt === 'ALL' ? (isBangla ? 'সকল লেভেল' : 'All') : opt === 'LEVEL_1' ? (isBangla ? 'লেভেল ১' : 'Level 1') : (isBangla ? 'লেভেল ২' : 'Level 2')}
                </button>
              ))}
            </div>
          )}

          {subOptionMode === 'DAWAH' && (
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-emerald-100 text-xs">
              <span className="font-bold text-[#0B4D2C]">
                {isBangla ? 'দাওয়াহ গ্রুপ:' : 'Dawah Group:'}
              </span>
              {(['ALL', 'ALEM', 'GENERAL'] as const).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setSubOptionFilter(opt)}
                  className={`px-3 py-1 rounded-full font-bold border cursor-pointer ${
                    subOptionFilter === opt
                      ? 'bg-[#0B4D2C] text-white border-[#0B4D2C]'
                      : 'bg-white text-[#0B4D2C] border-emerald-200 hover:bg-emerald-50'
                  }`}
                >
                  {opt === 'ALL' ? (isBangla ? 'সব' : 'All') : opt === 'ALEM' ? (isBangla ? 'আলেম' : 'Alem') : (isBangla ? 'জেনারেল' : 'General')}
                </button>
              ))}
            </div>
          )}

          {(searchQuery || batchFilter !== 'ALL' || subjectFilter !== 'ALL' || dateFilter || statusFilter !== 'ALL') && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setBatchFilter('ALL');
                  setSubjectFilter('ALL');
                  setSubOptionFilter('ALL');
                  setDateFilter('');
                  setStatusFilter('ALL');
                }}
                className="px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-[#0B4D2C] text-xs font-bold hover:bg-emerald-100 cursor-pointer"
              >
                {isBangla ? 'সব ফিল্টার রিসেট করুন' : 'Reset All Filters'}
              </button>
            </div>
          )}
        </div>

        <div className="space-y-4">
          {visible.length === 0 ? (
            <div className="glass-3d-bento rounded-[26px] p-8 text-center text-sm text-slate-500">
              {isBangla ? 'এই ফিল্টারে কোনো প্রশ্ন পাওয়া যায়নি।' : 'No student questions match this filter.'}
            </div>
          ) : (
            visible.map((q) => {
              const isOpen = expandedQuestionId === q.id;
              return (
                <div key={q.id} className="glass-3d-bento rounded-2xl overflow-hidden shadow-xs transition">
                  <button
                    type="button"
                    onClick={() => setExpandedQuestionId((prev) => (prev === q.id ? null : q.id))}
                    className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-emerald-50/40 transition cursor-pointer"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs sm:text-sm font-extrabold text-[#0B4D2C]">
                          {q.student?.user?.fullName}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-emerald-100/80 text-[#0B4D2C] text-[11px] font-bold font-numeric">
                          {q.student?.studentIdNumber}
                        </span>
                        <span className="text-[11px] px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-semibold">
                          {isBangla ? q.subject?.nameBn || q.subject?.name : q.subject?.name}
                        </span>
                        {q.isOverdue && (
                          <span className="text-[10px] px-2 py-0.5 rounded-md bg-rose-100 text-rose-700 font-bold">OVERDUE</span>
                        )}
                      </div>
                      <p className="text-xs font-semibold text-slate-600 truncate">{q.unclearPart}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="px-2.5 py-1 rounded-lg text-[10.5px] font-bold bg-[#EDF7F2] text-[#13884D]">
                        {q.status === 'AWAITING_TEACHER' ? (isBangla ? 'অপেক্ষমাণ' : 'Awaiting') : q.status}
                      </span>
                      <svg
                        viewBox="0 0 20 20"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className={`w-4 h-4 text-[#0B4D2C] transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
                        aria-hidden="true"
                      >
                        <path d="M5 7.5L10 12.5L15 7.5" />
                      </svg>
                    </div>
                  </button>

                  {isOpen && (
                    <div className="px-4 pb-4 pt-3 border-t border-emerald-100 space-y-3">
                      <p className="text-sm text-slate-800 bg-slate-50 p-3.5 rounded-xl border border-slate-100">{q.questionText}</p>

                      {(q.responses || []).map((r: any) => (
                        <div key={r.id} className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs space-y-1">
                          <div className="flex items-center justify-between">
                            <strong className="text-[#0F7642]">{r.teacherUser?.fullName}</strong>
                            <span className="text-[10.5px] text-slate-500">
                              {new Date(r.respondedAt).toLocaleString('en-GB', { timeZone: 'Asia/Dhaka' })}
                            </span>
                          </div>
                          <p className="text-slate-800 text-sm">{r.responseText}</p>
                          {r.attachedFileUrl && (
                            <a
                              href={r.attachedFileUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-block text-[11px] font-bold text-[#0B4D2C] underline"
                            >
                              {r.attachedFileName || r.attachedFileUrl}
                            </a>
                          )}
                        </div>
                      ))}

                      {(q.followups || []).map((f: any) => (
                        <div key={f.id} className="p-2.5 rounded-xl bg-sky-50 border border-sky-200 text-xs text-slate-800">
                          <strong>{f.sender?.fullName} ({f.senderRole}):</strong> {f.messageText}
                        </div>
                      ))}

                      {q.status !== 'RESOLVED' && (
                        <div className="pt-2 space-y-2">
                          <textarea
                            rows={2}
                            value={replyDrafts[q.id] || ''}
                            onChange={(e) => setReplyDrafts({ ...replyDrafts, [q.id]: e.target.value })}
                            placeholder={isBangla ? 'স্পষ্ট ব্যাখ্যাসহ উত্তর লিখুন...' : 'Write a clear explanation or learning guidance...'}
                            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm outline-none focus:border-[#13884D]"
                          />
                          <input
                            type="url"
                            value={replyAttachmentUrls[q.id] || ''}
                            onChange={(e) => setReplyAttachmentUrls({ ...replyAttachmentUrls, [q.id]: e.target.value })}
                            placeholder={isBangla ? 'সহায়ক নোট / রিসোর্স লিংক (ঐচ্ছিক https://...)' : 'Supporting resource URL (optional)'}
                            className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs outline-none focus:border-[#13884D]"
                          />
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              disabled={sendingId === q.id}
                              onClick={() => handleReply(q.id, false)}
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#13884D] hover:bg-[#0F7642] text-white text-xs font-bold cursor-pointer"
                            >
                              <IconlyVector name="tick" size={14} />
                              <span>{isBangla ? 'উত্তর জমা দিন' : 'Submit Answer'}</span>
                            </button>
                            <button
                              type="button"
                              disabled={sendingId === q.id}
                              onClick={() => handleReply(q.id, true)}
                              className="px-4 py-2 rounded-xl border border-amber-300 bg-amber-50 text-amber-800 text-xs font-bold cursor-pointer"
                            >
                              {isBangla ? 'শিক্ষার্থীর কাছ থেকে আরও তথ্য চান' : 'Request Further Details'}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </DashboardShell>
  );
}
