'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { IconlyVector } from '@/components/icons/IconlyPro';
import { BrandedSelect } from '@/components/ui/BrandedSelect';
import { inferRollBatchNumber } from '@/lib/group-labels';
import { useLanguage } from '@/contexts/LanguageContext';
import toast from 'react-hot-toast';

export default function TeacherNoticesPage() {
  const { isBangla, d } = useLanguage();
  const [tab, setTab] = useState<'send_student' | 'admin_notices' | 'history'>('send_student');
  const [notices, setNotices] = useState<any[]>([]);
  const [assignedBatches, setAssignedBatches] = useState<any[]>([]);
  const [students, setStudents] = useState<any[]>([]);
  const [subjects, setSubjects] = useState<any[]>([]);

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [noticeTargetMode, setNoticeTargetMode] = useState<'batch' | 'single'>('batch');
  const [historySearch, setHistorySearch] = useState('');
  const [selectedBatchOption, setSelectedBatchOption] = useState('');
  const [selectedSubjectName, setSelectedSubjectName] = useState('');
  const [studentQuery, setStudentQuery] = useState('');
  const [selectedStudent, setSelectedStudent] = useState<any>(null);
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeContent, setNoticeContent] = useState('');
  const [sendingNotice, setSendingNotice] = useState(false);

  const [historyBatchFilter, setHistoryBatchFilter] = useState('ALL');
  const [historySubjectFilter, setHistorySubjectFilter] = useState('ALL');
  const [historySourceFilter, setHistorySourceFilter] = useState<'ALL' | 'MINE' | 'ADMIN'>('ALL');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const qTab = new URLSearchParams(window.location.search).get('tab');
      if (qTab === 'history' || qTab === 'notifications') setTab('history');
      else if (qTab === 'admin') setTab('admin_notices');
      else if (qTab === 'send_student') setTab('send_student');
    }
  }, []);

  const batchOptions = useMemo(() => {
    const firstId = assignedBatches[0]?.id || '';
    const cycleMatch = String(assignedBatches[0]?.name || '').match(/\(([^)]+)\)/);
    const cycleSuffix = cycleMatch ? ` (${cycleMatch[1]})` : '';
    const base = assignedBatches.flatMap((b) => {
      const rbs: Array<{ batchNumber: string; count: number }> = b.rollBatches || [];
      if (rbs.length > 0) {
        return [
          ...rbs.map((rb) => ({
            value: `roll:${b.id}:${rb.batchNumber}`,
            label: `SBMC ${rb.batchNumber} (${d(rb.count)})`,
          })),
          { value: `batch:${b.id}`, label: b.name },
        ];
      }
      return [{ value: `batch:${b.id}`, label: b.name }];
    });
    if (firstId) {
      base.push(
        { value: `track:${firstId}:CREATIVE_A`, label: `Creative A${cycleSuffix}` },
        { value: `track:${firstId}:CREATIVE_B`, label: `Creative B${cycleSuffix}` },
        { value: `track:${firstId}:BUSINESS`, label: `Business${cycleSuffix}` }
      );
    }
    return base;
  }, [assignedBatches, d]);

  const filterBatchOptions = useMemo(() => {
    const opts: { value: string; label: string }[] = [
      { value: 'ALL', label: isBangla ? 'সকল ব্যাচ' : 'All Batches' },
    ];
    const cycleMatch = String(assignedBatches[0]?.name || '').match(/\(([^)]+)\)/);
    const cycleSuffix = cycleMatch ? ` (${cycleMatch[1]})` : '';
    for (const b of assignedBatches) {
      opts.push({ value: `batch:${b.id}`, label: b.name });
      for (const rb of b.rollBatches || []) {
        opts.push({ value: `BATCH_${rb.batchNumber}`, label: `SBMC ${rb.batchNumber}` });
      }
    }
    opts.push(
      { value: 'CREATIVE_A', label: `Creative A${cycleSuffix}` },
      { value: 'CREATIVE_B', label: `Creative B${cycleSuffix}` },
      { value: 'BUSINESS', label: `Business${cycleSuffix}` }
    );
    return opts;
  }, [assignedBatches, isBangla]);

  const subjectOptions = useMemo(() => {
    const opts: { value: string; label: string }[] = [
      { value: '', label: isBangla ? 'সাধারণ / সকল বিষয়' : 'General / All Subjects' },
    ];
    for (const sub of subjects) {
      const label = isBangla ? sub.nameBn || sub.name : sub.name;
      opts.push({ value: label, label });
    }
    return opts;
  }, [subjects, isBangla]);

  const filterSubjectOptions = useMemo(() => {
    const opts: { value: string; label: string }[] = [
      { value: 'ALL', label: isBangla ? 'সকল বিষয়' : 'All Subjects' },
    ];
    for (const sub of subjects) {
      const label = isBangla ? sub.nameBn || sub.name : sub.name;
      opts.push({ value: label, label });
    }
    return opts;
  }, [subjects, isBangla]);

  const loadAll = async () => {
    const res = await fetch('/api/v1/notices', { cache: 'no-store' });
    if (!res.ok) return;
    const j = await res.json();
    setNotices(j.notices || []);
    const bList = j.batches || [];
    setAssignedBatches(bList);
    setStudents(j.students || []);
    setSubjects(j.subjects || []);
    if (!selectedBatchOption && bList[0]) {
      const firstRb = bList[0].rollBatches?.[0];
      setSelectedBatchOption(firstRb ? `roll:${bList[0].id}:${firstRb.batchNumber}` : `batch:${bList[0].id}`);
    }
  };

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const matchedStudents = useMemo(() => {
    const q = studentQuery.trim().toLowerCase();
    if (!q || selectedStudent) return [];
    return students
      .filter(
        (st) =>
          String(st.studentIdNumber || '').toLowerCase().includes(q) ||
          String(st.user?.fullName || '').toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [students, studentQuery, selectedStudent]);

  const handleSendNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noticeTitle.trim() || !noticeContent.trim()) return;
    if (!selectedStudent && !selectedBatchOption) {
      toast.error(isBangla ? 'ব্যাচ অথবা শিক্ষার্থী নির্বাচন করুন।' : 'Select a batch or student.');
      return;
    }

    let targetBatchId = '';
    let audience = 'ALL';
    if (selectedBatchOption.startsWith('roll:')) {
      const [, bId, rb] = selectedBatchOption.split(':');
      targetBatchId = bId;
      audience = `BATCH_${rb}`;
    } else if (selectedBatchOption.startsWith('track:')) {
      const [, bId, tr] = selectedBatchOption.split(':');
      targetBatchId = bId;
      audience = tr;
    } else if (selectedBatchOption.startsWith('batch:')) {
      targetBatchId = selectedBatchOption.slice(6);
      audience = 'ALL';
    }

    setSendingNotice(true);
    try {
      const res = await fetch('/api/v1/notices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create_class_notice',
          targetBatchId,
          audience,
          targetStudentId: selectedStudent?.id || undefined,
          subjectName: selectedSubjectName || undefined,
          title: noticeTitle.trim(),
          content: noticeContent.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || 'Failed');
        return;
      }
      toast.success(
        selectedStudent
          ? isBangla
            ? `${selectedStudent.user?.fullName}-কে নোটিশ পাঠানো হয়েছে!`
            : `Notice sent to ${selectedStudent.user?.fullName}!`
          : isBangla
          ? `${d(json.recipientsCount || 0)} জন শিক্ষার্থীর কাছে নোটিশ পাঠানো হয়েছে!`
          : `Notice sent to ${json.recipientsCount || 0} students!`
      );
      setSelectedSubjectName('');
      setNoticeTitle('');
      setNoticeContent('');
      setSelectedStudent(null);
      setStudentQuery('');
      setShowCreateForm(false);
      await loadAll();
    } finally {
      setSendingNotice(false);
    }
  };

  const handleDeleteMyNotice = async (noticeId: string) => {
    setDeletingId(noticeId);
    try {
      const res = await fetch('/api/v1/notices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete_my_notice', noticeId }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || 'Failed to delete');
        return;
      }
      toast.success(isBangla ? 'নোটিশ ডিলিট করা হয়েছে।' : 'Notice deleted.');
      await loadAll();
    } finally {
      setDeletingId(null);
    }
  };

  const sentClassNotices = useMemo(() => notices.filter((n) => n.label === 'CLASS NOTICE'), [notices]);
  const adminNotices = useMemo(() => notices.filter((n) => n.label !== 'CLASS NOTICE'), [notices]);

  const matchesBatchFilter = (n: any, filter: string) => {
    if (filter === 'ALL') return true;
    if (filter.startsWith('batch:')) {
      const bId = filter.slice(6);
      return n.targetBatchId === bId || n.targetAudience === 'ALL';
    }
    if (filter === 'CREATIVE_A' || filter === 'CREATIVE_B' || filter === 'BUSINESS') {
      return n.targetLevel === filter || n.targetAudience === 'ALL';
    }
    if (filter.startsWith('BATCH_')) {
      const num = filter.slice(6);
      if (n.targetAudience === 'SELECTED_STUDENTS') {
        return inferRollBatchNumber(n.targetStudentIds || '') === num;
      }
      if (n.targetLevel && n.targetLevel.startsWith('BATCH_')) {
        return n.targetLevel === filter;
      }
      return n.targetAudience === 'BATCH' || n.targetAudience === 'ALL';
    }
    return true;
  };

  const filteredSentNotices = useMemo(
    () =>
      sentClassNotices.filter((n) => {
        if (historySubjectFilter !== 'ALL' && n.summary !== historySubjectFilter) return false;
        return matchesBatchFilter(n, historyBatchFilter);
      }),
    [sentClassNotices, historyBatchFilter, historySubjectFilter]
  );

  const filteredHistoryNotices = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return notices.filter((n) => {
      if (historySourceFilter === 'MINE' && n.label !== 'CLASS NOTICE') return false;
      if (historySourceFilter === 'ADMIN' && n.label === 'CLASS NOTICE') return false;
      if (historySubjectFilter !== 'ALL' && n.summary !== historySubjectFilter) return false;
      if (!matchesBatchFilter(n, historyBatchFilter)) return false;
      if (q) {
        const hay = `${n.title || ''} ${n.summary || ''} ${n.content || ''} ${n.createdBy?.fullName || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [notices, historySourceFilter, historyBatchFilter, historySubjectFilter, historySearch]);

  const formatNoticeTargetBadge = (n: any) => {
    if (n.targetAudience === 'SELECTED_STUDENTS') {
      return isBangla ? `ব্যক্তিগত (${n.targetStudentIds})` : `Personal (${n.targetStudentIds})`;
    }
    if (n.targetLevel && String(n.targetLevel).startsWith('BATCH_')) {
      return `SBMC ${String(n.targetLevel).slice(6)}`;
    }
    if (n.targetLevel === 'CREATIVE_A') return 'Creative A';
    if (n.targetLevel === 'CREATIVE_B') return 'Creative B';
    if (n.targetLevel === 'BUSINESS') return 'Business';
    if (n.targetAudience === 'BATCH') {
      const found = assignedBatches.find((b) => b.id === n.targetBatchId);
      return found?.name || (isBangla ? 'নির্ধারিত ব্যাচ' : 'Batch');
    }
    return n.label || (isBangla ? 'অ্যাডমিন' : 'Admin');
  };

  return (
    <DashboardShell>
      <div className="space-y-5 max-w-6xl mx-auto">
        {/* Top 3 KPI Summary Boxes (Questions / Classes Style) */}
        <div className="glass-3d-bento rounded-2xl p-4 space-y-3">
          <div className="grid grid-cols-3 gap-2 sm:gap-3 text-center text-[11px]">
            <button
              type="button"
              onClick={() => setTab('send_student')}
              className={`px-3 py-2.5 rounded-xl border transition cursor-pointer ${
                tab === 'send_student'
                  ? 'bg-[#0B4D2C] text-white border-[#0B4D2C]'
                  : 'bg-emerald-50 border-emerald-200 text-[#0B4D2C] hover:bg-emerald-100'
              }`}
            >
              <span className="block font-bold truncate">{isBangla ? 'শিক্ষার্থী নোটিশ' : 'Student Notices'}</span>
              <strong className="block text-base font-black font-numeric mt-0.5">{d(sentClassNotices.length)}</strong>
            </button>
            <button
              type="button"
              onClick={() => setTab('admin_notices')}
              className={`px-3 py-2.5 rounded-xl border transition cursor-pointer ${
                tab === 'admin_notices'
                  ? 'bg-amber-600 text-white border-amber-600'
                  : 'bg-amber-50 border-amber-200 text-amber-900 hover:bg-amber-100'
              }`}
            >
              <span className="block font-bold truncate">{isBangla ? 'অ্যাডমিন নোটিশ' : 'Admin Notices'}</span>
              <strong className="block text-base font-black font-numeric mt-0.5">{d(adminNotices.length)}</strong>
            </button>
            <button
              type="button"
              onClick={() => setTab('history')}
              className={`px-3 py-2.5 rounded-xl border transition cursor-pointer ${
                tab === 'history'
                  ? 'bg-slate-800 text-white border-slate-800'
                  : 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-slate-100'
              }`}
            >
              <span className="block font-bold truncate">{isBangla ? 'নোটিশ হিস্ট্রি' : 'Notice History'}</span>
              <strong className="block text-base font-black font-numeric mt-0.5">{d(notices.length)}</strong>
            </button>
          </div>
        </div>

        {/* Tab 1: Student Notices (Collapsible Create + Batch-Filtered Sent List) */}
        {tab === 'send_student' && (
          <div className="space-y-4">
            <div className="glass-3d-bento rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setShowCreateForm((v) => !v)}
                className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#0B4D2C] to-[#13884D] text-white text-xs font-bold hover:opacity-95 transition cursor-pointer flex items-center gap-2"
              >
                <IconlyVector name="document" size={16} />
                <span>
                  {showCreateForm
                    ? isBangla ? 'ফর্ম বন্ধ করুন' : 'Close Form'
                    : isBangla ? '+ নতুন নোটিশ তৈরি করুন' : '+ Create New Notice'}
                </span>
              </button>

              <div className="grid grid-cols-2 gap-2 w-full sm:w-auto sm:min-w-[320px]">
                <BrandedSelect
                  value={historyBatchFilter}
                  onChange={setHistoryBatchFilter}
                  ariaLabel={isBangla ? 'ব্যাচ ফিল্টার' : 'Filter by Batch'}
                  options={filterBatchOptions}
                />
                <BrandedSelect
                  value={historySubjectFilter}
                  onChange={setHistorySubjectFilter}
                  ariaLabel={isBangla ? 'বিষয় ফিল্টার' : 'Filter by Subject'}
                  options={filterSubjectOptions}
                />
              </div>
            </div>

            {showCreateForm && (
              <form onSubmit={handleSendNotice} className="glass-3d-bento rounded-[26px] p-5 space-y-3.5 text-xs border-2 border-emerald-200">
                <h2 className="text-base font-bold text-[#0B4D2C]">
                  {isBangla ? 'শিক্ষার্থীকে নতুন নোটিশ পাঠান' : 'Send New Student Notice'}
                </h2>

                {assignedBatches.length === 0 ? (
                  <p className="text-slate-500 py-4">{isBangla ? 'নির্ধারিত ব্যাচ নেই।' : 'No assigned batches.'}</p>
                ) : (
                  <>
                    <div className="inline-flex rounded-xl bg-[#F3F7F5] p-1 border border-emerald-200 text-xs font-bold gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setNoticeTargetMode('batch');
                          setSelectedStudent(null);
                          setStudentQuery('');
                        }}
                        className={`px-3.5 py-1.5 rounded-lg cursor-pointer ${noticeTargetMode === 'batch' ? 'bg-[#0B4D2C] text-white' : 'text-[#0B4D2C]'}`}
                      >
                        {isBangla ? 'ব্যাচ নোটিশ' : 'Batch Notice'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setNoticeTargetMode('single')}
                        className={`px-3.5 py-1.5 rounded-lg cursor-pointer ${noticeTargetMode === 'single' ? 'bg-[#0B4D2C] text-white' : 'text-[#0B4D2C]'}`}
                      >
                        {isBangla ? 'একক নোটিশ' : 'Single Student Notice'}
                      </button>
                    </div>

                    {noticeTargetMode === 'batch' ? (
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          {isBangla ? 'ব্যাচের নাম' : 'Batch Name'}
                        </label>
                        <BrandedSelect
                          value={selectedBatchOption}
                          onChange={setSelectedBatchOption}
                          ariaLabel={isBangla ? 'ব্যাচের নাম' : 'Batch Name'}
                          options={batchOptions}
                        />
                      </div>
                    ) : (
                      <div className="relative">
                        <label className="block font-bold text-slate-700 mb-1">
                          {isBangla ? 'শিক্ষার্থীর রোল বা নাম লিখুন' : 'Search Student Roll or Name'}
                        </label>
                        {selectedStudent ? (
                          <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-300 text-[#0B4D2C] font-bold">
                            <span className="truncate">
                              {selectedStudent.studentIdNumber} — {selectedStudent.user?.fullName}
                            </span>
                            <button
                              type="button"
                              onClick={() => setSelectedStudent(null)}
                              className="ml-2 px-2 py-0.5 rounded bg-rose-100 text-rose-700 text-[10px] cursor-pointer"
                            >
                              {isBangla ? 'বাতিল' : 'Clear'}
                            </button>
                          </div>
                        ) : (
                          <>
                            <input
                              type="text"
                              value={studentQuery}
                              onChange={(e) => setStudentQuery(e.target.value)}
                              placeholder={isBangla ? 'রোল যেমন ৩৯০১ বা নাম লিখুন...' : 'Type roll or name...'}
                              className="w-full px-3.5 py-2 rounded-xl border border-emerald-200 bg-white outline-none focus:border-[#0B4D2C]"
                            />
                            {matchedStudents.length > 0 && (
                              <div className="absolute z-20 left-0 right-0 mt-1 rounded-xl bg-white border border-emerald-200 shadow-lg max-h-48 overflow-y-auto">
                                {matchedStudents.map((st) => (
                                  <button
                                    key={st.id}
                                    type="button"
                                    onClick={() => {
                                      setSelectedStudent(st);
                                      setStudentQuery('');
                                    }}
                                    className="w-full px-3 py-2 text-left hover:bg-emerald-50 border-b border-slate-100 last:border-b-0 cursor-pointer flex items-center justify-between"
                                  >
                                    <span className="font-bold text-[#0B4D2C]">{st.user?.fullName}</span>
                                    <span className="font-numeric text-[11px] text-slate-500">{st.studentIdNumber}</span>
                                  </button>
                                ))}
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    )}

                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        {isBangla ? 'বিষয় (ঐচ্ছিক)' : 'Subject (Optional)'}
                      </label>
                      <BrandedSelect
                        value={selectedSubjectName}
                        onChange={setSelectedSubjectName}
                        ariaLabel={isBangla ? 'বিষয় নির্বাচন করুন' : 'Select Subject'}
                        options={subjectOptions}
                      />
                    </div>

                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        {isBangla ? 'নোটিশের শিরোনাম' : 'Notice Title'}
                      </label>
                      <input
                        type="text"
                        required
                        value={noticeTitle}
                        onChange={(e) => setNoticeTitle(e.target.value)}
                        placeholder={isBangla ? 'যেমন: আগামীকালের ক্লাস রিমাইন্ডার' : 'Notice headline'}
                        className="w-full px-3.5 py-2 rounded-xl border border-emerald-200 bg-white outline-none focus:border-[#0B4D2C]"
                      />
                    </div>

                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        {isBangla ? 'বিস্তারিত বার্তা' : 'Message'}
                      </label>
                      <textarea
                        rows={3}
                        required
                        value={noticeContent}
                        onChange={(e) => setNoticeContent(e.target.value)}
                        placeholder={isBangla ? 'বিস্তারিত বার্তা লিখুন...' : 'Write message...'}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-200 bg-white outline-none focus:border-[#0B4D2C]"
                      />
                    </div>

                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowCreateForm(false)}
                        className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-bold cursor-pointer"
                      >
                        {isBangla ? 'বাতিল' : 'Cancel'}
                      </button>
                      <button
                        type="submit"
                        disabled={sendingNotice}
                        className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#0B4D2C] to-[#13884D] text-white font-bold cursor-pointer disabled:opacity-50"
                      >
                        {sendingNotice
                          ? isBangla ? 'পাঠানো হচ্ছে...' : 'Sending...'
                          : selectedStudent
                          ? isBangla ? 'ব্যক্তিগত নোটিশ পাঠান' : 'Send Personal Notice'
                          : isBangla ? 'নোটিশ পাঠান' : 'Send Notice'}
                      </button>
                    </div>
                  </>
                )}
              </form>
            )}

            <div className="glass-3d-bento rounded-[26px] p-5 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-[#0B4D2C]">
                  {isBangla ? `শিক্ষার্থীদের পাঠানো নোটিশ (${d(filteredSentNotices.length)}টি)` : `Sent Student Notices (${filteredSentNotices.length})`}
                </h2>
              </div>

              {filteredSentNotices.length === 0 ? (
                <p className="text-slate-500 py-8 text-center bg-[#F3F7F5] rounded-xl">
                  {isBangla ? 'এই ব্যাচে এখনো কোনো নোটিশ পাঠানো হয়নি।' : 'No notices sent in this filter.'}
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {filteredSentNotices.map((n) => (
                    <div key={n.id} className="p-4 rounded-2xl bg-[#F3F7F5] border border-emerald-100 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="px-2 py-0.5 rounded bg-emerald-100 text-[#0B4D2C] text-[10px] font-bold">
                              {formatNoticeTargetBadge(n)}
                            </span>
                            {n.summary && (
                              <span className="px-2 py-0.5 rounded bg-sky-50 border border-sky-200 text-sky-800 text-[10px] font-bold">
                                {n.summary}
                              </span>
                            )}
                          </div>
                          <h3 className="text-sm font-bold text-slate-900 mt-1">{n.title}</h3>
                        </div>
                        <button
                          type="button"
                          disabled={deletingId === n.id}
                          onClick={() => handleDeleteMyNotice(n.id)}
                          className="px-2.5 py-1 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-[10.5px] font-bold hover:bg-rose-100 cursor-pointer shrink-0 disabled:opacity-50"
                        >
                          {deletingId === n.id ? '...' : isBangla ? 'ডিলিট' : 'Delete'}
                        </button>
                      </div>
                      <p className="text-slate-700 leading-relaxed">{n.content || n.summary}</p>
                      <p className="text-[10.5px] text-slate-500 font-numeric">
                        {d(new Date(n.publishAt || n.createdAt).toLocaleDateString('en-GB'))}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Tab 2: Admin Notices */}
        {tab === 'admin_notices' && (
          <div className="glass-3d-bento rounded-[26px] p-5 space-y-3 text-xs">
            <h2 className="text-base font-bold text-[#0B4D2C]">
              {isBangla ? `অ্যাডমিন নোটিশ (${d(adminNotices.length)}টি)` : `Admin Notices (${adminNotices.length})`}
            </h2>
            {adminNotices.length === 0 ? (
              <p className="text-slate-500 py-8 text-center bg-[#F3F7F5] rounded-xl">
                {isBangla ? 'বর্তমানে অ্যাডমিনের পক্ষ থেকে কোনো সক্রিয় নোটিশ নেই।' : 'No active admin notices.'}
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {adminNotices.map((n) => (
                  <div key={n.id} className="p-4 rounded-2xl bg-[#F3F7F5] border border-emerald-100 space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-bold">
                          {n.label}
                        </span>
                        <h3 className="text-sm font-bold text-slate-900 mt-1">{n.title}</h3>
                      </div>
                      {n.requireAck && !n.acknowledgedByMe && (
                        <button
                          type="button"
                          onClick={async () => {
                            const r = await fetch('/api/v1/notices', {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({ action: 'acknowledge', noticeId: n.id }),
                            });
                            if (r.ok) {
                              toast.success(isBangla ? 'স্বীকৃতি সংরক্ষিত!' : 'Acknowledged!');
                              loadAll();
                            }
                          }}
                          className="px-3 py-1.5 rounded-xl bg-[#13884D] text-white font-bold cursor-pointer shrink-0"
                        >
                          {isBangla ? 'স্বীকৃতি দিন' : 'Acknowledge'}
                        </button>
                      )}
                      {n.acknowledgedByMe && (
                        <span className="px-2.5 py-1 rounded-lg bg-emerald-100 text-[#0B4D2C] text-[10px] font-bold shrink-0">
                          {isBangla ? 'পঠিত' : 'Read'}
                        </span>
                      )}
                    </div>
                    <p className="text-slate-700 leading-relaxed">{n.content}</p>
                    <p className="text-[10.5px] text-slate-500 font-numeric">
                      {d(new Date(n.publishAt || n.createdAt).toLocaleDateString('en-GB'))}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Tab 3: Complete Notice History with Batch & Source Filters */}
        {tab === 'history' && (
          <div className="glass-3d-bento rounded-[26px] p-5 space-y-4 text-xs">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <h2 className="text-base font-bold text-[#0B4D2C]">
                {isBangla ? `সম্পূর্ণ নোটিশ হিস্ট্রি (${d(filteredHistoryNotices.length)}টি)` : `Notice History (${filteredHistoryNotices.length})`}
              </h2>
              <input
                type="text"
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                placeholder={isBangla ? 'নোটিশ সার্চ করুন (শিরোনাম, বিষয় বা বার্তা)...' : 'Search notices...'}
                className="w-full lg:w-64 px-3.5 py-2 rounded-xl border border-emerald-200 bg-white text-xs outline-none focus:border-[#0B4D2C]"
              />
              <div className="grid grid-cols-3 gap-2 w-full sm:w-auto sm:min-w-[440px]">
                <BrandedSelect
                  value={historySourceFilter}
                  onChange={(v) => setHistorySourceFilter(v as any)}
                  ariaLabel={isBangla ? 'নোটিশের ধরন' : 'Notice Source'}
                  options={[
                    { value: 'ALL', label: isBangla ? 'সব নোটিশ' : 'All Notices' },
                    { value: 'MINE', label: isBangla ? 'আমার পাঠানো' : 'Sent by Me' },
                    { value: 'ADMIN', label: isBangla ? 'অ্যাডমিন নোটিশ' : 'Admin Notices' },
                  ]}
                />
                <BrandedSelect
                  value={historyBatchFilter}
                  onChange={setHistoryBatchFilter}
                  ariaLabel={isBangla ? 'ব্যাচ ফিল্টার' : 'Filter by Batch'}
                  options={filterBatchOptions}
                />
                <BrandedSelect
                  value={historySubjectFilter}
                  onChange={setHistorySubjectFilter}
                  ariaLabel={isBangla ? 'বিষয় ফিল্টার' : 'Filter by Subject'}
                  options={filterSubjectOptions}
                />
              </div>
            </div>

            {filteredHistoryNotices.length === 0 ? (
              <p className="text-slate-500 py-8 text-center bg-[#F3F7F5] rounded-xl">
                {isBangla ? 'এই ফিল্টারে কোনো নোটিশ হিস্ট্রি পাওয়া যায়নি।' : 'No notice history found.'}
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {filteredHistoryNotices.map((n) => {
                  const isMine = n.label === 'CLASS NOTICE';
                  return (
                    <div key={n.id} className="p-4 rounded-2xl bg-[#F3F7F5] border border-emerald-100 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                isMine ? 'bg-emerald-100 text-[#0B4D2C]' : 'bg-amber-100 text-amber-900'
                              }`}
                            >
                              {isMine ? formatNoticeTargetBadge(n) : n.label || (isBangla ? 'অ্যাডমিন' : 'Admin')}
                            </span>
                            {n.createdBy?.fullName && (
                              <span className="text-[10.5px] font-semibold text-slate-500">
                                • {n.createdBy.fullName}
                              </span>
                            )}
                          </div>
                          <h3 className="text-sm font-bold text-slate-900 mt-1">{n.title}</h3>
                        </div>
                        {isMine && (
                          <button
                            type="button"
                            disabled={deletingId === n.id}
                            onClick={() => handleDeleteMyNotice(n.id)}
                            className="px-2.5 py-1 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-[10.5px] font-bold hover:bg-rose-100 cursor-pointer shrink-0 disabled:opacity-50"
                          >
                            {deletingId === n.id ? '...' : isBangla ? 'ডিলিট' : 'Delete'}
                          </button>
                        )}
                      </div>
                      <p className="text-slate-700 leading-relaxed">{n.content || n.summary}</p>
                      <p className="text-[10.5px] text-slate-500 font-numeric">
                        {d(new Date(n.publishAt || n.createdAt).toLocaleDateString('en-GB'))}
                      </p>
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
