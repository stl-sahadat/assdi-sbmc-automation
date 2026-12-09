'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { FeedbackNavTabs } from '@/components/feedback/FeedbackNavTabs';
import { ThresholdSettingsModal } from '@/components/feedback/ThresholdSettingsModal';
import { BrandedSelect } from '@/components/ui/BrandedSelect';
import { AppModal } from '@/components/ui/AppModal';
import { AssignmentsSection } from '@/components/assignments/AssignmentsSection';
import {
  buildCoordinatorBatchOptions,
  DAWAH_GROUP_OPTIONS,
  ENGLISH_LEVEL_OPTIONS,
  getDawahGroupKey,
  inferCycleLabel,
  inferRollBatchNumber,
  TRACK_GROUP_OPTIONS,
} from '@/lib/group-labels';
import { useLanguage } from '@/contexts/LanguageContext';

export default function AdminFeedbackUnderstandingPage() {
  const { isBangla, d } = useLanguage();
  const [understandingData, setUnderstandingData] = useState<any>(null);
  const [questionsData, setQuestionsData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [batchFilter, setBatchFilter] = useState('ALL');
  const [subjectFilter, setSubjectFilter] = useState('ALL');
  const [onlyLowAlert, setOnlyLowAlert] = useState(false);

  const [selectedRecord, setSelectedRecord] = useState<any>(null);
  const [showThresholds, setShowThresholds] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [uRes, qRes] = await Promise.all([
        fetch('/api/v1/understanding', { cache: 'no-store' }),
        fetch('/api/v1/questions', { cache: 'no-store' }),
      ]);
      if (uRes.ok) setUnderstandingData(await uRes.json());
      if (qRes.ok) setQuestionsData(await qRes.json());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const threshold = understandingData?.lowThreshold ?? 50;
  const overdueHours = understandingData?.overdueHours ?? questionsData?.overdueHours ?? 24;
  const records = useMemo(() => understandingData?.records || [], [understandingData]);
  const subjects = useMemo(() => understandingData?.subjects || [], [understandingData]);
  const batches = useMemo(() => understandingData?.batches || [], [understandingData]);
  const questions = useMemo(() => questionsData?.questions || [], [questionsData]);

  const pendingQuestionsCount = useMemo(
    () =>
      questions.filter((q: any) =>
        ['SUBMITTED', 'AWAITING_TEACHER', 'REOPENED', 'FOLLOW_UP_REQUIRED'].includes(q.status)
      ).length,
    [questions]
  );
  const overdueQuestionsCount = useMemo(
    () => questions.filter((q: any) => q.isOverdue).length,
    [questions]
  );

  const activeCycle = useMemo(() => {
    const first = batches[0];
    return first ? inferCycleLabel(first.name, first.cycleLabel) : '39-41';
  }, [batches]);

  const batchOptions = useMemo(
    () =>
      buildCoordinatorBatchOptions(batches, {
        isBangla,
        allValue: 'ALL',
        allLabelBn: 'সকল ব্যাচ ও গ্রুপ',
        allLabelEn: 'All Batches & Groups',
      }),
    [batches, isBangla]
  );

  const subjectOptions = useMemo(() => {
    const regularSubjects = subjects
      .filter(
        (s: any) =>
          s.department !== 'English' &&
          s.department !== 'Dawah' &&
          !String(s.name || '').toLowerCase().includes('english') &&
          !String(s.name || '').toLowerCase().includes('dawah')
      )
      .map((s: any) => ({
        value: s.id,
        label: isBangla ? s.nameBn || s.name : s.name,
      }));

    return [
      { value: 'ALL', label: isBangla ? 'সকল বিষয়' : 'All Subjects' },
      ...regularSubjects,
      {
        value: 'group:ENGLISH',
        label: isBangla ? 'ইংলিশ (English)' : 'English',
        children: [
          { value: 'dept_level:ENGLISH:LEVEL_1', label: isBangla ? 'ইংলিশ — লেভেল ১' : 'English — Level 1' },
          { value: 'dept_level:ENGLISH:LEVEL_2', label: isBangla ? 'ইংলিশ — লেভেল ২' : 'English — Level 2' },
        ],
      },
      {
        value: 'group:DAWAH',
        label: isBangla ? 'দাওয়াহ (Dawah)' : 'Dawah',
        children: [
          { value: 'dept_dawah:DAWAH:GENERAL', label: isBangla ? 'দাওয়াহ — জেনারেল' : 'Dawah — General' },
          { value: 'dept_dawah:DAWAH:ALEM', label: isBangla ? 'দাওয়াহ — আলিয়া / আলেম' : 'Dawah — Aliya / Alem' },
        ],
      },
    ];
  }, [subjects, isBangla]);

  const filteredRecords = useMemo(() => {
    const q = search.trim().toLowerCase();
    return records.filter((r: any) => {
      if (batchFilter !== 'ALL') {
        const stBatchId = r.batchId || r.student?.batchId;
        if (batchFilter.startsWith('batch:')) {
          if (stBatchId !== batchFilter.slice(6)) return false;
        } else if (batchFilter.startsWith('roll:')) {
          const [, targetBId, prefix] = batchFilter.split(':');
          const stPrefix = inferRollBatchNumber(r.student?.studentIdNumber);
          if (stBatchId !== targetBId || stPrefix !== prefix) return false;
        } else if (batchFilter.startsWith('track:')) {
          if (r.student?.trackGroup !== batchFilter.slice(6)) return false;
        } else if (batchFilter.startsWith('level:')) {
          if (r.student?.level !== batchFilter.slice(6)) return false;
        } else if (batchFilter.startsWith('dawah:')) {
          if (getDawahGroupKey(r.student?.educationBackground) !== batchFilter.slice(6)) return false;
        } else if (stBatchId !== batchFilter) {
          return false;
        }
      }
      if (subjectFilter !== 'ALL') {
        if (subjectFilter.startsWith('dept_level:ENGLISH:')) {
          const targetLvl = subjectFilter.split(':')[2];
          const isEngSubj =
            r.subject?.department === 'English' ||
            String(r.subject?.name || '').toLowerCase().includes('english');
          if (!isEngSubj || r.student?.level !== targetLvl) return false;
        } else if (subjectFilter.startsWith('dept_dawah:DAWAH:')) {
          const targetDawah = subjectFilter.split(':')[2];
          const isDawahSubj =
            r.subject?.department === 'Dawah' ||
            String(r.subject?.name || '').toLowerCase().includes('dawah');
          if (!isDawahSubj || getDawahGroupKey(r.student?.educationBackground) !== targetDawah) {
            return false;
          }
        } else if (r.subjectId !== subjectFilter) {
          return false;
        }
      }
      if (onlyLowAlert && r.understandingPercentage >= threshold) {
        return false;
      }
      if (!q) return true;
      return (
        String(r.student?.studentIdNumber || '').toLowerCase().includes(q) ||
        String(r.student?.user?.fullName || '').toLowerCase().includes(q) ||
        String(r.subject?.nameBn || r.subject?.name || '').toLowerCase().includes(q)
      );
    });
  }, [records, batchFilter, subjectFilter, onlyLowAlert, threshold, search]);

  return (
    <DashboardShell>
      <div className="space-y-5">
        <FeedbackNavTabs
          totalResponses={records.length}
          belowThresholdCount={understandingData?.belowThresholdRecordsCount || 0}
          pendingQuestionsCount={pendingQuestionsCount}
          overdueQuestionsCount={overdueQuestionsCount}
          lowThreshold={threshold}
          overdueHours={overdueHours}
          onOpenThresholdSettings={() => setShowThresholds(true)}
        />

        {/* Subject-Wise Averages Bento Cards */}
        <div className="glass-3d-bento rounded-[26px] p-5 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-black text-slate-900 dark:text-white">
                {isBangla
                  ? 'বিষয়ভিত্তিক গড় পাঠ বোঝার হার (যে বিষয়ের কার্ডে ক্লিক করবেন তা নিচে ফিল্টার হবে)'
                  : 'Subject-Wise Average Understanding (Click card to filter)'}
              </h2>
              <p className="text-[11px] text-slate-500">
                {isBangla
                  ? 'এটি শিক্ষার্থীদের নিজস্ব পাঠ বোঝার হিসাব (পরীক্ষার নম্বর নয়); কেবল মতামত দেওয়া শিক্ষার্থীদের ভিত্তিতে গড় নির্ধারিত।'
                  : 'Self-reported student understanding (distinct from exam marks); calculated from respondents only.'}
              </p>
            </div>
            {subjectFilter !== 'ALL' && (
              <button
                type="button"
                onClick={() => setSubjectFilter('ALL')}
                className="px-3 py-1 rounded-xl bg-emerald-50 border border-emerald-200 text-[#0B4D2C] text-xs font-bold cursor-pointer"
              >
                {isBangla ? 'সব বিষয় দেখুন' : 'Reset Subject'}
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {(understandingData?.subjectSummary || []).map((s: any) => {
              const isSelected = subjectFilter === s.subjectId;
              const isLowAvg = s.averagePercent !== null && s.averagePercent < threshold;
              return (
                <button
                  key={s.subjectId}
                  type="button"
                  onClick={() =>
                    setSubjectFilter(isSelected ? 'ALL' : s.subjectId)
                  }
                  className={`text-left p-4 rounded-2xl border-2 transition cursor-pointer space-y-2 ${
                    isSelected
                      ? 'border-[#0B4D2C] bg-emerald-50/70 shadow-sm'
                      : 'glass-emerald-card-subtle border-emerald-200/80 hover:border-[#0B4D2C]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-black text-slate-900 dark:text-white">
                      {isBangla ? s.subjectNameBn || s.subjectName : s.subjectName}
                    </p>
                    <span
                      className={`text-lg font-black font-numeric ${
                        isLowAvg ? 'text-rose-600' : 'text-[#0B4D2C] dark:text-emerald-300'
                      }`}
                    >
                      {s.averagePercent !== null ? `${d(s.averagePercent)}%` : '—'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-bold">
                    <span className="text-slate-500 font-numeric">
                      {isBangla ? `${d(s.responsesIncluded)} জন রেসপন্স` : `${s.responsesIncluded} responses`}
                    </span>
                    {s.belowThresholdCount > 0 ? (
                      <span className="px-2 py-0.5 rounded-full bg-rose-50 border border-rose-200 text-rose-700 font-numeric">
                        {isBangla
                          ? `${d(s.belowThresholdCount)} জন <${d(threshold)}%`
                          : `${s.belowThresholdCount} below ${threshold}%`}
                      </span>
                    ) : (
                      <span className="text-[#0B4D2C]">
                        {isBangla ? 'সতর্কতা নেই' : 'Normal'}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Filters + Detailed Student Understanding Records Table */}
        <div className="glass-3d-bento rounded-[26px] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setOnlyLowAlert((prev) => !prev)}
                className={`px-3.5 py-2 rounded-xl font-bold border transition cursor-pointer ${
                  onlyLowAlert
                    ? 'bg-rose-600 text-white border-rose-600'
                    : 'bg-rose-50 border-rose-200 text-rose-700 hover:bg-rose-100'
                }`}
              >
                {isBangla
                  ? onlyLowAlert
                    ? `সব শিক্ষার্থী দেখুন (বর্তমানে <${d(threshold)}% ফিল্টার চালু)`
                    : `শুধু <${d(threshold)}% সতর্কতা শিক্ষার্থী (${d(understandingData?.belowThresholdRecordsCount || 0)} জন)`
                  : `Below ${threshold}% Alert Only`}
              </button>

              <div className="w-56">
                <BrandedSelect
                  ariaLabel="Filter by Batch or Group"
                  value={batchFilter}
                  onChange={setBatchFilter}
                  options={batchOptions}
                />
              </div>

              <div className="w-44">
                <BrandedSelect
                  ariaLabel="Filter by Subject"
                  value={subjectFilter}
                  onChange={setSubjectFilter}
                  options={subjectOptions}
                />
              </div>
            </div>

            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={isBangla ? 'রোল, নাম বা বিষয় খুঁজুন...' : 'Search roll, name or subject...'}
              className="w-full sm:w-60 px-3.5 py-2 rounded-xl border border-emerald-200 bg-white outline-none focus:border-[#0B4D2C]"
            />
          </div>

          {loading ? (
            <div className="p-8 text-center text-xs text-slate-500">
              {isBangla ? 'তথ্য লোড হচ্ছে...' : 'Loading understanding records...'}
            </div>
          ) : filteredRecords.length === 0 ? (
            <div className="p-8 rounded-2xl glass-emerald-card-subtle text-center text-xs text-slate-500">
              {isBangla
                ? 'এই ফিল্টারে কোনো শিক্ষার্থীর পাঠ বোঝার তথ্য পাওয়া যায়নি।'
                : 'No understanding records match your filter.'}
            </div>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-emerald-100 dark:border-slate-700">
              <table className="w-full text-xs text-left">
                <thead className="bg-emerald-50/80 dark:bg-emerald-950/50 text-[#0B4D2C] dark:text-emerald-200 font-extrabold">
                  <tr>
                    <th className="p-3">{isBangla ? 'রোল' : 'Roll'}</th>
                    <th className="p-3">{isBangla ? 'শিক্ষার্থীর নাম' : 'Student Name'}</th>
                    <th className="p-3">{isBangla ? 'ব্যাচ' : 'Batch'}</th>
                    <th className="p-3">{isBangla ? 'বিষয়' : 'Subject'}</th>
                    <th className="p-3">{isBangla ? 'বোঝার হার (%)' : 'Understanding'}</th>
                    <th className="p-3">{isBangla ? 'সর্বশেষ হালনাগাদ' : 'Updated'}</th>
                    <th className="p-3 text-right">{isBangla ? 'বিস্তারিত' : 'History'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-emerald-100/70 dark:divide-slate-800">
                  {filteredRecords.map((rec: any) => {
                    const isLow = rec.understandingPercentage < threshold;
                    return (
                      <tr
                        key={rec.id}
                        onClick={() => setSelectedRecord(rec)}
                        className={`cursor-pointer transition ${
                          isLow
                            ? 'bg-rose-50/55 hover:bg-rose-50'
                            : 'hover:bg-emerald-50/40'
                        }`}
                      >
                        <td className="p-3 font-mono font-black text-[#0B4D2C]">
                          {rec.student?.studentIdNumber || '—'}
                        </td>
                        <td className="p-3 font-bold text-slate-900 dark:text-white">
                          {rec.student?.user?.fullName || '—'}
                        </td>
                        <td className="p-3 font-semibold text-slate-600">
                          {rec.batch?.name || rec.student?.batch?.name || '—'}
                        </td>
                        <td className="p-3 font-bold text-slate-800">
                          {isBangla ? rec.subject?.nameBn || rec.subject?.name : rec.subject?.name}
                        </td>
                        <td className="p-3">
                          <div className="flex items-center gap-2 font-mono font-black">
                            <span
                              className={`px-2.5 py-0.5 rounded-full border ${
                                isLow
                                  ? 'bg-rose-100 border-rose-300 text-rose-700'
                                  : 'bg-[#E8F8F0] border-emerald-200 text-[#047857]'
                              }`}
                            >
                              {d(rec.understandingPercentage)}%
                            </span>
                            {rec.previousPercentage > 0 && (
                              <span className="text-[10.5px] text-slate-400">
                                ({isBangla ? 'আগে' : 'prev'} {d(rec.previousPercentage)}%)
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="p-3 font-mono text-slate-500">
                          {d(new Date(rec.lastUpdatedAt).toISOString().slice(0, 10))}
                        </td>
                        <td className="p-3 text-right">
                          <span className="px-2.5 py-1 rounded-lg bg-white border border-emerald-200 text-[#0B4D2C] font-bold">
                            {isBangla ? 'হিস্ট্রি দেখুন →' : 'View →'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Detailed Student Understanding Timeline Modal */}
      <AppModal
        open={Boolean(selectedRecord)}
        onClose={() => setSelectedRecord(null)}
        title={
          selectedRecord
            ? `${selectedRecord.student?.user?.fullName || ''} (${selectedRecord.student?.studentIdNumber || ''})`
            : ''
        }
        maxWidthClass="max-w-lg"
      >
        {selectedRecord && (
          <div className="space-y-4 text-xs">
            <div className="p-3.5 rounded-2xl bg-emerald-50/80 border border-emerald-200 flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-bold text-slate-900 text-sm">
                  {isBangla
                    ? selectedRecord.subject?.nameBn || selectedRecord.subject?.name
                    : selectedRecord.subject?.name}
                </div>
                <div className="text-slate-600 mt-0.5">
                  {selectedRecord.batch?.name || ''} • {selectedRecord.student?.user?.phone || ''}
                </div>
              </div>
              <span
                className={`px-3 py-1 rounded-full font-mono font-black text-sm border ${
                  selectedRecord.understandingPercentage < threshold
                    ? 'bg-rose-100 border-rose-300 text-rose-700'
                    : 'bg-[#0B4D2C] border-[#0B4D2C] text-white'
                }`}
              >
                {d(selectedRecord.understandingPercentage)}%
              </span>
            </div>

            {selectedRecord.notes && (
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <strong className="block text-slate-700 mb-0.5">
                  {isBangla ? 'শিক্ষার্থীর মন্তব্য:' : 'Student Notes:'}
                </strong>
                <p className="text-slate-600">{selectedRecord.notes}</p>
              </div>
            )}

            <div className="space-y-2">
              <strong className="block text-slate-800">
                {isBangla ? 'পূর্ববর্তী পরিবর্তনের ইতিহাস' : 'Understanding Update Timeline'}
              </strong>
              {(selectedRecord.history || []).length === 0 ? (
                <p className="text-slate-500">{isBangla ? 'অতিরিক্ত ইতিহাস নেই।' : 'No prior history.'}</p>
              ) : (
                <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                  {selectedRecord.history.map((h: any) => (
                    <div
                      key={h.id}
                      className="p-2.5 rounded-xl border border-emerald-100 bg-white flex items-center justify-between gap-2"
                    >
                      <div>
                        <div className="font-mono font-bold text-[#0B4D2C]">
                          {d(h.previousPercent)}% → {d(h.updatedPercent)}%
                        </div>
                        {h.notes && <div className="text-[11px] text-slate-600 mt-0.5">{h.notes}</div>}
                      </div>
                      <span className="text-[10.5px] font-mono text-slate-400">
                        {d(new Date(h.recordedAt).toISOString().slice(0, 10))}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </AppModal>

      <ThresholdSettingsModal
        open={showThresholds}
        onClose={() => setShowThresholds(false)}
        initialLowThreshold={threshold}
        initialOverdueHours={overdueHours}
        onSaved={loadAll}
      />

      <div className="mt-5">
        <AssignmentsSection mode="STAFF" />
      </div>
    </DashboardShell>
  );
}
