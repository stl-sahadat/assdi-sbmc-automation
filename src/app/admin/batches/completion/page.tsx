'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { Iconly3DBadge } from '@/components/icons/IconlyPro';
import { BrandedSelect } from '@/components/ui/BrandedSelect';
import { StudentRollSearchInput } from '@/components/ui/StudentRollSearchInput';
import { FileDownloadMenu } from '@/components/ui/FileDownloadMenu';
import { ConfirmActionModal } from '@/components/ui/ConfirmActionModal';
import { buildCoordinatorBatchOptions, matchesCoordinatorBatchFilter } from '@/lib/group-labels';
import { useLanguage } from '@/contexts/LanguageContext';
import toast from 'react-hot-toast';

export default function AdminBatchesCompletionPage() {
  const { isBangla, d } = useLanguage();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'completion' | 'transfer'>('completion');

  // Completion filters
  const [batchFilter, setBatchFilter] = useState('ALL');
  const [levelFilter, setLevelFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');

  // Transfer Form
  const [trStudentId, setTrStudentId] = useState('');
  const [trBatchId, setTrBatchId] = useState('');
  const [trLevel, setTrLevel] = useState('LEVEL_1');
  const [trReason, setTrReason] = useState('');

  const [confirmAction, setConfirmAction] = useState<
    | { type: 'transfer' }
    | { type: 'completion'; studentId: string; studentName: string; nextStatus: 'COMPLETED' | 'ACTIVE' | 'SUSPENDED' }
    | null
  >(null);
  const [submitting, setSubmitting] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/v1/batches?include=completion', { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        setData(json);
        if (!trBatchId && json.batches?.[0]) setTrBatchId(json.batches[0].id);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const batches = useMemo(() => data?.batches || [], [data]);
  const completionStudents = useMemo(() => data?.completionStudents || [], [data]);
  const transferHistory = useMemo(() => data?.transferHistory || [], [data]);

  const rollSearchStudents = useMemo(
    () =>
      completionStudents.map((s: any) => ({
        id: s.id,
        studentIdNumber: s.studentIdNumber,
        user: { fullName: s.fullName },
        batchName: `${s.batchName} • ${s.level}`,
      })),
    [completionStudents]
  );

  const batchOptions = useMemo(
    () => buildCoordinatorBatchOptions(batches, { isBangla, allValue: 'ALL' }),
    [batches, isBangla]
  );

  const targetBatchOptions = useMemo(
    () => batches.map((b: any) => ({ value: b.id, label: b.name })),
    [batches]
  );

  const filteredCompletion = useMemo(() => {
    const q = search.trim().toLowerCase();
    return completionStudents.filter((st: any) => {
      if (
        batchFilter !== 'ALL' &&
        !matchesCoordinatorBatchFilter(batchFilter, {
          batchId: st.batchId,
          studentIdNumber: st.studentIdNumber,
          trackGroup: st.trackGroup,
        })
      ) {
        return false;
      }
      if (levelFilter !== 'ALL' && st.level !== levelFilter) return false;
      if (statusFilter !== 'ALL' && st.status !== statusFilter) return false;
      if (!q) return true;
      return (
        String(st.studentIdNumber || '').toLowerCase().includes(q) ||
        String(st.fullName || '').toLowerCase().includes(q)
      );
    });
  }, [completionStudents, batchFilter, levelFilter, statusFilter, search]);

  const stats = useMemo(() => {
    const lvl1 = completionStudents.filter((s: any) => s.level === 'LEVEL_1').length;
    const lvl2 = completionStudents.filter((s: any) => s.level === 'LEVEL_2').length;
    const completed = completionStudents.filter((s: any) => s.status === 'COMPLETED').length;
    return { lvl1, lvl2, completed, transfers: transferHistory.length };
  }, [completionStudents, transferHistory]);

  const executeConfirmed = async () => {
    if (!confirmAction) return;
    setSubmitting(true);
    try {
      const payload =
        confirmAction.type === 'transfer'
          ? {
              action: 'transfer',
              studentId: trStudentId,
              toBatchId: trBatchId,
              toLevel: trLevel,
              reason: trReason.trim() || 'ব্যাচ / লেভেল পরিবর্তন',
            }
          : {
              action: 'update_completion_status',
              studentId: confirmAction.studentId,
              status: confirmAction.nextStatus,
              note:
                confirmAction.nextStatus === 'COMPLETED'
                  ? 'উপস্থিতি, পরীক্ষা ও কোর্সের সব শর্ত যাচাইকৃত ও সমাপ্ত'
                  : `স্ট্যাটাস পরিবর্তিত (${confirmAction.nextStatus})`,
            };

      const res = await fetch('/api/v1/batches', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || (isBangla ? 'কাজটি সম্পন্ন করা যায়নি।' : 'Operation failed.'));
        return;
      }

      if (confirmAction.type === 'transfer') {
        toast.success(isBangla ? 'শিক্ষার্থীর ব্যাচ/লেভেল পরিবর্তন ও হিস্ট্রি সংরক্ষিত হয়েছে!' : 'Transferred!');
        setTrStudentId('');
        setTrReason('');
      } else {
        toast.success(isBangla ? 'কোর্স সমাপ্তি স্ট্যাটাস হালনাগাদ হয়েছে!' : 'Completion updated!');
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
        {/* Header */}
        <div className="glass-3d-bento rounded-[26px] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 relative z-20">
          <div className="flex items-center gap-3.5">
            <Iconly3DBadge name="award" tone="emerald" size="lg" floating />
            <div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-white">
                {isBangla ? 'লেভেল ১/২ পরিচালনা, ব্যাচ ট্রান্সফার ও কোর্স সমাপ্তি' : 'Levels, Batch Transfer & Completion'}
              </h1>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {isBangla
                  ? 'লেভেল ১ ও ২ আলাদা তদারকি, ব্যাচ-লেভেল ট্রান্সফার হিস্ট্রি এবং উপস্থিতি ও পরীক্ষা যাচাই করে কোর্স সমাপ্তি সনদ/নিশ্চিতকরণ'
                  : 'Level 1/2 separation, batch transfer history, and verified SBMC completion tracking'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/admin/batches"
              className="px-4 py-2 rounded-xl bg-white border border-emerald-200 text-[#0B4D2C] text-xs font-bold hover:bg-emerald-50"
            >
              {isBangla ? '← ব্যাচ তালিকায় ফিরে যান' : '← Back to Batches'}
            </Link>
            <FileDownloadMenu
              isBangla={isBangla}
              buildUrl={(fmt) => `/api/v1/batches?include=completion&export=${fmt}`}
              buildCsvUrl={() => `/api/v1/batches?include=completion&export=csv`}
            />
          </div>
        </div>

        {/* 4 KPI Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="glass-emerald-card-subtle rounded-2xl p-3.5 border border-emerald-200/80">
            <span className="text-[11px] font-bold text-slate-500 block">Level 1</span>
            <strong className="text-xl font-black font-numeric text-slate-900 mt-0.5 block">{d(stats.lvl1)} {isBangla ? 'জন' : ''}</strong>
          </div>
          <div className="glass-emerald-card-subtle rounded-2xl p-3.5 border border-sky-200/80">
            <span className="text-[11px] font-bold text-slate-500 block">Level 2</span>
            <strong className="text-xl font-black font-numeric text-sky-700 mt-0.5 block">{d(stats.lvl2)} {isBangla ? 'জন' : ''}</strong>
          </div>
          <div className="glass-emerald-card-subtle rounded-2xl p-3.5 border border-emerald-300">
            <span className="text-[11px] font-bold text-slate-500 block">{isBangla ? 'কোর্স সমাপ্ত (COMPLETED)' : 'Completed'}</span>
            <strong className="text-xl font-black font-numeric text-[#0B4D2C] mt-0.5 block">{d(stats.completed)} {isBangla ? 'জন' : ''}</strong>
          </div>
          <div className="glass-emerald-card-subtle rounded-2xl p-3.5 border border-amber-200">
            <span className="text-[11px] font-bold text-slate-500 block">{isBangla ? 'ব্যাচ ট্রান্সফার হিস্ট্রি' : 'Transfer History'}</span>
            <strong className="text-xl font-black font-numeric text-amber-700 mt-0.5 block">{d(stats.transfers)}</strong>
          </div>
        </div>

        {/* Sub-Tabs */}
        <div className="inline-flex flex-wrap gap-2 p-1.5 rounded-2xl bg-white/80 border border-emerald-200/80 text-xs font-bold">
          <button
            type="button"
            onClick={() => setActiveTab('completion')}
            className={`px-4 py-2 rounded-xl cursor-pointer transition ${
              activeTab === 'completion' ? 'bg-[#0B4D2C] text-white' : 'text-slate-700 hover:bg-emerald-50'
            }`}
          >
            {isBangla ? 'লেভেল ও কোর্স সমাপ্তি যাচাই' : 'Level & Completion Verification'}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('transfer')}
            className={`px-4 py-2 rounded-xl cursor-pointer transition ${
              activeTab === 'transfer' ? 'bg-[#0B4D2C] text-white' : 'text-slate-700 hover:bg-emerald-50'
            }`}
          >
            {isBangla ? `ব্যাচ/লেভেল পরিবর্তন ও হিস্ট্রি (${d(transferHistory.length)})` : 'Batch/Level Transfer & History'}
          </button>
        </div>

        {activeTab === 'transfer' ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!trStudentId || !trBatchId) {
                  toast.error(isBangla ? 'রোল দিয়ে শিক্ষার্থী ও টার্গেট ব্যাচ নির্বাচন করুন।' : 'Select student & target batch.');
                  return;
                }
                setConfirmAction({ type: 'transfer' });
              }}
              className="lg:col-span-5 glass-3d-bento rounded-[26px] p-5 space-y-3 text-xs h-fit"
            >
              <h2 className="text-base font-black text-slate-900">
                {isBangla ? 'ব্যাচ ও লেভেল পরিবর্তন' : 'Transfer Student Batch / Level'}
              </h2>
              <StudentRollSearchInput
                students={rollSearchStudents}
                value={trStudentId}
                onChange={setTrStudentId}
                label={isBangla ? 'শিক্ষার্থীর রোল নম্বর লিখুন (নাম অটো আসবে)' : 'Search Roll Number'}
              />
              <div>
                <label className="block font-bold text-slate-700 mb-1">{isBangla ? 'নতুন ব্যাচ' : 'Target Batch'}</label>
                <BrandedSelect ariaLabel="Target Batch" value={trBatchId} onChange={setTrBatchId} options={targetBatchOptions} />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">{isBangla ? 'নতুন লেভেল' : 'Target Level'}</label>
                <BrandedSelect
                  ariaLabel="Target Level"
                  value={trLevel}
                  onChange={setTrLevel}
                  options={[
                    { value: 'LEVEL_1', label: 'Level 1' },
                    { value: 'LEVEL_2', label: 'Level 2' },
                  ]}
                />
              </div>
              <input
                type="text"
                value={trReason}
                onChange={(e) => setTrReason(e.target.value)}
                placeholder={isBangla ? 'পরিবর্তনের কারণ (ঐচ্ছিক)' : 'Transfer reason'}
                className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-200 bg-white font-semibold"
              />
              <button type="submit" className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#0B4D2C] to-[#13884D] text-white font-bold cursor-pointer">
                {isBangla ? 'ব্যাচ/লেভেল পরিবর্তন নিশ্চিত করুন' : 'Confirm Transfer'}
              </button>
            </form>

            <div className="lg:col-span-7 glass-3d-bento rounded-[26px] p-5 space-y-3">
              <h3 className="text-sm font-black text-slate-900">{isBangla ? 'ব্যাচ ও লেভেল ট্রান্সফার হিস্ট্রি' : 'Batch Transfer History'}</h3>
              {transferHistory.length === 0 ? (
                <p className="text-xs text-slate-500 py-8 text-center">{isBangla ? 'এখনো কোনো ট্রান্সফার রেকর্ড নেই।' : 'No batch transfers recorded yet.'}</p>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-emerald-100">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-emerald-50/80 text-[#0B4D2C] font-extrabold">
                      <tr>
                        <th className="p-2.5">{isBangla ? 'রোল' : 'Roll'}</th>
                        <th className="p-2.5">{isBangla ? 'শিক্ষার্থী' : 'Student'}</th>
                        <th className="p-2.5">{isBangla ? 'পূর্ব → নতুন' : 'From -> To'}</th>
                        <th className="p-2.5">{isBangla ? 'কারণ' : 'Reason'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-emerald-100/70">
                      {transferHistory.map((tr: any) => (
                        <tr key={tr.id}>
                          <td className="p-2.5 font-mono font-bold text-[#0B4D2C]">{tr.student?.studentIdNumber}</td>
                          <td className="p-2.5 font-bold">{tr.student?.user?.fullName}</td>
                          <td className="p-2.5 font-semibold">{tr.fromBatch?.name} ({tr.fromLevel}) → {tr.toBatch?.name} ({tr.toLevel})</td>
                          <td className="p-2.5 text-slate-600">{tr.reason}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="glass-3d-bento rounded-[26px] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <div className="w-40"><BrandedSelect ariaLabel="Batch" value={batchFilter} onChange={setBatchFilter} options={batchOptions} /></div>
                <div className="w-36">
                  <BrandedSelect
                    ariaLabel="Level"
                    value={levelFilter}
                    onChange={setLevelFilter}
                    options={[
                      { value: 'ALL', label: isBangla ? 'সব লেভেল' : 'All Levels' },
                      { value: 'LEVEL_1', label: 'Level 1' },
                      { value: 'LEVEL_2', label: 'Level 2' },
                    ]}
                  />
                </div>
                <div className="w-36">
                  <BrandedSelect
                    ariaLabel="Status"
                    value={statusFilter}
                    onChange={setStatusFilter}
                    options={[
                      { value: 'ALL', label: isBangla ? 'সব অবস্থা' : 'All Status' },
                      { value: 'ACTIVE', label: isBangla ? 'চলমান (ACTIVE)' : 'Active' },
                      { value: 'COMPLETED', label: isBangla ? 'সমাপ্ত (COMPLETED)' : 'Completed' },
                      { value: 'SUSPENDED', label: isBangla ? 'স্থগিত (SUSPENDED)' : 'Suspended' },
                    ]}
                  />
                </div>
              </div>
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={isBangla ? 'রোল বা নাম খুঁজুন...' : 'Search roll or name...'}
                className="w-full sm:w-56 px-3.5 py-2 rounded-xl border border-emerald-200 bg-white outline-none"
              />
            </div>

            {loading ? (
              <p className="text-center text-xs text-slate-500 py-8">{isBangla ? 'লোড হচ্ছে...' : 'Loading...'}</p>
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-emerald-100">
                <table className="w-full text-xs text-left">
                  <thead className="bg-emerald-50/80 text-[#0B4D2C] font-extrabold">
                    <tr>
                      <th className="p-3">{isBangla ? 'রোল' : 'Roll'}</th>
                      <th className="p-3">{isBangla ? 'শিক্ষার্থী' : 'Student'}</th>
                      <th className="p-3">{isBangla ? 'ব্যাচ ও লেভেল' : 'Batch & Level'}</th>
                      <th className="p-3">{isBangla ? 'উপস্থিতি / পরীক্ষা / বাকি ক্যাচ-আপ' : 'Readiness'}</th>
                      <th className="p-3">{isBangla ? 'অবস্থা' : 'Status'}</th>
                      <th className="p-3 text-right">{isBangla ? 'সমাপ্তি অ্যাকশন' : 'Action'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-emerald-100/70">
                    {filteredCompletion.map((st: any) => (
                      <tr key={st.id} className="hover:bg-emerald-50/35">
                        <td className="p-3 font-mono font-black text-[#0B4D2C]">{st.studentIdNumber}</td>
                        <td className="p-3 font-bold text-slate-900">{st.fullName}</td>
                        <td className="p-3 font-semibold">{st.batchName} • {st.level}</td>
                        <td className="p-3 font-numeric text-slate-700">
                          {isBangla
                            ? `হাজিরা: ${d(st.attPct)}% | পাস: ${d(st.passedExams)}/${d(st.publishedExams)} | বাকি ক্যাচ-আপ: ${d(st.pendingCatchUps)}`
                            : `Att: ${st.attPct}% | Exams: ${st.passedExams}/${st.publishedExams} | Catch-ups left: ${st.pendingCatchUps}`}
                        </td>
                        <td className="p-3">
                          <span className={`px-2.5 py-0.5 rounded-full font-bold text-[10.5px] border ${
                            st.status === 'COMPLETED'
                              ? 'bg-[#E8F8F0] border-emerald-200 text-[#047857]'
                              : st.status === 'SUSPENDED'
                              ? 'bg-rose-50 border-rose-200 text-rose-700'
                              : 'bg-sky-50 border-sky-200 text-sky-800'
                          }`}>
                            {st.status}
                          </span>
                        </td>
                        <td className="p-3 text-right whitespace-nowrap space-x-1.5">
                          {st.status !== 'COMPLETED' ? (
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmAction({
                                  type: 'completion',
                                  studentId: st.id,
                                  studentName: st.fullName,
                                  nextStatus: 'COMPLETED',
                                })
                              }
                              className="px-3 py-1 rounded-lg bg-[#0B4D2C] text-white font-bold cursor-pointer"
                            >
                              {isBangla ? 'সমাপ্ত নিশ্চিত' : 'Confirm Complete'}
                            </button>
                          ) : (
                            <div className="inline-flex items-center gap-1.5">
                              <a
                                href={`/api/v1/batches?certificateForStudent=${st.id}`}
                                target="_blank"
                                rel="noreferrer"
                                className="px-3 py-1 rounded-lg bg-emerald-50 border border-emerald-300 text-[#0B4D2C] font-bold hover:bg-emerald-100"
                              >
                                {isBangla ? 'সার্টিফিকেট (PDF)' : 'Certificate PDF'}
                              </a>
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmAction({
                                    type: 'completion',
                                    studentId: st.id,
                                    studentName: st.fullName,
                                    nextStatus: 'ACTIVE',
                                  })
                                }
                                className="px-3 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 font-bold cursor-pointer"
                              >
                                {isBangla ? 'পুনরায় সক্রিয়' : 'Re-activate'}
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      <ConfirmActionModal
        open={Boolean(confirmAction)}
        onClose={() => setConfirmAction(null)}
        onConfirm={executeConfirmed}
        loading={submitting}
        tone="emerald"
        title={isBangla ? 'কোর্স ও ব্যাচ পরিবর্তন নিশ্চিতকরণ' : 'Confirm Update'}
        message={
          confirmAction?.type === 'transfer'
            ? isBangla ? 'আপনি কি শিক্ষার্থীর ব্যাচ ও লেভেল পরিবর্তন করে হিস্ট্রিতে রেকর্ড করতে চান?' : 'Confirm transfer?'
            : confirmAction?.type === 'completion'
            ? isBangla
              ? `"${confirmAction.studentName}"-এর কোর্স অবস্থা "${confirmAction.nextStatus}" হিসেবে সংরক্ষণ করতে চান?`
              : `Update course completion status for ${confirmAction.studentName}?`
            : ''
        }
      />
    </DashboardShell>
  );
}
