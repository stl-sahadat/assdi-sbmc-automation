'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { Iconly3DNavIcon } from '@/components/icons/Iconly3DNavIcon';
import { AppModal } from '@/components/ui/AppModal';
import { BrandedDatePicker } from '@/components/ui/BrandedCalendar';
import { BrandedSelect } from '@/components/ui/BrandedSelect';
import { StudentDetailsModal } from '@/components/students/StudentDetailsModal';
import { FileDownloadMenu } from '@/components/ui/FileDownloadMenu';
import { buildCoordinatorBatchOptions, inferRollBatchNumber } from '@/lib/group-labels';
import { useLanguage } from '@/contexts/LanguageContext';
import toast from 'react-hot-toast';

type GroupKey = 'CREATIVE_A' | 'CREATIVE_B' | 'BUSINESS' | 'OTHER';
type RosterTab = 'all' | 'submitted' | 'not_submitted';

function resolveGroupKey(a: any): GroupKey {
  const lv = String(a.level || '').toUpperCase();
  if (lv === 'CREATIVE_A') return 'CREATIVE_A';
  if (lv === 'CREATIVE_B') return 'CREATIVE_B';
  if (lv === 'BUSINESS') return 'BUSINESS';
  const dept = String(a.subject?.department || '').toLowerCase();
  if (dept.includes('creative a') || dept === 'creative_a') return 'CREATIVE_A';
  if (dept.includes('creative b') || dept === 'creative_b') return 'CREATIVE_B';
  if (dept.includes('business')) return 'BUSINESS';
  return 'OTHER';
}

function getRollBatchStr(roll?: string | null): string {
  return inferRollBatchNumber(roll) || '';
}

interface RosterRow {
  key: string;
  student: any;
  roll: string;
  fullName: string;
  phone: string | null;
  batchLabel: string;
  submitted: boolean;
  driveUrl: string | null;
  submissionText: string | null;
  submittedAt: string | null;
  status: string;
}

export default function AdminAssignmentsDirectoryPage() {
  const { isBangla, d } = useLanguage();

  const [loading, setLoading] = useState(true);
  const hasLoadedRef = useRef(false);

  const [assignments, setAssignments] = useState<any[]>([]);
  const [batches, setBatches] = useState<any[]>([]);
  const [subjects, setSubjects] = useState<any[]>([]);
  const [teacherMappings, setTeacherMappings] = useState<
    Array<{ batchId: string; subjectId: string; teacherUserId: string; teacherName: string }>
  >([]);

  // Shared Batch filter (supports unified cycle, roll batches, and trade groups)
  const [batchId, setBatchId] = useState('');
  const [rollPrefix, setRollPrefix] = useState('');
  const [trackFilter, setTrackFilter] = useState('');

  // 3-step drill-down state
  const [selectedGroupKey, setSelectedGroupKey] = useState<GroupKey | null>(null);
  const [selectedAssignmentId, setSelectedAssignmentId] = useState<string | null>(null);

  // Level 3 filters inside a clicked assignment/subject
  const [rosterTab, setRosterTab] = useState<RosterTab>('all');
  const [search, setSearch] = useState('');
  const [detailStudent, setDetailStudent] = useState<any | null>(null);

  // Create Assignment Modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newBatchSelection, setNewBatchSelection] = useState('');
  const [newSubjectId, setNewSubjectId] = useState('');
  const [newDueDate, setNewDueDate] = useState(() => new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10));

  const loadData = async (silent = false) => {
    const showSpinner = !silent && !hasLoadedRef.current;
    if (showSpinner) setLoading(true);
    try {
      const [aRes, bRes] = await Promise.all([
        fetch('/api/v1/assignments', { cache: 'no-store' }),
        fetch('/api/v1/batches', { cache: 'no-store' }),
      ]);
      if (aRes.ok) {
        const aJson = await aRes.json();
        setAssignments(aJson.assignments || []);
        setTeacherMappings(aJson.teacherMappings || []);
        const subList = aJson.subjects || [];
        setSubjects(subList);
        if (!newSubjectId && subList[0]) setNewSubjectId(subList[0].id);
      }
      if (bRes.ok) {
        const bJson = await bRes.json();
        const bList = bJson.batches || [];
        setBatches(bList);
        if (!newBatchSelection && bList[0]) setNewBatchSelection(`batch:${bList[0].id}`);
      }
      hasLoadedRef.current = true;
    } finally {
      if (showSpinner) setLoading(false);
    }
  };

  useEffect(() => {
    loadData(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectedBatchValue = useMemo(() => {
    if (trackFilter) return `track:${trackFilter}`;
    if (batchId && rollPrefix) return `roll:${batchId}:${rollPrefix}`;
    if (batchId) return `batch:${batchId}`;
    return '';
  }, [batchId, rollPrefix, trackFilter]);

  const handleBatchFilterChange = (val: string) => {
    if (!val) {
      setBatchId('');
      setRollPrefix('');
      setTrackFilter('');
      return;
    }
    if (val.startsWith('batch:')) {
      setBatchId(val.slice(6));
      setRollPrefix('');
      setTrackFilter('');
    } else if (val.startsWith('roll:')) {
      const [, bId, rPref] = val.split(':');
      setBatchId(bId || '');
      setRollPrefix(rPref || '');
      setTrackFilter('');
    } else if (val.startsWith('track:')) {
      setBatchId('');
      setRollPrefix('');
      setTrackFilter(val.slice(6));
    }
  };

  const activeCycleLabel = useMemo(() => {
    const matched = batches.find((b) => b.id === batchId);
    return matched?.cycleLabel || batches[0]?.cycleLabel || '39-41';
  }, [batches, batchId]);

  const batchScopedAssignments = useMemo(() => {
    return assignments.filter((a) => {
      if (batchId && a.batchId !== batchId) return false;
      if (trackFilter && resolveGroupKey(a) !== trackFilter) return false;
      return true;
    });
  }, [assignments, batchId, trackFilter]);

  // Helper to filter submissions & pending students by rollPrefix when a roll batch (e.g. SBMC 39) is selected
  const getScopedCounts = (a: any) => {
    const subs = (a.submissions || []).filter((sub: any) =>
      rollPrefix ? getRollBatchStr(sub.student?.studentIdNumber) === rollPrefix : true
    );
    const pending = (a.notSubmittedStudents || []).filter((st: any) =>
      rollPrefix ? getRollBatchStr(st.studentIdNumber) === rollPrefix : true
    );
    const total = subs.length + pending.length;
    const pct = total > 0 ? Math.round((subs.length / total) * 100) : 0;
    return {
      submittedCount: subs.length,
      notSubmittedCount: pending.length,
      totalCount: total,
      percent: pct,
      submissions: subs,
      notSubmittedStudents: pending,
    };
  };

  const groupCards = useMemo(() => {
    const defs: Array<{ key: GroupKey; label: string; subLabel: string }> = [
      {
        key: 'CREATIVE_A',
        label: `Creative A (${activeCycleLabel})`,
        subLabel: isBangla ? 'গ্রাফিক ডিজাইন ও ক্রিয়েটিভ এ' : 'Graphic Design & Creative A',
      },
      {
        key: 'CREATIVE_B',
        label: `Creative B (${activeCycleLabel})`,
        subLabel: isBangla ? 'ভিডিও এডিটিং ও ক্রিয়েটিভ বি' : 'Video Editing & Creative B',
      },
      {
        key: 'BUSINESS',
        label: `Business (${activeCycleLabel})`,
        subLabel: isBangla ? 'ডিজিটাল মার্কেটিং, এক্সেল ও বিজনেস' : 'Digital Marketing, Excel & Business',
      },
    ];

    const otherList = batchScopedAssignments.filter((a) => resolveGroupKey(a) === 'OTHER');
    if (otherList.length > 0) {
      defs.push({
        key: 'OTHER',
        label: isBangla ? `সাধারণ ও অন্যান্য (${activeCycleLabel})` : `General & Others (${activeCycleLabel})`,
        subLabel: isBangla ? 'সাধারণ অনুশীলন, ইংরেজি ও দাওয়াহ' : 'Common, English & Dawah',
      });
    }

    return defs.map((def) => {
      const list = batchScopedAssignments.filter((a) => resolveGroupKey(a) === def.key);
      let submitted = 0;
      let total = 0;
      for (const a of list) {
        const sc = getScopedCounts(a);
        submitted += sc.submittedCount;
        total += sc.totalCount;
      }
      const pending = Math.max(0, total - submitted);
      const percent = total > 0 ? Math.round((submitted / total) * 100) : 0;
      return {
        ...def,
        assignmentsCount: list.length,
        submittedCount: submitted,
        notSubmittedCount: pending,
        totalCount: total,
        percent,
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [batchScopedAssignments, activeCycleLabel, rollPrefix, isBangla]);

  const groupAssignments = useMemo(() => {
    if (!selectedGroupKey) return [];
    return batchScopedAssignments.filter((a) => resolveGroupKey(a) === selectedGroupKey);
  }, [batchScopedAssignments, selectedGroupKey]);

  const selectedAssignment = useMemo(
    () => assignments.find((a) => a.id === selectedAssignmentId) || null,
    [assignments, selectedAssignmentId]
  );

  // Level 3 serial combined roster (Submitted + Pending ordered serially by Roll Number)
  const serialRosterRows = useMemo(() => {
    if (!selectedAssignment) return [];
    const sc = getScopedCounts(selectedAssignment);
    const submittedRows = sc.submissions.map((sub: any) => ({
      key: `sub-${sub.id}`,
      student: {
        id: sub.student?.id,
        studentIdNumber: sub.student?.studentIdNumber || '-',
        trackGroup: sub.student?.trackGroup,
        level: sub.student?.level,
        educationBackground: sub.student?.educationBackground,
        user: sub.student?.user,
        batch: sub.student?.batch || selectedAssignment.batch,
      },
      roll: sub.student?.studentIdNumber || '-',
      fullName: sub.student?.user?.fullName || '-',
      phone: sub.student?.user?.phone || null,
      batchLabel: getRollBatchStr(sub.student?.studentIdNumber)
        ? `SBMC ${getRollBatchStr(sub.student?.studentIdNumber)}`
        : selectedAssignment.batch?.name || '-',
      submitted: true,
      driveUrl: sub.fileUrl || null,
      submissionText: sub.submissionText || null,
      submittedAt: sub.submittedAt || null,
      status: sub.status,
    }));

    const pendingRows = sc.notSubmittedStudents.map((st: any) => ({
      key: `pen-${st.id}`,
      student: {
        id: st.id,
        studentIdNumber: st.studentIdNumber,
        trackGroup: st.trackGroup,
        level: st.level,
        educationBackground: st.educationBackground,
        user: { fullName: st.fullName, phone: st.phone },
        batch: { name: st.batchName || selectedAssignment.batch?.name },
      },
      roll: st.studentIdNumber || '-',
      fullName: st.fullName || '-',
      phone: st.phone || null,
      batchLabel: getRollBatchStr(st.studentIdNumber)
        ? `SBMC ${getRollBatchStr(st.studentIdNumber)}`
        : st.batchName || selectedAssignment.batch?.name || '-',
      submitted: false,
      driveUrl: null,
      submissionText: null,
      submittedAt: null,
      status: 'NOT_SUBMITTED',
    }));

    const combined: RosterRow[] =
      rosterTab === 'submitted'
        ? submittedRows
        : rosterTab === 'not_submitted'
          ? pendingRows
          : [...submittedRows, ...pendingRows];

    const q = search.trim().toLowerCase();
    const filtered = q
      ? combined.filter(
          (row: RosterRow) =>
            String(row.roll).toLowerCase().includes(q) ||
            String(row.fullName).toLowerCase().includes(q)
        )
      : combined;

    return filtered.sort((a: RosterRow, b: RosterRow) =>
      String(a.roll).localeCompare(String(b.roll), undefined, { numeric: true })
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedAssignment, rollPrefix, rosterTab, search]);

  const selectedGroupMeta = useMemo(
    () => groupCards.find((g) => g.key === selectedGroupKey) || null,
    [groupCards, selectedGroupKey]
  );

  const parsedModalBatch = useMemo(() => {
    const fallbackBatchId = batchId || batches[0]?.id || '';
    if (!newBatchSelection) return { batchId: fallbackBatchId, level: 'ALL' };
    if (newBatchSelection.startsWith('batch:')) {
      return { batchId: newBatchSelection.slice(6), level: 'ALL' };
    }
    if (newBatchSelection.startsWith('roll:')) {
      const [, bId, rPref] = newBatchSelection.split(':');
      return { batchId: bId || fallbackBatchId, level: rPref ? `BATCH_${rPref}` : 'ALL' };
    }
    if (newBatchSelection.startsWith('track:')) {
      return { batchId: fallbackBatchId, level: newBatchSelection.slice(6) };
    }
    return { batchId: newBatchSelection, level: 'ALL' };
  }, [newBatchSelection, batchId, batches]);

  const resolvedModalTeacherName = useMemo(() => {
    if (!newSubjectId) return '';
    const exact = teacherMappings
      .filter((m) => m.subjectId === newSubjectId && (!parsedModalBatch.batchId || m.batchId === parsedModalBatch.batchId))
      .map((m) => m.teacherName);
    const matches =
      exact.length > 0
        ? exact
        : teacherMappings.filter((m) => m.subjectId === newSubjectId).map((m) => m.teacherName);
    return Array.from(new Set(matches)).join(', ');
  }, [newSubjectId, parsedModalBatch.batchId, teacherMappings]);

  const handleCreateAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !parsedModalBatch.batchId || !newSubjectId) return;
    setCreating(true);
    try {
      const res = await fetch('/api/v1/assignments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create_assignment',
          title: newTitle.trim(),
          description: newDesc.trim() || newTitle.trim(),
          batchId: parsedModalBatch.batchId,
          subjectId: newSubjectId,
          level: parsedModalBatch.level,
          dueDate: newDueDate,
          maxMarks: 100,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || (isBangla ? 'অ্যাসাইনমেন্ট তৈরি করা যায়নি।' : 'Failed to create assignment.'));
        return;
      }
      toast.success(isBangla ? 'নতুন অ্যাসাইনমেন্ট তৈরি হয়েছে!' : 'Assignment created!');
      setShowCreateModal(false);
      setNewTitle('');
      setNewDesc('');
      await loadData(true);
    } finally {
      setCreating(false);
    }
  };

  const batchFilterOptions = useMemo(
    () => buildCoordinatorBatchOptions(batches, { isBangla, allValue: '' }),
    [batches, isBangla]
  );

  const modalBatchOptions = useMemo(
    () => buildCoordinatorBatchOptions(batches, { isBangla, includeAll: false }),
    [batches, isBangla]
  );

  const buildExportUrl = (fmt: string) => {
    const p = new URLSearchParams({ export: fmt });
    if (batchId) p.set('batchId', batchId);
    if (rollPrefix) p.set('rollPrefix', rollPrefix);
    const activeTrack = trackFilter || (selectedGroupKey && selectedGroupKey !== 'OTHER' ? selectedGroupKey : '');
    if (activeTrack) p.set('trackGroup', activeTrack);
    if (selectedAssignmentId) {
      p.set('assignmentId', selectedAssignmentId);
      p.set('rosterTab', rosterTab);
      if (search.trim()) p.set('search', search.trim());
    }
    return `/api/v1/assignments?${p.toString()}`;
  };

  const openCreateModalWithContext = (preferGroupKey?: GroupKey | null) => {
    if (preferGroupKey && preferGroupKey !== 'OTHER') {
      setNewBatchSelection(`track:${preferGroupKey}`);
    } else if (selectedBatchValue) {
      setNewBatchSelection(selectedBatchValue);
    } else if (batches[0]) {
      setNewBatchSelection(`batch:${batches[0].id}`);
    }
    setShowCreateModal(true);
  };

  return (
    <DashboardShell>
      <div className="space-y-5">
        {/* LEVEL 1: CLEAN HEADER + BATCH SELECTOR + TRADE GROUP BOXES */}
        {!selectedGroupKey && !selectedAssignment && (
          <>
            <div className="glass-3d-bento rounded-[26px] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 relative z-20">
              <div className="flex items-center gap-3.5">
                <Iconly3DNavIcon name="video" isActive size={40} />
                <div>
                  <h1 className="text-xl font-bold text-slate-900 dark:text-white">
                    {isBangla ? 'অ্যাসাইনমেন্ট' : 'Assignments'}
                  </h1>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    {isBangla
                      ? 'যেকোনো গ্রুপ (Creative A, Creative B, Business)-এ ক্লিক করে বিষয়ভিত্তিক অ্যাসাইনমেন্ট ও শিক্ষার্থীদের ড্রাইভ লিংক দেখুন'
                      : 'Select any group to view class assignments and serial student Drive links'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 text-xs">
                <div className="w-56">
                  <BrandedSelect
                    ariaLabel={isBangla ? 'ব্যাচ নির্বাচন' : 'Select Batch'}
                    placeholder={isBangla ? 'সকল ব্যাচ' : 'All Batches'}
                    value={selectedBatchValue}
                    onChange={handleBatchFilterChange}
                    options={batchFilterOptions}
                  />
                </div>
                <FileDownloadMenu isBangla={isBangla} buildUrl={buildExportUrl} buildCsvUrl={() => buildExportUrl('csv')} />
                <button
                  type="button"
                  onClick={() => openCreateModalWithContext()}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#0B4D2C] to-[#13884D] text-white font-bold hover:opacity-95 shadow-sm cursor-pointer whitespace-nowrap"
                >
                  {isBangla ? '+ নতুন অ্যাসাইনমেন্ট' : '+ New Assignment'}
                </button>
              </div>
            </div>

            {loading && assignments.length === 0 ? (
              <div className="glass-3d-bento rounded-2xl p-10 text-center text-xs font-semibold text-slate-500">
                {isBangla ? 'অ্যাসাইনমেন্টের তথ্য লোড হচ্ছে...' : 'Loading assignments...'}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {groupCards.map((card) => (
                  <button
                    key={card.key}
                    type="button"
                    onClick={() => {
                      setSelectedGroupKey(card.key);
                      setSelectedAssignmentId(null);
                    }}
                    className="glass-3d-bento rounded-3xl p-5 text-left hover:border-[#0B4D2C] hover:bg-white/95 dark:hover:bg-slate-800/85 hover:shadow-md transition-colors cursor-pointer flex flex-col justify-between space-y-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="px-2.5 py-0.5 rounded-full bg-emerald-100/90 text-[#0B4D2C] border border-emerald-200 text-[10.5px] font-bold">
                          {isBangla
                            ? `${d(card.assignmentsCount)}টি অ্যাসাইনমেন্ট`
                            : `${card.assignmentsCount} Assignments`}
                        </span>
                        <span className="text-sm font-black font-numeric text-[#0B4D2C] dark:text-emerald-300">
                          {d(card.percent)}%
                        </span>
                      </div>

                      <div>
                        <h2 className="text-lg font-black text-slate-900 dark:text-white">
                          {card.label}
                        </h2>
                        <p className="text-[11px] font-semibold text-slate-500 mt-0.5">
                          {card.subLabel}
                        </p>
                      </div>

                      <div className="h-2 rounded-full bg-emerald-100/90 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#0B4D2C] to-[#13884D] transition-all duration-300"
                          style={{ width: `${card.percent}%` }}
                        />
                      </div>
                    </div>

                    <div className="pt-3 border-t border-emerald-100/80 dark:border-slate-700 flex items-center justify-between text-[11px] font-bold">
                      <span className="text-slate-600 dark:text-slate-300 font-numeric">
                        {isBangla
                          ? `জমা: ${d(card.submittedCount)} · বাকি: ${d(card.notSubmittedCount)}`
                          : `Submitted: ${card.submittedCount} · Pending: ${card.notSubmittedCount}`}
                      </span>
                      <span className="text-[#13884D]">
                        {isBangla ? 'বিষয়সমূহ দেখুন →' : 'Open List →'}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </>
        )}

        {/* LEVEL 2: SELECTED GROUP'S CLASS / SUBJECT ASSIGNMENT BOXES */}
        {selectedGroupKey && !selectedAssignment && (
          <>
            <div className="glass-3d-bento rounded-2xl p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3 relative z-20">
              <button
                type="button"
                onClick={() => setSelectedGroupKey(null)}
                className="px-4 py-2 bg-emerald-50 hover:bg-emerald-100 text-[#0B4D2C] border border-emerald-200 rounded-full text-xs font-bold transition flex items-center gap-2 cursor-pointer"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.4" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
                </svg>
                <span>{isBangla ? 'সকল গ্রুপে ফিরুন' : 'Back to Groups'}</span>
              </button>

              <div className="flex flex-wrap items-center gap-2.5 text-xs">
                <span className="font-extrabold text-[#0B4D2C] bg-emerald-100/90 px-3 py-1.5 rounded-xl">
                  {selectedGroupMeta?.label || selectedGroupKey}
                </span>
                <div className="w-52">
                  <BrandedSelect
                    ariaLabel={isBangla ? 'ব্যাচ নির্বাচন' : 'Select Batch'}
                    placeholder={isBangla ? 'সকল ব্যাচ' : 'All Batches'}
                    value={selectedBatchValue}
                    onChange={handleBatchFilterChange}
                    options={batchFilterOptions}
                  />
                </div>
                <FileDownloadMenu isBangla={isBangla} buildUrl={buildExportUrl} buildCsvUrl={() => buildExportUrl('csv')} />
                <button
                  type="button"
                  onClick={() => openCreateModalWithContext(selectedGroupKey)}
                  className="px-3.5 py-2 rounded-xl bg-[#0B4D2C] text-white font-bold cursor-pointer hover:bg-[#13884D] transition"
                >
                  {isBangla ? '+ নতুন অ্যাসাইনমেন্ট' : '+ New Assignment'}
                </button>
              </div>
            </div>

            {groupAssignments.length === 0 ? (
              <div className="glass-3d-bento rounded-2xl p-10 text-center space-y-3 text-xs font-semibold text-slate-500">
                <p>
                  {isBangla
                    ? 'এই গ্রুপ ও ব্যাচে এখনো কোনো অ্যাসাইনমেন্ট দেওয়া হয়নি।'
                    : 'No assignments found in this group and batch.'}
                </p>
                <button
                  type="button"
                  onClick={() => openCreateModalWithContext(selectedGroupKey)}
                  className="px-4 py-2 rounded-xl bg-[#0B4D2C] text-white font-bold cursor-pointer"
                >
                  {isBangla ? '+ প্রথম অ্যাসাইনমেন্ট তৈরি করুন' : '+ Create First Assignment'}
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {groupAssignments.map((a) => {
                  const sc = getScopedCounts(a);
                  const dueDateStr = a.dueDate
                    ? d(new Date(a.dueDate).toLocaleDateString('en-GB', { timeZone: 'Asia/Dhaka' }))
                    : '—';
                  const isPastDue = a.dueDate ? new Date() > new Date(a.dueDate) : false;
                  return (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => {
                        setSelectedAssignmentId(a.id);
                        setRosterTab('all');
                        setSearch('');
                      }}
                      className="glass-3d-bento rounded-2xl p-5 text-left hover:border-[#0B4D2C] hover:bg-white/95 dark:hover:bg-slate-800/85 hover:shadow-md transition-colors cursor-pointer flex flex-col justify-between space-y-3.5"
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="px-2.5 py-0.5 rounded-lg bg-emerald-100/85 text-[#0B4D2C] border border-emerald-200 text-[10.5px] font-bold">
                            {a.batch?.name || 'SBMC'}
                          </span>
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold font-numeric ${
                              isPastDue
                                ? 'bg-slate-100 text-slate-700 border border-slate-200'
                                : 'bg-emerald-50 text-[#0B4D2C] border border-emerald-200'
                            }`}
                          >
                            {isBangla ? `জমার হার: ${d(sc.percent)}%` : `${sc.percent}% Submitted`}
                          </span>
                        </div>

                        <div>
                          <p className="text-[11px] font-extrabold text-[#13884D]">
                            {isBangla ? 'বিষয়: ' : 'Class / Subject: '}
                            {isBangla ? a.subject?.nameBn || a.subject?.name : a.subject?.name}
                          </p>
                          <h2 className="text-sm font-black text-slate-900 dark:text-white mt-0.5 line-clamp-2">
                            {a.title}
                          </h2>
                        </div>

                        <div className="space-y-1 text-[11px] text-slate-600 dark:text-slate-300 font-semibold">
                          <p className="truncate">
                            <span className="text-slate-500">{isBangla ? 'শিক্ষক: ' : 'Teacher: '}</span>
                            <span className="font-bold text-slate-800 dark:text-slate-100">
                              {a.teacherName || a.createdBy?.fullName || '—'}
                            </span>
                          </p>
                          <p className="font-numeric">
                            <span className="text-slate-500">{isBangla ? 'শেষ তারিখ: ' : 'Last Date: '}</span>
                            <span className={`font-bold ${isPastDue ? 'text-rose-700' : 'text-[#0B4D2C]'}`}>
                              {dueDateStr}
                            </span>
                          </p>
                        </div>
                      </div>

                      <div className="pt-3 border-t border-emerald-100/80 dark:border-slate-700 flex items-center justify-between text-[11px] font-bold">
                        <span className="font-numeric text-slate-700 dark:text-slate-200">
                          <span className="text-[#0B4D2C]">{isBangla ? `জমা: ${d(sc.submittedCount)}` : `Done: ${sc.submittedCount}`}</span>
                          {' · '}
                          <span className="text-rose-600">{isBangla ? `বাকি: ${d(sc.notSubmittedCount)}` : `Left: ${sc.notSubmittedCount}`}</span>
                        </span>
                        <span className="text-[#13884D]">
                          {isBangla ? 'তালিকা ও লিংক →' : 'Open Roster →'}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </>
        )}

        {/* LEVEL 3: SELECTED ASSIGNMENT DETAILS + SERIAL STUDENT LIST WITH DRIVE LINKS */}
        {selectedAssignment && (
          <>
            <div className="glass-3d-bento rounded-2xl p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3 relative z-20">
              <button
                type="button"
                onClick={() => {
                  setSelectedAssignmentId(null);
                  setSearch('');
                }}
                className="px-4 py-2 bg-emerald-50 hover:bg-emerald-100 text-[#0B4D2C] border border-emerald-200 rounded-full text-xs font-bold transition flex items-center gap-2 cursor-pointer"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.4" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
                </svg>
                <span>
                  {isBangla
                    ? `${selectedGroupMeta?.label || 'গ্রুপ'}-এ ফিরুন`
                    : `Back to ${selectedGroupMeta?.label || 'Group'}`}
                </span>
              </button>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <div className="w-52">
                  <BrandedSelect
                    ariaLabel={isBangla ? 'ব্যাচ / রোল ফিল্টার' : 'Filter Batch / Roll'}
                    placeholder={isBangla ? 'সকল ব্যাচ' : 'All Batches'}
                    value={selectedBatchValue}
                    onChange={handleBatchFilterChange}
                    options={batchFilterOptions}
                  />
                </div>
                <FileDownloadMenu isBangla={isBangla} buildUrl={buildExportUrl} buildCsvUrl={() => buildExportUrl('csv')} />
              </div>
            </div>

            {/* Assignment Metadata + Teacher + Last Date + Submission Counts */}
            {(() => {
              const sc = getScopedCounts(selectedAssignment);
              const dueDateStr = selectedAssignment.dueDate
                ? d(new Date(selectedAssignment.dueDate).toLocaleDateString('en-GB', { timeZone: 'Asia/Dhaka' }))
                : '—';
              return (
                <div className="glass-3d-bento rounded-[24px] p-5 space-y-4">
                  <div>
                    <span className="px-2.5 py-0.5 rounded-lg bg-emerald-100/90 text-[#0B4D2C] border border-emerald-200 text-[11px] font-bold">
                      {isBangla
                        ? selectedAssignment.subject?.nameBn || selectedAssignment.subject?.name
                        : selectedAssignment.subject?.name}
                    </span>
                    <h1 className="text-xl font-black text-slate-900 dark:text-white mt-2">
                      {selectedAssignment.title}
                    </h1>
                    {selectedAssignment.description && selectedAssignment.description !== selectedAssignment.title && (
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                        {selectedAssignment.description}
                      </p>
                    )}
                  </div>

                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                    <div className="p-3 rounded-xl bg-white/80 dark:bg-slate-800/60 border border-emerald-100 dark:border-slate-700">
                      <span className="text-[10.5px] font-bold text-slate-500 block">
                        {isBangla ? 'কোন স্যার পড়ান' : 'Assigned Teacher'}
                      </span>
                      <span className="font-extrabold text-slate-900 dark:text-white mt-0.5 block">
                        {selectedAssignment.teacherName || selectedAssignment.createdBy?.fullName || '—'}
                      </span>
                    </div>
                    <div className="p-3 rounded-xl bg-white/80 dark:bg-slate-800/60 border border-emerald-100 dark:border-slate-700">
                      <span className="text-[10.5px] font-bold text-slate-500 block">
                        {isBangla ? 'ব্যাচের নাম' : 'Batch'}
                      </span>
                      <span className="font-extrabold text-[#0B4D2C] dark:text-emerald-300 mt-0.5 block">
                        {selectedAssignment.batch?.name || '—'}
                      </span>
                    </div>
                    <div className="p-3 rounded-xl bg-white/80 dark:bg-slate-800/60 border border-emerald-100 dark:border-slate-700">
                      <span className="text-[10.5px] font-bold text-slate-500 block">
                        {isBangla ? 'জমার শেষ তারিখ' : 'Last Submission Date'}
                      </span>
                      <span className="font-extrabold font-numeric text-slate-900 dark:text-white mt-0.5 block">
                        {dueDateStr}
                      </span>
                    </div>
                    <div className="p-3 rounded-xl bg-white/80 dark:bg-slate-800/60 border border-emerald-100 dark:border-slate-700">
                      <span className="text-[10.5px] font-bold text-slate-500 block">
                        {isBangla ? 'জমা দিয়েছে / বাকি' : 'Submitted / Pending'}
                      </span>
                      <span className="font-extrabold font-numeric mt-0.5 block">
                        <span className="text-[#0B4D2C]">{d(sc.submittedCount)}</span>
                        {' / '}
                        <span className="text-rose-600">{d(sc.notSubmittedCount)}</span>
                        <span className="text-slate-500 font-semibold ml-1.5">({d(sc.percent)}%)</span>
                      </span>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Auto-Search + Submitted / Pending Filter Bar */}
            {(() => {
              const sc = getScopedCounts(selectedAssignment);
              return (
                <div className="glass-3d-bento rounded-2xl p-4 grid grid-cols-1 lg:grid-cols-12 gap-2.5 text-xs items-center">
                  <div className="relative lg:col-span-5">
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder={isBangla ? 'রোল নম্বর বা শিক্ষার্থীর নাম লিখলেই অটো সার্চ হবে...' : 'Search Roll Number or Student Name...'}
                      className="w-full px-3.5 py-2 pr-8 rounded-xl border border-emerald-200/80 dark:border-slate-700 bg-white/85 dark:bg-slate-900/70 outline-none focus:border-[#13884D]"
                    />
                    {search && (
                      <button
                        type="button"
                        onClick={() => setSearch('')}
                        aria-label={isBangla ? 'সার্চ মুছুন' : 'Clear search'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 font-bold cursor-pointer"
                      >
                        ×
                      </button>
                    )}
                  </div>

                  <div className="lg:col-span-7 flex flex-wrap items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setRosterTab('all')}
                      className={`px-3 py-2 rounded-xl font-bold cursor-pointer transition ${
                        rosterTab === 'all' ? 'bg-[#0B4D2C] text-white' : 'bg-white border border-emerald-200 text-slate-700'
                      }`}
                    >
                      {isBangla ? `সবাই (${d(sc.totalCount)})` : `All (${sc.totalCount})`}
                    </button>
                    <button
                      type="button"
                      onClick={() => setRosterTab('submitted')}
                      className={`px-3 py-2 rounded-xl font-bold cursor-pointer transition ${
                        rosterTab === 'submitted' ? 'bg-[#0B4D2C] text-white' : 'bg-white border border-emerald-200 text-[#0B4D2C]'
                      }`}
                    >
                      {isBangla ? `জমা দিয়েছে (${d(sc.submittedCount)})` : `Submitted (${sc.submittedCount})`}
                    </button>
                    <button
                      type="button"
                      onClick={() => setRosterTab('not_submitted')}
                      className={`px-3 py-2 rounded-xl font-bold cursor-pointer transition ${
                        rosterTab === 'not_submitted' ? 'bg-rose-600 text-white' : 'bg-white border border-rose-200 text-rose-700'
                      }`}
                    >
                      {isBangla ? `জমা দেয়নি (${d(sc.notSubmittedCount)})` : `Not Submitted (${sc.notSubmittedCount})`}
                    </button>
                  </div>
                </div>
              );
            })()}

            {/* Serial Student Roster with Google Drive Links */}
            <div className="glass-3d-bento rounded-[26px] overflow-hidden">
              {serialRosterRows.length === 0 ? (
                <div className="p-10 text-center text-xs font-semibold text-slate-500">
                  {isBangla ? 'নির্বাচিত ফিল্টারে কোনো শিক্ষার্থী পাওয়া যায়নি।' : 'No students found for this filter.'}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-emerald-50/70 dark:bg-emerald-950/50 text-slate-700 dark:text-emerald-200 border-b border-emerald-200/60">
                      <tr>
                        <th className="p-3 w-14 text-center">{isBangla ? 'ক্রমিক' : 'SL'}</th>
                        <th className="p-3">{isBangla ? 'রোল নম্বর' : 'Roll No'}</th>
                        <th className="p-3">{isBangla ? 'শিক্ষার্থীর নাম' : 'Student Name'}</th>
                        <th className="p-3 text-center">{isBangla ? 'ব্যাচ' : 'Batch'}</th>
                        <th className="p-3 text-center">{isBangla ? 'জমার অবস্থা' : 'Status'}</th>
                        <th className="p-3 text-right">{isBangla ? 'ড্রাইভ লিংক / ফাইল' : 'Drive Link'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-emerald-100/70 dark:divide-emerald-500/15">
                      {serialRosterRows.map((row: RosterRow, idx: number) => (
                        <tr key={row.key} className="hover:bg-emerald-50/40 dark:hover:bg-slate-800/40">
                          <td className="p-3 text-center font-numeric font-bold text-slate-500">
                            {d(idx + 1)}
                          </td>
                          <td className="p-3 font-numeric font-bold text-[#0B4D2C] dark:text-emerald-300">
                            <button
                              type="button"
                              onClick={() => setDetailStudent(row.student)}
                              className="hover:underline cursor-pointer"
                            >
                              {row.roll}
                            </button>
                          </td>
                          <td className="p-3">
                            <button
                              type="button"
                              onClick={() => setDetailStudent(row.student)}
                              className="font-bold text-slate-900 dark:text-white hover:text-[#0B4D2C] hover:underline cursor-pointer text-left"
                            >
                              {row.fullName}
                            </button>
                          </td>
                          <td className="p-3 text-center whitespace-nowrap">
                            <span className="px-2.5 py-0.5 rounded-lg bg-emerald-50 text-[#0B4D2C] border border-emerald-200 text-[11px] font-bold">
                              {row.batchLabel}
                            </span>
                          </td>
                          <td className="p-3 text-center whitespace-nowrap">
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-bold ${
                                row.submitted
                                  ? 'bg-emerald-100 text-[#0B4D2C] border border-emerald-200'
                                  : 'bg-rose-100 text-rose-700 border border-rose-200'
                              }`}
                            >
                              {row.submitted
                                ? isBangla ? 'জমা দিয়েছে' : 'Submitted'
                                : isBangla ? 'জমা দেয়নি' : 'Not Submitted'}
                            </span>
                          </td>
                          <td className="p-3 text-right whitespace-nowrap">
                            {row.driveUrl ? (
                              <a
                                href={row.driveUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-[#0B4D2C] hover:bg-[#13884D] text-white font-bold transition"
                              >
                                <span>{isBangla ? 'ড্রাইভ লিংক দেখুন' : 'Open Drive Link'}</span>
                              </a>
                            ) : row.submissionText ? (
                              <span className="text-[11px] text-slate-600 font-semibold">{row.submissionText}</span>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* Create New Assignment Modal */}
      <AppModal
        open={showCreateModal}
        onClose={() => !creating && setShowCreateModal(false)}
        title={isBangla ? 'নতুন অ্যাসাইনমেন্ট তৈরি করুন' : 'Create New Assignment'}
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleCreateAssignment} className="space-y-3.5 text-xs">
          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
              {isBangla ? 'অ্যাসাইনমেন্টের শিরোনাম' : 'Assignment Title'}
            </label>
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              required
              placeholder={isBangla ? 'যেমন: লোগো ডিজাইন প্রজেক্ট' : 'e.g. Logo Design Project'}
              className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-semibold outline-none focus:border-[#0B4D2C]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                {isBangla ? 'ব্যাচ' : 'Batch'}
              </label>
              <BrandedSelect
                ariaLabel={isBangla ? 'ব্যাচ' : 'Batch'}
                value={newBatchSelection}
                onChange={setNewBatchSelection}
                options={modalBatchOptions}
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                {isBangla ? 'বিষয় / ক্লাস' : 'Subject'}
              </label>
              <BrandedSelect
                ariaLabel={isBangla ? 'বিষয়' : 'Subject'}
                value={newSubjectId}
                onChange={setNewSubjectId}
                options={subjects.map((sub) => ({
                  value: sub.id,
                  label: isBangla ? sub.nameBn || sub.name : sub.name,
                }))}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                {isBangla ? 'শিক্ষকের নাম (স্বয়ংক্রিয়)' : 'Teacher Name (Auto)'}
              </label>
              <div className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-200 dark:border-slate-700 bg-emerald-50/70 dark:bg-slate-800/80 text-xs font-bold text-[#0B4D2C] dark:text-emerald-300 flex items-center justify-between gap-2 select-none">
                <span className="truncate">
                  {resolvedModalTeacherName || (isBangla ? 'নির্ধারিত শিক্ষক পাওয়া যায়নি' : 'No assigned teacher found')}
                </span>
                <span className="px-2 py-0.5 rounded-md bg-white/80 dark:bg-slate-900 border border-emerald-200 dark:border-slate-700 text-[10px] font-bold text-slate-500 shrink-0">
                  {isBangla ? 'অটো' : 'Auto'}
                </span>
              </div>
            </div>
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                {isBangla ? 'শেষ তারিখ' : 'Due Date'}
              </label>
              <BrandedDatePicker value={newDueDate} onChange={setNewDueDate} />
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
              {isBangla ? 'নির্দেশনা (ঐচ্ছিক)' : 'Instructions (Optional)'}
            </label>
            <textarea
              rows={2}
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder={isBangla ? 'অ্যাসাইনমেন্টের সংক্ষিপ্ত নির্দেশনা...' : 'Short instructions...'}
              className="w-full px-3.5 py-2 rounded-xl border border-emerald-200 dark:border-slate-700 bg-white dark:bg-slate-900 outline-none focus:border-[#0B4D2C]"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowCreateModal(false)}
              className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 font-bold cursor-pointer"
            >
              {isBangla ? 'বাতিল' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={creating}
              className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#0B4D2C] to-[#13884D] text-white font-bold cursor-pointer disabled:opacity-50"
            >
              {creating ? '...' : isBangla ? 'সংরক্ষণ ও প্রকাশ করুন' : 'Create & Publish'}
            </button>
          </div>
        </form>
      </AppModal>

      <StudentDetailsModal student={detailStudent} onClose={() => setDetailStudent(null)} />
    </DashboardShell>
  );
}
