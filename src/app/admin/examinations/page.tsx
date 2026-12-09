'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { Iconly3DBadge } from '@/components/icons/IconlyPro';
import { BrandedSelect } from '@/components/ui/BrandedSelect';
import { BrandedDatePicker } from '@/components/ui/BrandedCalendar';
import { FileDownloadMenu } from '@/components/ui/FileDownloadMenu';
import { AppModal } from '@/components/ui/AppModal';
import { ConfirmActionModal } from '@/components/ui/ConfirmActionModal';
import {
  GoogleFormQuestionView,
  computeSplitTotal,
  normalizeLoadedQuestions,
} from '@/components/exam/GoogleFormExamShared';
import { buildCoordinatorBatchOptions, matchesCoordinatorBatchFilter } from '@/lib/group-labels';
import { useLanguage } from '@/contexts/LanguageContext';
import toast from 'react-hot-toast';

function computeClientGrade(marksStr: string, totalMarks = 100, _passMarks = 50) {
  if (!marksStr.trim()) return { pct: '—', grade: '—', pass: null as boolean | null };
  const marks = Number(marksStr);
  if (!Number.isFinite(marks)) return { pct: '—', grade: '—', pass: null as boolean | null };
  const pct = totalMarks > 0 ? Math.round((marks / totalMarks) * 1000) / 10 : 0;
  const pass = pct >= 50;
  let grade = 'F';
  if (pct >= 80) grade = 'A+';
  else if (pct >= 70) grade = 'A';
  else if (pct >= 60) grade = 'A-';
  else if (pct >= 50) grade = 'B';
  return { pct: `${pct}%`, grade, pass };
}

export default function AdminExaminationsPage() {
  const { isBangla, d } = useLanguage();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  // Page filters
  const [filterBatchId, setFilterBatchId] = useState('');
  const [filterLevel, setFilterLevel] = useState('');
  const [filterQuery, setFilterQuery] = useState('');

  const [step1Info, setStep1Info] = useState<any>(null);
  const [confirmChecked, setConfirmChecked] = useState(false);

  // Full Create Examination Form Fields (PDF Card 6)
  const [name, setName] = useState('');
  const [batchId, setBatchId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [level, setLevel] = useState('LEVEL_1');
  const [examType, setExamType] = useState('MIDTERM');
  const [examDate, setExamDate] = useState('');
  const [totalMarks, setTotalMarks] = useState('100');
  const [passMarks, setPassMarks] = useState('50');
  const [writtenMaxMarks, setWrittenMaxMarks] = useState('20');
  const [practicalMaxMarks, setPracticalMaxMarks] = useState('80');
  const [vivaMaxMarks, setVivaMaxMarks] = useState('0');
  const [hasOnlineForm, setHasOnlineForm] = useState(true);
  const [assessmentMethod, setAssessmentMethod] = useState('অ্যাসাইনমেন্ট ৮০% + পরীক্ষা ২০%');
  const [syllabus, setSyllabus] = useState('');

  // Marks Entry Modal State (Written + Practical + Viva)
  const [marksExam, setMarksExam] = useState<any>(null);
  const [writtenDraft, setWrittenDraft] = useState<Record<string, string>>({});
  const [practicalDraft, setPracticalDraft] = useState<Record<string, string>>({});
  const [vivaDraft, setVivaDraft] = useState<Record<string, string>>({});
  const [attDraft, setAttDraft] = useState<Record<string, string>>({});
  const [marksRollFilter, setMarksRollFilter] = useState('');
  const [marksChangeReason, setMarksChangeReason] = useState('');

  // Question Paper Review & Approval Modal
  const [reviewPaperExam, setReviewPaperExam] = useState<any>(null);
  const [paperReviewNote, setPaperReviewNote] = useState('');
  const [reviewingPaper, setReviewingPaper] = useState(false);

  // Excel/CSV Draft Import Modal State
  const [importExam, setImportExam] = useState<any>(null);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importReason, setImportReason] = useState('');
  const [importSummary, setImportSummary] = useState<any>(null);
  const [importing, setImporting] = useState(false);

  // Results & Version History Viewer Modal
  const [inspectExam, setInspectExam] = useState<any>(null);
  const [inspectSearch, setInspectSearch] = useState('');

  const [confirmAction, setConfirmAction] = useState<
    | { type: 'create_exam' }
    | { type: 'save_marks' }
    | { type: 'step1'; examinationId: string; title: string }
    | { type: 'step2' }
    | null
  >(null);
  const [submitting, setSubmitting] = useState(false);

  const loadExams = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/v1/examinations', { cache: 'no-store' });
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
    loadExams();
  }, []);

  const examinations = useMemo(() => data?.examinations || [], [data]);
  const batches = useMemo(() => data?.batches || [], [data]);
  const subjects = useMemo(() => data?.subjects || [], [data]);
  const students = useMemo(() => data?.students || [], [data]);

  const batchOptions = useMemo(() => batches.map((b: any) => ({ value: b.id, label: b.name })), [batches]);
  const filterBatchOptions = useMemo(
    () => buildCoordinatorBatchOptions(batches, { isBangla, allValue: '' }),
    [batches, isBangla]
  );
  const subjectOptions = useMemo(
    () => subjects.map((s: any) => ({ value: s.id, label: isBangla ? s.nameBn || s.name : s.name })),
    [subjects, isBangla]
  );

  const filteredExams = useMemo(() => {
    const q = filterQuery.trim().toLowerCase();
    return examinations.filter((ex: any) => {
      if (filterBatchId) {
        if (filterBatchId.startsWith('batch:') || filterBatchId.startsWith('roll:')) {
          const bTarget = filterBatchId.startsWith('batch:') ? filterBatchId.slice(6) : filterBatchId.split(':')[1];
          if (bTarget && ex.batchId !== bTarget) return false;
        } else if (filterBatchId.startsWith('track:')) {
          const tk = filterBatchId.slice(6);
          const exLv = String(ex.level || '').toUpperCase();
          const dept = String(ex.subject?.department || '').toUpperCase();
          if (exLv && exLv !== 'ALL' && exLv !== 'LEVEL_1' && exLv !== 'LEVEL_2' && exLv !== tk) {
            return false;
          }
          if ((!exLv || exLv === 'ALL' || exLv.startsWith('LEVEL_')) && dept && !dept.includes(tk.replace('_', ' '))) {
            return false;
          }
        } else if (!matchesCoordinatorBatchFilter(filterBatchId, { batchId: ex.batchId })) {
          return false;
        }
      }
      if (filterLevel && ex.level !== filterLevel) return false;
      if (q) {
        const matchExam =
          String(ex.name || '').toLowerCase().includes(q) ||
          String(ex.subject?.name || '').toLowerCase().includes(q) ||
          String(ex.subject?.nameBn || '').toLowerCase().includes(q);
        const matchStudent = (ex.results || []).some(
          (r: any) =>
            String(r.student?.studentIdNumber || '').toLowerCase().includes(q) ||
            String(r.student?.user?.fullName || '').toLowerCase().includes(q)
        );
        if (!matchExam && !matchStudent) return false;
      }
      return true;
    });
  }, [examinations, filterBatchId, filterLevel, filterQuery]);

  const kpiStats = useMemo(() => {
    let draft = 0;
    let step1 = 0;
    let pub = 0;
    for (const ex of filteredExams) {
      for (const r of ex.results || []) {
        if (r.approvalStatus === 'PUBLISHED') pub += 1;
        else if (r.approvalStatus === 'APPROVED_FOR_PUBLICATION') step1 += 1;
        else draft += 1;
      }
    }
    return { examsCount: filteredExams.length, draft, step1, pub };
  }, [filteredExams]);

  const openMarksEntry = (ex: any) => {
    const wMap: Record<string, string> = {};
    const pMap: Record<string, string> = {};
    const vMap: Record<string, string> = {};
    const existingAtt: Record<string, string> = {};
    for (const r of ex.results || []) {
      wMap[r.studentId] =
        r.writtenMarks !== null && r.writtenMarks !== undefined
          ? String(r.writtenMarks)
          : r.marksObtained !== null && r.marksObtained !== undefined
          ? String(r.marksObtained)
          : '';
      pMap[r.studentId] =
        r.practicalMarks !== null && r.practicalMarks !== undefined ? String(r.practicalMarks) : '';
      vMap[r.studentId] =
        r.vivaMarks !== null && r.vivaMarks !== undefined ? String(r.vivaMarks) : '';
      existingAtt[r.studentId] = r.attendanceStatus || 'PRESENT';
    }
    setWrittenDraft(wMap);
    setPracticalDraft(pMap);
    setVivaDraft(vMap);
    setAttDraft(existingAtt);
    setMarksRollFilter('');
    setMarksChangeReason('');
    setMarksExam(ex);
  };

  const handleReviewQuestionPaper = async (decision: 'APPROVE' | 'REJECT') => {
    if (!reviewPaperExam) return;
    setReviewingPaper(true);
    try {
      const res = await fetch('/api/v1/examinations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'review_question_paper',
          examinationId: reviewPaperExam.id,
          decision,
          reviewNote: paperReviewNote.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || 'Failed to update question paper status');
        return;
      }
      toast.success(
        decision === 'APPROVE'
          ? isBangla
            ? 'প্রশ্নপত্র অনুমোদিত! শিক্ষক এখন তাঁর ক্লাসের শিক্ষার্থীদের কাছে পাঠাতে পারবেন।'
            : 'Question paper approved! Teacher can now send it to their students.'
          : isBangla
          ? 'প্রশ্নপত্র সংশোধনের জন্য টিচারের কাছে ফেরত পাঠানো হয়েছে।'
          : 'Question paper returned to teacher.'
      );
      setReviewPaperExam(null);
      setPaperReviewNote('');
      await loadExams();
    } finally {
      setReviewingPaper(false);
    }
  };

  const studentsForMarksModal = useMemo(() => {
    if (!marksExam) return [];
    const batchStudents = students.filter((s: any) => s.batchId === marksExam.batchId);
    const list = batchStudents.length > 0 ? batchStudents : students;
    const q = marksRollFilter.trim().toLowerCase();
    return q
      ? list.filter(
          (s: any) =>
            String(s.studentIdNumber || '').toLowerCase().includes(q) ||
            String(s.user?.fullName || '').toLowerCase().includes(q)
        )
      : list;
  }, [marksExam, students, marksRollFilter]);

  const inspectResultsFiltered = useMemo(() => {
    if (!inspectExam) return [];
    const q = inspectSearch.trim().toLowerCase();
    return (inspectExam.results || []).filter((r: any) => {
      if (!q) return true;
      return (
        String(r.student?.studentIdNumber || '').toLowerCase().includes(q) ||
        String(r.student?.user?.fullName || '').toLowerCase().includes(q)
      );
    });
  }, [inspectExam, inspectSearch]);

  const handleExcelImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!importExam || !importFile) {
      toast.error(isBangla ? 'Excel/CSV ফাইল নির্বাচন করুন।' : 'Please choose an Excel/CSV file.');
      return;
    }
    setImporting(true);
    setImportSummary(null);
    try {
      const fd = new FormData();
      fd.append('examinationId', importExam.id);
      fd.append('file', importFile);
      fd.append('changeReason', importReason.trim() || 'Excel/CSV bulk import (DRAFT)');
      const res = await fetch('/api/v1/examinations', { method: 'POST', body: fd });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || (isBangla ? 'ইমপোর্ট ব্যর্থ হয়েছে।' : 'Import failed.'));
        return;
      }
      setImportSummary(json);
      toast.success(json.message || (isBangla ? 'ড্রাফট ফলাফল ইমপোর্ট সম্পন্ন!' : 'Imported as DRAFT!'));
      await loadExams();
    } finally {
      setImporting(false);
    }
  };

  const executeConfirmed = async () => {
    if (!confirmAction) return;
    setSubmitting(true);
    try {
      if (confirmAction.type === 'create_exam') {
        const wMax = Number(writtenMaxMarks || 0);
        const pMax = Number(practicalMaxMarks || 0);
        const vMax = Number(vivaMaxMarks || 0);
        const resolvedTotal = wMax + pMax + vMax > 0 ? wMax + pMax + vMax : Number(totalMarks || 100);
        const res = await fetch('/api/v1/examinations', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'create_exam',
            name: name.trim(),
            batchId,
            subjectId,
            level,
            examType,
            examDate,
            writtenMaxMarks: wMax,
            practicalMaxMarks: pMax,
            vivaMaxMarks: vMax,
            totalMarks: resolvedTotal,
            passMarks: Number(passMarks || 50),
            hasOnlineForm,
            assessmentMethod: assessmentMethod.trim(),
            syllabus: syllabus.trim(),
          }),
        });
        if (!res.ok) {
          toast.error(isBangla ? 'পরীক্ষা তৈরি করা যায়নি।' : 'Failed to create exam.');
          return;
        }
        toast.success(isBangla ? 'নতুন পরীক্ষা তৈরি হয়েছে!' : 'Examination created!');
        setName('');
        setSyllabus('');
      } else if (confirmAction.type === 'save_marks' && marksExam) {
        const studentIds = new Set<string>([
          ...Object.keys(writtenDraft).filter((id) => (writtenDraft[id] ?? '').trim() !== ''),
          ...Object.keys(practicalDraft).filter((id) => (practicalDraft[id] ?? '').trim() !== ''),
          ...Object.keys(vivaDraft).filter((id) => (vivaDraft[id] ?? '').trim() !== ''),
          ...Object.keys(attDraft).filter((id) => attDraft[id] && attDraft[id] !== 'PRESENT'),
        ]);
        const entries = Array.from(studentIds).map((studentId) => ({
          studentId,
          writtenMarks: writtenDraft[studentId] ?? '',
          practicalMarks: practicalDraft[studentId] ?? '',
          vivaMarks: vivaDraft[studentId] ?? '',
          attendanceStatus: attDraft[studentId] || 'PRESENT',
        }));
        const res = await fetch('/api/v1/examinations', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'enter_marks',
            examinationId: marksExam.id,
            entries,
            changeReason: marksChangeReason.trim() || 'Admin marks entry',
          }),
        });
        if (!res.ok) {
          const j = await res.json().catch(() => ({}));
          toast.error(j.error || (isBangla ? 'নম্বর সংরক্ষণ করা যায়নি।' : 'Failed to save marks.'));
          return;
        }
        toast.success(
          isBangla
            ? `${d(entries.length)} জন শিক্ষার্থীর নম্বর DRAFT হিসেবে সংরক্ষিত হয়েছে (প্রকাশ করতে ২-ধাপ অনুমোদন দিন)।`
            : `Saved ${entries.length} marks as DRAFT!`
        );
        setMarksExam(null);
      } else if (confirmAction.type === 'step1') {
        const res = await fetch('/api/v1/examinations', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'step1_review', examinationId: confirmAction.examinationId }),
        });
        const json = await res.json();
        if (!res.ok) {
          toast.error(json.error || 'Step 1 failed');
          return;
        }
        setStep1Info({ examinationId: confirmAction.examinationId, title: confirmAction.title, ...json });
        setConfirmChecked(false);
        toast.success(
          isBangla
            ? 'ধাপ ১ রিভিউ ও অডিট অনুমোদিত! এখন ধাপ ২ চূড়ান্ত প্রকাশ নিশ্চিত করুন।'
            : 'Step 1 approved! Proceed to Step 2 final publication.'
        );
      } else if (confirmAction.type === 'step2' && step1Info) {
        const res = await fetch('/api/v1/examinations', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'step2_confirm_publish',
            examinationId: step1Info.examinationId,
            confirmPublication: true,
          }),
        });
        const json = await res.json();
        if (!res.ok) {
          toast.error(json.error || 'Step 2 failed');
          return;
        }
        toast.success(
          isBangla
            ? 'ধাপ ২ সম্পন্ন! ফলাফল শিক্ষার্থীদের জন্য প্রকাশিত ও নোটিফিকেশন পাঠানো হয়েছে।'
            : 'Step 2 complete! Results published & notifications sent.'
        );
        setStep1Info(null);
      }
      setConfirmAction(null);
      await loadExams();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DashboardShell>
      <div className="space-y-5">
        {/* Header Banner */}
        <div className="glass-3d-bento rounded-[26px] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 relative z-20">
          <div className="flex items-center gap-3.5">
            <Iconly3DBadge name="award" tone="emerald" size="lg" floating />
            <div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-white">
                {isBangla ? 'পরীক্ষা ও ফলাফল (বাধ্যতামূলক ২-ধাপ অনুমোদন)' : 'Examinations & Results (Double Approval)'}
              </h1>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {isBangla
                  ? 'সিলেবাস-পূর্ণমান-পাসমার্ক, পরীক্ষার হাজিরা, নম্বর এন্ট্রি/এক্সেল ড্রাফট ইমপোর্ট ও ২-ধাপ অনুমোদন'
                  : 'Never auto-publishes; Excel/manual marks & grades require Step 1 Audit + Step 2 Final Confirmation'}
              </p>
            </div>
          </div>

          <FileDownloadMenu
            isBangla={isBangla}
            buildUrl={(fmt) => `/api/v1/examinations?export=${fmt}`}
            buildCsvUrl={() => `/api/v1/examinations?export=csv`}
          />
        </div>

        {/* 4 KPI Summary Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="glass-emerald-card-subtle rounded-2xl p-3.5 border border-emerald-200/80">
            <span className="text-[11px] font-bold text-slate-500 block">{isBangla ? 'মোট পরীক্ষা' : 'Total Exams'}</span>
            <strong className="text-xl font-black font-numeric text-slate-900 dark:text-white mt-0.5 block">{d(kpiStats.examsCount)}</strong>
          </div>
          <div className="glass-emerald-card-subtle rounded-2xl p-3.5 border border-amber-200/80">
            <span className="text-[11px] font-bold text-slate-500 block">{isBangla ? 'খসড়া (Draft রেজাল্ট)' : 'Draft Results'}</span>
            <strong className="text-xl font-black font-numeric text-amber-700 mt-0.5 block">{d(kpiStats.draft)}</strong>
          </div>
          <div className="glass-emerald-card-subtle rounded-2xl p-3.5 border border-sky-200/80">
            <span className="text-[11px] font-bold text-slate-500 block">{isBangla ? 'ধাপ ১ অনুমোদিত' : 'Step 1 Approved'}</span>
            <strong className="text-xl font-black font-numeric text-sky-700 mt-0.5 block">{d(kpiStats.step1)}</strong>
          </div>
          <div className="glass-emerald-card-subtle rounded-2xl p-3.5 border border-emerald-300">
            <span className="text-[11px] font-bold text-slate-500 block">{isBangla ? 'প্রকাশিত (PUBLISHED)' : 'Published Results'}</span>
            <strong className="text-xl font-black font-numeric text-[#0B4D2C] mt-0.5 block">{d(kpiStats.pub)}</strong>
          </div>
        </div>

        {/* Step 2 Preview Banner */}
        {step1Info && (
          <div className="rounded-[26px] border-2 border-[#0B4D2C] bg-emerald-50/85 p-5 space-y-3">
            <h2 className="text-base font-black text-[#0B4D2C]">
              {isBangla
                ? `ধাপ ২ — চূড়ান্ত ফলাফল প্রকাশনা নিশ্চিতকরণ (${step1Info.title || ''})`
                : 'Step 2 — Final Result Publication Preview'}
            </h2>
            <p className="text-xs text-slate-700 font-bold font-numeric">
              {isBangla
                ? `মোট খাতা: ${d(step1Info.totalResults)} | পাস: ${d(step1Info.passedCount)} | অকৃতকার্য: ${d(step1Info.failedCount)} | নম্বর বাকি: ${d(step1Info.missingMarksCount)}${step1Info.revisionCount ? ` | সংশোধিত ভার্সন: ${d(step1Info.revisionCount)}` : ''}`
                : `Total: ${step1Info.totalResults} | Passed: ${step1Info.passedCount} | Failed: ${step1Info.failedCount} | Missing: ${step1Info.missingMarksCount}`}
            </p>
            {step1Info.missingStudents?.length > 0 && (
              <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
                <strong>{isBangla ? 'নম্বর বাকি থাকা শিক্ষার্থী: ' : 'Missing marks: '}</strong>
                {step1Info.missingStudents.map((m: any) => `${m.roll || ''} (${m.name || '-'})`).join(', ')}
              </div>
            )}
            <label className="flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={confirmChecked}
                onChange={(e) => setConfirmChecked(e.target.checked)}
                className="w-4 h-4 accent-[#0B4D2C]"
              />
              <span>
                {isBangla
                  ? 'আমি সব নম্বর, উপস্থিতি ও রিভিউ যাচাই করেছি এবং চূড়ান্ত প্রকাশনার অনুমতি দিচ্ছি।'
                  : 'I confirm final publication approval and student notifications.'}
              </span>
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  if (!confirmChecked) {
                    toast.error(isBangla ? 'চূড়ান্ত প্রকাশনার নিশ্চিতকরণ বক্সে টিক দিন।' : 'Check final confirmation first.');
                    return;
                  }
                  setConfirmAction({ type: 'step2' });
                }}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#0B4D2C] to-[#13884D] text-white text-xs font-bold cursor-pointer"
              >
                {isBangla ? 'ধাপ ২: চূড়ান্ত প্রকাশ নিশ্চিত করুন' : 'Confirm Step 2 Final Publication'}
              </button>
              <button
                type="button"
                onClick={() => setStep1Info(null)}
                className="px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
              >
                {isBangla ? 'বন্ধ' : 'Close'}
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Full Create Exam Form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!name.trim() || !batchId || !subjectId || !examDate) {
                toast.error(isBangla ? 'পরীক্ষার নাম, ব্যাচ, বিষয় ও তারিখ দিন।' : 'Fill required exam fields.');
                return;
              }
              setConfirmAction({ type: 'create_exam' });
            }}
            className="lg:col-span-4 glass-3d-bento rounded-[26px] p-5 space-y-3 text-xs h-fit"
          >
            <h2 className="text-base font-black text-slate-900 dark:text-white">
              {isBangla ? 'নতুন পরীক্ষা তৈরি করুন' : 'Create Examination'}
            </h2>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              placeholder={isBangla ? 'পরীক্ষার নাম (যেমন: মিড-টার্ম মূল্যায়ন)' : 'Exam title'}
              className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-200 bg-white font-semibold outline-none focus:border-[#0B4D2C]"
            />
            <BrandedSelect ariaLabel="Batch" value={batchId} onChange={setBatchId} options={batchOptions} />
            <BrandedSelect ariaLabel="Subject" value={subjectId} onChange={setSubjectId} options={subjectOptions} />
            <div className="grid grid-cols-2 gap-2">
              <BrandedSelect
                ariaLabel="Level"
                value={level}
                onChange={setLevel}
                options={[
                  { value: 'LEVEL_1', label: 'Level 1' },
                  { value: 'LEVEL_2', label: 'Level 2' },
                ]}
              />
              <BrandedSelect
                ariaLabel="Exam Type"
                value={examType}
                onChange={setExamType}
                options={[
                  { value: 'MIDTERM', label: isBangla ? 'মিড-টার্ম' : 'Midterm' },
                  { value: 'FINAL', label: isBangla ? 'ফাইনাল' : 'Final' },
                  { value: 'PRACTICAL', label: isBangla ? 'প্র্যাকটিক্যাল' : 'Practical' },
                  { value: 'QUIZ', label: isBangla ? 'কুইজ / ক্লাস টেস্ট' : 'Quiz' },
                ]}
              />
            </div>
            <BrandedDatePicker value={examDate} onChange={setExamDate} label={isBangla ? 'পরীক্ষার তারিখ' : 'Exam Date'} />
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-bold text-slate-700 mb-1">{isBangla ? 'অ্যাসাইনমেন্ট (৮০%)' : 'Assignments (80%)'}</label>
                <input
                  type="number"
                  min={0}
                  value={practicalMaxMarks}
                  onChange={(e) => {
                    const v = e.target.value;
                    setPracticalMaxMarks(v);
                    setTotalMarks(String(Number(writtenMaxMarks || 0) + Number(v || 0)));
                  }}
                  className="w-full px-2.5 py-2 rounded-xl border border-emerald-200 bg-white font-mono font-bold"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">{isBangla ? 'পরীক্ষা (২০%)' : 'Exam (20%)'}</label>
                <input
                  type="number"
                  min={0}
                  value={writtenMaxMarks}
                  onChange={(e) => {
                    const v = e.target.value;
                    setWrittenMaxMarks(v);
                    setTotalMarks(String(Number(v || 0) + Number(practicalMaxMarks || 0)));
                  }}
                  className="w-full px-2.5 py-2 rounded-xl border border-emerald-200 bg-white font-mono font-bold"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-bold text-slate-700 mb-1">{isBangla ? 'মোট পূর্ণমান (অটো)' : 'Total Marks'}</label>
                <input type="number" min={1} value={totalMarks} onChange={(e) => setTotalMarks(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-emerald-200 bg-slate-50 font-mono font-bold" />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">{isBangla ? 'পাসমার্ক' : 'Pass Marks'}</label>
                <input type="number" min={1} value={passMarks} onChange={(e) => setPassMarks(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-emerald-200 bg-white font-mono font-bold" />
              </div>
            </div>
            <label className="flex items-center gap-2 font-bold text-slate-700 cursor-pointer pt-0.5">
              <input
                type="checkbox"
                checked={hasOnlineForm}
                onChange={(e) => setHasOnlineForm(e.target.checked)}
                className="accent-[#0B4D2C]"
              />
              <span>{isBangla ? 'অনলাইন গুগল-ফর্ম প্রশ্নপত্র সক্রিয় করুন' : 'Enable Google-Form Online Paper'}</span>
            </label>
            <input
              type="text"
              value={assessmentMethod}
              onChange={(e) => setAssessmentMethod(e.target.value)}
              placeholder={isBangla ? 'মূল্যায়ন পদ্ধতি (যেমন: লিখিত ও প্র্যাকটিক্যাল)' : 'Assessment method'}
              className="w-full px-3.5 py-2 rounded-xl border border-emerald-200 bg-white font-semibold"
            />
            <textarea
              rows={2}
              value={syllabus}
              onChange={(e) => setSyllabus(e.target.value)}
              placeholder={isBangla ? 'সিলেবাস / কোর্স মডিউল (ঐচ্ছিক)' : 'Syllabus / modules'}
              className="w-full px-3.5 py-2 rounded-xl border border-emerald-200 bg-white"
            />
            <button type="submit" className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#0B4D2C] to-[#13884D] text-white font-bold cursor-pointer">
              {isBangla ? 'পরীক্ষা তৈরি করুন' : 'Create Exam'}
            </button>
          </form>

          {/* Right: Filter Bar + Examinations List */}
          <div className="lg:col-span-8 space-y-4">
            <div className="glass-3d-bento rounded-[22px] p-4 grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs relative z-10">
              <BrandedSelect ariaLabel="Filter Batch" value={filterBatchId} onChange={setFilterBatchId} options={filterBatchOptions} />
              <BrandedSelect
                ariaLabel="Filter Level"
                value={filterLevel}
                onChange={setFilterLevel}
                options={[
                  { value: '', label: isBangla ? 'সকল লেভেল' : 'All Levels' },
                  { value: 'LEVEL_1', label: 'Level 1' },
                  { value: 'LEVEL_2', label: 'Level 2' },
                ]}
              />
              <input
                type="text"
                value={filterQuery}
                onChange={(e) => setFilterQuery(e.target.value)}
                placeholder={isBangla ? 'পরীক্ষা, বিষয় বা রোল খুঁজুন...' : 'Filter by exam, subject, or roll...'}
                className="px-3.5 py-2 rounded-xl border border-emerald-200 bg-white outline-none focus:border-[#0B4D2C]"
              />
            </div>

            {loading ? (
              <div className="glass-3d-bento rounded-[26px] p-8 text-center text-xs text-slate-500">{isBangla ? 'লোড হচ্ছে...' : 'Loading...'}</div>
            ) : filteredExams.length === 0 ? (
              <div className="glass-3d-bento rounded-[26px] p-8 text-center text-xs text-slate-500">
                {isBangla ? 'কোনো পরীক্ষা পাওয়া যায়নি। বাম পাশ থেকে পরীক্ষা তৈরি করুন।' : 'No examinations found.'}
              </div>
            ) : (
              filteredExams.map((ex: any) => {
                const publishedCount = (ex.results || []).filter((r: any) => r.approvalStatus === 'PUBLISHED').length;
                const step1Count = (ex.results || []).filter((r: any) => r.approvalStatus === 'APPROVED_FOR_PUBLICATION').length;
                const draftCount = (ex.results || []).filter((r: any) => r.approvalStatus === 'DRAFT').length;

                return (
                  <div key={ex.id} className="glass-3d-bento rounded-[26px] p-5 space-y-3 text-xs">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h3 className="text-base font-black text-slate-900 dark:text-white">{ex.name}</h3>
                        <p className="text-slate-600 mt-0.5 font-semibold">
                          {ex.batch?.name} • {isBangla ? ex.subject?.nameBn || ex.subject?.name : ex.subject?.name} • {ex.level} • {isBangla ? `অ্যাসাইনমেন্ট ${d(ex.practicalMaxMarks ?? 80)} + পরীক্ষা ${d(ex.writtenMaxMarks ?? 20)} = ${d(ex.totalMarks)} (পাস: ${d(ex.passMarks)})` : `Assign ${ex.practicalMaxMarks ?? 80} + Exam ${ex.writtenMaxMarks ?? 20} = ${ex.totalMarks}`}
                        </p>
                        {(ex.questions || []).length > 0 && (
                          <div className="flex flex-wrap items-center gap-2 mt-1">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                                ex.questionPaperStatus === 'APPROVED_PUBLISHED'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : ex.questionPaperStatus === 'APPROVED_READY'
                                  ? 'bg-sky-100 text-sky-800'
                                  : ex.questionPaperStatus === 'PENDING_ADMIN_APPROVAL'
                                  ? 'bg-amber-100 text-amber-900'
                                  : ex.questionPaperStatus === 'REJECTED'
                                  ? 'bg-rose-100 text-rose-800'
                                  : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {isBangla
                                ? `প্রশ্নপত্র (${d((ex.questions || []).filter((q: any) => q.questionType !== 'SECTION_HEADER').length)}টি): ${
                                    ex.questionPaperStatus === 'APPROVED_READY'
                                      ? 'অনুমোদিত (শিক্ষকের প্রকাশের অপেক্ষায়)'
                                      : ex.questionPaperStatus === 'APPROVED_PUBLISHED'
                                      ? 'শিক্ষার্থীদের জন্য প্রকাশিত'
                                      : ex.questionPaperStatus
                                  }`
                                : `Form (${(ex.questions || []).length} items): ${ex.questionPaperStatus}`}
                            </span>
                            <span className="text-[11px] font-semibold text-slate-500">
                              {isBangla ? `উত্তর জমা: ${d((ex.attempts || []).length)} জন` : `Attempts: ${(ex.attempts || []).length}`}
                            </span>
                          </div>
                        )}
                        {ex.assessmentMethod && (
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            <strong>{isBangla ? 'মূল্যায়ন পদ্ধতি: ' : 'Method: '}</strong>
                            {ex.assessmentMethod}
                          </p>
                        )}
                        {ex.syllabus && (
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            <strong>{isBangla ? 'সিলেবাস: ' : 'Syllabus: '}</strong>
                            {ex.syllabus}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {(ex.questions || []).length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setReviewPaperExam(ex);
                              setPaperReviewNote(ex.questionReviewNote || '');
                            }}
                            className={`px-3 py-1.5 rounded-xl border font-bold cursor-pointer ${
                              ex.questionPaperStatus === 'PENDING_ADMIN_APPROVAL'
                                ? 'bg-amber-50 border-amber-400 text-amber-900 hover:bg-amber-100'
                                : 'bg-white border-emerald-300 text-[#0B4D2C] hover:bg-emerald-50'
                            }`}
                          >
                            {isBangla ? 'প্রশ্নপত্র রিভিউ ও অনুমোদন' : 'Review Question Paper'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openMarksEntry(ex)}
                          className="px-3 py-1.5 rounded-xl bg-white border border-emerald-300 text-[#0B4D2C] font-bold cursor-pointer hover:bg-emerald-50"
                        >
                          {isBangla ? 'নম্বর ও হাজিরা এন্ট্রি' : 'Enter Marks'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setImportExam(ex);
                            setImportFile(null);
                            setImportSummary(null);
                            setImportReason('');
                          }}
                          className="px-3 py-1.5 rounded-xl bg-white border border-sky-300 text-sky-800 font-bold cursor-pointer hover:bg-sky-50"
                        >
                          {isBangla ? 'Excel ইমপোর্ট (Draft)' : 'Excel Import'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setInspectExam(ex);
                            setInspectSearch('');
                          }}
                          className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-slate-700 font-bold cursor-pointer hover:bg-slate-50"
                        >
                          {isBangla ? `ফলাফল ও হিস্ট্রি (${d((ex.results || []).length)})` : `Results (${(ex.results || []).length})`}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmAction({ type: 'step1', examinationId: ex.id, title: ex.name })}
                          className="px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold cursor-pointer"
                        >
                          {isBangla ? 'ধাপ ১ রিভিউ' : 'Step 1 Review'}
                        </button>
                        {step1Count > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setStep1Info({
                                examinationId: ex.id,
                                title: ex.name,
                                totalResults: ex.results.length,
                                passedCount: ex.results.filter((r: any) => r.isPassed).length,
                                failedCount: ex.results.filter((r: any) => !r.isPassed).length,
                                missingMarksCount: ex.results.filter((r: any) => r.marksObtained === null && r.attendanceStatus === 'PRESENT').length,
                                missingStudents: ex.results
                                  .filter((r: any) => r.marksObtained === null && r.attendanceStatus === 'PRESENT')
                                  .map((m: any) => ({ roll: m.student?.studentIdNumber, name: m.student?.user?.fullName })),
                              });
                              setConfirmChecked(false);
                            }}
                            className="px-3.5 py-1.5 rounded-xl bg-[#0B4D2C] text-white font-bold cursor-pointer"
                          >
                            {isBangla ? 'ধাপ ২ প্রকাশ' : 'Open Step 2'}
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-emerald-100">
                      <div className="flex flex-wrap gap-2 text-[11px] font-bold font-numeric">
                        <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700">Draft: {d(draftCount)}</span>
                        <span className="px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800">Step 1 Approved: {d(step1Count)}</span>
                        <span className="px-2.5 py-0.5 rounded-full bg-[#E8F8F0] text-[#047857]">Published: {d(publishedCount)}</span>
                      </div>
                      <span className="font-mono text-slate-500">
                        {d(new Date(ex.examDate).toISOString().slice(0, 10))}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Marks & Attendance Entry Modal */}
      <AppModal
        open={Boolean(marksExam)}
        onClose={() => setMarksExam(null)}
        title={marksExam ? `${marksExam.name} — ${isBangla ? 'লিখিত, ব্যবহারিক, মৌখিক নম্বর ও হাজিরা' : 'Written, Practical, Viva Marks'}` : ''}
        maxWidthClass="max-w-5xl"
      >
        {marksExam && (
          <div className="space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-[#0B4D2C]">
                {isBangla
                  ? `অ্যাসাইনমেন্ট (৮০) + পরীক্ষা (২০) = ১০০ | পাস: ৫০ (৫০-এর নিচে ফেইল)`
                  : `Assignment (80) + Exam (20) = 100 | Pass: 50 (<50 Fail)`}
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const headers = ['Roll', 'Student Name', 'Assignment (80)', 'Exam (20)', 'Total (100)', 'Grade'];
                    const csvRows = [headers.join(',')];
                    for (const st of studentsForMarksModal) {
                      const aVal = Number(practicalDraft[st.id] || 0);
                      const eVal = Number(writtenDraft[st.id] || 0);
                      const totalVal = Math.round((aVal + eVal) * 10) / 10;
                      const prev = computeClientGrade((practicalDraft[st.id] || writtenDraft[st.id]) ? String(totalVal) : '', 100, 50);
                      const safeName = `"${String(st.user?.fullName || '').replace(/"/g, '""')}"`;
                      csvRows.push([st.studentIdNumber, safeName, aVal, eVal, totalVal, prev.grade].join(','));
                    }
                    const blob = new Blob(['\uFEFF' + csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `${(marksExam.name || 'results').replace(/\s+/g, '_')}.csv`;
                    a.click();
                    URL.revokeObjectURL(url);
                  }}
                  className="px-3 py-1.5 rounded-xl bg-sky-50 border border-sky-200 text-sky-900 text-xs font-bold hover:bg-sky-100 cursor-pointer"
                >
                  {isBangla ? 'ফলাফল ডাউনলোড (CSV)' : 'Download CSV'}
                </button>
                <input
                  type="text"
                  value={marksRollFilter}
                  onChange={(e) => setMarksRollFilter(e.target.value)}
                  placeholder={isBangla ? 'রোল বা নাম খুঁজুন...' : 'Search roll or name...'}
                  className="w-48 px-3 py-1.5 rounded-xl border border-emerald-200 bg-white outline-none"
                />
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-emerald-100 max-h-80 overflow-y-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-emerald-50/80 text-[#0B4D2C] font-extrabold sticky top-0">
                  <tr>
                    <th className="p-2.5">{isBangla ? 'রোল' : 'Roll'}</th>
                    <th className="p-2.5">{isBangla ? 'শিক্ষার্থী' : 'Student'}</th>
                    <th className="p-2.5">{isBangla ? 'হাজিরা' : 'Attendance'}</th>
                    <th className="p-2.5">{isBangla ? 'অ্যাসাইনমেন্ট (৮০)' : 'Assignment (80)'}</th>
                    <th className="p-2.5">{isBangla ? 'পরীক্ষা (২০)' : 'Exam (20)'}</th>
                    <th className="p-2.5">{isBangla ? 'মোট (অটো)' : 'Total'}</th>
                    <th className="p-2.5">{isBangla ? 'শতকরা ও গ্রেড' : '% & Grade'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-emerald-100/70">
                  {studentsForMarksModal.map((st: any) => {
                    const assignVal = practicalDraft[st.id] ?? '';
                    const examVal = writtenDraft[st.id] ?? '';
                    const sumStr = (String(assignVal).trim() !== '' || String(examVal).trim() !== '')
                      ? String(Math.round((Number(assignVal || 0) + Number(examVal || 0)) * 10) / 10)
                      : '';
                    const att = attDraft[st.id] || 'PRESENT';
                    const preview = computeClientGrade(sumStr, 100, 50);
                    return (
                      <tr key={st.id}>
                        <td className="p-2.5 font-mono font-bold text-[#0B4D2C]">{st.studentIdNumber}</td>
                        <td className="p-2.5 font-bold text-slate-900">{st.user?.fullName}</td>
                        <td className="p-2.5">
                          <select
                            value={att}
                            onChange={(e) => setAttDraft((prev) => ({ ...prev, [st.id]: e.target.value }))}
                            className="px-2 py-1 rounded-lg border border-emerald-200 bg-white font-semibold"
                          >
                            <option value="PRESENT">{isBangla ? 'উপস্থিত' : 'Present'}</option>
                            <option value="ABSENT">{isBangla ? 'অনুপস্থিত' : 'Absent'}</option>
                            <option value="EXCUSED">{isBangla ? 'ছুটি' : 'Excused'}</option>
                          </select>
                        </td>
                        <td className="p-2.5">
                          <input
                            type="number"
                            step="0.5"
                            min={0}
                            max={80}
                            value={assignVal}
                            onChange={(e) => setPracticalDraft((prev) => ({ ...prev, [st.id]: e.target.value }))}
                            placeholder="0"
                            className="w-16 px-2 py-1 rounded-lg border border-emerald-200 bg-white font-mono font-bold text-center"
                          />
                        </td>
                        <td className="p-2.5">
                          <input
                            type="number"
                            step="0.5"
                            min={0}
                            max={20}
                            value={examVal}
                            onChange={(e) => setWrittenDraft((prev) => ({ ...prev, [st.id]: e.target.value }))}
                            placeholder="0"
                            className="w-16 px-2 py-1 rounded-lg border border-emerald-200 bg-white font-mono font-bold text-center"
                          />
                        </td>
                        <td className="p-2.5 font-mono font-black text-slate-900">
                          {sumStr || '—'}
                        </td>
                        <td className="p-2.5 font-mono font-bold">
                          {preview.grade !== '—' ? (
                            <span className={preview.pass ? 'text-[#0B4D2C]' : 'text-rose-600'}>
                              {preview.pct} ({preview.grade})
                            </span>
                          ) : att === 'ABSENT' ? (
                            <span className="text-rose-600">{isBangla ? 'অনুপস্থিত' : 'Absent'}</span>
                          ) : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <input
              type="text"
              value={marksChangeReason}
              onChange={(e) => setMarksChangeReason(e.target.value)}
              placeholder={isBangla ? 'নম্বর এন্ট্রি বা সংশোধনের কারণ (ঐচ্ছিক)' : 'Marks entry / correction reason'}
              className="w-full px-3.5 py-2 rounded-xl border border-emerald-200 bg-white"
            />

            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setMarksExam(null)} className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 font-bold cursor-pointer">
                {isBangla ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmAction({ type: 'save_marks' })}
                className="px-4 py-2 rounded-xl bg-[#0B4D2C] text-white font-bold cursor-pointer"
              >
                {isBangla ? 'DRAFT হিসেবে সংরক্ষণ করুন' : 'Save Marks (DRAFT)'}
              </button>
            </div>
          </div>
        )}
      </AppModal>

      {/* Excel/CSV Import (Strictly DRAFT) Modal */}
      <AppModal
        open={Boolean(importExam)}
        onClose={() => setImportExam(null)}
        title={importExam ? `${importExam.name} — ${isBangla ? 'Excel / CSV ফলাফল ইমপোর্ট' : 'Excel / CSV Draft Import'}` : ''}
        subtitle={
          isBangla
            ? 'ইমপোর্ট করা নম্বর কখনোই সরাসরি প্রকাশিত হয় না — DRAFT হিসেবে সংরক্ষিত হয়ে ২-ধাপ অনুমোদনে যায়'
            : 'Imported results always remain DRAFT and require Step 1 + Step 2 Admin approval'
        }
        maxWidthClass="max-w-lg"
      >
        {importExam && (
          <form onSubmit={handleExcelImport} className="space-y-3 text-xs">
            <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 p-3 text-slate-700 leading-relaxed">
              {isBangla
                ? 'ফাইলের কলাম হিসেবে "Roll" (বা "রোল"), এবং "Written" / "Practical" / "Viva" (অথবা একক "Marks") এবং ঐচ্ছিক "Attendance" / "Remarks" দিন।'
                : 'Include "Roll", "Written" / "Practical" / "Viva" (or single "Marks"), and optional "Attendance" / "Remarks".'}
            </div>
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={(e) => setImportFile(e.target.files?.[0] || null)}
              required
              className="w-full px-3 py-2 rounded-xl border border-emerald-200 bg-white"
            />
            <input
              type="text"
              value={importReason}
              onChange={(e) => setImportReason(e.target.value)}
              placeholder={isBangla ? 'ইমপোর্ট নোট বা কারণ (ঐচ্ছিক)' : 'Import note (optional)'}
              className="w-full px-3.5 py-2 rounded-xl border border-emerald-200 bg-white"
            />
            {importSummary && (
              <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-3 space-y-1">
                <p className="font-bold text-[#0B4D2C]">{importSummary.message}</p>
                {importSummary.skippedCount > 0 && (
                  <p className="text-amber-800">
                    {isBangla ? `বাদ পড়া সারি (${d(importSummary.skippedCount)}): ` : `Skipped (${importSummary.skippedCount}): `}
                    {(importSummary.skipped || []).map((s: any) => `Row ${s.row}: ${s.reason}`).join(' | ')}
                  </p>
                )}
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setImportExam(null)} className="px-4 py-2 rounded-xl bg-slate-100 font-bold cursor-pointer">
                {isBangla ? 'বন্ধ' : 'Close'}
              </button>
              <button type="submit" disabled={importing} className="px-4 py-2 rounded-xl bg-[#0B4D2C] text-white font-bold cursor-pointer disabled:opacity-50">
                {importing ? (isBangla ? 'ইমপোর্ট হচ্ছে...' : 'Importing...') : isBangla ? 'DRAFT হিসেবে ইমপোর্ট করুন' : 'Import as DRAFT'}
              </button>
            </div>
          </form>
        )}
      </AppModal>

      {/* Results & Version Correction History Modal */}
      <AppModal
        open={Boolean(inspectExam)}
        onClose={() => setInspectExam(null)}
        title={inspectExam ? `${inspectExam.name} — ${isBangla ? 'ফলাফল ও সংশোধন হিস্ট্রি' : 'Results & Version History'}` : ''}
        maxWidthClass="max-w-4xl"
      >
        {inspectExam && (
          <div className="space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <input
                type="text"
                value={inspectSearch}
                onChange={(e) => setInspectSearch(e.target.value)}
                placeholder={isBangla ? 'রোল বা নাম দিয়ে ফিল্টার...' : 'Filter roll or name...'}
                className="w-64 px-3 py-1.5 rounded-xl border border-emerald-200 bg-white outline-none"
              />
              <FileDownloadMenu
                isBangla={isBangla}
                buildUrl={(fmt) => `/api/v1/examinations?examId=${inspectExam.id}&export=${fmt}`}
                buildCsvUrl={() => `/api/v1/examinations?examId=${inspectExam.id}&export=csv`}
              />
            </div>

            {inspectResultsFiltered.length === 0 ? (
              <p className="text-center py-6 text-slate-500">
                {isBangla ? 'এই পরীক্ষায় এখনো কোনো ফলাফল এন্ট্রি হয়নি।' : 'No results entered yet.'}
              </p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-emerald-100 max-h-96 overflow-y-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-emerald-50/80 text-[#0B4D2C] font-extrabold sticky top-0">
                    <tr>
                      <th className="p-2.5">{isBangla ? 'রোল' : 'Roll'}</th>
                      <th className="p-2.5">{isBangla ? 'শিক্ষার্থী' : 'Student'}</th>
                      <th className="p-2.5">{isBangla ? 'হাজিরা' : 'Attendance'}</th>
                      <th className="p-2.5">{isBangla ? 'লিখিত' : 'Written'}</th>
                      <th className="p-2.5">{isBangla ? 'ব্যবহারিক' : 'Practical'}</th>
                      <th className="p-2.5">{isBangla ? 'মৌখিক' : 'Viva'}</th>
                      <th className="p-2.5">{isBangla ? 'মোট নম্বর' : 'Total'}</th>
                      <th className="p-2.5">{isBangla ? 'শতকরা / গ্রেড' : '% / Grade'}</th>
                      <th className="p-2.5">{isBangla ? 'অনুমোদন অবস্থা' : 'Approval'}</th>
                      <th className="p-2.5">{isBangla ? 'সংশোধন হিস্ট্রি' : 'Revision History'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-emerald-100/70">
                    {inspectResultsFiltered.map((r: any) => (
                      <tr key={r.id}>
                        <td className="p-2.5 font-mono font-bold text-[#0B4D2C]">{r.student?.studentIdNumber}</td>
                        <td className="p-2.5 font-bold text-slate-900">{r.student?.user?.fullName}</td>
                        <td className="p-2.5">{r.attendanceStatus}</td>
                        <td className="p-2.5 font-mono">{r.writtenMarks !== null && r.writtenMarks !== undefined ? d(r.writtenMarks) : '—'}</td>
                        <td className="p-2.5 font-mono">{r.practicalMarks !== null && r.practicalMarks !== undefined ? d(r.practicalMarks) : '—'}</td>
                        <td className="p-2.5 font-mono">{r.vivaMarks !== null && r.vivaMarks !== undefined ? d(r.vivaMarks) : '—'}</td>
                        <td className="p-2.5 font-mono font-bold">
                          {r.marksObtained !== null ? `${d(r.marksObtained)} / ${d(inspectExam.totalMarks)}` : '—'}
                        </td>
                        <td className="p-2.5 font-mono font-bold">
                          {r.percentage !== null ? `${d(r.percentage)}% (${r.grade})` : '—'}
                        </td>
                        <td className="p-2.5">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              r.approvalStatus === 'PUBLISHED'
                                ? 'bg-[#E8F8F0] text-[#047857]'
                                : r.approvalStatus === 'APPROVED_FOR_PUBLICATION'
                                ? 'bg-amber-50 text-amber-800'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {r.approvalStatus}
                          </span>
                        </td>
                        <td className="p-2.5 text-[11px] text-slate-600">
                          {(r.versions || []).length === 0 ? (
                            '—'
                          ) : (
                            <div className="space-y-0.5">
                              {r.versions.map((v: any) => (
                                <div key={v.id}>
                                  v{v.versionNumber}: {v.previousMarks ?? '—'} → {v.newMarks ?? '—'} ({v.changeReason || 'Updated'})
                                </div>
                              ))}
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </AppModal>

      {/* Question Paper Review & Approval Modal */}
      <AppModal
        open={Boolean(reviewPaperExam)}
        onClose={() => setReviewPaperExam(null)}
        title={reviewPaperExam ? `${reviewPaperExam.formTitle || reviewPaperExam.name} — ${isBangla ? 'টিচার প্রশ্নপত্র রিভিউ ও অনুমোদন' : 'Question Paper Review'}` : ''}
        maxWidthClass="max-w-3xl"
      >
        {reviewPaperExam && (
          <div className="space-y-4 text-xs">
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 flex flex-wrap justify-between gap-2">
              <span className="font-bold text-[#0B4D2C]">
                {isBangla ? 'বর্তমান অবস্থা:' : 'Status:'} {reviewPaperExam.questionPaperStatus} | {isBangla ? 'সময়:' : 'Duration:'} {d(reviewPaperExam.durationMinutes)} min
              </span>
              <span className="text-slate-600">
                {reviewPaperExam.formDescription || reviewPaperExam.syllabus || ''}
              </span>
            </div>

            <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
              {normalizeLoadedQuestions(reviewPaperExam.questions || []).map((q, idx) => (
                <GoogleFormQuestionView
                  key={q.id}
                  question={q}
                  indexNumber={q.questionType === 'SECTION_HEADER' ? undefined : idx + 1}
                  value={q.correctAnswer}
                  readOnly
                  isBangla={isBangla}
                  showCorrectHint
                />
              ))}
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {isBangla ? 'রিভিউ নোট / সংশোধন পরামর্শ (ঐচ্ছিক)' : 'Admin Review Note (optional)'}
              </label>
              <input
                type="text"
                value={paperReviewNote}
                onChange={(e) => setPaperReviewNote(e.target.value)}
                placeholder={isBangla ? 'টিচারকে কোনো মন্তব্য পাঠাতে লিখুন...' : 'Note for teacher...'}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-white"
              />
            </div>

            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                disabled={reviewingPaper}
                onClick={() => handleReviewQuestionPaper('REJECT')}
                className="px-4 py-2 rounded-xl border border-rose-300 bg-rose-50 text-rose-800 font-bold cursor-pointer hover:bg-rose-100"
              >
                {isBangla ? 'ফেরত পাঠান (Reject)' : 'Return to Teacher'}
              </button>
              <button
                type="button"
                disabled={reviewingPaper}
                onClick={() => handleReviewQuestionPaper('APPROVE')}
                className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#0B4D2C] to-[#13884D] text-white font-bold cursor-pointer"
              >
                {isBangla ? 'অনুমোদন করুন (শিক্ষক প্রকাশের জন্য প্রস্তুত)' : 'Approve (Ready for Teacher to Send)'}
              </button>
            </div>
          </div>
        )}
      </AppModal>

      <ConfirmActionModal
        open={Boolean(confirmAction)}
        onClose={() => setConfirmAction(null)}
        onConfirm={executeConfirmed}
        loading={submitting}
        tone="emerald"
        title={
          confirmAction?.type === 'create_exam'
            ? isBangla ? 'নতুন পরীক্ষা নিশ্চিতকরণ' : 'Confirm Create Examination'
            : confirmAction?.type === 'save_marks'
            ? isBangla ? 'নম্বর সংরক্ষণ নিশ্চিতকরণ' : 'Confirm Save Marks'
            : confirmAction?.type === 'step1'
            ? isBangla ? 'ধাপ ১ রিভিউ নিশ্চিতকরণ' : 'Confirm Step 1 Review'
            : isBangla ? 'ধাপ ২ চূড়ান্ত ফলাফল প্রকাশ' : 'Confirm Step 2 Publish'
        }
        message={
          confirmAction?.type === 'step2'
            ? isBangla
              ? 'চূড়ান্ত প্রকাশ করলে সব শিক্ষার্থী ফলাফল দেখতে ও নোটিফিকেশন পাবেন। নিশ্চিত তো?'
              : 'Publish final results and notify students?'
            : isBangla
            ? 'আপনি কি এই কাজটি নিশ্চিতভাবে সম্পন্ন করতে চান?'
            : 'Proceed with this examination action?'
        }
      />
    </DashboardShell>
  );
}
