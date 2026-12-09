'use client';

import React, { useEffect, useState } from 'react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { Iconly3DBadge } from '@/components/icons/IconlyPro';
import { ConfirmActionModal } from '@/components/ui/ConfirmActionModal';
import { FileDownloadMenu } from '@/components/ui/FileDownloadMenu';
import { BrandedSelect } from '@/components/ui/BrandedSelect';
import { useLanguage } from '@/contexts/LanguageContext';
import toast from 'react-hot-toast';

export default function AdminReportsAndBackupPage() {
  const { isBangla, d } = useLanguage();
  const [data, setData] = useState<any>(null);
  const [selectedReport, setSelectedReport] = useState('students_directory');
  const [confirmAction, setConfirmAction] = useState<
    | { type: 'create_backup' }
    | { type: 'verify_backup'; backupId: string; filename: string }
    | { type: 'restore_backup'; backupId: string; filename: string }
    | null
  >(null);
  const [submitting, setSubmitting] = useState(false);

  const loadReports = async () => {
    const res = await fetch('/api/v1/reports', { cache: 'no-store' });
    if (res.ok) setData(await res.json());
  };

  useEffect(() => {
    loadReports();
  }, []);

  const executeConfirmed = async () => {
    if (!confirmAction) return;
    setSubmitting(true);
    try {
      if (confirmAction.type === 'create_backup') {
        const res = await fetch('/api/v1/reports', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'create_backup', note: 'Admin snapshot from Backup & Audit Hub' }),
        });
        if (res.ok) {
          toast.success(isBangla ? 'ডাটাবেজ ব্যাকআপ সফলভাবে সম্পন্ন হয়েছে!' : 'Database backup created successfully!');
          await loadReports();
        } else {
          toast.error(isBangla ? 'ব্যাকআপ নেওয়া যায়নি।' : 'Backup failed');
        }
      } else if (confirmAction.type === 'verify_backup') {
        const res = await fetch('/api/v1/reports', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'verify_backup', backupId: confirmAction.backupId }),
        });
        const json = await res.json();
        if (res.ok && json.verified) {
          toast.success(json.message || (isBangla ? 'ব্যাকআপ রিস্টোর যাচাই সফল হয়েছে!' : 'Restore verification passed!'));
        } else {
          toast.error(isBangla ? 'ব্যাকআপ যাচাই ব্যর্থ হয়েছে।' : 'Backup verification failed');
        }
      } else if (confirmAction.type === 'restore_backup') {
        const res = await fetch('/api/v1/reports', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'restore_backup', backupId: confirmAction.backupId }),
        });
        const json = await res.json();
        if (res.ok) {
          toast.success(json.message || (isBangla ? 'ডাটাবেজ রিস্টোর সম্পন্ন!' : 'Database restored cleanly!'));
          await loadReports();
        } else {
          toast.error(json.error || (isBangla ? 'ডাটাবেজ রিস্টোর ব্যর্থ হয়েছে।' : 'Database restore failed.'));
        }
      }
      setConfirmAction(null);
    } finally {
      setSubmitting(false);
    }
  };

  const catalog = data?.reportCatalog || [];

  return (
    <DashboardShell>
      <div className="space-y-6">
        <div className="glass-3d-bento rounded-[26px] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <Iconly3DBadge name="document" tone="emerald" size="lg" floating />
            <div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-white">
                {isBangla ? 'রিপোর্টস সেন্টার, ডাটাবেজ ব্যাকআপ ও অডিট লগ' : '18-Report Hub, Database Backup & Audit Logs'}
              </h1>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {isBangla
                  ? '১৮ ধরনের অফিসিয়াল রিপোর্ট ৪টি ফরম্যাটে (XLSX/CSV/PDF/DOCX) ডাউনলোড, নিরাপদ ব্যাকআপ, রিস্টোর ও অডিট ট্র্যাকিং।'
                  : 'Generate all 18 SBMC reports in 4 formats, manage safe backups, one-click restore, and audit trails.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setConfirmAction({ type: 'create_backup' })}
            className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#0B4D2C] to-[#13884D] text-white text-xs font-bold cursor-pointer shadow-xs shrink-0"
          >
            {isBangla ? '+ ডাটাবেজ ব্যাকআপ নিন' : '+ Create Database Backup'}
          </button>
        </div>

        {/* Unified 18-Report Hub */}
        <div className="glass-3d-bento rounded-[26px] p-5 space-y-4">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="flex-1 max-w-xl">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                {isBangla ? '১৮টি মাস্টার রিপোর্ট থেকে নির্বাচন করুন' : 'Select from 18 Master SBMC Reports'}
              </label>
              <BrandedSelect
                value={selectedReport}
                onChange={setSelectedReport}
                options={catalog.map((r: any) => ({
                  value: r.key,
                  label: isBangla ? r.labelBn : r.labelEn,
                }))}
              />
            </div>

            <FileDownloadMenu
              isBangla={isBangla}
              buildUrl={(fmt) => `/api/v1/reports?type=${selectedReport}&export=${fmt}`}
              buildCsvUrl={() => `/api/v1/reports?type=${selectedReport}&export=csv`}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
            {catalog.map((rep: any) => (
              <button
                key={rep.key}
                type="button"
                onClick={() => setSelectedReport(rep.key)}
                className={`p-3 rounded-xl border text-left transition cursor-pointer flex items-center justify-between gap-2 ${
                  selectedReport === rep.key
                    ? 'border-[#13884D] bg-emerald-50 text-[#0B4D2C] font-bold shadow-2xs'
                    : 'border-slate-200/80 bg-white/80 text-slate-700 hover:bg-emerald-50/40'
                }`}
              >
                <span className="truncate">{isBangla ? rep.labelBn : rep.labelEn}</span>
                {selectedReport === rep.key && (
                  <span className="px-2 py-0.5 rounded-full bg-[#13884D] text-white text-[10px]">
                    {isBangla ? 'নির্বাচিত' : 'Active'}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>

        {/* Backups & Audit Logs */}
        <div id="backup-section" className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="glass-3d-bento rounded-[26px] p-5 space-y-3">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              {isBangla ? 'ডাটাবেজ ব্যাকআপ, যাচাই ও রিস্টোর' : 'Database Backups, Verification & Restore'}
            </h2>
            {(data?.backups || []).length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">
                {isBangla
                  ? 'এখনো কোনো ব্যাকআপ নেওয়া হয়নি। ওপরে "+ ডাটাবেজ ব্যাকআপ নিন" বাটনে ক্লিক করুন।'
                  : 'No backups created yet. Click "+ Create Database Backup".'}
              </p>
            ) : (
              <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
                {data.backups.map((b: any) => (
                  <div
                    key={b.id}
                    className="p-3.5 rounded-xl glass-emerald-card-subtle border border-emerald-200/70 flex flex-wrap justify-between items-center gap-3 text-xs"
                  >
                    <div>
                      <strong className="font-numeric text-slate-900 dark:text-white">{b.filename}</strong>
                      <p className="text-[11px] text-slate-500">
                        {d(Math.round(b.fileSize / 1024))} KB • {b.createdBy?.fullName || 'Admin'}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setConfirmAction({ type: 'verify_backup', backupId: b.id, filename: b.filename })}
                        className="px-3 py-1.5 rounded-lg bg-[#0B2545] text-white font-bold cursor-pointer"
                      >
                        {isBangla ? 'রিস্টোর যাচাই' : 'Verify'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmAction({ type: 'restore_backup', backupId: b.id, filename: b.filename })}
                        className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-bold cursor-pointer hover:bg-rose-700"
                      >
                        {isBangla ? 'রিস্টোর করুন' : 'Restore DB'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="glass-3d-bento rounded-[26px] p-5 space-y-3">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              {isBangla ? 'সিস্টেম অডিট লগ (সর্বশেষ)' : 'Recent System Audit Logs'}
            </h2>
            <div className="max-h-96 overflow-y-auto space-y-2 pr-1">
              {(data?.auditLogs || []).length === 0 ? (
                <p className="text-xs text-slate-500 py-6 text-center">
                  {isBangla ? 'কোনো অডিট লগ পাওয়া যায়নি।' : 'No audit logs yet.'}
                </p>
              ) : (
                data.auditLogs.map((a: any) => (
                  <div
                    key={a.id}
                    className="p-3 rounded-xl glass-emerald-card-subtle border border-emerald-100/80 text-xs flex justify-between gap-2"
                  >
                    <div>
                      <span className="font-bold text-[#0B4D2C] dark:text-emerald-300">{a.action}</span>
                      <span className="text-slate-600 dark:text-slate-300 ml-1.5">• {a.entityName}</span>
                      <p className="text-[11px] text-slate-500">
                        {a.actorUser?.fullName || 'System'} ({a.actorUser?.role || 'SYS'})
                      </p>
                    </div>
                    <span className="text-[10px] font-numeric text-slate-400 shrink-0">
                      {new Date(a.createdAt).toLocaleString('en-GB', { timeZone: 'Asia/Dhaka' })}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Export & Import Logs */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="glass-3d-bento rounded-[26px] p-5 space-y-3">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              {isBangla ? `এক্সপোর্ট ও ডাউনলোড লগ (${d((data?.exportLogs || []).length)})` : 'Export & Download Logs'}
            </h2>
            <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
              {(data?.exportLogs || []).length === 0 ? (
                <p className="text-xs text-slate-500 py-6 text-center">
                  {isBangla ? 'এখনো কোনো এক্সপোর্ট লগ নেই।' : 'No export logs recorded yet.'}
                </p>
              ) : (
                data.exportLogs.map((ex: any) => (
                  <div key={ex.id} className="p-3 rounded-xl glass-emerald-card-subtle border border-emerald-100/80 text-xs flex justify-between gap-2">
                    <div>
                      <span className="font-bold text-[#0B4D2C]">{ex.exportType}</span>
                      <span className="ml-1.5 px-2 py-0.5 rounded-full bg-white font-mono text-[10px] font-bold">{ex.format}</span>
                      <p className="text-[11px] text-slate-500 mt-0.5">{ex.user?.fullName || 'User'}</p>
                    </div>
                    <span className="text-[10px] font-numeric text-slate-400 shrink-0">
                      {new Date(ex.exportedAt).toLocaleString('en-GB', { timeZone: 'Asia/Dhaka' })}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="glass-3d-bento rounded-[26px] p-5 space-y-3">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              {isBangla ? `ইমপোর্ট জব ও ফলাফল (${d((data?.importJobs || []).length)})` : 'Import Jobs & Outcomes'}
            </h2>
            <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
              {(data?.importJobs || []).length === 0 ? (
                <p className="text-xs text-slate-500 py-6 text-center">
                  {isBangla ? 'এখনো কোনো ইমপোর্ট জব নেই।' : 'No import jobs recorded yet.'}
                </p>
              ) : (
                data.importJobs.map((j: any) => (
                  <div key={j.id} className="p-3 rounded-xl glass-emerald-card-subtle border border-emerald-100/80 text-xs flex justify-between gap-2">
                    <div>
                      <strong className="text-slate-900">{j.filename}</strong>
                      <p className="text-[11px] text-slate-500">
                        {j.targetModule} • {j.mode} • {j.status} • Inserted: {d(j.insertedCount)} | Dup: {d(j.duplicateCount)}
                      </p>
                    </div>
                    <span className="text-[10px] font-numeric text-slate-400 shrink-0">
                      {new Date(j.createdAt).toLocaleString('en-GB', { timeZone: 'Asia/Dhaka' })}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      <ConfirmActionModal
        open={Boolean(confirmAction)}
        onClose={() => setConfirmAction(null)}
        onConfirm={executeConfirmed}
        loading={submitting}
        tone={confirmAction?.type === 'restore_backup' ? 'danger' : 'emerald'}
        title={
          confirmAction?.type === 'create_backup'
            ? isBangla ? 'নতুন ডাটাবেজ ব্যাকআপ নিশ্চিতকরণ' : 'Confirm Database Backup'
            : confirmAction?.type === 'restore_backup'
            ? isBangla ? 'সতর্কতা: লাইভ ডাটাবেজ রিস্টোর' : 'Confirm Live DB Restore'
            : isBangla ? 'ব্যাকআপ রিস্টোর যাচাই নিশ্চিতকরণ' : 'Confirm Verify Restore'
        }
        message={
          confirmAction?.type === 'create_backup'
            ? isBangla
              ? 'সম্পূর্ণ সিস্টেম ডাটাবেজের একটি নিরাপদ ব্যাকআপ স্ন্যাপশট তৈরি করতে চান?'
              : 'Create a full database backup snapshot?'
            : confirmAction?.type === 'restore_backup'
            ? isBangla
              ? `"${confirmAction.filename}" থেকে লাইভ ডাটাবেজ রিস্টোর করতে চান? সিস্টেম স্বয়ংক্রিয়ভাবে বর্তমান ডাটাবেজের একটি সেফটি ব্যাকআপ রেখে রিস্টোর করবে।`
              : `Restore live DB from "${confirmAction.filename}"? A pre-restore safety snapshot will be created automatically.`
            : confirmAction?.type === 'verify_backup'
            ? isBangla
              ? `"${confirmAction.filename}" ব্যাকআপ ফাইলটির অখণ্ডতা ও রিস্টোর যাচাই করতে চান?`
              : `Verify backup restore integrity for "${confirmAction.filename}"?`
            : ''
        }
      />
    </DashboardShell>
  );
}
