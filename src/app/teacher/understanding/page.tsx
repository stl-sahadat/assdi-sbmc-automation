'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { AppModal } from '@/components/ui/AppModal';
import { BrandedSelect } from '@/components/ui/BrandedSelect';
import { BrandedDatePicker } from '@/components/ui/BrandedCalendar';
import { getDawahGroupKey, inferRollBatchNumber } from '@/lib/group-labels';
import { useLanguage } from '@/contexts/LanguageContext';

export default function TeacherUnderstandingPage() {
  const { isBangla, d } = useLanguage();
  const [records, setRecords] = useState<any[]>([]);
  const [subjects, setSubjects] = useState<any[]>([]);
  const [batches, setBatches] = useState<any[]>([]);
  const [subjectSummary, setSubjectSummary] = useState<any[]>([]);
  const [lowThreshold, setLowThreshold] = useState(50);
  const [loading, setLoading] = useState(true);

  const [subjectFilter, setSubjectFilter] = useState('ALL');
  const [subOptionFilter, setSubOptionFilter] = useState<'ALL' | 'LEVEL_1' | 'LEVEL_2' | 'ALEM' | 'GENERAL'>('ALL');
  const [batchFilter, setBatchFilter] = useState('ALL');
  const [dateFilter, setDateFilter] = useState(() => new Date().toISOString().slice(0, 10));
  const [onlyLow, setOnlyLow] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedRecord, setSelectedRecord] = useState<any>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const sid = new URLSearchParams(window.location.search).get('subjectId');
      if (sid) setSubjectFilter(sid);
    }
  }, []);

  useEffect(() => {
    setLoading(true);
    fetch('/api/v1/understanding', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (!json) return;
        setRecords(json.records || []);
        setSubjects(json.subjects || []);
        setBatches(json.batches || []);
        setSubjectSummary(json.subjectSummary || []);
        setLowThreshold(json.lowThreshold ?? 50);
      })
      .finally(() => setLoading(false));
  }, []);

  const selectedSubjectObj = useMemo(
    () => subjects.find((s) => s.id === subjectFilter) || null,
    [subjects, subjectFilter]
  );

  const subOptionMode = useMemo(() => {
    if (!selectedSubjectObj) return null;
    const hay = `${selectedSubjectObj.code || ''} ${selectedSubjectObj.department || ''} ${selectedSubjectObj.name || ''}`.toLowerCase();
    if (hay.includes('eng') || hay.includes('spoken')) return 'ENGLISH';
    if (hay.includes('dawah') || hay.includes('দাওয়াহ')) return 'DAWAH';
    return null;
  }, [selectedSubjectObj]);

  useEffect(() => {
    setSubOptionFilter('ALL');
  }, [subjectFilter]);

  const batchGroupOptions = useMemo(() => {
    const rollSet = new Set<string>();
    for (const b of batches) {
      for (const rb of b.rollBatches || []) {
        rollSet.add(String(rb.batchNumber));
      }
    }
    const rollOpts = (rollSet.size > 0 ? Array.from(rollSet).sort((a, b) => Number(a) - Number(b)) : ['39', '40', '41']).map((num) => ({
      value: `ROLL:${num}`,
      label: `SBMC ${num}`,
    }));
    return [
      { value: 'ALL', label: isBangla ? 'সকল ব্যাচ ও বিভাগ' : 'All Batches & Groups' },
      ...rollOpts,
      { value: 'TRACK:CREATIVE_A', label: 'Creative A (39-41)' },
      { value: 'TRACK:CREATIVE_B', label: 'Creative B (39-41)' },
      { value: 'TRACK:BUSINESS', label: 'Business (39-41)' },
    ];
  }, [batches, isBangla, d]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return records.filter((r) => {
      if (subjectFilter !== 'ALL' && r.subjectId !== subjectFilter) return false;
      if (dateFilter) {
        const recDate = new Date(r.lastUpdatedAt).toISOString().slice(0, 10);
        if (recDate !== dateFilter) return false;
      }
      if (batchFilter.startsWith('ROLL:')) {
        const targetRoll = batchFilter.slice(5);
        if (inferRollBatchNumber(r.student?.studentIdNumber) !== targetRoll) return false;
      } else if (batchFilter.startsWith('TRACK:')) {
        const targetTrack = batchFilter.slice(6);
        if (r.student?.trackGroup !== targetTrack) return false;
      }
      if (subOptionFilter === 'LEVEL_1' || subOptionFilter === 'LEVEL_2') {
        if (r.student?.level !== subOptionFilter) return false;
      } else if (subOptionFilter === 'ALEM' || subOptionFilter === 'GENERAL') {
        if (getDawahGroupKey(r.student?.educationBackground) !== subOptionFilter) return false;
      }
      if (onlyLow && r.understandingPercentage >= lowThreshold) return false;
      if (q) {
        const hay = `${r.student?.studentIdNumber || ''} ${r.student?.user?.fullName || ''} ${r.notes || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [records, subjectFilter, dateFilter, batchFilter, subOptionFilter, onlyLow, lowThreshold, search]);

  const lowCount = records.filter((r) => r.understandingPercentage < lowThreshold).length;

  return (
    <DashboardShell>
      <div className="space-y-5 max-w-6xl mx-auto">
        <div className="glass-3d-bento rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold text-[#0B4D2C]">
                {isBangla
                  ? `আপনার নির্ধারিত বিষয় (${d(subjects.length)}টি) • ${dateFilter ? `তারিখ: ${d(dateFilter)}` : 'সকল তারিখ'} • কম বোঝা: ${d(lowCount)} জন`
                  : `Assigned Subjects (${subjects.length}) • ${dateFilter || 'All Dates'} • Low: ${lowCount}`}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setOnlyLow((v) => !v)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition cursor-pointer self-start sm:self-center ${
              onlyLow
                ? 'bg-rose-600 text-white border-rose-600'
                : 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
            }`}
          >
            {isBangla ? `কম বোঝা (<${d(lowThreshold)}%): ${d(lowCount)}` : `Low (<${lowThreshold}%): ${lowCount}`}
          </button>
        </div>

        {/* Assigned Subject Chips */}
        {subjectSummary.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
            {subjectSummary.map((s) => {
              const active = subjectFilter === s.subjectId;
              return (
                <button
                  key={s.subjectId}
                  type="button"
                  onClick={() => setSubjectFilter(active ? 'ALL' : s.subjectId)}
                  className={`p-3 rounded-2xl border text-left transition cursor-pointer ${
                    active
                      ? 'bg-[#0B4D2C] text-white border-[#0B4D2C]'
                      : 'glass-3d-bento border-emerald-100 hover:border-emerald-300'
                  }`}
                >
                  <p className={`text-[11px] font-bold truncate ${active ? 'text-emerald-100' : 'text-slate-600'}`}>
                    {isBangla ? s.subjectNameBn || s.subjectName : s.subjectName}
                  </p>
                  <div className="flex items-baseline justify-between mt-1">
                    <span className={`text-lg font-black font-numeric ${active ? 'text-white' : 'text-[#0B4D2C]'}`}>
                      {s.averagePercent !== null ? `${d(s.averagePercent)}%` : '—'}
                    </span>
                    <span className={`text-[10px] font-numeric ${active ? 'text-emerald-100' : 'text-slate-500'}`}>
                      {d(s.responsesIncluded ?? 0)} {isBangla ? 'জন' : 'resp'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {/* Filters with Date (default Today), Batch/Track, Subject & English/Dawah Sub-Options */}
        <div className="glass-3d-bento rounded-2xl p-4 space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={isBangla ? 'রোল, নাম বা নোট খুঁজুন...' : 'Search roll, name or notes...'}
              className="px-3.5 py-2.5 rounded-xl border border-emerald-200 bg-white outline-none focus:border-[#0B4D2C]"
            />
            <BrandedSelect
              value={batchFilter}
              onChange={setBatchFilter}
              ariaLabel={isBangla ? 'ব্যাচ ও বিভাগ' : 'Batch & Group'}
              options={batchGroupOptions}
            />
            <BrandedSelect
              value={subjectFilter}
              onChange={setSubjectFilter}
              ariaLabel={isBangla ? 'বিষয়' : 'Subject'}
              options={[
                { value: 'ALL', label: isBangla ? 'আমার সকল বিষয়' : 'All My Subjects' },
                ...subjects.map((s) => {
                  const hay = `${s.code || ''} ${s.department || ''}`.toLowerCase();
                  const hasSub = hay.includes('eng') || hay.includes('dawah');
                  const baseLabel = isBangla ? s.nameBn || s.name : s.name;
                  return { value: s.id, label: hasSub ? `${baseLabel} ▸` : baseLabel };
                }),
              ]}
            />
            <div className="flex items-center gap-1.5">
              <div className="flex-1">
                <BrandedDatePicker value={dateFilter} onChange={(val) => setDateFilter(val || '')} />
              </div>
              {dateFilter ? (
                <button
                  type="button"
                  onClick={() => setDateFilter('')}
                  className="px-2.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-[#0B4D2C] font-bold whitespace-nowrap cursor-pointer"
                >
                  {isBangla ? 'সব' : 'All'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setDateFilter(new Date().toISOString().slice(0, 10))}
                  className="px-2.5 py-2.5 rounded-xl bg-[#0B4D2C] text-white font-bold whitespace-nowrap cursor-pointer"
                >
                  {isBangla ? 'আজ' : 'Today'}
                </button>
              )}
            </div>
          </div>

          {/* Side / Flyout Sub-Options for English (Level 1/2) & Dawah (Alem/General) */}
          {subOptionMode === 'ENGLISH' && (
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-emerald-100">
              <span className="font-bold text-[#0B4D2C]">
                {isBangla ? 'ইংলিশ লেভেল নির্বাচন করুন:' : 'English Level:'}
              </span>
              {(
                [
                  { id: 'ALL', bn: 'সকল লেভেল', en: 'All Levels' },
                  { id: 'LEVEL_1', bn: 'লেভেল ১', en: 'Level 1' },
                  { id: 'LEVEL_2', bn: 'লেভেল ২', en: 'Level 2' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSubOptionFilter(opt.id)}
                  className={`px-3 py-1 rounded-full font-bold border cursor-pointer transition ${
                    subOptionFilter === opt.id
                      ? 'bg-[#0B4D2C] text-white border-[#0B4D2C]'
                      : 'bg-white text-[#0B4D2C] border-emerald-200 hover:bg-emerald-50'
                  }`}
                >
                  {isBangla ? opt.bn : opt.en}
                </button>
              ))}
            </div>
          )}

          {subOptionMode === 'DAWAH' && (
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-emerald-100">
              <span className="font-bold text-[#0B4D2C]">
                {isBangla ? 'দাওয়াহ গ্রুপ নির্বাচন করুন:' : 'Dawah Group:'}
              </span>
              {(
                [
                  { id: 'ALL', bn: 'আলেম ও জেনারেল (সব)', en: 'All Groups' },
                  { id: 'ALEM', bn: 'আলেম (কওমি/আলিয়া)', en: 'Alem (Qawmi/Aliya)' },
                  { id: 'GENERAL', bn: 'জেনারেল', en: 'General' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSubOptionFilter(opt.id)}
                  className={`px-3 py-1 rounded-full font-bold border cursor-pointer transition ${
                    subOptionFilter === opt.id
                      ? 'bg-[#0B4D2C] text-white border-[#0B4D2C]'
                      : 'bg-white text-[#0B4D2C] border-emerald-200 hover:bg-emerald-50'
                  }`}
                >
                  {isBangla ? opt.bn : opt.en}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Student Understanding Cards */}
        {loading ? (
          <div className="glass-3d-bento rounded-2xl p-8 text-center text-xs text-slate-500">
            {isBangla ? 'তথ্য লোড হচ্ছে...' : 'Loading understanding records...'}
          </div>
        ) : filtered.length === 0 ? (
          <div className="glass-3d-bento rounded-2xl p-8 text-center text-xs text-slate-500 space-y-2">
            <p>
              {dateFilter
                ? isBangla
                  ? `${d(dateFilter)} তারিখে কোনো রেকর্ড পাওয়া যায়নি। অন্য তারিখ নির্বাচন করুন অথবা "সব" চাপুন।`
                  : `No records for ${dateFilter}. Pick another date or click All.`
                : isBangla
                ? 'এই ফিল্টারে কোনো রেকর্ড পাওয়া যায়নি।'
                : 'No matching records found.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {filtered.map((rec) => {
              const isLow = rec.understandingPercentage < lowThreshold;
              return (
                <button
                  key={rec.id}
                  type="button"
                  onClick={() => setSelectedRecord(rec)}
                  className="glass-3d-bento rounded-2xl p-4 text-left hover:border-emerald-400 transition cursor-pointer space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-slate-900 truncate">
                        {rec.student?.studentIdNumber} — {rec.student?.user?.fullName}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {isBangla ? rec.subject?.nameBn || rec.subject?.name : rec.subject?.name} • {rec.batch?.name}
                      </p>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-full text-xs font-black font-numeric shrink-0 ${
                        isLow ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-[#0B4D2C]'
                      }`}
                    >
                      {d(rec.understandingPercentage)}%
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${isLow ? 'bg-rose-500' : 'bg-[#13884D]'}`}
                      style={{ width: `${rec.understandingPercentage}%` }}
                    />
                  </div>
                  {rec.notes ? (
                    <p className="text-[11px] text-slate-600 line-clamp-2 bg-[#F3F7F5] rounded-xl p-2">
                      {rec.notes}
                    </p>
                  ) : null}
                  <p className="text-[10px] font-bold text-[#13884D]">
                    {isBangla ? 'ইতিহাস ও বিস্তারিত দেখতে ট্যাপ করুন →' : 'Tap for history & details →'}
                  </p>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Understanding History Popup */}
      <AppModal
        open={Boolean(selectedRecord)}
        onClose={() => setSelectedRecord(null)}
        title={selectedRecord ? `${selectedRecord.student?.studentIdNumber} — ${selectedRecord.student?.user?.fullName}` : ''}
        subtitle={
          selectedRecord
            ? `${isBangla ? selectedRecord.subject?.nameBn || selectedRecord.subject?.name : selectedRecord.subject?.name} • ${selectedRecord.batch?.name}`
            : ''
        }
        maxWidthClass="max-w-lg"
      >
        {selectedRecord && (
          <div className="space-y-4 text-xs">
            <div className="p-3.5 rounded-2xl bg-[#F3F7F5] border border-emerald-100 flex items-center justify-between">
              <span className="font-bold text-slate-700">{isBangla ? 'বর্তমান বোঝার হার' : 'Current Understanding'}</span>
              <span className="text-xl font-black font-numeric text-[#0B4D2C]">{d(selectedRecord.understandingPercentage)}%</span>
            </div>
            {selectedRecord.notes && (
              <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200 space-y-1">
                <p className="font-bold text-amber-900">{isBangla ? 'শিক্ষার্থীর নোট:' : 'Student Note:'}</p>
                <p className="text-slate-700 leading-relaxed">{selectedRecord.notes}</p>
              </div>
            )}
            <div className="space-y-2">
              <p className="font-extrabold text-[#0B4D2C]">{isBangla ? 'পরিবর্তনের ইতিহাস:' : 'Update History:'}</p>
              {(selectedRecord.history || []).length === 0 ? (
                <p className="text-slate-500">{isBangla ? 'পূর্ববর্তী কোনো ইতিহাস নেই।' : 'No prior history.'}</p>
              ) : (
                <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                  {selectedRecord.history.map((h: any) => (
                    <div key={h.id} className="p-2.5 rounded-xl bg-white border border-emerald-100 flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-slate-800">{h.notes || (isBangla ? 'আপডেট' : 'Updated')}</p>
                        <p className="text-[10.5px] text-slate-500 font-numeric">
                          {new Date(h.recordedAt).toLocaleString()}
                        </p>
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-[#0B4D2C] font-black font-numeric shrink-0">
                        {d(h.percentage)}%
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </AppModal>
    </DashboardShell>
  );
}
