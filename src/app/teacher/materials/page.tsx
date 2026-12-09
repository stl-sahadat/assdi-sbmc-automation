'use client';

import React, { useEffect, useRef, useState } from 'react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { BrandedSelect } from '@/components/ui/BrandedSelect';
import { useLanguage } from '@/contexts/LanguageContext';
import toast from 'react-hot-toast';

export default function TeacherMaterialsPage() {
  const { isBangla, d } = useLanguage();
  const [materials, setMaterials] = useState<any[]>([]);
  const [subjects, setSubjects] = useState<any[]>([]);
  const [batches, setBatches] = useState<any[]>([]);

  const [title, setTitle] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [targetGroup, setTargetGroup] = useState('ALL');
  const [files, setFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadAll = async () => {
    const mRes = await fetch('/api/v1/materials', { cache: 'no-store' });
    if (mRes.ok) {
      const mJson = await mRes.json();
      setMaterials(mJson.materials || []);
      setSubjects(mJson.subjects || []);
      setBatches(mJson.batches || []);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleFilesSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files || []);
    if (picked.length === 0) return;
    setFiles((prev) => [...prev, ...picked]);
    e.target.value = '';
  };

  const handleUploadMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (files.length === 0 || !title.trim() || !subjectId) {
      toast.error(isBangla ? 'শিরোনাম, বিষয় এবং অন্তত একটি ফাইল দিন।' : 'Title, subject and at least one file required.');
      return;
    }
    setUploading(true);
    try {
      const primaryBatchId = batches[0]?.id || '';
      let okCount = 0;
      for (let i = 0; i < files.length; i++) {
        const f = files[i];
        const fd = new FormData();
        fd.append('file', f);
        fd.append('title', files.length > 1 ? `${title.trim()} (${i + 1})` : title.trim());
        fd.append('subjectId', subjectId);
        if (primaryBatchId && targetGroup !== 'ALL') fd.append('batchId', primaryBatchId);
        fd.append('level', targetGroup);
        const res = await fetch('/api/v1/materials', { method: 'POST', body: fd });
        if (res.ok) okCount++;
      }
      if (okCount > 0) {
        toast.success(
          isBangla
            ? `${d(okCount)}টি পাঠ্য উপকরণ আপলোড সম্পন্ন!`
            : `${okCount} study material(s) uploaded!`
        );
        setTitle('');
        setFiles([]);
        await loadAll();
      } else {
        toast.error(isBangla ? 'আপলোড করা যায়নি।' : 'Upload failed');
      }
    } finally {
      setUploading(false);
    }
  };

  const groupBadge = (lv?: string) => {
    if (!lv || lv === 'ALL' || lv === 'LEVEL_1') return '';
    if (lv === 'BATCH_39') return 'SBMC 39';
    if (lv === 'BATCH_40') return 'SBMC 40';
    if (lv === 'BATCH_41') return 'SBMC 41';
    if (lv === 'CREATIVE_A') return 'Creative A (39-41)';
    if (lv === 'CREATIVE_B') return 'Creative B (39-41)';
    if (lv === 'BUSINESS') return 'Business (39-41)';
    return lv;
  };

  return (
    <DashboardShell>
      <div className="space-y-5 max-w-4xl mx-auto">
        {/* Upload Material */}
        <div className="glass-3d-bento rounded-[26px] p-5 shadow-xs space-y-4">
          <h2 className="text-sm sm:text-base font-extrabold text-[#0B4D2C]">
            {isBangla ? 'নতুন পড়াশোনার উপকরণ আপলোড করুন' : 'Upload Study Material'}
          </h2>
          <form onSubmit={handleUploadMaterial} className="space-y-3 text-xs">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              placeholder={isBangla ? 'উপকরণের শিরোনাম (যেমন: লেকচার শিট ১)' : 'Material title'}
              className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-200 bg-white outline-none focus:border-[#0B4D2C]"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <BrandedSelect
                value={subjectId}
                onChange={setSubjectId}
                ariaLabel={isBangla ? 'বিষয় নির্বাচন' : 'Select Subject'}
                options={[
                  { value: '', label: isBangla ? 'বিষয় নির্বাচন করুন' : 'Select Subject' },
                  ...subjects.map((s) => ({ value: s.id, label: isBangla ? s.nameBn || s.name : s.name })),
                ]}
              />
              <BrandedSelect
                value={targetGroup}
                onChange={setTargetGroup}
                ariaLabel={isBangla ? 'সকল ব্যাচ' : 'All Batches'}
                options={[
                  { value: 'ALL', label: isBangla ? 'সকল ব্যাচ' : 'All Batches' },
                  { value: 'BATCH_39', label: 'SBMC 39' },
                  { value: 'BATCH_40', label: 'SBMC 40' },
                  { value: 'BATCH_41', label: 'SBMC 41' },
                  { value: 'CREATIVE_A', label: 'Creative A (39-41)' },
                  { value: 'CREATIVE_B', label: 'Creative B (39-41)' },
                  { value: 'BUSINESS', label: 'Business (39-41)' },
                ]}
              />
            </div>

            {/* Clean White Multi-File Upload Box */}
            <div className="space-y-2">
              <input
                ref={fileInputRef}
                type="file"
                multiple
                onChange={handleFilesSelected}
                className="hidden"
              />
              <div
                onClick={() => fileInputRef.current?.click()}
                className="w-full px-3.5 py-2 rounded-xl border border-emerald-200 bg-white hover:border-[#0B4D2C] transition flex items-center justify-between gap-2 cursor-pointer"
              >
                <span className="text-xs text-slate-600 font-semibold truncate">
                  {isBangla ? 'ফাইল নির্বাচন করুন' : 'Choose file(s)'}
                </span>
                <span className="px-3 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-[#0B4D2C] text-[11px] font-bold shrink-0">
                  {isBangla ? '+ আপলোড ফাইল' : '+ Upload File'}
                </span>
              </div>

              {files.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {files.map((f, idx) => (
                    <div
                      key={`${f.name}-${idx}`}
                      className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white border border-emerald-200 text-[#0B4D2C] font-bold"
                    >
                      <span className="truncate max-w-[180px]">{f.name}</span>
                      <button
                        type="button"
                        onClick={() => setFiles((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-rose-600 font-black hover:text-rose-800 cursor-pointer"
                        aria-label="Remove file"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={uploading}
              className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-[#0B4D2C] text-white font-bold hover:bg-[#13884D] cursor-pointer disabled:opacity-50"
            >
              {uploading ? (isBangla ? 'আপলোড হচ্ছে...' : 'Uploading...') : isBangla ? 'আপলোড করুন' : 'Upload Material'}
            </button>
          </form>
        </div>

        {/* Uploaded Materials List */}
        <div className="glass-3d-bento rounded-[26px] p-5 shadow-xs space-y-3">
          <h2 className="text-sm sm:text-base font-extrabold text-[#0B4D2C]">
            {isBangla ? `আপলোডকৃত উপকরণ (${d(materials.length)}টি)` : `Uploaded Materials (${materials.length})`}
          </h2>
          {materials.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center bg-[#F3F7F5] rounded-xl">
              {isBangla ? 'এখনো কোনো পাঠ্য উপকরণ আপলোড করা হয়নি।' : 'No study materials uploaded yet.'}
            </p>
          ) : (
            <div className="space-y-2">
              {materials.map((m) => (
                <div key={m.id} className="p-3.5 rounded-2xl bg-[#F3F7F5] border border-emerald-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-extrabold text-slate-900 truncate">{m.title}</span>
                      {groupBadge(m.level) && (
                        <span className="px-2 py-0.5 rounded-full bg-white border border-emerald-200 text-[#0B4D2C] text-[10px] font-bold">
                          {groupBadge(m.level)}
                        </span>
                      )}
                      {m.isArchived && (
                        <span className="px-2 py-0.5 rounded-full bg-slate-200 text-slate-600 text-[10px] font-bold">ARCHIVED</span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {isBangla ? m.subject?.nameBn || m.subject?.name : m.subject?.name} • {m.fileName}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <a
                      href={`/api/v1/materials?download=${m.id}`}
                      className="px-3 py-1.5 rounded-xl bg-white border border-emerald-200 text-[#0B4D2C] font-bold hover:bg-emerald-50"
                    >
                      {isBangla ? 'ডাউনলোড' : 'Download'}
                    </a>
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await fetch('/api/v1/materials', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ action: m.isArchived ? 'restore' : 'archive', id: m.id }),
                        });
                        if (res.ok) {
                          toast.success(m.isArchived ? 'Restored' : 'Archived');
                          await loadAll();
                        }
                      }}
                      className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-slate-700 font-bold hover:bg-slate-100 cursor-pointer"
                    >
                      {m.isArchived ? (isBangla ? 'রিস্টোর' : 'Restore') : (isBangla ? 'আর্কাইভ' : 'Archive')}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </DashboardShell>
  );
}
