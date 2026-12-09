'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { Iconly3DBadge, IconlyVector } from '@/components/icons/IconlyPro';
import { AppModal } from '@/components/ui/AppModal';
import { BrandedDatePicker } from '@/components/ui/BrandedCalendar';
import { BatchUploadModal } from '@/components/batches/BatchUploadModal';
import { GroupDivisionModal } from '@/components/students/GroupDivisionModal';
import { StudentDirectoryView } from '@/components/students/StudentDirectoryView';
import { useLanguage } from '@/contexts/LanguageContext';
import toast from 'react-hot-toast';

interface BatchItem {
  id: string;
  code: string;
  name: string;
  cycleLabel?: string | null;
  startDate: string;
  expectedEndDate: string;
  status: string;
  activeStudentsCount: number;
  inactiveStudentsCount: number;
  rollBatches?: Array<{ batchNumber: string; count: number }>;
  divisionCounts?: {
    common: number;
    creativeA: number;
    creativeB: number;
    business: number;
    level1: number;
    level2: number;
    dawahAlem?: number;
    dawahGeneral?: number;
  };
  _count?: {
    students: number;
    sessions: number;
    examinations: number;
  };
  warnings?: string[];
}

interface BatchStudent {
  id: string;
  studentIdNumber: string;
  fatherName?: string | null;
  status: string;
  isRegistered: boolean;
  trackGroup?: string;
  level?: string;
  educationBackground?: string;
  rollBatchNumber?: string | null;
  user?: {
    fullName: string;
    phone?: string | null;
  };
}

function toEnDigits(val: unknown): string {
  return String(val ?? '').replace(/[০-৯]/g, (ch) => String('০১২৩৪৫৬৭৮৯'.indexOf(ch)));
}

function toIsoDateInput(raw?: string): string {
  if (!raw) return '';
  const dt = new Date(raw);
  if (isNaN(dt.getTime())) return '';
  return dt.toISOString().slice(0, 10);
}

export default function AdminBatchesPage() {
  const { isBangla, d } = useLanguage();

  const [batches, setBatches] = useState<BatchItem[]>([]);
  const [students, setStudents] = useState<BatchStudent[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedBatchId, setSelectedBatchId] = useState<string | null>(null);
  const [detailTrackFilter, setDetailTrackFilter] = useState<string>('');

  // Upload / Create Batch modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [modalInitialBatchName, setModalInitialBatchName] = useState('');
  const [showDivisionModal, setShowDivisionModal] = useState(false);

  // Edit Batch modal
  const [editingBatch, setEditingBatch] = useState<BatchItem | null>(null);
  const [editName, setEditName] = useState('');
  const [editCycleLabel, setEditCycleLabel] = useState('');
  const [editStartDate, setEditStartDate] = useState('');
  const [editEndDate, setEditEndDate] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Toggle status & Delete confirmations
  const [toggleTarget, setToggleTarget] = useState<BatchItem | null>(null);
  const [toggling, setToggling] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<BatchItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [bRes, sRes] = await Promise.all([
        fetch('/api/v1/batches', { cache: 'no-store' }),
        fetch('/api/v1/students', { cache: 'no-store' }),
      ]);
      if (bRes.ok) {
        const bJson = await bRes.json();
        setBatches(bJson.batches || []);
      }
      if (sRes.ok) {
        const sJson = await sRes.json();
        setStudents(sJson.students || []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const existingRolls = useMemo(() => {
    return new Set(
      students.map((s) => toEnDigits(s.studentIdNumber).replace(/[#,\s]/g, '').trim().toLowerCase())
    );
  }, [students]);

  const existingBatchNames = useMemo(() => batches.map((b) => b.name), [batches]);

  const selectedBatch = useMemo(
    () => batches.find((b) => b.id === selectedBatchId) || null,
    [batches, selectedBatchId]
  );

  const selectedBatchStudentsAll = useMemo(() => {
    if (!selectedBatch) return [];
    return students.filter((s: any) => s.batchId === selectedBatch.id || s.batch?.id === selectedBatch.id);
  }, [students, selectedBatch]);

  const stats = useMemo(() => {
    const countOf = (b: BatchItem) => Math.max(1, b.rollBatches?.length || 0);
    const totalBatches = batches.reduce((sum, b) => sum + countOf(b), 0);
    const activeCount = batches
      .filter((b) => b.status === 'ONGOING' || b.status === 'PLANNED')
      .reduce((sum, b) => sum + countOf(b), 0);
    const completedCount = batches
      .filter((b) => b.status === 'COMPLETED')
      .reduce((sum, b) => sum + countOf(b), 0);
    return {
      totalBatches,
      activeBatches: activeCount,
      completedBatches: completedCount,
      totalStudents: students.length,
    };
  }, [batches, students]);

  const openEditModal = (batch: BatchItem) => {
    setEditingBatch(batch);
    setEditName(batch.name);
    setEditCycleLabel(batch.cycleLabel || '');
    setEditStartDate(toIsoDateInput(batch.startDate));
    setEditEndDate(toIsoDateInput(batch.expectedEndDate));
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBatch) return;
    setSavingEdit(true);
    try {
      const nameChanged = editName.trim() !== editingBatch.name.trim();
      const cycleUnchanged = editCycleLabel.trim() === (editingBatch.cycleLabel || '').trim();
      const resolvedCycleLabel = nameChanged && cycleUnchanged ? null : editCycleLabel.trim() || null;

      const res = await fetch('/api/v1/batches', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editingBatch.id,
          name: editName.trim(),
          cycleLabel: resolvedCycleLabel,
          startDate: editStartDate,
          expectedEndDate: editEndDate,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || (isBangla ? 'আপডেট করা যায়নি।' : 'Update failed.'));
        return;
      }
      toast.success(isBangla ? 'ব্যাচের তথ্য সফলভাবে সংরক্ষিত হয়েছে!' : 'Batch updated successfully!');
      setEditingBatch(null);
      await loadData();
    } catch {
      toast.error(isBangla ? 'সার্ভারের সাথে সংযোগ পাওয়া যায়নি।' : 'Connection error.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirmToggle = async () => {
    if (!toggleTarget) return;
    const currentlyActive = toggleTarget.status === 'ONGOING' || toggleTarget.status === 'PLANNED';
    setToggling(true);
    try {
      const res = await fetch('/api/v1/batches', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: toggleTarget.id,
          action: 'toggle_active',
          isActive: !currentlyActive,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || (isBangla ? 'স্ট্যাটাস পরিবর্তন করা যায়নি।' : 'Failed to toggle status.'));
        return;
      }
      toast.success(
        !currentlyActive
          ? isBangla ? `"${toggleTarget.name}" ব্যাচ পুনরায় সক্রিয় হয়েছে।` : 'Batch reactivated.'
          : isBangla ? `"${toggleTarget.name}" ব্যাচ সমাপ্ত ঘোষণা করা হয়েছে।` : 'Batch marked completed.'
      );
      setToggleTarget(null);
      await loadData();
    } finally {
      setToggling(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/v1/batches?id=${encodeURIComponent(deleteTarget.id)}`, {
        method: 'DELETE',
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || (isBangla ? 'ব্যাচ মুছে ফেলা যায়নি।' : 'Failed to delete batch.'));
        return;
      }
      toast.success(json.message || (isBangla ? 'ব্যাচ মুছে ফেলা হয়েছে।' : 'Batch deleted.'));
      if (selectedBatchId === deleteTarget.id) {
        setSelectedBatchId(null);
      }
      setDeleteTarget(null);
      await loadData();
    } finally {
      setDeleting(false);
    }
  };

  const openCreateOrUploadModal = (prefillName = '') => {
    setModalInitialBatchName(prefillName);
    setShowCreateModal(true);
  };

  return (
    <DashboardShell>
      <div className="space-y-6">
        {/* MASTER VIEW */}
        {!selectedBatch && (
          <>
            {/* Header Bento Banner */}
            <div className="glass-3d-bento rounded-[28px] p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <Iconly3DBadge name="category" tone="emerald" size="lg" />
                <div>
                  <h1 className="text-xl font-extrabold text-slate-900 dark:text-white">
                    {isBangla ? 'কোর্স, ব্যাচ ও বিভাগ' : 'Courses, Batches & Divisions'}
                  </h1>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                    {isBangla
                      ? 'ব্যাচ ও বিভাগ তৈরি, শিট আপলোড এবং গ্রুপ-লেভেল ব্যবস্থাপনা'
                      : 'Create batches & divisions, upload sheets, and manage tracks & levels'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => openCreateOrUploadModal('')}
                  className="px-4 py-2.5 rounded-full bg-gradient-to-r from-[#06381F] via-[#0B4D2C] to-[#12633D] text-white text-xs font-bold shadow-sm hover:opacity-95 transition cursor-pointer flex items-center gap-1.5"
                >
                  <span className="text-base leading-none">+</span>
                  <span>{isBangla ? 'নতুন ব্যাচ / শিট আপলোড' : 'New Batch / Upload Sheet'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowDivisionModal(true)}
                  className="px-4 py-2.5 rounded-full bg-white dark:bg-slate-800 border border-emerald-300 text-[#0B4D2C] dark:text-emerald-300 text-xs font-bold hover:bg-emerald-50 transition cursor-pointer"
                >
                  {isBangla ? 'বিভাগ ও লেভেল শিট' : 'Division Sheet'}
                </button>
                <Link
                  href="/admin/batches/completion"
                  className="px-4 py-2.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700 text-[#0B4D2C] dark:text-emerald-200 text-xs font-bold hover:bg-emerald-100 transition"
                >
                  {isBangla ? 'লেভেল, ট্রান্সফার ও সমাপ্তি →' : 'Levels, Transfer & Completion →'}
                </Link>
              </div>
            </div>

            {/* Top Stats Bento Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
              <div className="glass-emerald-card-subtle rounded-2xl p-4 border border-emerald-300/40 space-y-1">
                <span className="text-xs font-bold text-slate-500 block">
                  {isBangla ? 'মোট ব্যাচ' : 'Total Batches'}
                </span>
                <div className="text-2xl font-black font-numeric text-slate-900 dark:text-white">
                  {d(stats.totalBatches)}
                </div>
                <span className="text-[11px] text-slate-500">
                  {isBangla ? 'সকল নিবন্ধিত ব্যাচ' : 'All registered batches'}
                </span>
              </div>

              <div className="glass-emerald-card-subtle rounded-2xl p-4 border border-emerald-300/40 space-y-1">
                <span className="text-xs font-bold text-slate-500 block">
                  {isBangla ? 'সক্রিয় ব্যাচ' : 'Active Batches'}
                </span>
                <div className="text-2xl font-black font-numeric text-[#0B4D2C] dark:text-emerald-300">
                  {d(stats.activeBatches)}
                </div>
                <span className="text-[11px] text-emerald-700 dark:text-emerald-400">
                  {isBangla ? 'চলমান প্রশিক্ষণ ব্যাচ' : 'Currently running'}
                </span>
              </div>

              <div className="glass-emerald-card-subtle rounded-2xl p-4 border border-emerald-300/40 space-y-1">
                <span className="text-xs font-bold text-slate-500 block">
                  {isBangla ? 'সমাপ্ত ব্যাচ' : 'Completed Batches'}
                </span>
                <div className="text-2xl font-black font-numeric text-slate-800 dark:text-slate-200">
                  {d(stats.completedBatches)}
                </div>
                <span className="text-[11px] text-slate-500">
                  {isBangla ? 'সম্পন্ন হওয়া ব্যাচ' : 'Completed sessions'}
                </span>
              </div>

              <div className="glass-emerald-card-subtle rounded-2xl p-4 border border-emerald-300/40 space-y-1">
                <span className="text-xs font-bold text-slate-500 block">
                  {isBangla ? 'মোট শিক্ষার্থী' : 'Total Students'}
                </span>
                <div className="text-2xl font-black font-numeric text-[#0B4D2C] dark:text-emerald-300">
                  {d(stats.totalStudents)} {isBangla ? 'জন' : ''}
                </div>
                <span className="text-[11px] text-slate-500">
                  {isBangla ? 'ডেটাবেজে সংরক্ষিত' : 'Saved in database'}
                </span>
              </div>
            </div>

            {/* Training Batches Section */}
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 border-b border-emerald-200/70 dark:border-slate-700 pb-2.5">
                <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
                  {isBangla ? 'প্রশিক্ষণ ব্যাচসমূহ' : 'Training Batches'}
                </h2>
                <span className="px-3 py-1 bg-emerald-50 dark:bg-emerald-950/50 text-[#0B4D2C] dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 rounded-full text-xs font-bold">
                  {isBangla ? `মোট ${d(stats.totalBatches)}টি ব্যাচ` : `Total: ${stats.totalBatches} Batches`}
                </span>
              </div>

              {loading ? (
                <div className="glass-3d-bento rounded-3xl p-10 text-center text-xs font-semibold text-slate-500">
                  {isBangla ? 'ব্যাচের তথ্য লোড হচ্ছে...' : 'Loading batches...'}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5">
                  {/* Dashed Plus Card to Create Batch / Upload Sheet */}
                  <button
                    type="button"
                    onClick={() => openCreateOrUploadModal('')}
                    className="p-5 rounded-3xl border-2 border-dashed border-emerald-300 hover:border-[#0B4D2C] bg-emerald-50/45 hover:bg-emerald-50/85 dark:bg-emerald-950/20 transition-all duration-200 cursor-pointer flex flex-col items-center justify-center text-center space-y-2.5 min-h-[205px] group"
                  >
                    <div className="w-11 h-11 rounded-2xl bg-[#0B4D2C] group-hover:bg-[#13884D] text-white flex items-center justify-center text-xl font-bold shadow-xs transition-transform group-hover:scale-105">
                      +
                    </div>
                    <div>
                      <h3 className="font-extrabold text-sm text-slate-900 dark:text-white group-hover:text-[#0B4D2C]">
                        {isBangla ? 'নতুন ব্যাচ / শিট যোগ করুন' : 'Add New Batch / Sheet'}
                      </h3>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                        {isBangla
                          ? 'ব্যাচের নাম বা গুগল শিট, এক্সেল, ডক্স আপলোড করুন'
                          : 'Create batch or upload Sheet, Excel or Docs'}
                      </p>
                    </div>
                  </button>

                  {/* Batch Cycle Card + Side-by-Side Trade Cards (Creative A, Creative B, Business with dynamic cycle) */}
                  {batches.flatMap((b) => {
                    const isBatchActive = b.status === 'ONGOING' || b.status === 'PLANNED';
                    const startStr = toIsoDateInput(b.startDate);
                    const endStr = toIsoDateInput(b.expectedEndDate);
                    const rollBatches = b.rollBatches || [];
                    const totalCount = b._count?.students ?? b.activeStudentsCount + b.inactiveStudentsCount;
                    const batchNumbersList = rollBatches.map((rb) => d(rb.batchNumber)).join(', ');
                    const cyc = b.cycleLabel || b.name;
                    const dc = b.divisionCounts || {
                      common: 0,
                      creativeA: 0,
                      creativeB: 0,
                      business: 0,
                      level1: 0,
                      level2: 0,
                    };

                    const cardItems = [
                      {
                        key: b.id,
                        title: b.name,
                        count: totalCount,
                        tag:
                          rollBatches.length > 0
                            ? isBangla
                              ? `${d(rollBatches.length)}টি ব্যাচ: ${batchNumbersList}`
                              : `${rollBatches.length} Batches: ${rollBatches.map((rb) => rb.batchNumber).join(', ')}`
                            : '',
                        trackFilter: '',
                        ctaLabel: isBangla ? 'ব্যাচ ও শিক্ষার্থী তালিকা দেখুন' : 'Open Batches & List',
                      },
                      {
                        key: `${b.id}-CREATIVE_A`,
                        title: `Creative A (${cyc})`,
                        count: dc.creativeA,
                        tag: b.name,
                        trackFilter: 'CREATIVE_A',
                        ctaLabel: isBangla ? 'Creative A তালিকা দেখুন' : 'View Creative A List',
                      },
                      {
                        key: `${b.id}-CREATIVE_B`,
                        title: `Creative B (${cyc})`,
                        count: dc.creativeB,
                        tag: b.name,
                        trackFilter: 'CREATIVE_B',
                        ctaLabel: isBangla ? 'Creative B তালিকা দেখুন' : 'View Creative B List',
                      },
                      {
                        key: `${b.id}-BUSINESS`,
                        title: `Business (${cyc})`,
                        count: dc.business,
                        tag: b.name,
                        trackFilter: 'BUSINESS',
                        ctaLabel: isBangla ? 'Business তালিকা দেখুন' : 'View Business List',
                      },
                    ];

                    return cardItems.map((card) => (
                      <div
                        key={card.key}
                        onClick={() => {
                          setSelectedBatchId(b.id);
                          setDetailTrackFilter(card.trackFilter);
                        }}
                        className={`p-5 rounded-3xl border transition-all duration-200 cursor-pointer flex flex-col justify-between space-y-3.5 glass-emerald-card-subtle hover:border-[#0B4D2C] shadow-xs hover:shadow-md hover:-translate-y-0.5 group ${
                          !isBatchActive ? 'opacity-85' : ''
                        }`}
                      >
                        <div className="space-y-3">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            {isBatchActive ? (
                              <span className="px-2.5 py-0.5 rounded-full text-[10.5px] font-bold bg-[#E8F8F0] text-[#047857] border border-emerald-200 inline-flex items-center gap-1.5">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                <span>{isBangla ? 'সক্রিয় ব্যাচ' : 'Active Batch'}</span>
                              </span>
                            ) : (
                              <span className="px-2.5 py-0.5 rounded-full text-[10.5px] font-bold bg-rose-50 text-rose-700 border border-rose-200 inline-flex items-center gap-1.5">
                                <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                                <span>{isBangla ? 'সমাপ্ত' : 'Completed'}</span>
                              </span>
                            )}
                            <span className="text-xs text-slate-800 font-extrabold font-numeric bg-slate-100/90 px-2.5 py-0.5 rounded-lg border border-slate-200">
                              {isBangla ? `মোট: ${d(card.count)} জন` : `${card.count} Students`}
                            </span>
                          </div>

                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <h3 className="text-lg font-black text-slate-900 dark:text-white tracking-tight group-hover:text-[#0B4D2C] transition-colors">
                              {card.title}
                            </h3>
                            {card.tag && (
                              <span className="px-2.5 py-0.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-[#0B4D2C] dark:text-emerald-300 border border-emerald-200/80 text-[11px] font-bold font-numeric">
                                {card.tag}
                              </span>
                            )}
                          </div>

                          {/* Schedule Date Bar with Inline Edit Pencil */}
                          <div className="text-[11px] text-slate-700 dark:text-slate-200 font-semibold bg-white/80 dark:bg-slate-800/80 p-2.5 rounded-xl border border-emerald-100 dark:border-slate-700 flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <IconlyVector name="calendar" size={14} className="text-[#0B4D2C] shrink-0" />
                              <span className="truncate font-numeric">
                                {d(startStr)} — {d(endStr)}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openEditModal(b);
                              }}
                              aria-label={isBangla ? 'ব্যাচের নাম ও তারিখ এডিট' : 'Edit batch'}
                              className="w-7 h-7 rounded-lg bg-white dark:bg-slate-900 hover:bg-emerald-50 text-slate-600 hover:text-[#0B4D2C] border border-slate-200 dark:border-slate-700 flex items-center justify-center transition cursor-pointer shrink-0"
                              title={isBangla ? 'ব্যাচের নাম ও তারিখ এডিট করুন' : 'Edit batch name & dates'}
                            >
                              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  strokeWidth="2.2"
                                  d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"
                                />
                              </svg>
                            </button>
                          </div>
                        </div>

                        <div className="pt-2 border-t border-emerald-100/80 dark:border-slate-700 flex items-center justify-between">
                          <span className="text-xs font-extrabold text-[#0B4D2C] dark:text-emerald-300 flex items-center gap-1">
                            <span>{card.ctaLabel}</span>
                            <span className="group-hover:translate-x-1 transition-transform">→</span>
                          </span>
                        </div>
                      </div>
                    ));
                  })}
                </div>
              )}
            </div>
          </>
        )}

        {/* DEDICATED BATCH DETAILS VIEW */}
        {selectedBatch && (
          <div className="space-y-5">
            {/* Back + Breadcrumb */}
            <div className="glass-3d-bento rounded-2xl p-3.5 sm:p-4 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => {
                  setSelectedBatchId(null);
                  setDetailTrackFilter('');
                }}
                className="px-4 py-2 bg-emerald-50 hover:bg-emerald-100 text-[#0B4D2C] border border-emerald-200 rounded-full text-xs font-bold transition flex items-center gap-2 cursor-pointer"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.4" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
                </svg>
                <span>{isBangla ? 'সকল ব্যাচে ফিরুন' : 'Back to All Batches'}</span>
              </button>

              <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                <span className="hidden sm:inline">{isBangla ? 'কোর্স, ব্যাচ ও বিভাগ' : 'Courses, Batches & Divisions'}</span>
                <span className="hidden sm:inline">/</span>
                <span className="font-extrabold text-[#0B4D2C] bg-emerald-100/90 px-3 py-1 rounded-xl">
                  {selectedBatch.name}
                </span>
              </div>
            </div>

            {/* Compact Batch Header & Controls */}
            <div className="glass-3d-bento rounded-3xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 relative z-20">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="text-xl sm:text-2xl font-black text-[#06381F] dark:text-white px-3 py-1 rounded-2xl bg-emerald-50/90 dark:bg-emerald-950/60 border border-emerald-200/80 shadow-2xs">
                    {selectedBatch.name}
                  </h1>
                  <span className="px-3.5 py-1.5 rounded-full text-xs font-black bg-gradient-to-r from-[#0B4D2C] to-[#13884D] text-white shadow-sm">
                    {isBangla
                      ? `মোট শিক্ষার্থী: ${d(selectedBatchStudentsAll.length)} জন`
                      : `Total Students: ${selectedBatchStudentsAll.length}`}
                  </span>
                  {selectedBatch.status === 'ONGOING' || selectedBatch.status === 'PLANNED' ? (
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#E8F8F0] text-[#047857] border border-emerald-200">
                      {isBangla ? 'সক্রিয়' : 'Active'}
                    </span>
                  ) : (
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                      {isBangla ? 'সমাপ্ত' : 'Completed'}
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 font-semibold font-numeric">
                  {isBangla ? 'সময়সূচি: ' : 'Schedule: '}
                  {d(toIsoDateInput(selectedBatch.startDate))} — {d(toIsoDateInput(selectedBatch.expectedEndDate))}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => openCreateOrUploadModal(selectedBatch.name)}
                  className="px-3.5 py-2 rounded-xl bg-[#0B4D2C] hover:bg-[#083820] text-white text-xs font-bold cursor-pointer transition"
                >
                  {isBangla ? '+ শিট থেকে শিক্ষার্থী যোগ' : '+ Add from Sheet'}
                </button>
                <button
                  type="button"
                  onClick={() => openEditModal(selectedBatch)}
                  className="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-emerald-300 text-[#0B4D2C] dark:text-emerald-300 text-xs font-bold cursor-pointer hover:bg-emerald-50 transition"
                >
                  {isBangla ? 'নাম ও তারিখ এডিট' : 'Edit Name & Dates'}
                </button>
                <button
                  type="button"
                  onClick={() => setToggleTarget(selectedBatch)}
                  className={`px-3.5 py-2 rounded-xl text-white text-xs font-bold cursor-pointer transition ${
                    selectedBatch.status === 'ONGOING' || selectedBatch.status === 'PLANNED'
                      ? 'bg-amber-600 hover:bg-amber-700'
                      : 'bg-emerald-700 hover:bg-emerald-800'
                  }`}
                >
                  {selectedBatch.status === 'ONGOING' || selectedBatch.status === 'PLANNED'
                    ? isBangla ? 'ব্যাচ সমাপ্ত করুন' : 'Complete Batch'
                    : isBangla ? 'পুনরায় সক্রিয় করুন' : 'Reactivate Batch'}
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(selectedBatch)}
                  className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer transition"
                >
                  {isBangla ? 'ব্যাচ মুছে ফেলুন' : 'Delete Batch'}
                </button>
              </div>
            </div>

            {/* Full Student Directory inside this Batch / Division */}
            <StudentDirectoryView
              key={`${selectedBatch.id}-${detailTrackFilter}`}
              mode="all"
              embedded
              initialBatchId={selectedBatch.id}
              initialTrackGroup={detailTrackFilter}
              headerTitle={
                detailTrackFilter === 'CREATIVE_A'
                  ? `Creative A (${selectedBatch.cycleLabel || selectedBatch.name})`
                  : detailTrackFilter === 'CREATIVE_B'
                    ? `Creative B (${selectedBatch.cycleLabel || selectedBatch.name})`
                    : detailTrackFilter === 'BUSINESS'
                      ? `Business (${selectedBatch.cycleLabel || selectedBatch.name})`
                      : isBangla
                        ? `${selectedBatch.name} — শিক্ষার্থী তালিকা`
                        : `${selectedBatch.name} — Student List`
              }
              headerSubtitle={
                isBangla
                  ? 'এই ব্যাচের শিক্ষার্থী তালিকা, গ্রুপ, রোল ও বিস্তারিত তথ্য ব্যবস্থাপনা'
                  : 'Student list, groups, roll numbers and full details for this batch'
              }
              onDataMutated={loadData}
            />
          </div>
        )}
      </div>

      {/* Unified Create Batch / Upload Sheet, Docs, Excel Modal */}
      <BatchUploadModal
        open={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        onSuccess={loadData}
        existingRolls={existingRolls}
        existingBatchNames={existingBatchNames}
        initialBatchName={modalInitialBatchName}
      />

      {/* Batch & Department Division Sheet Upload Modal */}
      <GroupDivisionModal
        open={showDivisionModal}
        onClose={() => setShowDivisionModal(false)}
        onSuccess={loadData}
      />

      {/* Centered Modal: Edit Batch Name & Dates */}
      <AppModal
        open={Boolean(editingBatch)}
        onClose={() => !savingEdit && setEditingBatch(null)}
        title={isBangla ? 'ব্যাচের নাম ও সময়সূচি সম্পাদনা' : 'Edit Batch Name & Schedule'}
        subtitle={editingBatch?.name}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSaveEdit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
              {isBangla ? 'ব্যাচের নাম' : 'Batch Name'}
            </label>
            <input
              type="text"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              required
              className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold outline-none focus:border-[#0B4D2C]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
              {isBangla ? 'কোর্স সাইকেল (ঐচ্ছিক)' : 'Batch Cycle (Optional)'}
            </label>
            <input
              type="text"
              value={editCycleLabel}
              onChange={(e) => setEditCycleLabel(e.target.value)}
              placeholder={isBangla ? 'যেমন: 39-41 বা 42-44' : 'e.g. 39-41 or 42-44'}
              className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold outline-none focus:border-[#0B4D2C]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                {isBangla ? 'শুরুর তারিখ' : 'Start Date'}
              </label>
              <BrandedDatePicker
                value={editStartDate}
                onChange={setEditStartDate}
                label={isBangla ? 'শুরুর তারিখ' : 'Start Date'}
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                {isBangla ? 'সমাপ্তির তারিখ' : 'End Date'}
              </label>
              <BrandedDatePicker
                value={editEndDate}
                onChange={setEditEndDate}
                label={isBangla ? 'সমাপ্তির তারিখ' : 'End Date'}
              />
            </div>
          </div>

          <div className="pt-1 flex justify-end gap-2">
            <button
              type="button"
              disabled={savingEdit}
              onClick={() => setEditingBatch(null)}
              className="px-4 py-2.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
            >
              {isBangla ? 'বাতিল' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={savingEdit}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#0B4D2C] to-[#13884D] text-white text-xs font-bold cursor-pointer"
            >
              {savingEdit ? (isBangla ? 'সংরক্ষণ হচ্ছে...' : 'Saving...') : isBangla ? 'সংরক্ষণ করুন' : 'Save Changes'}
            </button>
          </div>
        </form>
      </AppModal>

      {/* Centered Modal: Toggle Batch Active / Completed */}
      <AppModal
        open={Boolean(toggleTarget)}
        onClose={() => !toggling && setToggleTarget(null)}
        title={
          toggleTarget && (toggleTarget.status === 'ONGOING' || toggleTarget.status === 'PLANNED')
            ? isBangla ? 'ব্যাচ সমাপ্তির ঘোষণা' : 'Complete Batch'
            : isBangla ? 'ব্যাচ পুনরায় সক্রিয়করণ' : 'Reactivate Batch'
        }
        subtitle={toggleTarget?.name}
        maxWidthClass="max-w-md"
      >
        {toggleTarget && (
          <div className="space-y-4">
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {toggleTarget.status === 'ONGOING' || toggleTarget.status === 'PLANNED'
                ? isBangla
                  ? `আপনি কি নিশ্চিতভাবে "${toggleTarget.name}" ব্যাচটি সমাপ্ত ঘোষণা করতে চান?`
                  : `Mark "${toggleTarget.name}" as completed?`
                : isBangla
                ? `আপনি কি "${toggleTarget.name}" ব্যাচটি পুনরায় সক্রিয় করতে চান?`
                : `Reactivate "${toggleTarget.name}"?`}
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={toggling}
                onClick={() => setToggleTarget(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
              >
                {isBangla ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={toggling}
                onClick={handleConfirmToggle}
                className={`px-5 py-2 rounded-xl text-white text-xs font-bold cursor-pointer ${
                  toggleTarget.status === 'ONGOING' || toggleTarget.status === 'PLANNED'
                    ? 'bg-amber-600 hover:bg-amber-700'
                    : 'bg-[#0B4D2C] hover:bg-[#13884D]'
                }`}
              >
                {toggling
                  ? isBangla ? 'অপেক্ষা করুন...' : 'Processing...'
                  : toggleTarget.status === 'ONGOING' || toggleTarget.status === 'PLANNED'
                  ? isBangla ? 'হ্যাঁ, সমাপ্ত করুন' : 'Yes, Complete'
                  : isBangla ? 'হ্যাঁ, সক্রিয় করুন' : 'Yes, Reactivate'}
              </button>
            </div>
          </div>
        )}
      </AppModal>

      {/* Centered Modal: Delete Batch */}
      <AppModal
        open={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        title={isBangla ? 'ব্যাচ স্থায়ীভাবে মুছে ফেলা' : 'Delete Batch'}
        subtitle={deleteTarget?.name}
        maxWidthClass="max-w-md"
      >
        {deleteTarget && (
          <div className="space-y-4">
            <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-800 font-semibold leading-relaxed">
              {isBangla
                ? `সতর্কতা: "${deleteTarget.name}" ব্যাচ মুছে ফেললে এর অন্তর্ভুক্ত সকল শিক্ষার্থী এবং তাদের রেকর্ডও স্থায়ীভাবে মুছে যাবে।`
                : `Warning: Deleting "${deleteTarget.name}" will permanently remove all students and records in this batch.`}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
              >
                {isBangla ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
              >
                {deleting ? (isBangla ? 'মুছে ফেলা হচ্ছে...' : 'Deleting...') : isBangla ? 'ব্যাচ মুছে ফেলুন' : 'Delete Batch'}
              </button>
            </div>
          </div>
        )}
      </AppModal>
    </DashboardShell>
  );
}
