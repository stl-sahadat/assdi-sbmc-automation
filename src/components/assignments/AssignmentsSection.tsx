'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { IconlyVector } from '@/components/icons/IconlyPro';
import { BrandedSelect } from '@/components/ui/BrandedSelect';
import { BrandedDatePicker } from '@/components/ui/BrandedCalendar';
import { AppModal } from '@/components/ui/AppModal';
import { useLanguage } from '@/contexts/LanguageContext';
import toast from 'react-hot-toast';

interface AssignmentsSectionProps {
  mode: 'STAFF' | 'STUDENT';
  detailBaseHref?: string;
}

export function AssignmentsSection({ mode, detailBaseHref }: AssignmentsSectionProps) {
  const { isBangla, d } = useLanguage();
  const [data, setData] = useState<any>({ assignments: [], batches: [], subjects: [] });
  const [loading, setLoading] = useState(true);

  // Staff filter state
  const [filterBatchGroup, setFilterBatchGroup] = useState('ALL');
  const [filterSubjectId, setFilterSubjectId] = useState('ALL');
  const [filterSubOption, setFilterSubOption] = useState<'ALL' | 'LEVEL_1' | 'LEVEL_2' | 'ALEM' | 'GENERAL'>('ALL');
  const [filterDate, setFilterDate] = useState('');
  const [staffViewTab, setStaffViewTab] = useState<'active' | 'history'>('active');

  // Staff Create Modal state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [batchId, setBatchId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [createSubOption, setCreateSubOption] = useState<'ALL' | 'LEVEL_1' | 'LEVEL_2' | 'ALEM' | 'GENERAL'>('ALL');
  const [dueDate, setDueDate] = useState(() => new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10));
  const [maxMarks, setMaxMarks] = useState('100');
  const [targetGroup, setTargetGroup] = useState('ALL');

  // Student submit & filter state (untouched)
  const [studentTab, setStudentTab] = useState<'pending' | 'submitted'>('pending');
  const [studentSubjectFilter, setStudentSubjectFilter] = useState('ALL');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [subText, setSubText] = useState<Record<string, string>>({});
  const [subUrl, setSubUrl] = useState<Record<string, string>>({});

  // Staff Assignment Detail & Student Grading Popup state
  const [selectedAssignmentId, setSelectedAssignmentId] = useState<string | null>(null);
  const [modalTab, setModalTab] = useState<'submitted' | 'not_submitted'>('submitted');
  const [isEditingModal, setIsEditingModal] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editDueDate, setEditDueDate] = useState('');
  const [editMaxMarks, setEditMaxMarks] = useState('100');

  const [gradingSub, setGradingSub] = useState<any>(null);
  const [gradeMark, setGradeMark] = useState('');
  const [gradeRemark, setGradeRemark] = useState('');
  const [savingGrade, setSavingGrade] = useState(false);
  const [notifying, setNotifying] = useState(false);
  const [showStudentTotalsModal, setShowStudentTotalsModal] = useState(false);
  const [summaryListModal, setSummaryListModal] = useState<'submitted' | 'pending' | null>(null);

  const loadAssignments = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/v1/assignments', { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        setData(json);
        if (!batchId && json.batches?.[0]) setBatchId(json.batches[0].id);
        if (!subjectId && json.subjects?.[0]) setSubjectId(json.subjects[0].id);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAssignments();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const getSubjectSubMode = (subId: string) => {
    const sub = (data.subjects || []).find((s: any) => s.id === subId);
    if (!sub) return null;
    const hay = `${sub.code || ''} ${sub.department || ''} ${sub.name || ''}`.toLowerCase();
    if (hay.includes('eng') || hay.includes('spoken')) return 'ENGLISH';
    if (hay.includes('dawah') || hay.includes('দাওয়াহ')) return 'DAWAH';
    return null;
  };

  const filterSubjectMode = useMemo(() => getSubjectSubMode(filterSubjectId), [filterSubjectId, data.subjects]);
  const createSubjectMode = useMemo(() => getSubjectSubMode(subjectId), [subjectId, data.subjects]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !batchId || !subjectId) return;
    // Combine subject sub-option (ALEM/GENERAL/LEVEL_1/LEVEL_2) if chosen, else targetGroup
    const finalLevel =
      createSubOption !== 'ALL' ? createSubOption : targetGroup;
    const res = await fetch('/api/v1/assignments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'create_assignment',
        title: title.trim(),
        description: description.trim() || title.trim(),
        batchId,
        subjectId,
        dueDate,
        level: finalLevel,
        maxMarks: Number(maxMarks || 100),
      }),
    });
    if (res.ok) {
      toast.success(isBangla ? 'নতুন অ্যাসাইনমেন্ট প্রকাশিত হয়েছে!' : 'Assignment created!');
      setTitle('');
      setDescription('');
      setCreateSubOption('ALL');
      setTargetGroup('ALL');
      setShowCreateModal(false);
      await loadAssignments();
    } else {
      const err = await res.json().catch(() => ({}));
      toast.error(err.error || 'Failed to create assignment');
    }
  };

  const handleStudentSubmit = async (assignmentId: string) => {
    const text = (subText[assignmentId] || '').trim();
    const url = (subUrl[assignmentId] || '').trim();
    if (!text && !url) {
      toast.error(isBangla ? 'উত্তর বা অ্যাসাইনমেন্ট লিংক লিখুন।' : 'Enter answer text or link.');
      return;
    }
    const res = await fetch('/api/v1/assignments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'submit_assignment',
        assignmentId,
        submissionText: text || null,
        fileUrl: url || null,
      }),
    });
    if (res.ok) {
      toast.success(isBangla ? 'অ্যাসাইনমেন্ট জমা সম্পন্ন!' : 'Assignment submitted!');
      setEditingId(null);
      await loadAssignments();
    } else {
      const errJson = await res.json().catch(() => ({}));
      toast.error(errJson.error || (isBangla ? 'জমা দেওয়া যায়নি।' : 'Failed to submit.'));
    }
  };

  const handleSaveStudentGrade = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gradingSub) return;
    setSavingGrade(true);
    try {
      const res = await fetch('/api/v1/assignments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'grade_submission',
          submissionId: gradingSub.id,
          marksAwarded: Number(gradeMark || 0),
          teacherRemarks: gradeRemark.trim() || null,
          status: 'GRADED',
        }),
      });
      if (res.ok) {
        toast.success(isBangla ? 'নম্বর ও মন্তব্য সংরক্ষিত হয়েছে!' : 'Grade saved!');
        setGradingSub(null);
        await loadAssignments();
      } else {
        toast.error('Failed to save grade');
      }
    } finally {
      setSavingGrade(false);
    }
  };

  const handleUpdateAssignment = async (e: React.FormEvent, assignmentId: string) => {
    e.preventDefault();
    const res = await fetch('/api/v1/assignments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'update_assignment',
        assignmentId,
        title: editTitle.trim(),
        description: editDesc.trim(),
        dueDate: editDueDate,
        maxMarks: Number(editMaxMarks || 100),
      }),
    });
    if (res.ok) {
      toast.success(isBangla ? 'অ্যাসাইনমেন্ট আপডেট হয়েছে!' : 'Assignment updated!');
      setIsEditingModal(false);
      await loadAssignments();
    } else {
      const err = await res.json().catch(() => ({}));
      toast.error(err.error || 'Failed to update');
    }
  };

  const handleNotifyPending = async (assignmentId: string) => {
    setNotifying(true);
    try {
      const res = await fetch('/api/v1/assignments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'notify_not_submitted', assignmentId }),
      });
      const j = await res.json();
      if (res.ok) {
        toast.success(
          isBangla
            ? `${d(j.notifiedCount || 0)} জন শিক্ষার্থীর কাছে রিমাইন্ডার পাঠানো হয়েছে!`
            : `Reminder sent to ${j.notifiedCount || 0} students!`
        );
      } else {
        toast.error(j.error || 'Failed to send reminder');
      }
    } finally {
      setNotifying(false);
    }
  };

  const handleDeleteAssignment = async (assignmentId: string) => {
    const res = await fetch('/api/v1/assignments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'delete_assignment', assignmentId }),
    });
    if (res.ok) {
      toast.success(isBangla ? 'অ্যাসাইনমেন্ট মুছে ফেলা হয়েছে!' : 'Assignment deleted!');
      setSelectedAssignmentId(null);
      await loadAssignments();
    } else {
      const err = await res.json().catch(() => ({}));
      toast.error(err.error || 'Failed to delete');
    }
  };

  const assignments = data.assignments || [];

  const filteredStaffAssignments = useMemo(() => {
    if (mode !== 'STAFF') return assignments;
    if (staffViewTab === 'history') return assignments;
    return assignments.filter((a: any) => {
      if (filterSubjectId !== 'ALL' && a.subjectId !== filterSubjectId) return false;
      if (filterBatchGroup !== 'ALL' && String(a.level || 'ALL') !== filterBatchGroup) return false;
      if (filterSubOption !== 'ALL' && String(a.level || 'ALL') !== filterSubOption) return false;
      if (filterDate) {
        const createdDay = new Date(a.createdAt).toISOString().slice(0, 10);
        const dueDay = new Date(a.dueDate).toISOString().slice(0, 10);
        if (createdDay !== filterDate && dueDay !== filterDate) return false;
      }
      return true;
    });
  }, [assignments, mode, staffViewTab, filterSubjectId, filterBatchGroup, filterSubOption, filterDate]);

  const levelBadgeLabel = (lv: string) => {
    if (lv === 'BATCH_39') return 'SBMC 39';
    if (lv === 'BATCH_40') return 'SBMC 40';
    if (lv === 'BATCH_41') return 'SBMC 41';
    if (lv === 'CREATIVE_A') return 'Creative A (39-41)';
    if (lv === 'CREATIVE_B') return 'Creative B (39-41)';
    if (lv === 'BUSINESS') return 'Business (39-41)';
    if (lv === 'ALEM') return isBangla ? 'আলেম' : 'Alem';
    if (lv === 'GENERAL') return isBangla ? 'জেনারেল' : 'General';
    if (lv === 'LEVEL_2') return isBangla ? 'লেভেল ২' : 'Level 2';
    return isBangla ? 'সকল শিক্ষার্থী' : 'All Students';
  };

  const assignmentStats = useMemo(() => {
    if (mode !== 'STAFF' || filteredStaffAssignments.length === 0) {
      return { avgSubmissionPct: 0, totalSubmitted: 0, totalPending: 0 };
    }
    let sumPct = 0;
    let totalSubmitted = 0;
    let totalPending = 0;
    for (const a of filteredStaffAssignments) {
      const subC = (a.submissions || []).length;
      const pendC = (a.notSubmittedStudents || []).length;
      const tot = subC + pendC;
      totalSubmitted += subC;
      totalPending += pendC;
      sumPct += tot > 0 ? (subC / tot) * 100 : 0;
    }
    return {
      avgSubmissionPct: Math.round(sumPct / filteredStaffAssignments.length),
      totalSubmitted,
      totalPending,
    };
  }, [filteredStaffAssignments, mode]);

  const studentTotals = useMemo(() => {
    const map = new Map<string, { studentId: string; roll: string; name: string; submittedCount: number; gradedCount: number; totalAwarded: number; totalMax: number }>();
    for (const a of filteredStaffAssignments) {
      for (const sub of a.submissions || []) {
        const key = sub.studentId;
        const cur = map.get(key) || {
          studentId: key,
          roll: sub.student?.studentIdNumber || '-',
          name: sub.student?.user?.fullName || '-',
          submittedCount: 0,
          gradedCount: 0,
          totalAwarded: 0,
          totalMax: 0,
        };
        cur.submittedCount += 1;
        if (sub.status === 'GRADED' && sub.marksAwarded !== null && sub.marksAwarded !== undefined) {
          cur.gradedCount += 1;
          cur.totalAwarded += Number(sub.marksAwarded);
          cur.totalMax += Number(a.maxMarks || 100);
        }
        map.set(key, cur);
      }
    }
    return Array.from(map.values()).sort((a, b) => a.roll.localeCompare(b.roll));
  }, [filteredStaffAssignments]);

  const activeAssign = assignments.find((x: any) => x.id === selectedAssignmentId) || null;

  return (
    <div className="glass-3d-bento rounded-[26px] p-5 space-y-4">
      {/* Header + Create Button & 2-Page Tabs */}
      {mode === 'STAFF' && detailBaseHref ? (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="px-4 py-2.5 rounded-xl bg-[#0B4D2C] text-white text-xs font-bold hover:bg-[#13884D] active:scale-[0.98] transition cursor-pointer self-start sm:self-center"
          >
            {isBangla ? '+ নতুন অ্যাসাইনমেন্ট যোগ করুন' : '+ Add New Assignment'}
          </button>

          <div className="inline-flex rounded-xl bg-[#F3F7F5] p-1 border border-emerald-200 text-xs font-bold self-start sm:self-center">
            <button
              type="button"
              onClick={() => setStaffViewTab('active')}
              className={`px-3.5 py-1.5 rounded-lg cursor-pointer ${staffViewTab === 'active' ? 'bg-[#0B4D2C] text-white' : 'text-[#0B4D2C]'}`}
            >
              {isBangla ? 'অ্যাসাইনমেন্টসমূহ' : 'Assignments'}
            </button>
            <button
              type="button"
              onClick={() => setStaffViewTab('history')}
              className={`px-3.5 py-1.5 rounded-lg cursor-pointer ${staffViewTab === 'history' ? 'bg-[#0B4D2C] text-white' : 'text-[#0B4D2C]'}`}
            >
              <span className="inline-flex items-center gap-1.5"><span>{isBangla ? 'ফুল হিস্ট্রি' : 'Full History'}</span><span className="px-1.5 py-0.5 rounded-full bg-emerald-100 text-[#0B4D2C] text-[10px] font-black font-numeric">{d(assignments.length)}</span></span>
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
            <IconlyVector name="document" size={18} className="text-[#13884D]" />
            <span>{isBangla ? 'অ্যাসাইনমেন্ট ও মূল্যায়ন' : 'Assignments & Grading'}</span>
          </h2>
          <div className="flex items-center gap-2">
            <span className="px-3 py-1 rounded-full bg-emerald-50 text-[#0B4D2C] text-xs font-bold font-numeric">
              {d(mode === 'STAFF' ? filteredStaffAssignments.length : assignments.length)} {isBangla ? 'টি অ্যাসাইনমেন্ট' : 'Assignments'}
            </span>
            {mode === 'STAFF' && staffViewTab === 'active' && (
              <button
                type="button"
                onClick={() => setShowCreateModal(true)}
                className="px-4 py-2 rounded-xl bg-[#0B4D2C] text-white text-xs font-bold hover:bg-[#13884D] active:scale-[0.98] transition cursor-pointer"
              >
                {isBangla ? '+ নতুন অ্যাসাইনমেন্ট যোগ করুন' : '+ Add New Assignment'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* STAFF: Clickable 3-Box Summary (Avg, Submitted, Pending) */}
      {mode === 'STAFF' && (
        <div className="grid grid-cols-3 gap-2.5 text-xs">
          <div className="p-3 rounded-2xl bg-[#F3F7F5] border border-emerald-100">
            <span className="text-slate-500 block font-bold">{isBangla ? 'গড় জমার হার' : 'Avg Submission'}</span>
            <strong className="text-lg font-black font-numeric text-[#0B4D2C]">{d(assignmentStats.avgSubmissionPct)}%</strong>
          </div>
          <button
            type="button"
            onClick={() => setSummaryListModal('submitted')}
            className="p-3 rounded-2xl bg-emerald-50/80 border border-emerald-200 hover:bg-emerald-100/80 text-left transition cursor-pointer"
          >
            <span className="text-slate-700 block font-bold">{isBangla ? 'মোট জমা হয়েছে' : 'Total Submitted'}</span>
            <strong className="text-lg font-black font-numeric text-[#0B4D2C]">{d(assignmentStats.totalSubmitted)}</strong>
          </button>
          <button
            type="button"
            onClick={() => setSummaryListModal('pending')}
            className="p-3 rounded-2xl bg-rose-50/80 border border-rose-200 hover:bg-rose-100/80 text-left transition cursor-pointer"
          >
            <span className="text-rose-700 block font-bold">{isBangla ? 'জমা বাকি আছে' : 'Total Pending'}</span>
            <strong className="text-lg font-black font-numeric text-rose-700">{d(assignmentStats.totalPending)}</strong>
          </button>
        </div>
      )}

      {/* STAFF: Clean Filter Bar (Batch/Group, Subject + Sub-option, Date) */}
      {mode === 'STAFF' && staffViewTab === 'active' && (
        <div className="p-3.5 rounded-2xl bg-[#F3F7F5] border border-emerald-100 space-y-2.5 text-xs">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            <BrandedSelect
              value={filterBatchGroup}
              onChange={setFilterBatchGroup}
              ariaLabel={isBangla ? 'ব্যাচ ও বিভাগ' : 'Batch & Group'}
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
            <BrandedSelect
              value={filterSubjectId}
              onChange={(val) => {
                setFilterSubjectId(val);
                setFilterSubOption('ALL');
              }}
              ariaLabel={isBangla ? 'বিষয়' : 'Subject'}
              options={[
                { value: 'ALL', label: isBangla ? 'আমার সকল বিষয়' : 'All My Subjects' },
                ...(data.subjects || []).map((s: any) => {
                  const subMode = getSubjectSubMode(s.id);
                  const lbl = isBangla ? s.nameBn || s.name : s.name;
                  return { value: s.id, label: subMode ? `${lbl} ▸` : lbl };
                }),
              ]}
            />
            <div className="col-span-2 sm:col-span-1 flex items-center gap-1.5 min-w-0">
              <div className="flex-1 min-w-0">
                <BrandedDatePicker value={filterDate} onChange={(val) => setFilterDate(val || '')} />
              </div>
              {filterDate && (
                <button
                  type="button"
                  onClick={() => setFilterDate('')}
                  className="px-2.5 py-2 rounded-xl bg-white border border-emerald-200 text-[#0B4D2C] font-bold cursor-pointer"
                >
                  {isBangla ? 'সব' : 'All'}
                </button>
              )}
            </div>
          </div>

          {filterSubjectMode === 'ENGLISH' && (
            <div className="flex flex-wrap items-center gap-2 pt-1.5 border-t border-emerald-100">
              <span className="font-bold text-[#0B4D2C]">{isBangla ? 'ইংলিশ লেভেল:' : 'English Level:'}</span>
              {(['ALL', 'LEVEL_1', 'LEVEL_2'] as const).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setFilterSubOption(opt)}
                  className={`px-3 py-1 rounded-full font-bold border cursor-pointer ${
                    filterSubOption === opt ? 'bg-[#0B4D2C] text-white border-[#0B4D2C]' : 'bg-white text-[#0B4D2C] border-emerald-200'
                  }`}
                >
                  {opt === 'ALL' ? (isBangla ? 'সকল' : 'All') : opt === 'LEVEL_1' ? (isBangla ? 'লেভেল ১' : 'Level 1') : (isBangla ? 'লেভেল ২' : 'Level 2')}
                </button>
              ))}
            </div>
          )}

          {filterSubjectMode === 'DAWAH' && (
            <div className="flex flex-wrap items-center gap-2 pt-1.5 border-t border-emerald-100">
              <span className="font-bold text-[#0B4D2C]">{isBangla ? 'দাওয়াহ গ্রুপ:' : 'Dawah Group:'}</span>
              {(['ALL', 'ALEM', 'GENERAL'] as const).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setFilterSubOption(opt)}
                  className={`px-3 py-1 rounded-full font-bold border cursor-pointer ${
                    filterSubOption === opt ? 'bg-[#0B4D2C] text-white border-[#0B4D2C]' : 'bg-white text-[#0B4D2C] border-emerald-200'
                  }`}
                >
                  {opt === 'ALL' ? (isBangla ? 'সকল' : 'All') : opt === 'ALEM' ? (isBangla ? 'আলেম' : 'Alem') : (isBangla ? 'জেনারেল' : 'General')}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* STUDENT MODE (100% Untouched) */}
      {mode === 'STUDENT' && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setStudentTab('pending')}
              className={`rounded-2xl px-3 py-3 text-xs sm:text-sm font-extrabold transition cursor-pointer ${
                studentTab === 'pending'
                  ? 'bg-[#0B4D2C] text-white shadow-md'
                  : 'glass-3d-bento text-[#0B4D2C] hover:border-emerald-400'
              }`}
            >
              {isBangla
                ? `বাকি অ্যাসাইনমেন্ট (${d(assignments.filter((x: any) => !x.mySubmission).length)})`
                : `Pending (${assignments.filter((x: any) => !x.mySubmission).length})`}
            </button>
            <button
              type="button"
              onClick={() => setStudentTab('submitted')}
              className={`rounded-2xl px-3 py-3 text-xs sm:text-sm font-extrabold transition cursor-pointer ${
                studentTab === 'submitted'
                  ? 'bg-[#0B4D2C] text-white shadow-md'
                  : 'glass-3d-bento text-[#0B4D2C] hover:border-emerald-400'
              }`}
            >
              {isBangla
                ? `জমা দেওয়া হিস্ট্রি (${d(assignments.filter((x: any) => Boolean(x.mySubmission)).length)})`
                : `Submitted (${assignments.filter((x: any) => Boolean(x.mySubmission)).length})`}
            </button>
          </div>
          <div className="sm:w-64">
            <BrandedSelect
              value={studentSubjectFilter}
              onChange={setStudentSubjectFilter}
              ariaLabel={isBangla ? 'বিষয় নির্বাচন করুন' : 'Select Subject'}
              options={[
                { value: 'ALL', label: isBangla ? 'সকল বিষয় / ক্লাস' : 'All Subjects' },
                ...(Array.from(
                  new Map(
                    assignments
                      .filter((x: any) => x.subject)
                      .map((x: any) => [
                        x.subject.id,
                        { value: x.subject.id, label: isBangla ? x.subject.nameBn || x.subject.name : x.subject.name },
                      ])
                  ).values()
                ) as Array<{ value: string; label: string }>),
              ]}
            />
          </div>
        </div>
      )}

      {/* Assignment List */}
      {loading ? (
        <p className="text-xs text-slate-500 text-center py-4">{isBangla ? 'লোড হচ্ছে...' : 'Loading...'}</p>
      ) : (() => {
        const displayList =
          mode === 'STUDENT'
            ? assignments.filter((a: any) => {
                if (studentSubjectFilter !== 'ALL' && a.subjectId !== studentSubjectFilter) return false;
                if (studentTab === 'pending') return !a.mySubmission;
                return Boolean(a.mySubmission);
              })
            : filteredStaffAssignments;

        if (displayList.length === 0) {
          return (
            <p className="text-xs text-slate-500 text-center py-6 bg-slate-50 rounded-xl">
              {mode === 'STUDENT'
                ? studentTab === 'pending'
                  ? isBangla ? 'এই মুহূর্তে কোনো বাকি অ্যাসাইনমেন্ট নেই।' : 'No pending assignments.'
                  : isBangla ? 'এখনো কোনো অ্যাসাইনমেন্ট জমা দেওয়া হয়নি।' : 'No submitted assignments yet.'
                : isBangla ? 'এই ফিল্টারে কোনো অ্যাসাইনমেন্ট নেই।' : 'No assignments found.'}
            </p>
          );
        }

        return (
          <div className={mode === 'STAFF' ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5' : 'space-y-2.5'}>
            {displayList.map((a: any) => {
              const isExpired = Boolean(a.dueDate && new Date() > new Date(a.dueDate));
              const isEditingThis = editingId === a.id;
              const subCount = (a.submissions || []).length;
              const gradedCount = (a.submissions || []).filter((x: any) => x.status === 'GRADED').length;
              const cardBody = (
                <>
                  <div className="flex flex-wrap justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">{a.title}</h3>
                      <p className="text-slate-600 mt-0.5">
                        {isBangla ? a.subject?.nameBn || a.subject?.name : a.subject?.name} • {levelBadgeLabel(String(a.level || 'ALL'))} •{' '}
                        {isBangla ? 'জমা শেষ:' : 'Due:'} {d(new Date(a.dueDate).toLocaleDateString('en-GB', { timeZone: 'Asia/Dhaka' }))} •{' '}
                        {isBangla ? 'পূর্ণমান:' : 'Max:'} {d(a.maxMarks)}
                      </p>
                      {mode === 'STUDENT' && a.description && a.description !== a.title && (
                        <p className="text-slate-500 mt-1">{a.description}</p>
                      )}
                    </div>
                    {mode === 'STUDENT' && (
                      <span className={`px-3 py-1 rounded-full font-bold h-fit ${
                        a.mySubmission?.status === 'GRADED'
                          ? 'bg-emerald-100 text-emerald-800'
                          : a.mySubmission
                          ? 'bg-sky-100 text-sky-800'
                          : isExpired
                          ? 'bg-rose-100 text-rose-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}>
                        {a.mySubmission
                          ? a.mySubmission.status === 'GRADED'
                            ? `${a.mySubmission.marksAwarded}/${a.maxMarks} (GRADED)`
                            : isBangla ? 'জমা হয়েছে' : a.mySubmission.status
                          : isExpired
                          ? isBangla ? 'সময় শেষ (বন্ধ)' : 'CLOSED'
                          : isBangla ? 'বাকি' : 'PENDING'}
                      </span>
                    )}
                    {mode === 'STAFF' && (
                      <div className="flex items-center gap-1.5 h-fit">
                        <span className="px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-[#0B4D2C] font-extrabold font-numeric">
                          {isBangla ? `জমা দিয়েছে: ${d(subCount)} জন` : `Submitted: ${subCount}`}
                        </span>
                        {gradedCount > 0 && (
                          <span className="px-2.5 py-1 rounded-full bg-sky-50 border border-sky-200 text-sky-800 font-bold font-numeric">
                            {isBangla ? `মূল্যায়িত: ${d(gradedCount)}` : `Graded: ${gradedCount}`}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {mode === 'STUDENT' && a.mySubmission && !isEditingThis && (
                    <div className="pt-1 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700">
                      <div className="flex flex-wrap items-center gap-2">
                        {a.mySubmission.fileUrl && (
                          <a href={a.mySubmission.fileUrl} target="_blank" rel="noreferrer" className="px-3 py-1 rounded-lg bg-sky-50 text-sky-800 font-bold underline">
                            {isBangla ? 'জমা দেওয়া লিংক দেখুন' : 'Open Submitted Link'}
                          </a>
                        )}
                        {a.mySubmission.submissionText && <span>{a.mySubmission.submissionText}</span>}
                      </div>
                      {!isExpired ? (
                        <button
                          type="button"
                          onClick={() => {
                            setSubUrl((p) => ({ ...p, [a.id]: a.mySubmission.fileUrl || '' }));
                            setSubText((p) => ({ ...p, [a.id]: a.mySubmission.submissionText || '' }));
                            setEditingId(a.id);
                          }}
                          className="px-3 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-[#0B4D2C] font-bold cursor-pointer"
                        >
                          {isBangla ? 'পরিবর্তন করুন' : 'Edit'}
                        </button>
                      ) : (
                        <span className="text-[11px] text-rose-600 font-bold">
                          {isBangla ? 'সময় শেষ — আর পরিবর্তন করা যাবে না' : 'Deadline passed (locked)'}
                        </span>
                      )}
                    </div>
                  )}

                  {mode === 'STUDENT' && ((!a.mySubmission && !isExpired) || isEditingThis) && (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-2 pt-1">
                      <input
                        value={subUrl[a.id] || ''}
                        onChange={(e) => setSubUrl((p) => ({ ...p, [a.id]: e.target.value }))}
                        placeholder={isBangla ? 'অ্যাসাইনমেন্ট লিংক দিন (https://...)' : 'Paste Assignment Link (https://...)'}
                        className="px-3 py-2 rounded-xl border border-emerald-200 bg-white"
                      />
                      <input
                        value={subText[a.id] || ''}
                        onChange={(e) => setSubText((p) => ({ ...p, [a.id]: e.target.value }))}
                        placeholder={isBangla ? 'সংক্ষিপ্ত নোট / মন্তব্য (ঐচ্ছিক)...' : 'Optional note...'}
                        className="px-3 py-2 rounded-xl border border-slate-200"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => handleStudentSubmit(a.id)}
                          className="flex-1 px-4 py-2 rounded-xl bg-[#13884D] text-white font-bold cursor-pointer"
                        >
                          {isEditingThis ? (isBangla ? 'আপডেট করুন' : 'Update') : isBangla ? 'লিংকসহ জমা দিন' : 'Submit Link'}
                        </button>
                        {isEditingThis && (
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="px-3 py-2 rounded-xl border border-slate-200 text-slate-600 font-bold cursor-pointer"
                          >
                            {isBangla ? 'বাতিল' : 'Cancel'}
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {mode === 'STUDENT' && !a.mySubmission && isExpired && (
                    <p className="text-[11px] font-bold text-rose-600 pt-1">
                      {isBangla ? 'জমা দেওয়ার নির্ধারিত সময় শেষ হয়ে গেছে — আর জমা দেওয়া যাবে না।' : 'Submission deadline has passed.'}
                    </p>
                  )}
                </>
              );

              if (mode === 'STAFF' && detailBaseHref) {
                return (
                  <Link
                    key={a.id}
                    href={`${detailBaseHref}/${a.id}`}
                    className="p-4 rounded-2xl border border-emerald-100 bg-white space-y-2 text-xs cursor-pointer hover:border-emerald-400 hover:shadow-sm transition block"
                  >
                    {cardBody}
                  </Link>
                );
              }

              return (
                <div
                  key={a.id}
                  onClick={() => {
                    if (mode === 'STAFF') {
                      setSelectedAssignmentId(a.id);
                      setModalTab('submitted');
                      setIsEditingModal(false);
                      setEditTitle(a.title || '');
                      setEditDesc(a.description || '');
                      setEditDueDate(new Date(a.dueDate).toISOString().slice(0, 10));
                      setEditMaxMarks(String(a.maxMarks || 100));
                    }
                  }}
                  className={`p-4 rounded-2xl border border-emerald-100 bg-white space-y-2 text-xs ${
                    mode === 'STAFF' ? 'cursor-pointer hover:border-emerald-400 hover:shadow-sm transition' : ''
                  }`}
                >
                  {cardBody}
                </div>
              );
            })}
          </div>
        );
      })()}

      {/* Popup 1: Create New Assignment */}
      {mode === 'STAFF' && (
        <AppModal
          open={showCreateModal}
          onClose={() => setShowCreateModal(false)}
          title={isBangla ? 'নতুন অ্যাসাইনমেন্ট তৈরি করুন' : 'Create New Assignment'}
          subtitle={isBangla ? 'ব্যাচ, বিষয় ও জমা দেওয়ার শেষ তারিখ নির্ধারণ করুন' : 'Select batch, subject and deadline'}
          maxWidthClass="max-w-lg"
        >
          <form onSubmit={handleCreate} className="space-y-3.5 text-xs">
            <div>
              <label className="block font-bold text-slate-700 mb-1">{isBangla ? 'অ্যাসাইনমেন্টের শিরোনাম' : 'Assignment Title'}</label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={isBangla ? 'যেমন: মার্কেটিং প্ল্যান অ্যাসাইনমেন্ট' : 'Assignment title...'}
                className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-200 bg-white outline-none focus:border-[#0B4D2C]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">{isBangla ? 'ব্যাচ / টার্গেট গ্রুপ' : 'Batch / Target Group'}</label>
                <BrandedSelect
                  value={targetGroup}
                  onChange={setTargetGroup}
                  options={[
                    { value: 'ALL', label: isBangla ? 'সকল শিক্ষার্থী' : 'All Students' },
                    { value: 'BATCH_39', label: 'SBMC 39' },
                    { value: 'BATCH_40', label: 'SBMC 40' },
                    { value: 'BATCH_41', label: 'SBMC 41' },
                    { value: 'CREATIVE_A', label: 'Creative A (39-41)' },
                    { value: 'CREATIVE_B', label: 'Creative B (39-41)' },
                    { value: 'BUSINESS', label: 'Business (39-41)' },
                  ]}
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">{isBangla ? 'বিষয়' : 'Subject'}</label>
                <BrandedSelect
                  value={subjectId}
                  onChange={(val) => {
                    setSubjectId(val);
                    setCreateSubOption('ALL');
                  }}
                  options={(data.subjects || []).map((s: any) => ({
                    value: s.id,
                    label: isBangla ? s.nameBn || s.name : s.name,
                  }))}
                />
              </div>
            </div>

            {createSubjectMode === 'ENGLISH' && (
              <div className="p-2.5 rounded-xl bg-[#F3F7F5] border border-emerald-100 flex flex-wrap items-center gap-2">
                <span className="font-bold text-[#0B4D2C]">{isBangla ? 'ইংলিশ লেভেল:' : 'English Level:'}</span>
                {(['ALL', 'LEVEL_1', 'LEVEL_2'] as const).map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setCreateSubOption(opt)}
                    className={`px-3 py-1 rounded-full font-bold border cursor-pointer ${
                      createSubOption === opt ? 'bg-[#0B4D2C] text-white border-[#0B4D2C]' : 'bg-white text-[#0B4D2C] border-emerald-200'
                    }`}
                  >
                    {opt === 'ALL' ? (isBangla ? 'সব লেভেল' : 'All') : opt === 'LEVEL_1' ? (isBangla ? 'লেভেল ১' : 'Level 1') : (isBangla ? 'লেভেল ২' : 'Level 2')}
                  </button>
                ))}
              </div>
            )}

            {createSubjectMode === 'DAWAH' && (
              <div className="p-2.5 rounded-xl bg-[#F3F7F5] border border-emerald-100 flex flex-wrap items-center gap-2">
                <span className="font-bold text-[#0B4D2C]">{isBangla ? 'দাওয়াহ গ্রুপ:' : 'Dawah Group:'}</span>
                {(['ALL', 'ALEM', 'GENERAL'] as const).map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setCreateSubOption(opt)}
                    className={`px-3 py-1 rounded-full font-bold border cursor-pointer ${
                      createSubOption === opt ? 'bg-[#0B4D2C] text-white border-[#0B4D2C]' : 'bg-white text-[#0B4D2C] border-emerald-200'
                    }`}
                  >
                    {opt === 'ALL' ? (isBangla ? 'সব' : 'All') : opt === 'ALEM' ? (isBangla ? 'আলেম' : 'Alem') : (isBangla ? 'জেনারেল' : 'General')}
                  </button>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">{isBangla ? 'জমা দেওয়ার শেষ তারিখ' : 'Due Date'}</label>
                <BrandedDatePicker value={dueDate} onChange={(val) => setDueDate(val || dueDate)} />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">{isBangla ? 'পূর্ণমান' : 'Max Marks'}</label>
                <input
                  type="number"
                  min={1}
                  value={maxMarks}
                  onChange={(e) => setMaxMarks(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-200 bg-white font-numeric outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {isBangla ? 'নির্দেশনা ও রেফারেন্স লিংক (ঐচ্ছিক)' : 'Instructions & Reference Link (Optional)'}
              </label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={isBangla ? 'অ্যাসাইনমেন্টের বিবরণ বা রেফারেন্স লিংক দিন...' : 'Instructions or reference URL...'}
                className="w-full px-3.5 py-2 rounded-xl border border-emerald-200 bg-white outline-none"
              />
            </div>

            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-[#0B4D2C] text-white font-bold hover:bg-[#13884D] cursor-pointer"
            >
              {isBangla ? 'অ্যাসাইনমেন্ট তৈরি করুন' : 'Create Assignment'}
            </button>
          </form>
        </AppModal>
      )}

      {/* Popup 2: Assignment Student List (Roll, Name, Marks + Total Submitted) */}
      {mode === 'STAFF' && activeAssign && (
        <AppModal
          open={Boolean(activeAssign)}
          onClose={() => { setSelectedAssignmentId(null); setIsEditingModal(false); }}
          title={activeAssign.title}
          subtitle={`${isBangla ? activeAssign.subject?.nameBn || activeAssign.subject?.name : activeAssign.subject?.name} • ${isBangla ? `মোট জমা দিয়েছে: ${d((activeAssign.submissions || []).length)} জন` : `Submitted: ${(activeAssign.submissions || []).length}`} | ${isBangla ? `বাকি: ${d((activeAssign.notSubmittedStudents || []).length)} জন` : `Pending: ${(activeAssign.notSubmittedStudents || []).length}`}`}
          maxWidthClass="max-w-2xl"
        >
          <div className="space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-emerald-100">
              <div className="inline-flex rounded-xl bg-[#F3F7F5] p-1 border border-emerald-200 font-bold">
                <button
                  type="button"
                  onClick={() => { setModalTab('submitted'); setIsEditingModal(false); }}
                  className={`px-3 py-1.5 rounded-lg cursor-pointer ${modalTab === 'submitted' && !isEditingModal ? 'bg-[#0B4D2C] text-white' : 'text-[#0B4D2C]'}`}
                >
                  {isBangla ? `জমা দিয়েছে (${d((activeAssign.submissions || []).length)})` : `Submitted (${(activeAssign.submissions || []).length})`}
                </button>
                <button
                  type="button"
                  onClick={() => { setModalTab('not_submitted'); setIsEditingModal(false); }}
                  className={`px-3 py-1.5 rounded-lg cursor-pointer ${modalTab === 'not_submitted' && !isEditingModal ? 'bg-rose-600 text-white' : 'text-rose-700'}`}
                >
                  {isBangla ? `জমা দেয়নি (${d((activeAssign.notSubmittedStudents || []).length)})` : `Not Submitted (${(activeAssign.notSubmittedStudents || []).length})`}
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setIsEditingModal((v) => !v)}
                  className="px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-[#0B4D2C] font-bold hover:bg-emerald-100 cursor-pointer"
                >
                  {isEditingModal ? (isBangla ? 'ফিরে যান' : 'Back') : (isBangla ? 'এডিট' : 'Edit')}
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteAssignment(activeAssign.id)}
                  className="px-3 py-1.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-bold hover:bg-rose-100 cursor-pointer"
                >
                  {isBangla ? 'মুছুন' : 'Delete'}
                </button>
              </div>
            </div>

            {isEditingModal ? (
              <form onSubmit={(e) => handleUpdateAssignment(e, activeAssign.id)} className="space-y-3 p-3.5 rounded-2xl bg-[#F3F7F5] border border-emerald-100">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">{isBangla ? 'শিরোনাম' : 'Title'}</label>
                  <input
                    required
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-emerald-200 bg-white outline-none"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">{isBangla ? 'শেষ তারিখ' : 'Due Date'}</label>
                    <BrandedDatePicker value={editDueDate} onChange={(val) => setEditDueDate(val || editDueDate)} />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">{isBangla ? 'পূর্ণমান' : 'Max Marks'}</label>
                    <input
                      type="number"
                      min={1}
                      value={editMaxMarks}
                      onChange={(e) => setEditMaxMarks(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-emerald-200 bg-white font-numeric outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">{isBangla ? 'নির্দেশনা / বিবরণ' : 'Instructions'}</label>
                  <textarea
                    rows={2}
                    value={editDesc}
                    onChange={(e) => setEditDesc(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-emerald-200 bg-white outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[#0B4D2C] text-white font-bold hover:bg-[#13884D] cursor-pointer"
                >
                  {isBangla ? 'আপডেট সংরক্ষণ করুন' : 'Save Changes'}
                </button>
              </form>
            ) : modalTab === 'submitted' ? (
              (activeAssign.submissions || []).length === 0 ? (
                <p className="py-6 text-center text-slate-500 bg-[#F3F7F5] rounded-xl">
                  {isBangla ? 'এখনো কোনো শিক্ষার্থী এই অ্যাসাইনমেন্টটি জমা দেয়নি।' : 'No student submissions yet.'}
                </p>
              ) : (
                <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                  <p className="text-[11px] text-slate-500">
                    {isBangla ? 'যেকোনো শিক্ষার্থীর নামের ওপর ক্লিক করে অ্যাসাইনমেন্ট লিংক দেখুন ও নম্বর দিন:' : 'Click any student to open link and grade:'}
                  </p>
                  {activeAssign.submissions.map((sub: any) => (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => {
                        setGradingSub(sub);
                        setGradeMark(sub.marksAwarded !== null && sub.marksAwarded !== undefined ? String(sub.marksAwarded) : '');
                        setGradeRemark(sub.teacherRemarks || '');
                      }}
                      className="w-full text-left p-3.5 rounded-2xl bg-[#F3F7F5] border border-emerald-100 hover:border-emerald-400 hover:bg-white transition cursor-pointer flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="font-extrabold text-slate-900 truncate">
                          {sub.student?.studentIdNumber} — {sub.student?.user?.fullName}
                        </p>
                      </div>
                      <span
                        className={`px-3 py-1 rounded-full font-extrabold font-numeric shrink-0 ${
                          sub.status === 'GRADED'
                            ? 'bg-emerald-100 text-[#0B4D2C]'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {sub.status === 'GRADED'
                          ? `${d(sub.marksAwarded ?? 0)} / ${d(activeAssign.maxMarks)}`
                          : isBangla ? 'নম্বর দিন →' : 'Grade →'}
                      </span>
                    </button>
                  ))}
                </div>
              )
            ) : (activeAssign.notSubmittedStudents || []).length === 0 ? (
              <p className="py-6 text-center text-[#0B4D2C] font-bold bg-emerald-50 rounded-xl">
                {isBangla ? 'সবাই অ্যাসাইনমেন্ট জমা দিয়েছে!' : 'All students have submitted!'}
              </p>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-rose-50 border border-rose-200">
                  <span className="text-rose-800 font-bold">
                    {isBangla
                      ? `মোট ${d((activeAssign.notSubmittedStudents || []).length)} জন এখনো জমা দেয়নি (সময় শেষে অটো ০ গণ্য হবে)`
                      : `${(activeAssign.notSubmittedStudents || []).length} pending`}
                  </span>
                  <button
                    type="button"
                    disabled={notifying}
                    onClick={() => handleNotifyPending(activeAssign.id)}
                    className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-bold hover:bg-rose-700 cursor-pointer disabled:opacity-50"
                  >
                    {notifying ? (isBangla ? 'পাঠানো হচ্ছে...' : 'Sending...') : isBangla ? 'বাকিদের রিমাইন্ডার পাঠান' : 'Send Reminder'}
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-80 overflow-y-auto pr-1">
                {activeAssign.notSubmittedStudents.map((st: any) => (
                  <div key={st.id} className="p-2.5 rounded-xl bg-rose-50/70 border border-rose-200 flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900 truncate">
                      {st.studentIdNumber} — {st.fullName}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[10px] font-bold shrink-0">
                      {isBangla ? 'বাকি' : 'Pending'}
                    </span>
                  </div>
                ))}
                </div>
              </div>
            )}
          </div>
        </AppModal>
      )}

      {/* Popup 3: Individual Student Submission Details & Grading (Subject, Name, Roll, Link, Marks) */}
      {mode === 'STAFF' && gradingSub && activeAssign && (
        <AppModal
          open={Boolean(gradingSub)}
          onClose={() => setGradingSub(null)}
          title={`${gradingSub.student?.studentIdNumber} — ${gradingSub.student?.user?.fullName}`}
          subtitle={`${isBangla ? activeAssign.subject?.nameBn || activeAssign.subject?.name : activeAssign.subject?.name} • ${activeAssign.title}`}
          maxWidthClass="max-w-md"
        >
          <form onSubmit={handleSaveStudentGrade} className="space-y-4 text-xs">
            <div className="p-3.5 rounded-2xl bg-[#F3F7F5] border border-emerald-100 space-y-2">
              <p className="font-bold text-[#0B4D2C]">
                {isBangla ? 'শিক্ষার্থীর জমা দেওয়া অ্যাসাইনমেন্ট:' : 'Student Submission:'}
              </p>
              {gradingSub.submissionText && <p className="text-slate-800">{gradingSub.submissionText}</p>}
              {gradingSub.fileUrl ? (
                <div className="space-y-2">
                  <a
                    href={gradingSub.fileUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="block p-2.5 rounded-xl bg-white border border-emerald-200 font-mono text-[11px] text-[#0B4D2C] underline break-all hover:bg-emerald-50"
                  >
                    {gradingSub.fileUrl}
                  </a>
                  <div className="flex flex-wrap gap-2">
                    <a
                      href={gradingSub.fileUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0B4D2C] text-white font-bold hover:bg-[#13884D]"
                    >
                      {isBangla ? 'লিংকে ঢুকুন →' : 'Open Link →'}
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(gradingSub.fileUrl);
                        toast.success(isBangla ? 'লিংক কপি হয়েছে!' : 'Link copied!');
                      }}
                      className="px-3 py-2 rounded-xl bg-white border border-emerald-300 text-[#0B4D2C] font-bold hover:bg-emerald-50 cursor-pointer"
                    >
                      {isBangla ? 'কপি করুন' : 'Copy'}
                    </button>
                  </div>
                </div>
              ) : (
                <p className="text-slate-500">{isBangla ? 'কোনো লিংক যুক্ত করা হয়নি।' : 'No link attached.'}</p>
              )}
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {isBangla ? `প্রাপ্ত নম্বর (পূর্ণমান: ${d(activeAssign.maxMarks)})` : `Marks (Max: ${activeAssign.maxMarks})`}
              </label>
              <input
                type="number"
                required
                min={0}
                max={activeAssign.maxMarks}
                value={gradeMark}
                onChange={(e) => setGradeMark(e.target.value)}
                placeholder="0"
                className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-200 bg-white font-mono font-bold outline-none focus:border-[#0B4D2C]"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {isBangla ? 'শিক্ষকের মন্তব্য (ঐচ্ছিক)' : 'Teacher Feedback (Optional)'}
              </label>
              <textarea
                rows={2}
                value={gradeRemark}
                onChange={(e) => setGradeRemark(e.target.value)}
                placeholder={isBangla ? 'শিক্ষার্থীর কাজের ওপর মন্তব্য লিখুন...' : 'Optional feedback...'}
                className="w-full px-3.5 py-2 rounded-xl border border-emerald-200 bg-white outline-none focus:border-[#0B4D2C]"
              />
            </div>

            <button
              type="submit"
              disabled={savingGrade}
              className="w-full py-2.5 rounded-xl bg-[#0B4D2C] text-white font-bold hover:bg-[#13884D] cursor-pointer disabled:opacity-50"
            >
              {savingGrade ? (isBangla ? 'সংরক্ষণ হচ্ছে...' : 'Saving...') : isBangla ? 'নম্বর সংরক্ষণ করুন' : 'Save Marks'}
            </button>
          </form>
        </AppModal>
      )}

      {/* Submitted / Pending Quick List Modal */}
      <AppModal
        open={Boolean(summaryListModal)}
        onClose={() => setSummaryListModal(null)}
        title={
          summaryListModal === 'submitted'
            ? isBangla ? 'জমা দেওয়া শিক্ষার্থীদের তালিকা' : 'Submitted Students'
            : isBangla ? 'জমা বাকি থাকা শিক্ষার্থীদের তালিকা' : 'Pending Students'
        }
        maxWidthClass="max-w-2xl"
      >
        <div className="space-y-2.5 max-h-[420px] overflow-y-auto modal-scroll-clean text-xs">
          {filteredStaffAssignments.length === 0 ? (
            <p className="text-slate-500 text-center py-6">{isBangla ? 'কোনো অ্যাসাইনমেন্ট নেই।' : 'No assignments found.'}</p>
          ) : summaryListModal === 'submitted' ? (
            (() => {
              const rows = filteredStaffAssignments.flatMap((a: any) =>
                (a.submissions || []).map((sub: any) => ({ assignment: a, sub }))
              );
              if (rows.length === 0) {
                return <p className="text-slate-500 text-center py-6">{isBangla ? 'এখনো কেউ জমা দেয়নি।' : 'No submissions yet.'}</p>;
              }
              return rows.map(({ assignment: a, sub }: any) => (
                <Link
                  key={sub.id}
                  href={detailBaseHref ? `${detailBaseHref}/${a.id}?tab=submitted` : '#'}
                  onClick={() => setSummaryListModal(null)}
                  className="p-3 rounded-xl bg-[#F3F7F5] border border-emerald-100 hover:border-emerald-400 flex items-center justify-between gap-2 transition"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-[#0B4D2C] truncate">
                      {sub.student?.user?.fullName || '-'} ({sub.student?.studentIdNumber || '-'})
                    </p>
                    <p className="text-[11px] text-slate-600 truncate">{a.title}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="px-2.5 py-1 rounded-lg bg-emerald-100 text-[#0B4D2C] font-bold font-numeric">
                      {sub.status === 'GRADED' ? `${d(sub.marksAwarded ?? 0)}/${d(a.maxMarks)}` : isBangla ? 'জমা হয়েছে' : 'Submitted'}
                    </span>
                  </div>
                </Link>
              ));
            })()
          ) : (
            (() => {
              const rows = filteredStaffAssignments.flatMap((a: any) =>
                (a.notSubmittedStudents || []).map((st: any) => ({ assignment: a, st }))
              );
              if (rows.length === 0) {
                return <p className="text-slate-500 text-center py-6">{isBangla ? 'সবাই জমা দিয়েছে!' : 'All submitted!'}</p>;
              }
              return rows.map(({ assignment: a, st }: any, idx: number) => (
                <Link
                  key={`${a.id}-${st.id || idx}`}
                  href={detailBaseHref ? `${detailBaseHref}/${a.id}?tab=not_submitted` : '#'}
                  onClick={() => setSummaryListModal(null)}
                  className="p-3 rounded-xl bg-rose-50/70 border border-rose-200 hover:border-rose-400 flex items-center justify-between gap-2 transition"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-rose-900 truncate">
                      {st.user?.fullName || st.fullName || '-'} ({st.studentIdNumber || '-'})
                    </p>
                    <p className="text-[11px] text-rose-700 truncate">{a.title}</p>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-white border border-rose-200 text-rose-700 font-bold shrink-0">
                    {isBangla ? 'বাকি →' : 'Pending →'}
                  </span>
                </Link>
              ));
            })()
          )}
        </div>
      </AppModal>

      {/* Popup 4: Student Total Assignment Marks */}
      {mode === 'STAFF' && (
        <AppModal
          open={showStudentTotalsModal}
          onClose={() => setShowStudentTotalsModal(false)}
          title={isBangla ? 'শিক্ষার্থীদের মোট অ্যাসাইনমেন্ট নম্বর' : 'Student Total Assignment Marks'}
          subtitle={isBangla ? 'ফিল্টার করা সব অ্যাসাইনমেন্ট মিলিয়ে প্রত্যেক শিক্ষার্থীর মোট প্রাপ্ত নম্বর' : 'Total marks across filtered assignments'}
          maxWidthClass="max-w-xl"
        >
          <div className="space-y-2.5 text-xs max-h-96 overflow-y-auto pr-1">
            {studentTotals.length === 0 ? (
              <p className="py-6 text-center text-slate-500 bg-[#F3F7F5] rounded-xl">
                {isBangla ? 'এখনো কোনো শিক্ষার্থীর জমা বা নম্বর পাওয়া যায়নি।' : 'No student submission marks yet.'}
              </p>
            ) : (
              studentTotals.map((st) => (
                <div key={st.studentId} className="p-3 rounded-2xl bg-[#F3F7F5] border border-emerald-100 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-extrabold text-slate-900 truncate">{st.roll} — {st.name}</p>
                    <p className="text-[11px] text-slate-500 font-numeric">
                      {isBangla ? `জমা: ${d(st.submittedCount)}টি • মূল্যায়িত: ${d(st.gradedCount)}টি` : `Submitted: ${st.submittedCount} • Graded: ${st.gradedCount}`}
                    </p>
                  </div>
                  <span className="px-3 py-1 rounded-full bg-emerald-100 text-[#0B4D2C] font-black font-numeric shrink-0">
                    {st.totalMax > 0 ? `${d(st.totalAwarded)} / ${d(st.totalMax)}` : isBangla ? 'নম্বর বাকি' : 'Pending'}
                  </span>
                </div>
              ))
            )}
          </div>
        </AppModal>
      )}
    </div>
  );
}
