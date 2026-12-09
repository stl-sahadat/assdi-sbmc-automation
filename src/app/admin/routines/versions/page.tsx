'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { RoutineNavTabs } from '@/components/routines/RoutineNavTabs';
import { AppModal } from '@/components/ui/AppModal';
import { ConfirmActionModal } from '@/components/ui/ConfirmActionModal';
import { useLanguage } from '@/contexts/LanguageContext';
import toast from 'react-hot-toast';

export default function AdminRoutineVersionsPage() {
  const { isBangla, d } = useLanguage();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [selectedBatchId, setSelectedBatchId] = useState('');

  const [previewVersion, setPreviewVersion] = useState<any>(null);
  const [confirmRestore, setConfirmRestore] = useState<any>(null);
  const [restoring, setRestoring] = useState(false);

  const loadData = async (bid = selectedBatchId) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/v1/routines${bid ? `?batchId=${bid}` : ''}`, { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        setData(json);
        if (!bid && json.batches?.[0]) setSelectedBatchId(json.batches[0].id);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [selectedBatchId]);

  const batches = useMemo(() => data?.batches || [], [data]);
  const sessions = useMemo(() => data?.sessions || [], [data]);
  const conflicts = useMemo(() => data?.conflicts || [], [data]);
  const versions = useMemo(() => data?.versions || [], [data]);

  const kpiStats = useMemo(() => {
    const active = sessions.filter((s: any) => s.classStatus !== 'CANCELLED');
    return {
      total: sessions.length,
      draftCount: active.filter((s: any) => s.approvalStatus === 'DRAFT').length,
      step1Count: active.filter((s: any) => s.approvalStatus === 'STEP1_APPROVED').length,
      pubCount: active.filter((s: any) => s.approvalStatus === 'PUBLISHED').length,
    };
  }, [sessions]);

  const parseSnapshot = (raw?: string | null): any[] => {
    if (!raw) return [];
    try {
      return JSON.parse(raw) || [];
    } catch {
      return [];
    }
  };

  const executeRestore = async () => {
    if (!confirmRestore) return;
    setRestoring(true);
    try {
      const res = await fetch('/api/v1/routines', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'restore_version', versionId: confirmRestore.id }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || (isBangla ? 'রিস্টোর করা যায়নি।' : 'Restore failed.'));
        return;
      }
      toast.success(
        json.message ||
          (isBangla
            ? `ভার্সন v${confirmRestore.versionNumber} খসড়া হিসেবে পুনরুদ্ধার হয়েছে!`
            : 'Version restored to DRAFT!')
      );
      setConfirmRestore(null);
      await loadData();
    } finally {
      setRestoring(false);
    }
  };

  return (
    <DashboardShell>
      <div className="space-y-5">
        <RoutineNavTabs
          batches={batches}
          selectedBatchId={selectedBatchId}
          onBatchChange={setSelectedBatchId}
          sessionsCount={kpiStats.total}
          draftCount={kpiStats.draftCount}
          step1Count={kpiStats.step1Count}
          publishedCount={kpiStats.pubCount}
          conflictsCount={conflicts.length}
          versionsCount={versions.length}
        />

        {/* Section 1: Conflict Audit & Resolver */}
        <div className="glass-3d-bento rounded-[26px] p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-black text-slate-900 dark:text-white">
                {isBangla ? 'অটো কনফ্লিক্ট ডিটেকশন লগ' : 'Automated Routine Conflict Log'}
              </h2>
              <p className="text-xs text-slate-500">
                {isBangla
                  ? 'একই শিক্ষক, রুম বা ব্যাচের সময় সংঘর্ষ এবং অসম্পূর্ণ তথ্য স্বয়ংক্রিয়ভাবে এখানে ধরা পড়ে'
                  : 'Detects double-booked teachers, rooms, batch overlaps, and missing information'}
              </p>
            </div>
            {conflicts.length > 0 && (
              <Link
                href="/admin/routines"
                className="px-3.5 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-bold"
              >
                {isBangla ? 'রুটিন বোর্ডে গিয়ে ঠিক করুন →' : 'Fix on Routine Board →'}
              </Link>
            )}
          </div>

          {conflicts.length === 0 ? (
            <div className="p-4 rounded-2xl bg-[#E8F8F0] border border-emerald-200 text-xs font-bold text-[#047857]">
              {isBangla
                ? 'এই ব্যাচের রুটিনে কোনো শিক্ষক, রুম বা ব্যাচের সময় কনফ্লিক্ট নেই।'
                : 'No conflicts detected for this batch routine.'}
            </div>
          ) : (
            <div className="space-y-2">
              {conflicts.map((c: any, idx: number) => (
                <div key={idx} className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 font-semibold">
                  • [{c.type}] {c.message}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Section 2: Published Version Snapshots & True Restore */}
        <div className="glass-3d-bento rounded-[26px] p-5 space-y-4">
          <h2 className="text-base font-black text-slate-900 dark:text-white">
            {isBangla ? 'প্রকাশিত রুটিন ভার্সন হিস্ট্রি ও রিস্টোর' : 'Published Routine Version History'}
          </h2>

          {loading ? (
            <div className="p-8 text-center text-xs text-slate-500">{isBangla ? 'লোড হচ্ছে...' : 'Loading...'}</div>
          ) : versions.length === 0 ? (
            <div className="p-8 rounded-2xl glass-emerald-card-subtle text-center text-xs text-slate-500">
              {isBangla
                ? 'এখনো কোনো রুটিন ভার্সন প্রকাশিত হয়নি। রুটিন বোর্ড থেকে ধাপ ১ ও ২ সম্পন্ন করলে ভার্সন তৈরি হবে।'
                : 'No published routine versions yet.'}
            </div>
          ) : (
            <div className="space-y-3">
              {versions.map((v: any) => {
                const snapRows = parseSnapshot(v.proposedSnapshot);
                return (
                  <div
                    key={v.id}
                    className="p-4 rounded-2xl glass-emerald-card-subtle border border-emerald-200/80 flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="px-2.5 py-0.5 rounded-full bg-[#0B4D2C] text-white font-mono font-bold">
                          v{d(v.versionNumber)}
                        </span>
                        <strong className="text-sm text-slate-900 dark:text-white">
                          {v.changeSummary}
                        </strong>
                      </div>
                      <p className="text-[11px] text-slate-500 font-mono">
                        {isBangla ? `ক্লাস সংখ্যা: ${d(snapRows.length)}টি • প্রকাশিত: ` : `Classes: ${snapRows.length} • `}
                        {new Date(v.createdAt).toLocaleString('en-GB', { timeZone: 'Asia/Dhaka' })}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setPreviewVersion(v)}
                        className="px-3.5 py-1.5 rounded-xl bg-white border border-emerald-200 text-[#0B4D2C] font-bold cursor-pointer hover:bg-emerald-50"
                      >
                        {isBangla ? 'স্ন্যাপশট প্রিভিউ' : 'Preview Snapshot'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmRestore(v)}
                        className="px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold cursor-pointer"
                      >
                        {isBangla ? 'খসড়ায় রিস্টোর করুন' : 'Restore to Draft'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Snapshot Preview Modal */}
      <AppModal
        open={Boolean(previewVersion)}
        onClose={() => setPreviewVersion(null)}
        title={previewVersion ? `ভার্সন v${d(previewVersion.versionNumber)} — পূর্ণ রুটিন স্ন্যাপশট` : ''}
        maxWidthClass="max-w-2xl"
      >
        {previewVersion && (() => {
          const rows = parseSnapshot(previewVersion.proposedSnapshot);
          return rows.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">
              {isBangla ? 'এই ভার্সনে কোনো ক্লাস স্ন্যাপশট পাওয়া যায়নি।' : 'No snapshot data found.'}
            </p>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-emerald-100 max-h-96 overflow-y-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-emerald-50 text-[#0B4D2C] font-extrabold sticky top-0">
                  <tr>
                    <th className="p-2.5">{isBangla ? 'তারিখ' : 'Date'}</th>
                    <th className="p-2.5">{isBangla ? 'সময়' : 'Time'}</th>
                    <th className="p-2.5">{isBangla ? 'বিষয়' : 'Subject'}</th>
                    <th className="p-2.5">{isBangla ? 'শিক্ষক' : 'Teacher'}</th>
                    <th className="p-2.5">{isBangla ? 'রুম' : 'Room'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-emerald-100/70">
                  {rows.map((r: any, idx: number) => (
                    <tr key={idx}>
                      <td className="p-2.5 font-mono font-bold">{d(r.date)}</td>
                      <td className="p-2.5 font-mono">{r.startTime} - {r.endTime}</td>
                      <td className="p-2.5 font-bold text-slate-900">{r.subject}</td>
                      <td className="p-2.5">{r.teacher}</td>
                      <td className="p-2.5">{r.room}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        })()}
      </AppModal>

      <ConfirmActionModal
        open={Boolean(confirmRestore)}
        onClose={() => setConfirmRestore(null)}
        onConfirm={executeRestore}
        loading={restoring}
        tone="warning"
        title={isBangla ? 'রুটিন ভার্সন রিস্টোর নিশ্চিতকরণ' : 'Confirm Version Restore'}
        message={
          confirmRestore
            ? isBangla
              ? `ভার্সন v${d(confirmRestore.versionNumber)}-এর সব ক্লাস সময়সূচি খসড়া (DRAFT) হিসেবে ফিরিয়ে আনতে চান? প্রকাশ করার আগে আবার ধাপ ১ ও ২ অনুমোদন দিতে হবে।`
              : `Restore version v${confirmRestore.versionNumber} into DRAFT?`
            : ''
        }
      />
    </DashboardShell>
  );
}
