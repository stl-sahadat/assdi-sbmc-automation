'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { Iconly3DBadge } from '@/components/icons/IconlyPro';
import { Iconly3DNavIcon } from '@/components/icons/Iconly3DNavIcon';
import { AppModal } from '@/components/ui/AppModal';
import { BrandedSelect } from '@/components/ui/BrandedSelect';
import { ConfirmActionModal } from '@/components/ui/ConfirmActionModal';
import { FileDownloadMenu } from '@/components/ui/FileDownloadMenu';
import { StudentDetailsModal } from '@/components/students/StudentDetailsModal';
import { GroupDivisionModal } from '@/components/students/GroupDivisionModal';
import {
  DAWAH_GROUP_OPTIONS,
  ENGLISH_LEVEL_OPTIONS,
  formatEnglishLevelLabel,
  formatTrackLabel,
  inferRollBatchNumber,
  TRACK_GROUP_OPTIONS,
} from '@/lib/group-labels';
import { normalizeIdentifier } from '@/lib/phone';
import { useLanguage } from '@/contexts/LanguageContext';
import toast from 'react-hot-toast';

interface StudentDirectoryViewProps {
  mode: 'all' | 'registered';
  embedded?: boolean;
  initialBatchId?: string;
  initialTrackGroup?: string;
  headerTitle?: string;
  headerSubtitle?: string;
  onDataMutated?: () => void;
}

export function StudentDirectoryView({
  mode,
  embedded = false,
  initialBatchId = '',
  initialTrackGroup = '',
  headerTitle,
  headerSubtitle,
  onDataMutated,
}: StudentDirectoryViewProps) {
  const { isBangla, d } = useLanguage();
  const isRegisteredOnly = mode === 'registered';

  const [students, setStudents] = useState<any[]>([]);
  const [batches, setBatches] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [cycle, setCycle] = useState('');
  const [batchId, setBatchId] = useState(initialBatchId);
  const [rollPrefix, setRollPrefix] = useState('');
  const [trackGroup, setTrackGroup] = useState(initialTrackGroup);
  const [level, setLevel] = useState('');
  const [dawahGroup, setDawahGroup] = useState('');

  // Multi-filter advanced controls (Room/Seat, Attendance %, Understanding %, Question status, Docs status)
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [roomFilter, setRoomFilter] = useState('');
  const [attendanceBand, setAttendanceBand] = useState('');
  const [understandingBand, setUnderstandingBand] = useState('');
  const [questionStatus, setQuestionStatus] = useState('');
  const [docsStatus, setDocsStatus] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  // Multi-select checkboxes for division
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkTrack, setBulkTrack] = useState('');
  const [bulkLevel, setBulkLevel] = useState('');
  const [bulkEducation, setBulkEducation] = useState('');
  const [applyingBulk, setApplyingBulk] = useState(false);

  const [selectedStudent, setSelectedStudent] = useState<any | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showDivisionModal, setShowDivisionModal] = useState(false);

  const [newRollNo, setNewRollNo] = useState('');
  const [newName, setNewName] = useState('');
  const [newFatherName, setNewFatherName] = useState('');
  const [newBatchId, setNewBatchId] = useState(initialBatchId);
  const [newTrack, setNewTrack] = useState('COMMON');
  const [newLevel, setNewLevel] = useState('LEVEL_1');
  const [newBg, setNewBg] = useState('GENERAL');
  const [newPhone, setNewPhone] = useState('');
  const [newEmergencyName, setNewEmergencyName] = useState('');
  const [newEmergencyPhone, setNewEmergencyPhone] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newDateOfBirth, setNewDateOfBirth] = useState('');
  const [newBloodGroup, setNewBloodGroup] = useState('');
  const [newIsRegistered, setNewIsRegistered] = useState(false);

  // Unified Confirmation Modal state (Add Student, Bulk Assign)
  const [confirmState, setConfirmState] = useState<
    | { type: 'add_student' }
    | { type: 'bulk_assign' }
    | null
  >(null);
  const [confirmLoading, setConfirmLoading] = useState(false);

  // Sync URL query params once on mount (supports deep linking from Dashboard/Batch quick cards)
  useEffect(() => {
    if (embedded || typeof window === 'undefined') return;
    const sp = new URLSearchParams(window.location.search);
    if (sp.get('cycle')) setCycle(sp.get('cycle') || '');
    if (sp.get('batchId')) setBatchId(sp.get('batchId') || '');
    if (sp.get('rollPrefix')) setRollPrefix(sp.get('rollPrefix') || '');
    if (sp.get('trackGroup')) setTrackGroup(sp.get('trackGroup') || '');
    if (sp.get('level')) setLevel(sp.get('level') || '');
    if (sp.get('dawahGroup')) setDawahGroup(sp.get('dawahGroup') || '');
  }, [embedded]);

  const refreshAll = async (silent = false) => {
    await loadData(silent);
    onDataMutated?.();
  };

  const loadData = async (silent = false) => {
    if (!silent) setLoading(true);
    const qs = new URLSearchParams();
    if (search.trim()) qs.set('search', search.trim());
    if (cycle) qs.set('cycle', cycle);
    if (batchId) qs.set('batchId', batchId);
    if (rollPrefix) qs.set('rollPrefix', rollPrefix);
    if (trackGroup) qs.set('trackGroup', trackGroup);
    if (level) qs.set('level', level);
    if (dawahGroup) qs.set('dawahGroup', dawahGroup);
    if (roomFilter.trim()) qs.set('room', roomFilter.trim());
    if (attendanceBand) qs.set('attendanceBand', attendanceBand);
    if (understandingBand) qs.set('understandingBand', understandingBand);
    if (questionStatus) qs.set('questionStatus', questionStatus);
    if (docsStatus) qs.set('docsStatus', docsStatus);
    if (statusFilter) qs.set('status', statusFilter);
    if (isRegisteredOnly) qs.set('registered', 'true');

    try {
      const [sRes, bRes] = await Promise.all([
        fetch(`/api/v1/students?${qs.toString()}`, { cache: 'no-store' }),
        fetch('/api/v1/batches', { cache: 'no-store' }),
      ]);
      if (sRes.ok) {
        const sJson = await sRes.json();
        setStudents(sJson.students || []);
      }
      if (bRes.ok) {
        const bJson = await bRes.json();
        setBatches(bJson.batches || []);
        if (!newBatchId && bJson.batches?.[0]) setNewBatchId(bJson.batches[0].id);
      }
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    setSelectedIds([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, cycle, batchId, rollPrefix, trackGroup, level, dawahGroup, attendanceBand, understandingBand, questionStatus, docsStatus, statusFilter]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadData(true);
    }, 180);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, roomFilter]);

  // Live duplicate check while filling Admission form
  const duplicateMatches = useMemo(() => {
    const qRoll = normalizeIdentifier(newRollNo).raw.toLowerCase();
    const qPhoneInfo = normalizeIdentifier(newPhone);
    const qName = newName.trim().toLowerCase();
    const qFather = newFatherName.trim().toLowerCase();
    if (!qRoll && !qPhoneInfo.localBd && !(qName && qFather)) return [];

    return students.filter((st) => {
      if (qRoll && st.studentIdNumber.toLowerCase() === qRoll) return true;
      if (qPhoneInfo.localBd && st.user?.phone) {
        const stPhone = normalizeIdentifier(st.user.phone);
        if (stPhone.localBd === qPhoneInfo.localBd) return true;
      }
      if (
        qName &&
        qFather &&
        (st.user?.fullName || '').trim().toLowerCase() === qName &&
        (st.fatherName || '').trim().toLowerCase() === qFather
      ) {
        return true;
      }
      return false;
    });
  }, [students, newRollNo, newPhone, newName, newFatherName]);

  const activeAdvancedCount = useMemo(() => {
    let n = 0;
    if (roomFilter.trim()) n += 1;
    if (attendanceBand) n += 1;
    if (understandingBand) n += 1;
    if (questionStatus) n += 1;
    if (docsStatus) n += 1;
    if (statusFilter) n += 1;
    return n;
  }, [roomFilter, attendanceBand, understandingBand, questionStatus, docsStatus, statusFilter]);

  const scopedBatches = useMemo(
    () => (initialBatchId ? batches.filter((b) => b.id === initialBatchId) : batches),
    [batches, initialBatchId]
  );

  const activeCycleLabel = useMemo(() => {
    const matched = batches.find((b) => b.id === (batchId || initialBatchId));
    return matched?.cycleLabel || cycle || scopedBatches[0]?.cycleLabel || batches[0]?.cycleLabel || '';
  }, [batches, scopedBatches, batchId, initialBatchId, cycle]);

  const combinedBatchSelectValue = useMemo(() => {
    if (trackGroup) return `track:${trackGroup}`;
    if (level) return `level:${level}`;
    if (dawahGroup) return `dawah:${dawahGroup}`;
    const targetBatchId =
      batchId ||
      (cycle ? batches.find((b) => b.cycleLabel === cycle)?.id : undefined) ||
      scopedBatches[0]?.id ||
      batches[0]?.id ||
      '';
    if (rollPrefix && targetBatchId) return `roll:${targetBatchId}:${rollPrefix}`;
    if (batchId) return `batch:${batchId}`;
    return '';
  }, [batchId, cycle, rollPrefix, trackGroup, level, dawahGroup, batches, scopedBatches]);

  const divisionSummaryCounts = useMemo(() => {
    return scopedBatches.reduce(
      (acc, b) => {
        const dc = b.divisionCounts || {};
        acc.CREATIVE_A += dc.creativeA || 0;
        acc.CREATIVE_B += dc.creativeB || 0;
        acc.BUSINESS += dc.business || 0;
        acc.LEVEL_1 += dc.level1 || 0;
        acc.LEVEL_2 += dc.level2 || 0;
        acc.ALEM += dc.dawahAlem || 0;
        acc.GENERAL += dc.dawahGeneral || 0;
        return acc;
      },
      { CREATIVE_A: 0, CREATIVE_B: 0, BUSINESS: 0, LEVEL_1: 0, LEVEL_2: 0, ALEM: 0, GENERAL: 0 }
    );
  }, [scopedBatches]);

  const handleCombinedBatchChange = (val: string) => {
    setCycle('');
    setBatchId(initialBatchId);
    setRollPrefix('');
    setTrackGroup('');
    setLevel('');
    setDawahGroup('');
    if (!val) return;
    if (val.startsWith('batch:')) {
      setBatchId(val.slice(6) || initialBatchId);
    } else if (val.startsWith('roll:')) {
      const [, bId, rPref] = val.split(':');
      setBatchId(bId || initialBatchId);
      setRollPrefix(rPref || '');
    } else if (val.startsWith('track:')) {
      setTrackGroup(val.slice(6));
    } else if (val.startsWith('level:')) {
      setLevel(val.slice(6));
    } else if (val.startsWith('dawah:')) {
      setDawahGroup(val.slice(6));
    }
  };

  const executeAddStudent = async () => {
    if (!newBatchId) {
      toast.error(isBangla ? 'প্রথমে একটি ব্যাচ তৈরি করুন।' : 'Please create a batch first.');
      return;
    }
    const res = await fetch('/api/v1/students', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        studentIdNumber: newRollNo.trim() || undefined,
        fullName: newName,
        fatherName: newFatherName,
        batchId: newBatchId,
        trackGroup: newTrack,
        level: newLevel,
        educationBackground: newBg,
        phone: newPhone,
        email: newEmail.trim() || undefined,
        dateOfBirth: newDateOfBirth || undefined,
        bloodGroup: newBloodGroup.trim() || undefined,
        emergencyContactName: newEmergencyName,
        emergencyContactPhone: newEmergencyPhone,
        isRegistered: newIsRegistered || isRegisteredOnly,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      toast.error(json.error || (isBangla ? 'শিক্ষার্থী যুক্ত করা যায়নি।' : 'Failed to add student.'));
    } else {
      toast.success(isBangla ? 'নতুন শিক্ষার্থী যুক্ত হয়েছে!' : 'Student added!');
      setShowAddModal(false);
      setNewRollNo('');
      setNewName('');
      setNewFatherName('');
      setNewTrack('COMMON');
      setNewLevel('LEVEL_1');
      setNewPhone('');
      setNewEmail('');
      setNewDateOfBirth('');
      setNewBloodGroup('');
      setNewEmergencyName('');
      setNewEmergencyPhone('');
      setNewIsRegistered(false);
      await refreshAll();
    }
  };

  const handleAddStudent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBatchId) {
      toast.error(isBangla ? 'প্রথমে একটি ব্যাচ তৈরি করুন।' : 'Please create a batch first.');
      return;
    }
    setConfirmState({ type: 'add_student' });
  };

  const executeBulkAssign = async () => {
    if (selectedIds.length === 0) return;
    setApplyingBulk(true);
    try {
      const res = await fetch('/api/v1/students/assign-groups', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'bulk_assign',
          studentIds: selectedIds,
          trackGroup: bulkTrack || undefined,
          level: bulkLevel || undefined,
          educationBackground: bulkEducation || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || (isBangla ? 'আপডেট করা যায়নি।' : 'Bulk update failed.'));
        return;
      }
      toast.success(json.message || (isBangla ? 'সফলভাবে ভাগ করা হয়েছে!' : 'Updated selected students!'));
      setSelectedIds([]);
      setBulkTrack('');
      setBulkLevel('');
      setBulkEducation('');
      await refreshAll();
    } finally {
      setApplyingBulk(false);
    }
  };

  const handleBulkAssign = () => {
    if (selectedIds.length === 0) return;
    if (!bulkTrack && !bulkLevel && !bulkEducation) {
      toast.error(isBangla ? 'গ্রুপ, ইংলিশ লেভেল অথবা দাওয়াহ বিভাগ নির্বাচন করুন।' : 'Choose at least one field to assign.');
      return;
    }
    setConfirmState({ type: 'bulk_assign' });
  };

  const handleRunConfirmedAction = async () => {
    if (!confirmState) return;
    setConfirmLoading(true);
    try {
      if (confirmState.type === 'add_student') {
        await executeAddStudent();
      } else if (confirmState.type === 'bulk_assign') {
        await executeBulkAssign();
      }
      setConfirmState(null);
    } finally {
      setConfirmLoading(false);
    }
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === students.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(students.map((s) => s.id));
    }
  };

  const toggleSelectRow = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const buildFilterQueryParams = () => {
    const qs = new URLSearchParams();
    if (cycle) qs.set('cycle', cycle);
    if (batchId) qs.set('batchId', batchId);
    if (rollPrefix) qs.set('rollPrefix', rollPrefix);
    if (trackGroup) qs.set('trackGroup', trackGroup);
    if (level) qs.set('level', level);
    if (dawahGroup) qs.set('dawahGroup', dawahGroup);
    if (search) qs.set('search', search);
    if (roomFilter.trim()) qs.set('room', roomFilter.trim());
    if (attendanceBand) qs.set('attendanceBand', attendanceBand);
    if (understandingBand) qs.set('understandingBand', understandingBand);
    if (questionStatus) qs.set('questionStatus', questionStatus);
    if (docsStatus) qs.set('docsStatus', docsStatus);
    if (statusFilter) qs.set('status', statusFilter);
    if (isRegisteredOnly) qs.set('registered', 'true');
    return qs;
  };

  const buildExportUrl = (fmt: 'pdf' | 'docx' | 'xlsx' | 'csv') => {
    const qs = buildFilterQueryParams();
    qs.set('export', fmt);
    return `/api/v1/students?${qs.toString()}`;
  };

  const buildBulkZipUrl = () => {
    const qs = buildFilterQueryParams();
    qs.set('format', 'zip');
    return `/api/v1/students/bulk/export?${qs.toString()}`;
  };

  const resetAllFilters = () => {
    setSearch('');
    setCycle('');
    setBatchId(initialBatchId);
    setRollPrefix('');
    setTrackGroup('');
    setLevel('');
    setDawahGroup('');
    setRoomFilter('');
    setAttendanceBand('');
    setUnderstandingBand('');
    setQuestionStatus('');
    setDocsStatus('');
    setStatusFilter('');
  };

  const viewBody = (
    <>
      <div className="space-y-5">
        {/* Clean Header */}
        <div className="glass-3d-bento rounded-[26px] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 relative z-20">
          <div className="flex items-center gap-3.5">
            <Iconly3DNavIcon name={isRegisteredOnly ? 'registered' : 'users'} isActive size={40} />
            <div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-white">
                {headerTitle ||
                  (isRegisteredOnly
                    ? isBangla ? 'নিবন্ধিত শিক্ষার্থী' : 'Registered Students'
                    : isBangla ? 'শিক্ষার্থী তালিকা' : 'Student List')}
              </h1>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {headerSubtitle ||
                  (isRegisteredOnly
                    ? isBangla
                      ? 'অ্যাপে রেজিস্ট্রেশন ও লগইন করা সকল নিবন্ধিত শিক্ষার্থীর তালিকা'
                      : 'All students who registered or logged into the app'
                    : isBangla
                      ? 'সকল শিক্ষার্থী তালিকা, গ্রুপ ও ইংলিশ লেভেল ব্যবস্থাপনা'
                      : 'All Student List, Group & English Level Management')}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <FileDownloadMenu
              isBangla={isBangla}
              buildUrl={buildExportUrl}
              buildCsvUrl={() => buildExportUrl('csv')}
              bulkZipUrl={buildBulkZipUrl()}
            />

            {!isRegisteredOnly && (
              <>
                <button
                  type="button"
                  onClick={() => setShowDivisionModal(true)}
                  className="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-emerald-300 text-[#0B4D2C] dark:text-emerald-300 text-xs font-bold hover:bg-emerald-50 cursor-pointer"
                >
                  {isBangla ? 'বিভাগ ও লেভেল শিট' : 'Division Sheet'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddModal(true)}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#0B4D2C] to-[#13884D] text-white text-xs font-bold hover:opacity-95 shadow-sm cursor-pointer"
                >
                  {isBangla ? '+ নতুন শিক্ষার্থী যোগ করুন' : '+ Add New Student'}
                </button>
              </>
            )}
          </div>
        </div>

        {/* Clean Auto-Search + 2-Option Filter Bar + Toggleable Multi-Filter Drawer */}
        <div className="glass-3d-bento rounded-2xl p-4 space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-12 gap-2.5 items-center">
            <div className="relative md:col-span-5">
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={isBangla ? 'নাম, রোল/ID, ভর্তি নং বা ফোন লিখলেই অটো সার্চ...' : 'Search Name, Roll/ID, Admission No or Phone...'}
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

            <div className="md:col-span-4">
              <BrandedSelect
                ariaLabel={isBangla ? 'সকল ব্যাচ ও গ্রুপ' : 'All Batches & Groups'}
                placeholder={isBangla ? 'সকল ব্যাচ ও গ্রুপ' : 'All Batches & Groups'}
                value={combinedBatchSelectValue}
                onChange={handleCombinedBatchChange}
                options={[
                  {
                    value: initialBatchId ? `batch:${initialBatchId}` : '',
                    label: initialBatchId
                      ? isBangla
                        ? `সকল শিক্ষার্থী (${scopedBatches[0]?.name || 'এই ব্যাচ'})`
                        : `All Students (${scopedBatches[0]?.name || 'This Batch'})`
                      : isBangla
                        ? 'সকল ব্যাচ ও গ্রুপ'
                        : 'All Batches & Groups',
                  },
                  ...scopedBatches.flatMap((b) => {
                    const rollBatches: Array<{ batchNumber: string; count: number }> = b.rollBatches || [];
                    const cycleOption = initialBatchId ? [] : [{ value: `batch:${b.id}`, label: b.name }];
                    if (rollBatches.length > 0) {
                      return [
                        ...cycleOption,
                        ...rollBatches.map((rb) => ({
                          value: `roll:${b.id}:${rb.batchNumber}`,
                          label: `SBMC ${rb.batchNumber}`,
                        })),
                      ];
                    }
                    return cycleOption;
                  }),
                  ...TRACK_GROUP_OPTIONS.map((t) => {
                    const suffix = activeCycleLabel ? ` (${activeCycleLabel})` : ' (39-41)';
                    return {
                      value: `track:${t.key}`,
                      label: `${t.en}${suffix}`,
                    };
                  }),
                  ...(!isRegisteredOnly ? [] : ENGLISH_LEVEL_OPTIONS.map((l) => ({
                    value: `level:${l.key}`,
                    label: isBangla ? l.bn : l.en,
                  }))),
                  ...(!isRegisteredOnly ? [] : DAWAH_GROUP_OPTIONS.map((dw) => ({
                    value: `dawah:${dw.key}`,
                    label: isBangla ? dw.bn : dw.en,
                  }))),
                ]}
              />
            </div>

            <div className="md:col-span-2">
              <button
                type="button"
                onClick={() => setShowAdvancedFilters((prev) => !prev)}
                className={`w-full px-3 py-2 rounded-xl border font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  showAdvancedFilters || activeAdvancedCount > 0
                    ? 'bg-[#0B4D2C] text-white border-[#0B4D2C]'
                    : 'bg-white/85 dark:bg-slate-900/70 border-emerald-200/80 text-[#0B4D2C] dark:text-emerald-300 hover:bg-emerald-50'
                }`}
              >
                <span>{isBangla ? 'আরও ফিল্টার' : 'More Filters'}</span>
                {activeAdvancedCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-white text-[#0B4D2C] text-[10px] font-black font-numeric">
                    {d(activeAdvancedCount)}
                  </span>
                )}
              </button>
            </div>

            <div className="md:col-span-1 flex items-center justify-center px-2.5 py-2 rounded-xl bg-emerald-50/90 dark:bg-emerald-950/50 border border-emerald-200/80 text-[#0B4D2C] dark:text-emerald-200 font-extrabold font-numeric whitespace-nowrap">
              {d(students.length)} {isBangla ? 'জন' : ''}
            </div>
          </div>

          {showAdvancedFilters && (
            <div className="pt-3 border-t border-emerald-100/80 dark:border-slate-700 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 items-center">
              <input
                type="text"
                value={roomFilter}
                onChange={(e) => setRoomFilter(e.target.value)}
                placeholder={isBangla ? 'রুম / সিট (যেমন 101)...' : 'Room / Seat (e.g. 101)...'}
                className="px-3 py-2 rounded-xl border border-emerald-200/80 dark:border-slate-700 bg-white/85 dark:bg-slate-900/70 outline-none focus:border-[#13884D]"
              />

              <BrandedSelect
                ariaLabel={isBangla ? 'হাজিরা %' : 'Attendance %'}
                value={attendanceBand}
                onChange={setAttendanceBand}
                options={[
                  { value: '', label: isBangla ? 'হাজিরা % (সকল)' : 'Attendance % (All)' },
                  { value: 'lt75', label: isBangla ? '৭৫%-এর কম (কম হাজিরা)' : '< 75% (Low)' },
                  { value: '75to89', label: isBangla ? '৭৫% – ৮৯%' : '75% – 89%' },
                  { value: 'gte90', label: isBangla ? '৯০%+ (উত্তম)' : '90%+ (High)' },
                  { value: 'none', label: isBangla ? 'এখনো হাজিরা নেই' : 'No Records' },
                ]}
              />

              <BrandedSelect
                ariaLabel={isBangla ? 'বোঝার হার %' : 'Understanding %'}
                value={understandingBand}
                onChange={setUnderstandingBand}
                options={[
                  { value: '', label: isBangla ? 'বোঝার হার (সকল)' : 'Understanding (All)' },
                  { value: 'lt50', label: isBangla ? '৫০%-এর কম (দুর্বল)' : '< 50% (Needs Help)' },
                  { value: '50to79', label: isBangla ? '৫০% – ৭৯%' : '50% – 79%' },
                  { value: 'gte80', label: isBangla ? '৮০%+ (উত্তম)' : '80%+ (Strong)' },
                  { value: 'none', label: isBangla ? 'বোঝার তথ্য নেই' : 'No Feedback' },
                ]}
              />

              <BrandedSelect
                ariaLabel={isBangla ? 'প্রশ্নের অবস্থা' : 'Question Status'}
                value={questionStatus}
                onChange={setQuestionStatus}
                options={[
                  { value: '', label: isBangla ? 'প্রশ্নের অবস্থা (সকল)' : 'Questions (All)' },
                  { value: 'ALL_OPEN', label: isBangla ? 'অমীমাংসিত প্রশ্ন আছে' : 'Has Open Questions' },
                  { value: 'OVERDUE', label: isBangla ? 'সময়োত্তীর্ণ (>২৪ ঘণ্টা)' : 'Overdue (>24h)' },
                  { value: 'AWAITING_TEACHER', label: isBangla ? 'শিক্ষকের উত্তরের অপেক্ষায়' : 'Awaiting Teacher' },
                  { value: 'ANSWERED', label: isBangla ? 'উত্তরিত' : 'Answered' },
                  { value: 'RESOLVED', label: isBangla ? 'সমাধানকৃত' : 'Resolved' },
                ]}
              />

              <BrandedSelect
                ariaLabel={isBangla ? 'ডকুমেন্ট অবস্থা' : 'Document Status'}
                value={docsStatus}
                onChange={setDocsStatus}
                options={[
                  { value: '', label: isBangla ? 'ডকুমেন্ট (সকল)' : 'Documents (All)' },
                  { value: 'missing', label: isBangla ? 'Missing ডকুমেন্ট বাকি' : 'Missing Documents' },
                  { value: 'complete', label: isBangla ? 'সব ডকুমেন্ট সম্পন্ন' : 'All Docs Complete' },
                ]}
              />

              <BrandedSelect
                ariaLabel={isBangla ? 'শিক্ষার্থীর অবস্থা' : 'Student Status'}
                value={statusFilter}
                onChange={setStatusFilter}
                options={[
                  { value: '', label: isBangla ? 'অবস্থা (সকল)' : 'Status (All)' },
                  { value: 'ACTIVE', label: isBangla ? 'সক্রিয় (ACTIVE)' : 'Active' },
                  { value: 'COMPLETED', label: isBangla ? 'কোর্স সমাপ্ত (COMPLETED)' : 'Completed' },
                  { value: 'SUSPENDED', label: isBangla ? 'স্থগিত (SUSPENDED)' : 'Suspended' },
                  { value: 'INACTIVE', label: isBangla ? 'নিষ্ক্রিয় (INACTIVE)' : 'Inactive' },
                ]}
              />

              <button
                type="button"
                onClick={resetAllFilters}
                className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
              >
                {isBangla ? 'ফিল্টার রিসেট' : 'Reset Filters'}
              </button>
            </div>
          )}
        </div>

        {/* Bulk Assign Bar (Appears only when checkboxes are selected) */}
        {!isRegisteredOnly && selectedIds.length > 0 && (
          <div className="glass-emerald-card-subtle rounded-2xl p-3.5 border-2 border-[#0B4D2C]/40 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 font-extrabold text-[#0B4D2C] dark:text-emerald-300">
              <span className="px-2.5 py-1 rounded-full bg-[#0B4D2C] text-white font-numeric">
                {d(selectedIds.length)} {isBangla ? 'জন নির্বাচিত' : 'Selected'}
              </span>
              <span>{isBangla ? 'একসাথে গ্রুপ, ইংলিশ লেভেল ও দাওয়াহ নির্ধারণ করুন:' : 'Bulk assign group, English level & Dawah:'}</span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="w-44">
                <BrandedSelect
                  ariaLabel={isBangla ? 'মূল গ্রুপ' : 'Group'}
                  placeholder={isBangla ? 'মূল গ্রুপ (পরিবর্তন নয়)' : 'Group (Unchanged)'}
                  value={bulkTrack}
                  onChange={setBulkTrack}
                  options={[
                    { value: '', label: isBangla ? 'মূল গ্রুপ (পরিবর্তন নয়)' : 'Group (Unchanged)' },
                    ...TRACK_GROUP_OPTIONS.map((t) => ({ value: t.key, label: t.en })),
                  ]}
                />
              </div>

              <div className="w-44">
                <BrandedSelect
                  ariaLabel={isBangla ? 'ইংলিশ লেভেল' : 'English Level'}
                  placeholder={isBangla ? 'ইংলিশ লেভেল (পরিবর্তন নয়)' : 'English (Unchanged)'}
                  value={bulkLevel}
                  onChange={setBulkLevel}
                  options={[
                    { value: '', label: isBangla ? 'ইংলিশ লেভেল (পরিবর্তন নয়)' : 'English (Unchanged)' },
                    ...ENGLISH_LEVEL_OPTIONS.map((l) => ({ value: l.key, label: l.en })),
                  ]}
                />
              </div>

              <div className="w-48">
                <BrandedSelect
                  ariaLabel="Dawah"
                  placeholder={isBangla ? 'দাওয়াহ (পরিবর্তন নয়)' : 'Dawah (Unchanged)'}
                  value={bulkEducation}
                  onChange={setBulkEducation}
                  options={[
                    { value: '', label: isBangla ? 'দাওয়াহ (পরিবর্তন নয়)' : 'Dawah (Unchanged)' },
                    { value: 'GENERAL', label: 'Dawah (General)' },
                    { value: 'ALIYA', label: 'Dawah (Alem - Aliya)' },
                    { value: 'QAWMI', label: 'Dawah (Alem - Qawmi)' },
                  ]}
                />
              </div>

              <button
                type="button"
                disabled={applyingBulk}
                onClick={handleBulkAssign}
                className="px-4 py-1.5 rounded-xl bg-[#0B4D2C] text-white font-extrabold cursor-pointer disabled:opacity-50"
              >
                {applyingBulk ? (isBangla ? 'সংরক্ষণ হচ্ছে...' : 'Saving...') : isBangla ? 'একসাথে সেট করুন' : 'Assign'}
              </button>

              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-slate-600 font-bold cursor-pointer"
              >
                {isBangla ? 'বাতিল' : 'Clear'}
              </button>
            </div>
          </div>
        )}

        {/* Table OR Empty State */}
        <div className="glass-3d-bento rounded-[26px] overflow-hidden">
          {loading ? (
            <div className="p-10 text-center text-xs font-semibold text-slate-500">
              {isBangla ? 'তথ্য লোড হচ্ছে...' : 'Loading students...'}
            </div>
          ) : students.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <div className="flex justify-center">
                <Iconly3DBadge name={isRegisteredOnly ? 'shield' : 'users'} tone="emerald" size="lg" />
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {isRegisteredOnly
                  ? isBangla ? 'এখনো কোনো নিবন্ধিত শিক্ষার্থী নেই' : 'No Registered Students Yet'
                  : isBangla ? 'তালিকায় এখনো কোনো শিক্ষার্থী নেই' : 'No Students Found'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                {isRegisteredOnly
                  ? isBangla
                    ? 'যেসব শিক্ষার্থী অ্যাপে রেজিস্ট্রেশন বা লগইন করবে, তাদের তালিকা স্বয়ংক্রিয়ভাবে এখানে প্রদর্শিত হবে।'
                    : 'Students who register or log in via the app will appear here automatically.'
                  : batches.length === 0
                  ? isBangla
                    ? 'শুরু করতে প্রথমে কোর্স, ব্যাচ ও বিভাগ থেকে একটি ব্যাচ তৈরি করুন, তারপর নতুন শিক্ষার্থী যোগ করুন।'
                    : 'Create a batch first, then add new students.'
                  : isBangla
                    ? 'নির্বাচিত ফিল্টারে কোনো শিক্ষার্থী পাওয়া যায়নি অথবা নতুন শিক্ষার্থী যোগ করুন।'
                    : 'No matching students or add a new student.'}
              </p>
              {!isRegisteredOnly && (
                <div className="flex flex-wrap justify-center gap-2 pt-2">
                  {batches.length === 0 ? (
                    <Link
                      href="/admin/batches"
                      className="px-4 py-2 rounded-xl bg-[#0B4D2C] text-white text-xs font-bold shadow-xs"
                    >
                      {isBangla ? '+ প্রথমে ব্যাচ তৈরি করুন' : '+ Create Batch First'}
                    </Link>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setShowAddModal(true)}
                      className="px-4 py-2 rounded-xl bg-[#0B4D2C] text-white text-xs font-bold shadow-xs cursor-pointer"
                    >
                      {isBangla ? '+ নতুন শিক্ষার্থী যোগ করুন' : '+ Add New Student'}
                    </button>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-emerald-50/70 dark:bg-emerald-950/50 text-slate-700 dark:text-emerald-200 border-b border-emerald-200/60 dark:border-emerald-500/20">
                  <tr>
                    {!isRegisteredOnly && (
                      <th className="p-3 w-10 text-center">
                        <input
                          type="checkbox"
                          checked={students.length > 0 && selectedIds.length === students.length}
                          onChange={toggleSelectAll}
                          aria-label="Select all"
                          className="rounded border-emerald-300 text-[#0B4D2C] cursor-pointer"
                        />
                      </th>
                    )}
                    <th className="p-3">{isBangla ? 'রোল / আইডি' : 'Roll / ID'}</th>
                    <th className="p-3">{isBangla ? 'শিক্ষার্থী ও ফোন' : 'Student & Phone'}</th>
                    <th className="p-3 text-center">{isBangla ? 'ব্যাচ' : 'Batch'}</th>
                    <th className="p-3 text-center">{isBangla ? 'গ্রুপ' : 'Group'}</th>
                    {isRegisteredOnly && <th className="p-3 text-center">{isBangla ? 'উপস্থিতি' : 'Attendance'}</th>}
                    {isRegisteredOnly && <th className="p-3 text-center">{isBangla ? 'বোঝার হার' : 'Understanding'}</th>}
                    <th className="p-3 text-center">{isRegisteredOnly ? (isBangla ? 'নিবন্ধিত ডকুমেন্ট' : 'Documents') : (isBangla ? 'নিবন্ধন অবস্থা' : 'Registration')}</th>
                    <th className="p-3 text-right">{isBangla ? 'অ্যাকশন' : 'Actions'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-emerald-100/70 dark:divide-emerald-500/15">
                  {students.map((st) => {
                    const cyc = st.cycleLabel || st.batch?.cycleLabel || '';
                    const rollBatch = st.rollBatchNumber || inferRollBatchNumber(st.studentIdNumber);
                    return (
                      <tr key={st.id} className="hover:bg-emerald-50/40 dark:hover:bg-slate-800/40">
                        {!isRegisteredOnly && (
                          <td className="p-3 text-center">
                            <input
                              type="checkbox"
                              checked={selectedIds.includes(st.id)}
                              onChange={() => toggleSelectRow(st.id)}
                              aria-label={`Select ${st.studentIdNumber}`}
                              className="rounded border-emerald-300 text-[#0B4D2C] cursor-pointer"
                            />
                          </td>
                        )}
                        <td className="p-3 font-numeric font-bold text-[#0B4D2C] dark:text-emerald-300 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setSelectedStudent(st)}
                            className="hover:underline cursor-pointer font-bold"
                            title={isBangla ? 'রোলে ক্লিক করে দাওয়াহসহ বিস্তারিত দেখুন' : 'Click roll for full details'}
                          >
                            {st.studentIdNumber}
                          </button>
                        </td>
                        <td className="p-3">
                          <button
                            type="button"
                            onClick={() => setSelectedStudent(st)}
                            className="font-bold text-slate-900 dark:text-white hover:text-[#0B4D2C] hover:underline cursor-pointer text-left"
                          >
                            {st.user?.fullName}
                          </button>
                          <div className="text-[11px] text-slate-500 font-numeric flex flex-wrap items-center gap-1.5">
                            <span>{st.user?.phone || '—'}</span>
                            {st.seatLabel && (
                              <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-semibold">
                                {st.seatLabel}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="p-3 whitespace-nowrap text-center text-slate-700 dark:text-slate-300 font-semibold">
                          <span className="inline-block px-2.5 py-1 rounded-lg bg-emerald-50 text-[#0B4D2C] border border-emerald-200/70 text-[11px] font-bold">
                            {rollBatch ? `SBMC ${rollBatch}` : st.batch?.name || st.batch?.code}
                          </span>
                        </td>
                        <td className="p-3 text-center">
                          <div className="flex flex-wrap justify-center gap-1">
                            {formatTrackLabel(st.trackGroup, null, isBangla) ? (
                              <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-[#0B4D2C] border border-emerald-200/80 text-[10.5px] font-bold whitespace-nowrap">
                                {formatTrackLabel(st.trackGroup, null, isBangla)}
                              </span>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </div>
                        </td>
                        {isRegisteredOnly && <td className="p-3 text-center font-numeric">{d(st.attendancePercentage)}%</td>}
                        {isRegisteredOnly && (
                          <td className="p-3 text-center font-numeric">
                            {st.avgUnderstandingPercentage !== null ? `${d(st.avgUnderstandingPercentage)}%` : '—'}
                          </td>
                        )}
                        <td className="p-3 whitespace-nowrap text-center">
                          {isRegisteredOnly ? (
                            st.hasMissingDocs ? (
                              <button
                                type="button"
                                onClick={() => setSelectedStudent(st)}
                                title={isBangla ? 'বিস্তারিত দেখতে ক্লিক করুন' : 'Click to view details'}
                                className="px-2.5 py-0.5 rounded-full text-[10.5px] font-extrabold bg-rose-100 hover:bg-rose-200 text-rose-700 border border-rose-300 cursor-pointer transition"
                              >
                                {isBangla ? `${d(st.missingDocs?.length || 1)}টি বাকি` : `${st.missingDocs?.length || 1} Missing`}
                              </button>
                            ) : (
                              <span className="px-2.5 py-0.5 rounded-full text-[10.5px] font-bold bg-emerald-100 text-[#0B4D2C]">
                                {isBangla ? 'সব সম্পূর্ণ' : 'Complete'}
                              </span>
                            )
                          ) : (
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-bold ${
                                st.isRegistered ? 'bg-emerald-100 text-[#0B4D2C]' : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {st.isRegistered ? (isBangla ? 'নিবন্ধিত' : 'Registered') : isBangla ? 'অনিবন্ধিত' : 'Unregistered'}
                            </span>
                          )}
                        </td>
                        <td className="p-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setSelectedStudent(st)}
                            className="px-2.5 py-1 rounded-lg bg-[#0B4D2C] text-white font-bold cursor-pointer"
                          >
                            {isBangla ? 'বিস্তারিত' : 'Details'}
                          </button>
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

      {/* Centered Portal Modal: Rich Student Details */}
      <StudentDetailsModal
        student={selectedStudent}
        onClose={() => setSelectedStudent(null)}
        onUpdated={refreshAll}
      />

      {/* Centered Portal Modal: Sheet Division Update (Groups + English Levels + Dawah) */}
      <GroupDivisionModal
        open={showDivisionModal}
        onClose={() => setShowDivisionModal(false)}
        onSuccess={refreshAll}
      />

      {/* Centered Portal Modal: Add New Student (Auto ID, Roll, Group, Level & Live Duplicate Detection) */}
      <AppModal
        open={showAddModal}
        onClose={() => setShowAddModal(false)}
        title={isBangla ? 'নতুন শিক্ষার্থী ভর্তি / যোগ করুন' : 'Admit / Add New Student'}
        subtitle={
          isBangla
            ? 'রোল না দিলে অটো Student ID তৈরি হবে এবং ফোন/রোল/নাম দিয়ে ডুপ্লিকেট যাচাই হবে'
            : 'Auto-generates Student ID when roll is empty with live duplicate detection'
        }
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleAddStudent} className="space-y-3.5 bg-white/90 dark:bg-slate-800/70 p-4 rounded-2xl border border-emerald-100 dark:border-emerald-900/50">
          {/* Live Duplicate Warning Banner */}
          {duplicateMatches.length > 0 && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-300 text-xs text-rose-900 space-y-1">
              <div className="font-black">
                {isBangla ? 'সতর্কতা: ডুপ্লিকেট শিক্ষার্থী শনাক্ত হয়েছে!' : 'Warning: Possible Duplicate Student Found!'}
              </div>
              {duplicateMatches.slice(0, 3).map((dm) => (
                <div key={dm.id} className="font-semibold">
                  {dm.studentIdNumber} — {dm.user?.fullName} {dm.user?.phone ? `(${dm.user.phone})` : ''}
                </div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                {isBangla ? 'রোল নম্বর (ঐচ্ছিক)' : 'Roll No (Optional)'}
              </label>
              <input
                type="text"
                value={newRollNo}
                onChange={(e) => setNewRollNo(e.target.value)}
                placeholder={isBangla ? 'খালি রাখলে অটো ID হবে' : 'Auto Student ID if blank'}
                className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold outline-none focus:border-[#13884D]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                {isBangla ? 'শিক্ষার্থীর পূর্ণ নাম' : 'Full Name'}
              </label>
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                required
                placeholder={isBangla ? 'শিক্ষার্থীর পূর্ণ নাম লিখুন' : 'Full Name'}
                className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold outline-none focus:border-[#13884D]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                {isBangla ? 'ব্যাচ' : 'Batch'}
              </label>
              <BrandedSelect
                ariaLabel={isBangla ? 'ব্যাচ' : 'Batch'}
                placeholder={isBangla ? 'ব্যাচ নির্বাচন করুন' : 'Select Batch'}
                value={newBatchId}
                onChange={setNewBatchId}
                options={
                  batches.length === 0
                    ? [{ value: '', label: isBangla ? 'কোনো ব্যাচ নেই' : 'No batches yet' }]
                    : batches.map((b) => ({ value: b.id, label: b.name }))
                }
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                {isBangla ? 'শিক্ষা মাধ্যম / দাওয়াহ' : 'Education / Dawah'}
              </label>
              <BrandedSelect
                ariaLabel={isBangla ? 'শিক্ষা মাধ্যম / দাওয়াহ' : 'Education / Dawah'}
                value={newBg}
                onChange={setNewBg}
                options={[
                  { value: 'GENERAL', label: 'Dawah (General)' },
                  { value: 'ALIYA', label: 'Dawah (Alem - Aliya)' },
                  { value: 'QAWMI', label: 'Dawah (Alem - Qawmi)' },
                ]}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                {isBangla ? 'গ্রুপ (ট্রেড)' : 'Group (Trade)'}
              </label>
              <BrandedSelect
                ariaLabel={isBangla ? 'গ্রুপ' : 'Group'}
                value={newTrack}
                onChange={setNewTrack}
                options={[
                  { value: 'COMMON', label: isBangla ? 'নির্ধারিত নয় (Common)' : 'Common' },
                  ...TRACK_GROUP_OPTIONS.map((t) => ({ value: t.key, label: t.en })),
                ]}
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                {isBangla ? 'ইংলিশ লেভেল' : 'English Level'}
              </label>
              <BrandedSelect
                ariaLabel={isBangla ? 'ইংলিশ লেভেল' : 'English Level'}
                value={newLevel}
                onChange={setNewLevel}
                options={ENGLISH_LEVEL_OPTIONS.map((l) => ({ value: l.key, label: l.en }))}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                {isBangla ? 'মোবাইল নাম্বার' : 'Mobile Number'}
              </label>
              <input
                type="tel"
                value={newPhone}
                onChange={(e) => setNewPhone(e.target.value)}
                placeholder={isBangla ? 'মোবাইল নাম্বার দিন' : 'Contact Phone'}
                className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold outline-none focus:border-[#13884D]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                {isBangla ? 'পিতার নাম' : "Father's Name"}
              </label>
              <input
                type="text"
                value={newFatherName}
                onChange={(e) => setNewFatherName(e.target.value)}
                placeholder={isBangla ? 'পিতার নাম লিখুন' : "Father's Name"}
                className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold outline-none focus:border-[#13884D]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              value={newEmergencyName}
              onChange={(e) => setNewEmergencyName(e.target.value)}
              placeholder={isBangla ? 'জরুরি যোগাযোগকারীর নাম' : 'Emergency Contact Name'}
              className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
            />
            <input
              type="tel"
              value={newEmergencyPhone}
              onChange={(e) => setNewEmergencyPhone(e.target.value)}
              placeholder={isBangla ? 'জরুরি ফোন নম্বর' : 'Emergency Phone'}
              className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="email"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder={isBangla ? 'ইমেইল (ঐচ্ছিক)' : 'Email (Optional)'}
              className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
            />
            <input
              type="date"
              value={newDateOfBirth}
              onChange={(e) => setNewDateOfBirth(e.target.value)}
              title={isBangla ? 'জন্ম তারিখ' : 'Date of Birth'}
              className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
            />
            <select
              value={newBloodGroup}
              onChange={(e) => setNewBloodGroup(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
            >
              <option value="">{isBangla ? 'রক্তের গ্রুপ (ঐচ্ছিক)' : 'Blood Group'}</option>
              {['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'].map((bg) => (
                <option key={bg} value={bg}>{bg}</option>
              ))}
            </select>
          </div>

          <label className="flex items-center gap-2 px-1 py-1 text-slate-700 dark:text-slate-200 font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={newIsRegistered}
              onChange={(e) => setNewIsRegistered(e.target.checked)}
              className="rounded border-emerald-300 text-[#0B4D2C]"
            />
            <span>{isBangla ? 'সরাসরি নিবন্ধিত শিক্ষার্থী হিসেবে যুক্ত করুন' : 'Mark as Registered Student'}</span>
          </label>

          <div className="pt-1 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddModal(false)}
              className="px-4 py-2.5 rounded-xl bg-slate-100 text-slate-700 font-bold cursor-pointer"
            >
              {isBangla ? 'বাতিল' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={batches.length === 0}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#0B4D2C] to-[#13884D] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {isBangla ? 'সংরক্ষণ করুন' : 'Save Student'}
            </button>
          </div>
        </form>
      </AppModal>

      {/* Reusable Confirmation Pop-Up for All Critical Actions */}
      <ConfirmActionModal
        open={Boolean(confirmState)}
        onClose={() => setConfirmState(null)}
        onConfirm={handleRunConfirmedAction}
        loading={confirmLoading}
        tone="emerald"
        title={
          confirmState?.type === 'bulk_assign'
            ? isBangla ? 'একসাথে বিভাগ পরিবর্তন নিশ্চিতকরণ' : 'Confirm Bulk Update'
            : isBangla ? 'নতুন শিক্ষার্থী ভর্তি নিশ্চিতকরণ' : 'Confirm New Student Admission'
        }
        message={
          confirmState?.type === 'bulk_assign'
            ? isBangla
              ? `আপনি কি নিশ্চিতভাবে নির্বাচিত ${d(selectedIds.length)} জন শিক্ষার্থীর গ্রুপ / লেভেল / দাওয়াহ আপডেট করতে চান?`
              : `Apply selected group/level/Dawah updates to ${selectedIds.length} students?`
            : isBangla
            ? `আপনি কি নিশ্চিতভাবে নতুন শিক্ষার্থী "${newName.trim()}"-কে ভর্তি ও সংরক্ষণ করতে চান?`
            : `Confirm admitting and saving new student "${newName.trim()}"?`
        }
      />
    </>
  );

  return embedded ? viewBody : <DashboardShell>{viewBody}</DashboardShell>;
}
