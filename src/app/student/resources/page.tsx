'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { Iconly3DBadge, IconlyVector } from '@/components/icons/IconlyPro';
import { BrandedSelect } from '@/components/ui/BrandedSelect';
import { useLanguage } from '@/contexts/LanguageContext';

export default function StudentResourcesPage() {
  const { isBangla, d } = useLanguage();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [selectedSubjectId, setSelectedSubjectId] = useState('ALL');

  const loadAll = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/v1/dashboard', { cache: 'no-store' });
      if (res.ok) setData(await res.json());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const subjects = useMemo(() => data?.subjects || [], [data]);
  const materials = useMemo(() => {
    const all = data?.materials || [];
    if (selectedSubjectId === 'ALL') return all;
    return all.filter((m: any) => m.subjectId === selectedSubjectId);
  }, [data, selectedSubjectId]);

  const subjectOptions = useMemo(
    () => [
      { value: 'ALL', label: isBangla ? 'সকল বিষয় / ক্লাস' : 'All Subjects / Classes' },
      ...subjects.map((s: any) => ({
        value: s.id,
        label: isBangla ? s.nameBn || s.name : s.name,
      })),
    ],
    [subjects, isBangla]
  );

  return (
    <DashboardShell>
      <div className="space-y-4 max-w-4xl mx-auto">
        <div className="glass-3d-bento rounded-[26px] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <Iconly3DBadge name="book" tone="emerald" size="md" />
            <h1 className="text-base sm:text-xl font-extrabold text-[#0B4D2C]">
              {isBangla ? 'পড়াশোনার উপকরণ' : 'Study Materials'}
            </h1>
          </div>

          <div className="w-full sm:w-64">
            <BrandedSelect
              value={selectedSubjectId}
              onChange={setSelectedSubjectId}
              ariaLabel={isBangla ? 'বিষয় বা ক্লাস নির্বাচন করুন' : 'Select Subject or Class'}
              placeholder={isBangla ? 'ক্লাস / বিষয় নির্বাচন করুন' : 'Select Class / Subject'}
              options={subjectOptions}
            />
          </div>
        </div>

        <div className="glass-3d-bento rounded-[26px] p-5 space-y-3">
          <h2 className="text-sm font-extrabold text-[#0B4D2C] flex items-center gap-2">
            <IconlyVector name="book" size={17} className="text-[#13884D]" />
            <span>
              {isBangla
                ? `স্টাডি ম্যাটেরিয়াল (${d(materials.length)}টি)`
                : `Study Materials (${materials.length})`}
            </span>
          </h2>

          {loading ? (
            <p className="text-xs text-slate-500 py-8 text-center">{isBangla ? 'লোড হচ্ছে...' : 'Loading...'}</p>
          ) : materials.length === 0 ? (
            <p className="text-xs text-slate-500 py-8 text-center bg-[#F3F7F5] rounded-xl">
              {isBangla
                ? 'এই বিষয়ের জন্য এখনো কোনো পড়াশোনার উপকরণ আপলোড করা হয়নি।'
                : 'No study materials uploaded for this class yet.'}
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {materials.map((m: any) => (
                <div
                  key={m.id}
                  className="p-3.5 rounded-2xl bg-[#F3F7F5] border border-emerald-100 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-xs font-extrabold text-slate-900 truncate">{m.title}</p>
                    <p className="text-[11px] text-[#0B4D2C] font-semibold truncate">
                      {isBangla ? m.subject?.nameBn || m.subject?.name : m.subject?.name}
                      {m.uploadedBy?.fullName ? ` • ${m.uploadedBy.fullName}` : ''}
                    </p>
                    <p className="text-[10.5px] text-slate-500 font-numeric">
                      {m.fileType || 'FILE'}
                      {m.uploadedAt ? ` • ${d(new Date(m.uploadedAt).toISOString().slice(0, 10))}` : ''}
                    </p>
                  </div>
                  <a
                    href={`/api/v1/materials?download=${m.id}`}
                    className="px-3.5 py-2 rounded-xl bg-[#0B4D2C] text-white text-[11px] font-bold hover:bg-[#13884D] shrink-0"
                  >
                    {isBangla ? 'ডাউনলোড' : 'Download'}
                  </a>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </DashboardShell>
  );
}
