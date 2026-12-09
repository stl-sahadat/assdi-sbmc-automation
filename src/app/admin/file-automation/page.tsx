'use client';

import React, { useEffect, useState } from 'react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { Iconly3DBadge } from '@/components/icons/IconlyPro';
import { useLanguage } from '@/contexts/LanguageContext';
import toast from 'react-hot-toast';

export default function AdminFileAutomationPage() {
  const { isBangla, d } = useLanguage();
  const [history, setHistory] = useState<any>({ uploads: [], jobs: [] });
  const [batches, setBatches] = useState<any[]>([]);
  const [examinations, setExaminations] = useState<any[]>([]);
  const [selectedBatchId, setSelectedBatchId] = useState('');
  const [selectedExamId, setSelectedExamId] = useState('');
  const [targetModule, setTargetModule] = useState('STUDENTS');

  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [analysisResult, setAnalysisResult] = useState<any>(null);
  const [mapping, setMapping] = useState<Record<string, string>>({});

  const loadData = async () => {
    const [fRes, bRes, eRes] = await Promise.all([
      fetch('/api/v1/file-automation', { cache: 'no-store' }),
      fetch('/api/v1/batches', { cache: 'no-store' }),
      fetch('/api/v1/examinations', { cache: 'no-store' }),
    ]);
    if (fRes.ok) setHistory(await fRes.json());
    if (bRes.ok) {
      const bJson = await bRes.json();
      setBatches(bJson.batches || []);
      if (!selectedBatchId && bJson.batches?.[0]) setSelectedBatchId(bJson.batches[0].id);
    }
    if (eRes.ok) {
      const eJson = await eRes.json();
      setExaminations(eJson.examinations || []);
      if (!selectedExamId && eJson.examinations?.[0]) setSelectedExamId(eJson.examinations[0].id);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleAnalyzeUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/v1/file-automation', { method: 'POST', body: fd });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setAnalysisResult(json);
      setTargetModule(json.analysis?.detectedModule || 'STUDENTS');
      setMapping(json.analysis?.suggestedMapping || {});
      toast.success(isBangla ? 'ফাইল বিশ্লেষণ ও প্রিভিউ সম্পন্ন!' : 'File recognized and preview generated!');
      await loadData();
    } catch (err: any) {
      toast.error(err.message || 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const handleConvertOnly = async () => {
    if (!analysisResult?.upload?.id) return;
    const res = await fetch('/api/v1/file-automation', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'convert_only', fileUploadId: analysisResult.upload.id }),
    });
    const json = await res.json();
    if (res.ok) {
      toast.success(json.message);
      window.location.href = json.downloadUrl;
      await loadData();
    }
  };

  const handleConvertAndImport = async () => {
    if (!analysisResult?.upload?.id) return;
    const res = await fetch('/api/v1/file-automation', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'convert_and_import',
        fileUploadId: analysisResult.upload.id,
        targetModule,
        batchId: selectedBatchId,
        examinationId: selectedExamId,
        mapping,
      }),
    });
    const json = await res.json();
    if (res.ok) {
      toast.success(`Imported: ${json.job.insertedCount} | Duplicates skipped: ${json.job.duplicateCount}`);
      await loadData();
    } else toast.error(json.error || 'Import failed');
  };

  return (
    <DashboardShell>
      <div className="space-y-6">
        <div className="glass-3d-bento rounded-[26px] p-5 shadow-xs flex items-center gap-4">
          <Iconly3DBadge name="upload" tone="emerald" size="lg" floating />
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              {isBangla ? 'ইউনিভার্সাল স্মার্ট ফাইল আপলোড ও PDF-to-Excel অটোমেশন' : 'Universal Smart File Upload & PDF-to-Excel Automation'}
            </h1>
            <p className="text-xs text-slate-500">
              {isBangla
                ? 'XLSX, XLS, CSV, PDF, DOCX, PPTX ও ইমেজ আপলোড • অটো মডিউল ও কলাম ম্যাপিং • Convert Only (ডাটাবেজ ছাড়া) বনাম Convert & Import + রোলব্যাক।'
                : 'Auto-recognition, PDF-to-Excel conversion, field mapping preview, Convert Only vs Convert & Import, duplicate checks & safe rollback.'}
            </p>
          </div>
        </div>

        {/* Upload Card */}
        <form onSubmit={handleAnalyzeUpload} className="glass-3d-bento rounded-[26px] p-6 shadow-xs space-y-4">
          <h2 className="text-base font-bold text-slate-900">{isBangla ? '১. ফাইল আপলোড ও স্বয়ংক্রিয় শনাক্তকরণ' : '1. Upload File for Automatic Recognition'}</h2>
          <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center">
            <input
              type="file"
              accept=".xlsx,.xls,.csv,.pdf,.docx,.pptx,.jpg,.jpeg,.png"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              required
              className="flex-1 text-xs border border-slate-200 rounded-xl p-2.5 bg-[#F3F7F5]"
            />
            <button
              type="submit"
              disabled={uploading}
              className="px-5 py-2.5 rounded-xl bg-[#13884D] text-white text-xs font-bold hover:bg-[#0F7642] cursor-pointer disabled:opacity-60"
            >
              {uploading ? 'Analyzing...' : isBangla ? 'ফাইল বিশ্লেষণ করুন' : 'Analyze & Preview'}
            </button>
          </div>
        </form>

        {/* Preview & Mapping Panel */}
        {analysisResult && (
          <div className="glass-3d-bento rounded-[26px] border-2 border-[#13884D] p-6 shadow-xs space-y-4">
            <div className="flex flex-wrap justify-between items-center gap-3">
              <div>
                <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-[#EDF7F2] text-[#13884D]">
                  Detected Type: {analysisResult.analysis.fileType} • Suggested Module: {analysisResult.analysis.detectedModule}
                </span>
                <h3 className="text-base font-bold text-slate-900 mt-1">
                  Preview ({d(analysisResult.analysis.totalRows)} rows extracted)
                </h3>
              </div>
              <div className="flex flex-wrap gap-2 items-center">
                <select
                  value={targetModule}
                  onChange={(e) => setTargetModule(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold bg-white"
                >
                  <option value="STUDENTS">{isBangla ? 'শিক্ষার্থী (STUDENTS)' : 'Module: STUDENTS'}</option>
                  <option value="RESULTS">{isBangla ? 'পরীক্ষার ফলাফল (RESULTS - DRAFT)' : 'Module: RESULTS (DRAFT)'}</option>
                  <option value="ROUTINES">{isBangla ? 'ক্লাস রুটিন (ROUTINES - DRAFT)' : 'Module: ROUTINES (DRAFT)'}</option>
                </select>
                {targetModule === 'RESULTS' ? (
                  <select
                    value={selectedExamId}
                    onChange={(e) => setSelectedExamId(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                  >
                    {examinations.map((ex) => (
                      <option key={ex.id} value={ex.id}>{ex.name}</option>
                    ))}
                  </select>
                ) : (
                  <select value={selectedBatchId} onChange={(e) => setSelectedBatchId(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white">
                    {batches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                  </select>
                )}
                <button type="button" onClick={handleConvertOnly} className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 text-xs font-bold cursor-pointer">
                  Option A: Convert Only (Download Excel)
                </button>
                <button type="button" onClick={handleConvertAndImport} className="px-4 py-2 rounded-xl bg-[#13884D] text-white text-xs font-bold cursor-pointer">
                  Option B: Convert & Import
                </button>
              </div>
            </div>

            {analysisResult.analysis.uncertainFlags?.length > 0 && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 font-semibold">
                {analysisResult.analysis.uncertainFlags.join(' | ')}
              </div>
            )}

            {/* Column Mapping */}
            {analysisResult.analysis.headers?.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                {analysisResult.analysis.headers.map((h: string) => (
                  <div key={h} className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                    <span className="font-bold text-slate-700 block truncate">{h}</span>
                    <select
                      value={mapping[h] || ''}
                      onChange={(e) => setMapping({ ...mapping, [h]: e.target.value })}
                      className="w-full px-2 py-1 rounded-lg border border-slate-200 bg-white"
                    >
                      <option value="">-- Ignore --</option>
                      <option value="fullName">fullName</option>
                      <option value="studentIdNumber">studentIdNumber / Roll</option>
                      <option value="phone">phone</option>
                      <option value="email">email</option>
                      <option value="educationBackground">educationBackground</option>
                      <option value="writtenMarks">writtenMarks</option>
                      <option value="practicalMarks">practicalMarks</option>
                      <option value="vivaMarks">vivaMarks</option>
                      <option value="marksObtained">marksObtained (Total)</option>
                      <option value="subjectName">subjectName (Routine)</option>
                      <option value="sessionDate">sessionDate (Routine)</option>
                      <option value="startTime">startTime (Routine)</option>
                      <option value="endTime">endTime (Routine)</option>
                      <option value="room">room (Routine)</option>
                      <option value="topic">topic (Routine)</option>
                    </select>
                  </div>
                ))}
              </div>
            )}

            {/* Preview Table */}
            <div className="overflow-x-auto max-h-60 border border-slate-200 rounded-xl">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#F3F7F5]">
                  <tr>
                    {(analysisResult.analysis.headers || []).map((h: string) => (
                      <th key={h} className="p-2">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(analysisResult.analysis.previewRows || []).map((row: any, i: number) => (
                    <tr key={i}>
                      {(analysisResult.analysis.headers || []).map((h: string) => (
                        <td key={h} className="p-2">{String(row[h] ?? '')}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Import History & Rollback */}
        <div className="glass-3d-bento rounded-[26px] p-5 shadow-xs space-y-3">
          <h2 className="text-base font-bold text-slate-900">{isBangla ? 'ইমপোর্ট ইতিহাস ও রোলব্যাক' : 'Import Jobs & Safe Rollback'}</h2>
          {(history.jobs || []).map((j: any) => (
            <div key={j.id} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap justify-between items-center gap-2 text-xs">
              <div>
                <strong className="text-slate-900">{j.filename}</strong> ({j.mode} • {j.status})
                <p className="text-slate-500">
                  Total: {d(j.totalRows)} | Inserted: {d(j.insertedCount)} | Duplicates: {d(j.duplicateCount)} | Errors: {d(j.errorCount)}
                </p>
              </div>
              {j.mode === 'CONVERT_AND_IMPORT' && j.status === 'COMPLETED' && (
                <button
                  type="button"
                  onClick={async () => {
                    const res = await fetch('/api/v1/file-automation', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ action: 'rollback_import', importJobId: j.id }),
                    });
                    if (res.ok) {
                      toast.success('Import rolled back safely!');
                      await loadData();
                    }
                  }}
                  className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-bold cursor-pointer"
                >
                  Rollback Import
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </DashboardShell>
  );
}
