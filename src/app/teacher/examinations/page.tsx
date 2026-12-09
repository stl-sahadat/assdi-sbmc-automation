'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { SpotlightCard } from '@/components/ui/SpotlightCard';
import { Iconly3DBadge, IconlyVector } from '@/components/icons/IconlyPro';
import { BrandedSelect } from '@/components/ui/BrandedSelect';
import { BrandedDatePicker } from '@/components/ui/BrandedCalendar';
import { AppModal } from '@/components/ui/AppModal';
import {
  ExamQuestionDraft,
  GoogleFormQuestionType,
  GoogleFormQuestionView,
  QUESTION_TYPE_OPTIONS,
  computeSplitTotal,
  normalizeLoadedQuestions,
  parseQuestionOptions,
} from '@/components/exam/GoogleFormExamShared';
import { useLanguage } from '@/contexts/LanguageContext';
import toast from 'react-hot-toast';

function computeClientGrade(marksStr: string, totalMarks = 100, _passMarks = 50) {
  if (!marksStr.trim()) return { pct: '-', grade: '-', pass: null as boolean | null };
  const marks = Number(marksStr);
  if (!Number.isFinite(marks)) return { pct: '-', grade: '-', pass: null as boolean | null };
  const pct = totalMarks > 0 ? Math.round((marks / totalMarks) * 1000) / 10 : 0;
  const pass = pct >= 50;
  let grade = 'F';
  if (pct >= 80) grade = 'A+';
  else if (pct >= 70) grade = 'A';
  else if (pct >= 60) grade = 'A-';
  else if (pct >= 50) grade = 'B';
  return { pct: `${pct}%`, grade, pass };
}

function makeEmptyQuestion(type: GoogleFormQuestionType = 'MCQ', orderIndex = 0): ExamQuestionDraft {
  return {
    id: `tmp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    orderIndex,
    sectionTitle: '',
    sectionDescription: '',
    questionType: type,
    prompt: type === 'SECTION_HEADER' ? 'নতুন সেকশন' : 'নতুন প্রশ্ন',
    description: '',
    options: parseQuestionOptions(null, type),
    correctAnswer: type === 'CHECKBOX' ? [] : '',
    points: type === 'SECTION_HEADER' ? 0 : 2,
    isRequired: type !== 'SECTION_HEADER',
  };
}

export default function TeacherExaminationsPage() {
  const { isBangla, d } = useLanguage();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'overview' | 'builder' | 'marks' | 'submissions'>('overview');
  const [viewMode, setViewMode] = useState<'list' | 'detail'>('list');
  const [examListTab, setExamListTab] = useState<'active' | 'history'>('active');
  const [filterBatchGroup, setFilterBatchGroup] = useState('ALL');
  const [marksBatchFilter, setMarksBatchFilter] = useState('ALL');
  const [filterSubjectId, setFilterSubjectId] = useState('ALL');
  const [filterDate, setFilterDate] = useState('');
  const [builderEntryMode, setBuilderEntryMode] = useState<'editor' | 'google_link'>('editor');
  const [selectedExamId, setSelectedExamId] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [requireAdminApproval, setRequireAdminApproval] = useState(false);

  // Create exam state
  const [newName, setNewName] = useState('');
  const [newBatchId, setNewBatchId] = useState('');
  const [newSubjectId, setNewSubjectId] = useState('');
  const [newLevel, setNewLevel] = useState('ALL');
  const [newExamType, setNewExamType] = useState('ONLINE_FORM');
  const [newDate, setNewDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [newStartTime, setNewStartTime] = useState('10:00');
  const [newEndTime, setNewEndTime] = useState('11:30');
  const [newSyllabus, setNewSyllabus] = useState('');
  const [newGoogleFormUrl, setNewGoogleFormUrl] = useState('');
  const [writtenMax, setWrittenMax] = useState('100');
  const [practicalMax, setPracticalMax] = useState('0');
  const [vivaMax, setVivaMax] = useState('0');
  const [newPassMarks, setNewPassMarks] = useState('50');
  const [newDuration, setNewDuration] = useState('60');
  const [newTargetStudentIds, setNewTargetStudentIds] = useState('');
  const [editingExamId, setEditingExamId] = useState<string | null>(null);

  // Google Form builder state
  const [formTitle, setFormTitle] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [durationMinutes, setDurationMinutes] = useState('60');
  const [shuffleQuestions, setShuffleQuestions] = useState(false);
  const [questions, setQuestions] = useState<ExamQuestionDraft[]>([]);
  const [previewMode, setPreviewMode] = useState(false);
  const [previewAnswers, setPreviewAnswers] = useState<Record<string, any>>({});
  const [savingForm, setSavingForm] = useState(false);

  // Teacher Marks Entry State (Written + Practical + Viva -> DRAFT)
  const [writtenDraft, setWrittenDraft] = useState<Record<string, string>>({});
  const [practicalDraft, setPracticalDraft] = useState<Record<string, string>>({});
  const [vivaDraft, setVivaDraft] = useState<Record<string, string>>({});
  const [attDraft, setAttDraft] = useState<Record<string, string>>({});
  const [marksReason, setMarksReason] = useState('');
  const [savingMarks, setSavingMarks] = useState(false);
  const [showAssignImportModal, setShowAssignImportModal] = useState(false);
  const [loadingAssignImport, setLoadingAssignImport] = useState(false);
  const [assignImportRows, setAssignImportRows] = useState<Array<{ studentId: string; roll: string; name: string; awarded: number; maxTotal: number; scaledPractical: number }>>([]);

  // Online Submission Grading Modal
  const [gradingAttempt, setGradingAttempt] = useState<any>(null);
  const [attemptScores, setAttemptScores] = useState<Record<string, string>>({});
  const [attemptPractical, setAttemptPractical] = useState('0');
  const [attemptViva, setAttemptViva] = useState('0');
  const [attemptFeedback, setAttemptFeedback] = useState('');

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/v1/examinations', { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        setData(json);
        if (!newBatchId && json.batches?.[0]) setNewBatchId(json.batches[0].id);
        if (!newSubjectId && json.subjects?.[0]) setNewSubjectId(json.subjects[0].id);
        if (!selectedExamId && json.examinations?.[0]) {
          setSelectedExamId(json.examinations[0].id);
        }
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    if (typeof window !== 'undefined') {
      const qTab = new URLSearchParams(window.location.search).get('tab');
      if (qTab === 'builder' || qTab === 'marks' || qTab === 'submissions' || qTab === 'overview') {
        setActiveTab(qTab);
      }
    }
  }, []);

  const examinations = useMemo(() => data?.examinations || [], [data]);
  const batches = useMemo(() => data?.batches || [], [data]);
  const subjects = useMemo(() => data?.subjects || [], [data]);
  const students = useMemo(() => data?.students || [], [data]);

  const selectedExam = useMemo(
    () => examinations.find((e: any) => e.id === selectedExamId) || examinations[0] || null,
    [examinations, selectedExamId]
  );

  // Sync builder & marks state whenever selectedExam changes
  useEffect(() => {
    if (!selectedExam) return;
    setFormTitle(selectedExam.formTitle || selectedExam.name || '');
    setFormDescription(selectedExam.formDescription || '');
    setDurationMinutes(String(selectedExam.durationMinutes || 60));
    setShuffleQuestions(Boolean(selectedExam.shuffleQuestions));
    const loadedQ = normalizeLoadedQuestions(selectedExam.questions || []);
    setQuestions(loadedQ.length > 0 ? loadedQ : [makeEmptyQuestion('MCQ', 0)]);
    setPreviewMode(false);
    setPreviewAnswers({});

    const wMap: Record<string, string> = {};
    const pMap: Record<string, string> = {};
    const vMap: Record<string, string> = {};
    const aMap: Record<string, string> = {};
    for (const r of selectedExam.results || []) {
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
      aMap[r.studentId] = r.attendanceStatus || 'PRESENT';
    }
    setWrittenDraft(wMap);
    setPracticalDraft(pMap);
    setVivaDraft(vMap);
    setAttDraft(aMap);
  }, [selectedExam?.id, selectedExam?.updatedAt]);

  const totalFormPoints = useMemo(
    () =>
      questions
        .filter((q) => q.questionType !== 'SECTION_HEADER')
        .reduce((sum, q) => sum + (Number(q.points) || 0), 0),
    [questions]
  );

  const selectedBatchStudents = useMemo(() => {
    if (!selectedExam) return [];
    return students.filter((s: any) => s.batchId === selectedExam.batchId);
  }, [students, selectedExam]);

  const filteredMarksStudents = useMemo(() => {
    if (marksBatchFilter === 'ALL') return selectedBatchStudents;
    if (marksBatchFilter.startsWith('BATCH_')) {
      const num = marksBatchFilter.replace('BATCH_', '');
      return selectedBatchStudents.filter((s: any) => String(s.studentIdNumber || '').startsWith(num));
    }
    if (['CREATIVE_A', 'CREATIVE_B', 'BUSINESS'].includes(marksBatchFilter)) {
      return selectedBatchStudents.filter((s: any) => s.trackGroup === marksBatchFilter);
    }
    return selectedBatchStudents;
  }, [selectedBatchStudents, marksBatchFilter]);

  const handleCreateExam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newBatchId || !newSubjectId) {
      toast.error(isBangla ? 'পরীক্ষার নাম, ব্যাচ ও বিষয় দিন।' : 'Exam name, batch & subject required.');
      return;
    }
    const wMax = Number(writtenMax || 0);
    const pMax = Number(practicalMax || 0);
    const vMax = Number(vivaMax || 0);
    const total = wMax + pMax + vMax;
    const res = await fetch('/api/v1/examinations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: editingExamId ? 'update_exam' : 'create_exam',
        ...(editingExamId ? { examinationId: editingExamId } : {}),
        name: newName,
        batchId: newBatchId,
        subjectId: newSubjectId,
        level: newLevel,
        examType: newExamType,
        examDate: newDate,
        startTime: newStartTime,
        endTime: newEndTime,
        syllabus: newSyllabus.trim(),
        formDescription: newGoogleFormUrl.trim() || null,
        writtenMaxMarks: wMax,
        practicalMaxMarks: pMax,
        vivaMaxMarks: vMax,
        totalMarks: total,
        passMarks: Number(newPassMarks || Math.ceil(total * 0.5)),
        durationMinutes: Number(newDuration || 60),
        targetStudentIds: newTargetStudentIds.trim() || null,
        hasOnlineForm: true,
        formTitle: newName,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      toast.error(json.error || 'Failed');
      return;
    }
    toast.success(
      editingExamId
        ? isBangla
          ? 'পরীক্ষার তথ্য হালনাগাদ করা হয়েছে।'
          : 'Exam updated.'
        : isBangla
        ? 'নতুন পরীক্ষা ও ফর্ম তৈরি হয়েছে।'
        : 'Exam created.'
    );
    setShowCreateModal(false);
    setEditingExamId(null);
    setNewName('');
    setNewSyllabus('');
    setNewGoogleFormUrl('');
    setNewTargetStudentIds('');
    await loadData();
    if (json.examination?.id) setSelectedExamId(json.examination.id);
  };

  const openEditExamModal = (exam: any) => {
    setEditingExamId(exam.id);
    setNewName(exam.name || '');
    setNewBatchId(exam.batchId || '');
    setNewSubjectId(exam.subjectId || '');
    setNewLevel(exam.level || 'LEVEL_1');
    setNewExamType(exam.examType || 'MIDTERM');
    setNewDate(exam.examDate ? new Date(exam.examDate).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10));
    setNewStartTime(exam.startTime || '10:00');
    setNewEndTime(exam.endTime || '11:30');
    setNewSyllabus(exam.syllabus || '');
    setNewGoogleFormUrl(exam.formDescription || '');
    setWrittenMax(String(exam.writtenMaxMarks ?? 60));
    setPracticalMax(String(exam.practicalMaxMarks ?? 25));
    setVivaMax(String(exam.vivaMaxMarks ?? 15));
    setNewPassMarks(String(exam.passMarks ?? 50));
    setNewDuration(String(exam.durationMinutes ?? 60));
    setNewTargetStudentIds(exam.targetStudentIds || '');
    setShowCreateModal(true);
  };

  const handleDeleteExam = async (exam: any) => {
    const res = await fetch('/api/v1/examinations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'delete_exam', examinationId: exam.id }),
    });
    const json = await res.json();
    if (!res.ok) {
      toast.error(json.error || 'Failed to delete exam');
      return;
    }
    toast.success(isBangla ? 'অপেক্ষমাণ পরীক্ষা মুছে ফেলা হয়েছে।' : 'Pending exam deleted.');
    if (selectedExamId === exam.id) setSelectedExamId('');
    await loadData();
  };

  const updateQuestion = (id: string, patch: Partial<ExamQuestionDraft>) => {
    setQuestions((prev) => prev.map((q) => (q.id === id ? { ...q, ...patch } : q)));
  };

  const changeQuestionType = (id: string, nextType: GoogleFormQuestionType) => {
    setQuestions((prev) =>
      prev.map((q) =>
        q.id === id
          ? {
              ...q,
              questionType: nextType,
              options: parseQuestionOptions(null, nextType),
              correctAnswer: nextType === 'CHECKBOX' ? [] : '',
              points: nextType === 'SECTION_HEADER' ? 0 : q.points || 2,
              isRequired: nextType !== 'SECTION_HEADER',
            }
          : q
      )
    );
  };

  const moveQuestion = (idx: number, dir: -1 | 1) => {
    setQuestions((prev) => {
      const target = idx + dir;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return copy.map((q, i) => ({ ...q, orderIndex: i }));
    });
  };

  const handleSaveForm = async (submitForApproval: boolean) => {
    if (!selectedExam) return;
    setSavingForm(true);
    try {
      const res = await fetch('/api/v1/examinations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'save_question_paper',
          examinationId: selectedExam.id,
          formTitle: formTitle.trim() || selectedExam.name,
          formDescription,
          durationMinutes: Number(durationMinutes || 60),
          shuffleQuestions,
          submitForApproval,
          questions: questions.map((q, idx) => ({
            ...q,
            orderIndex: idx,
          })),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || 'Failed to save question paper');
        return;
      }
      toast.success(
        submitForApproval
          ? isBangla
            ? 'প্রশ্নপত্র অ্যাডমিনের অনুমোদনের জন্য পাঠানো হয়েছে।'
            : 'Question paper submitted for Admin approval.'
          : isBangla
          ? 'প্রশ্নপত্র খসড়া (DRAFT) হিসেবে সংরক্ষিত হয়েছে।'
          : 'Question paper saved as DRAFT.'
      );
      await loadData();
    } finally {
      setSavingForm(false);
    }
  };

  const handleReleaseToStudents = async () => {
    if (!selectedExam) return;
    const res = await fetch('/api/v1/examinations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'release_to_students',
        examinationId: selectedExam.id,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      toast.error(json.error || 'Failed to release exam');
      return;
    }
    toast.success(
      isBangla
        ? `পরীক্ষাটি আপনার নির্ধারিত ক্লাসের ${d(json.notifiedCount || 0)} জন শিক্ষার্থীর কাছে পাঠানো হয়েছে!`
        : `Exam released to ${json.notifiedCount || 0} students!`
    );
    await loadData();
  };

  const handleOpenAssignImport = async () => {
    if (!selectedExam) return;
    setShowAssignImportModal(true);
    setLoadingAssignImport(true);
    try {
      const res = await fetch(`/api/v1/assignments?batchId=${selectedExam.batchId}`, { cache: 'no-store' });
      if (!res.ok) return;
      const json = await res.json();
      const allAssigns = json.assignments || [];
      const subjectAssigns = allAssigns.filter((a: any) => a.subjectId === selectedExam.subjectId);
      const sourceAssigns = subjectAssigns.length > 0 ? subjectAssigns : allAssigns;
      const pMax = 80;

      const rows = selectedBatchStudents.map((st: any) => {
        let awarded = 0;
        let maxTotal = 0;
        for (const a of sourceAssigns) {
          maxTotal += Number(a.maxMarks || 100);
          const sub = (a.submissions || []).find((x: any) => x.studentId === st.id);
          if (sub && sub.status === 'GRADED' && sub.marksAwarded !== null && sub.marksAwarded !== undefined) {
            awarded += Number(sub.marksAwarded);
          }
        }
        const scaledPractical =
          pMax > 0 && maxTotal > 0
            ? Math.round((awarded / maxTotal) * pMax * 10) / 10
            : Math.min(awarded, pMax || awarded);
        return {
          studentId: st.id,
          roll: st.studentIdNumber,
          name: st.user?.fullName || '-',
          awarded,
          maxTotal,
          scaledPractical,
        };
      });
      setAssignImportRows(rows);
    } finally {
      setLoadingAssignImport(false);
    }
  };

  const handleApplyAssignmentMarks = () => {
    const next: Record<string, string> = { ...practicalDraft };
    for (const r of assignImportRows) {
      next[r.studentId] = String(r.scaledPractical);
    }
    setPracticalDraft(next);
    setShowAssignImportModal(false);
    toast.success(
      isBangla
        ? 'সব শিক্ষার্থীর অ্যাসাইনমেন্ট নম্বর ব্যবহারিক (Practical) ঘরে যোগ হয়েছে! এখন "নম্বর সেভ করুন" চাপুন।'
        : 'Assignment marks applied to Practical column! Click Save Marks.'
    );
  };

  const handlePublishTeacherResults = async () => {
    if (!selectedExam) return;
    setSavingMarks(true);
    try {
      const res = await fetch('/api/v1/examinations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'teacher_publish_results',
          examinationId: selectedExam.id,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || 'Failed to publish results');
        return;
      }
      toast.success(
        isBangla
          ? `${d(json.publishedCount || 0)} জন শিক্ষার্থীর ফলাফল সফলভাবে প্রকাশিত হয়েছে!`
          : `Published results for ${json.publishedCount || 0} students!`
      );
      await loadData();
    } finally {
      setSavingMarks(false);
    }
  };

  const handleSaveTeacherMarks = async () => {
    if (!selectedExam) return;
    setSavingMarks(true);
    try {
      const entries = selectedBatchStudents.map((st: any) => ({
        studentId: st.id,
        attendanceStatus: attDraft[st.id] || 'PRESENT',
        writtenMarks: writtenDraft[st.id] ?? '',
        practicalMarks: practicalDraft[st.id] ?? '',
        vivaMarks: vivaDraft[st.id] ?? '',
      }));
      const res = await fetch('/api/v1/examinations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'enter_marks',
          examinationId: selectedExam.id,
          changeReason: marksReason || 'Teacher marks entry (DRAFT pending Admin 2-step approval)',
          entries,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || 'Failed to save marks');
        return;
      }
      toast.success(
        isBangla
          ? 'নম্বর সংরক্ষিত হয়েছে। শিক্ষার্থীর প্যানেলে পাঠাতে "ফলাফল প্রকাশ করুন" বাটনে ক্লিক করুন।'
          : 'Marks saved. Click "Publish Results" to send to students.'
      );
      await loadData();
    } finally {
      setSavingMarks(false);
    }
  };

  const openGradeAttempt = (attempt: any) => {
    const existingScores = (() => {
      try {
        return JSON.parse(attempt.questionScoresJson || '{}');
      } catch {
        return {};
      }
    })();
    const init: Record<string, string> = {};
    for (const q of selectedExam?.questions || []) {
      if (q.questionType === 'SECTION_HEADER') continue;
      init[q.id] = existingScores[q.id] !== undefined ? String(existingScores[q.id]) : '0';
    }
    const existingResult = (selectedExam?.results || []).find((r: any) => r.studentId === attempt.studentId);
    setAttemptScores(init);
    setAttemptPractical(String(existingResult?.practicalMarks ?? 0));
    setAttemptViva(String(existingResult?.vivaMarks ?? 0));
    setAttemptFeedback(attempt.teacherFeedback || '');
    setGradingAttempt(attempt);
  };

  const submitGradeAttempt = async () => {
    if (!gradingAttempt) return;
    const numericMap: Record<string, number> = {};
    for (const [k, v] of Object.entries(attemptScores)) {
      numericMap[k] = Number(v) || 0;
    }
    const res = await fetch('/api/v1/examinations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'grade_attempt',
        attemptId: gradingAttempt.id,
        questionScores: numericMap,
        practicalMarks: Number(attemptPractical || 0),
        vivaMarks: Number(attemptViva || 0),
        teacherFeedback: attemptFeedback,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      toast.error(json.error || 'Failed to save attempt grading');
      return;
    }
    toast.success(
      isBangla
        ? 'উত্তরপত্র মূল্যায়ন সম্পন্ন ও DRAFT ফলাফলে যুক্ত হয়েছে।'
        : 'Attempt graded and synced to DRAFT results.'
    );
    setGradingAttempt(null);
    await loadData();
  };

  const isExamApprovedLocked =
    selectedExam?.questionPaperStatus === 'APPROVED_READY' ||
    selectedExam?.questionPaperStatus === 'APPROVED_PUBLISHED';

  const statusLabel = (st: string) => {
    if (st === 'APPROVED_PUBLISHED') return isBangla ? 'শিক্ষার্থীদের কাছে প্রকাশিত ও সচল' : 'Live for Students';
    if (st === 'APPROVED_READY') return isBangla ? 'অ্যাডমিন অনুমোদিত — প্রকাশের জন্য প্রস্তুত' : 'Admin Approved (Ready to Send)';
    if (st === 'PENDING_ADMIN_APPROVAL') return isBangla ? 'অ্যাডমিন অনুমোদনের অপেক্ষায়' : 'Pending Admin Approval';
    if (st === 'REJECTED') return isBangla ? 'সংশোধনের জন্য ফেরত' : 'Returned / Rejected';
    if (st === 'DRAFT') return isBangla ? 'খসড়া (DRAFT)' : 'Draft';
    return isBangla ? 'ফর্ম তৈরি হয়নি' : 'Not Configured';
  };

  return (
    <DashboardShell>
      <div className="space-y-5 max-w-6xl mx-auto">
        {viewMode === 'list' ? (
          <div className="glass-3d-bento rounded-[26px] p-5 space-y-4">
            {/* Top Action & 2-Page Tabs (Exact Assignments Style) */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setShowCreateModal(true)}
                className="px-4 py-2.5 rounded-xl bg-[#0B4D2C] text-white text-xs font-bold hover:bg-[#13884D] active:scale-[0.98] transition cursor-pointer self-start sm:self-center"
              >
                {isBangla ? '+ নতুন পরীক্ষা যোগ করুন' : '+ Add New Exam'}
              </button>

              <div className="inline-flex rounded-xl bg-[#F3F7F5] p-1 border border-emerald-200 text-xs font-bold self-start sm:self-center">
                <button
                  type="button"
                  onClick={() => setExamListTab('active')}
                  className={`px-3.5 py-1.5 rounded-lg cursor-pointer ${examListTab === 'active' ? 'bg-[#0B4D2C] text-white' : 'text-[#0B4D2C]'}`}
                >
                  {isBangla ? 'পরীক্ষাসমূহ' : 'Examinations'}
                </button>
                <button
                  type="button"
                  onClick={() => setExamListTab('history')}
                  className={`px-3.5 py-1.5 rounded-lg cursor-pointer ${examListTab === 'history' ? 'bg-[#0B4D2C] text-white' : 'text-[#0B4D2C]'}`}
                >
                  <span className="inline-flex items-center gap-1.5"><span>{isBangla ? 'ফুল হিস্ট্রি' : 'Full History'}</span><span className="px-1.5 py-0.5 rounded-full bg-emerald-100 text-[#0B4D2C] text-[10px] font-black font-numeric">{d(examinations.length)}</span></span>
                </button>
              </div>
            </div>

            {/* Clean 3-Box Summary Strip */}
            <div className="grid grid-cols-3 gap-2.5 text-xs">
              <button
                type="button"
                onClick={() => setExamListTab('history')}
                className="p-3 rounded-2xl bg-[#F3F7F5] border border-emerald-100 hover:border-emerald-300 text-left transition cursor-pointer"
              >
                <span className="text-slate-600 block font-bold">{isBangla ? 'মোট পরীক্ষা' : 'Total Exams'}</span>
                <strong className="text-lg font-black font-numeric text-[#0B4D2C]">{d(examinations.length)}</strong>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (examinations[0]) {
                    setSelectedExamId(examinations[0].id);
                    setActiveTab('marks');
                    setViewMode('detail');
                  }
                }}
                className="p-3 rounded-2xl bg-emerald-50/80 border border-emerald-200 hover:bg-emerald-100/80 text-left transition cursor-pointer"
              >
                <span className="text-[#0B4D2C] block font-bold">{isBangla ? 'ফাইনাল ফলাফল' : 'Final Results'}</span>
                <strong className="text-sm sm:text-base font-black text-[#0B4D2C] mt-0.5 block">
                  {isBangla ? '৮০% + ২০%' : '80% + 20%'}
                </strong>
              </button>
              <div className="p-3 rounded-2xl bg-sky-50/80 border border-sky-200 text-left">
                <span className="text-sky-800 block font-bold">{isBangla ? 'জমা উত্তরপত্র' : 'Attempts'}</span>
                <strong className="text-lg font-black font-numeric text-sky-900">
                  {d(examinations.reduce((acc: number, e: any) => acc + (e.attempts?.length || 0), 0))}
                </strong>
              </div>
            </div>

            {/* Clean Filter Bar */}
            {examListTab === 'active' && (
              <div className="p-3.5 rounded-2xl bg-[#F3F7F5] border border-emerald-100 grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                <BrandedSelect
                  value={filterBatchGroup}
                  onChange={setFilterBatchGroup}
                  ariaLabel={isBangla ? 'ব্যাচ ও বিভাগ' : 'Batch'}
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
                  onChange={setFilterSubjectId}
                  ariaLabel={isBangla ? 'বিষয়' : 'Subject'}
                  options={[
                    { value: 'ALL', label: isBangla ? 'সকল বিষয়' : 'All Subjects' },
                    ...subjects.map((sub: any) => ({
                      value: sub.id,
                      label: isBangla ? sub.nameBn || sub.name : sub.name,
                    })),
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
            )}

            {/* Compact Exam Cards Grid */}
            {(() => {
              const filteredExams =
                examListTab === 'history'
                  ? examinations
                  : examinations
                      .filter((ex: any) => {
                        if (filterBatchGroup !== 'ALL' && String(ex.level || 'ALL') !== filterBatchGroup) return false;
                        if (filterSubjectId !== 'ALL' && ex.subjectId !== filterSubjectId) return false;
                        if (filterDate && ex.examDate && new Date(ex.examDate).toISOString().slice(0, 10) !== filterDate) return false;
                        return true;
                      })
                      .slice(0, 2);
              if (loading) {
                return <p className="text-xs text-slate-500 text-center py-6">{isBangla ? 'লোড হচ্ছে...' : 'Loading...'}</p>;
              }
              if (filteredExams.length === 0) {
                return (
                  <p className="text-xs text-slate-500 text-center py-6 bg-[#F3F7F5] rounded-xl">
                    {isBangla ? 'কোনো পরীক্ষা পাওয়া যায়নি। "+ নতুন পরীক্ষা যোগ করুন" বাটনে ক্লিক করে তৈরি করুন।' : 'No examinations found.'}
                  </p>
                );
              }
              return (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {filteredExams.map((ex: any) => (
                    <button
                      key={ex.id}
                      type="button"
                      onClick={() => {
                        setSelectedExamId(ex.id);
                        setActiveTab('marks');
                        setViewMode('detail');
                      }}
                      className="text-left p-4 rounded-2xl border border-emerald-100 bg-white hover:border-emerald-400 hover:shadow-sm transition cursor-pointer space-y-2 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-sm font-bold text-slate-900 line-clamp-1">
                          {String(ex.name || '').replace(/\s*\([^)]*\)\s*$/g, '').trim()}
                        </h3>
                        <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[#0B4D2C] font-bold font-numeric shrink-0 text-[10.5px]">
                          {isBangla ? `নম্বর: ${d(ex.totalMarks)}` : `Marks: ${ex.totalMarks}`}
                        </span>
                      </div>
                      <p className="text-slate-600 line-clamp-1">
                        {isBangla ? ex.subject?.nameBn || ex.subject?.name : ex.subject?.name}
                        {ex.examDate ? ` • ${d(new Date(ex.examDate).toLocaleDateString('en-GB', { timeZone: 'Asia/Dhaka' }))}` : ''}
                      </p>
                      <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1">
                        <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-[#0B4D2C] font-bold text-[10.5px]">
                          {isBangla ? `প্রশ্ন: ${d(ex.questions?.length || 0)}` : `Questions: ${ex.questions?.length || 0}`}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full bg-sky-50 text-sky-800 font-bold text-[10.5px]">
                          {isBangla ? `উত্তরপত্র: ${d(ex.attempts?.length || 0)}` : `Attempts: ${ex.attempts?.length || 0}`}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              );
            })()}
          </div>
        ) : (
          <div className="glass-3d-bento rounded-[26px] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className="px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-[#0B4D2C] text-xs font-bold hover:bg-emerald-100 cursor-pointer shrink-0"
              >
                {isBangla ? '← সব পরীক্ষা' : '← All Exams'}
              </button>
              <div className="min-w-0">
                <p className="text-sm font-extrabold text-[#0B4D2C] truncate">{selectedExam?.name}</p>
                <p className="text-[11px] font-semibold text-slate-500 font-numeric">
                  {selectedExam?.batch?.name || ''}
                  {selectedExam?.examDate ? ` • ${d(new Date(selectedExam.examDate).toLocaleDateString('en-GB', { timeZone: 'Asia/Dhaka' }))}` : ''}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[
                { id: 'marks', bn: 'নম্বর ও ফলাফল', en: 'Marks & Results' },
                { id: 'overview', bn: 'বিবরণ ও হিস্ট্রি', en: 'Details & History' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id as any)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                    activeTab === t.id
                      ? 'bg-[#0B4D2C] text-white shadow-xs'
                      : 'bg-[#F3F7F5] text-[#0B4D2C] hover:bg-emerald-100/70'
                  }`}
                >
                  {isBangla ? t.bn : t.en}
                </button>
              ))}
            </div>
          </div>
        )}

        {viewMode === 'detail' && (loading || !selectedExam ? (
          <div className="glass-3d-bento rounded-[26px] p-10 text-center text-sm text-slate-500">
            {loading
              ? isBangla
                ? 'তথ্য লোড হচ্ছে...'
                : 'Loading examinations...'
              : isBangla
              ? 'কোনো পরীক্ষা পাওয়া যায়নি। ডানপাশের বাটনে নতুন পরীক্ষা তৈরি করুন।'
              : 'No examination found. Create one above.'}
          </div>
        ) : (
          <>
            {/* TAB 0: EXAMINATIONS OVERVIEW & HISTORY */}
            {activeTab === 'overview' && (
              <div className="glass-3d-bento rounded-[26px] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      {isBangla ? 'সকল পরীক্ষা ও প্রশ্নের ইতিহাস' : 'All Examinations & Question History'}
                    </h2>
                    <p className="text-xs text-slate-500">
                      {isBangla
                        ? `মোট ${d(examinations.length)}টি পরীক্ষা ও সর্বমোট ${d(examinations.reduce((acc: number, e: any) => acc + (e.questions?.length || 0), 0))}টি প্রশ্ন তৈরি হয়েছে`
                        : `${examinations.length} exams • ${examinations.reduce((acc: number, e: any) => acc + (e.questions?.length || 0), 0)} questions total`}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 text-xs">
                  {examinations.map((ex: any) => (
                    <div
                      key={ex.id}
                      className={`p-4 rounded-2xl border-2 space-y-2.5 transition ${
                        ex.id === selectedExam.id
                          ? 'bg-emerald-50/80 border-[#0B4D2C]'
                          : 'bg-[#F3F7F5] border-emerald-100 hover:border-emerald-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="px-2 py-0.5 rounded bg-[#0B4D2C] text-white text-[10.5px] font-bold">
                          {ex.batch?.name || 'SBMC'}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-white border border-emerald-200 text-[#0B4D2C] text-[10px] font-bold">
                          {statusLabel(ex.questionPaperStatus)}
                        </span>
                      </div>
                      <div>
                        <p className="text-sm font-extrabold text-slate-900">{ex.name}</p>
                        <p className="text-[11px] text-slate-600">
                          {isBangla ? ex.subject?.nameBn || ex.subject?.name : ex.subject?.name} •{' '}
                          {ex.examDate ? d(new Date(ex.examDate).toISOString().slice(0, 10)) : '—'}
                        </p>
                      </div>
                      <div className="flex items-center justify-between text-[11px] font-bold text-slate-700 font-numeric">
                        <span>{isBangla ? `প্রশ্ন: ${d(ex.questions?.length || 0)}টি` : `Questions: ${ex.questions?.length || 0}`}</span>
                        <span>{isBangla ? `মোট নম্বর: ${d(ex.totalMarks)}` : `Marks: ${ex.totalMarks}`}</span>
                        <span>{isBangla ? `উত্তরপত্র: ${d(ex.attempts?.length || 0)}` : `Attempts: ${ex.attempts?.length || 0}`}</span>
                      </div>
                      <div className="flex flex-wrap gap-1.5 pt-2 border-t border-emerald-200/70">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedExamId(ex.id);
                            setActiveTab('builder');
                          }}
                          className="flex-1 py-1.5 rounded-xl bg-[#0B4D2C] text-white font-bold cursor-pointer hover:bg-[#13884D]"
                        >
                          {isBangla ? 'প্রশ্ন তৈরি / দেখুন' : 'Questions'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedExamId(ex.id);
                            setActiveTab('marks');
                          }}
                          className="flex-1 py-1.5 rounded-xl bg-white border border-emerald-300 text-[#0B4D2C] font-bold cursor-pointer hover:bg-emerald-50"
                        >
                          {isBangla ? 'নম্বর ও ফলাফল' : 'Marks'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* TAB 1: GOOGLE FORM QUESTION BUILDER */}
            {activeTab === 'builder' && (
              <div className="space-y-5 max-w-4xl mx-auto">
                {/* Clean App-Box Selector + Quick Actions */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setBuilderEntryMode('editor');
                      setPreviewMode(false);
                    }}
                    className={`p-4 rounded-2xl border-2 text-left flex items-center gap-3 transition cursor-pointer ${
                      builderEntryMode === 'editor'
                        ? 'bg-emerald-50 border-[#0B4D2C] shadow-xs'
                        : 'bg-white border-emerald-100 hover:border-emerald-300'
                    }`}
                  >
                    <Iconly3DBadge name="document" tone="emerald" />
                    <div>
                      <p className="text-sm font-extrabold text-slate-900">{isBangla ? 'প্রশ্ন তৈরি করুন' : 'Create Questions'}</p>
                      <p className="text-[11px] text-slate-600">{isBangla ? 'এখান থেকেই প্রশ্ন, নাম ও রোল ফিল্ড তৈরি করুন' : 'Build questions, name & roll fields here'}</p>
                    </div>
                  </button>

                  <button
                    type="button"
                    disabled={isExamApprovedLocked}
                    onClick={() => {
                      setBuilderEntryMode('google_link');
                      setPreviewMode(false);
                      if (!isExamApprovedLocked) {
                        const nameQ: ExamQuestionDraft = {
                          ...makeEmptyQuestion('SHORT_ANSWER', 0),
                          prompt: isBangla ? 'শিক্ষার্থীর নাম' : 'Student Name',
                          points: 0,
                          isRequired: true,
                        };
                        const rollQ: ExamQuestionDraft = {
                          ...makeEmptyQuestion('SHORT_ANSWER', 1),
                          prompt: isBangla ? 'রোল নম্বর' : 'Roll Number',
                          points: 0,
                          isRequired: true,
                        };
                        setQuestions((prev) => [nameQ, rollQ, ...prev].map((x, i) => ({ ...x, orderIndex: i })));
                        toast.success(isBangla ? 'ফর্মে নাম ও রোল নম্বর ফিল্ড যুক্ত হয়েছে!' : 'Added Name & Roll fields!');
                      }
                    }}
                    className={`p-4 rounded-2xl border-2 text-left flex items-center gap-3 transition cursor-pointer disabled:opacity-50 ${
                      builderEntryMode === 'google_link'
                        ? 'bg-emerald-50 border-[#0B4D2C] shadow-xs'
                        : 'bg-white border-emerald-100 hover:border-emerald-300'
                    }`}
                  >
                    <Iconly3DBadge name="award" tone="sky" />
                    <div>
                      <p className="text-sm font-extrabold text-slate-900">{isBangla ? 'গুগল ফর্ম / নাম-রোল টেমপ্লেট' : 'Google Form / Name & Roll Template'}</p>
                      <p className="text-[11px] text-slate-600">{isBangla ? 'এক ক্লিকে নাম, রোল নম্বর ও প্রশ্ন কাঠামো যুক্ত করুন' : 'Insert Name & Roll header fields in 1 click'}</p>
                    </div>
                  </button>
                </div>

                {/* Top Header Card */}
                <div className="rounded-2xl border-t-8 border-[#13884D] border border-slate-200 bg-white p-6 shadow-xs space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="px-3 py-1 rounded-lg bg-emerald-50 text-[#0F7642] text-xs font-bold font-numeric">
                      {isBangla ? `মোট প্রশ্ন: ${d(questions.length)} • মোট পয়েন্ট: ${d(totalFormPoints)}` : `Questions: ${questions.length} • Points: ${totalFormPoints}`}
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      {!isExamApprovedLocked && (
                        <>
                          <button
                            type="button"
                            onClick={() => setQuestions((prev) => [...prev, makeEmptyQuestion('MCQ', prev.length)])}
                            className="px-3 py-1.5 rounded-xl bg-[#0B4D2C] text-white text-xs font-bold hover:bg-[#13884D] cursor-pointer"
                          >
                            + {isBangla ? 'নতুন প্রশ্ন' : 'Add Question'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setQuestions((prev) => [...prev, makeEmptyQuestion('SECTION_HEADER', prev.length)])}
                            className="px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-[#0B4D2C] text-xs font-bold hover:bg-emerald-100 cursor-pointer"
                          >
                            + {isBangla ? 'নতুন সেকশন' : 'Add Section'}
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => setPreviewMode((p) => !p)}
                        className="px-3.5 py-1.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        {previewMode
                          ? isBangla
                            ? 'এডিট মোডে ফিরুন'
                            : 'Back to Editor'
                          : isBangla
                          ? 'প্রিভিউ দেখুন'
                          : 'Preview'}
                      </button>
                    </div>
                  </div>

                  {!previewMode ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="md:col-span-2">
                        <label className="block text-xs font-bold text-slate-600 mb-1">
                          {isBangla ? 'প্রশ্নপত্রের শিরোনাম (Form Title)' : 'Form Title'}
                        </label>
                        <input
                          value={formTitle}
                          onChange={(e) => setFormTitle(e.target.value)}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-base font-bold text-slate-900 focus:border-[#13884D] outline-none"
                        />
                      </div>
                      <div className="md:col-span-2">
                        <label className="block text-xs font-bold text-slate-600 mb-1">
                          {isBangla ? 'পরীক্ষার নির্দেশনা / বিবরণ' : 'Form Instructions / Description'}
                        </label>
                        <textarea
                          rows={2}
                          value={formDescription}
                          onChange={(e) => setFormDescription(e.target.value)}
                          placeholder={
                            isBangla
                              ? 'যেমন: সকল প্রশ্নের উত্তর দেওয়া বাধ্যতামূলক। অটো-গ্রেডিং চালু রয়েছে।'
                              : 'Instructions for students...'
                          }
                          className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs focus:border-[#13884D] outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-600 mb-1">
                          {isBangla ? 'সময়সীমা (মিনিট)' : 'Duration (Minutes)'}
                        </label>
                        <input
                          type="number"
                          min={5}
                          value={durationMinutes}
                          onChange={(e) => setDurationMinutes(e.target.value)}
                          className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-numeric"
                        />
                      </div>
                      <div className="flex items-end pb-1">
                        <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-700">
                          <input
                            type="checkbox"
                            checked={shuffleQuestions}
                            onChange={(e) => setShuffleQuestions(e.target.checked)}
                            className="accent-[#13884D]"
                          />
                          <span>{isBangla ? 'প্রশ্নের ক্রম এলোমেলো (Shuffle) করুন' : 'Shuffle question order'}</span>
                        </label>
                      </div>
                    </div>
                  ) : (
                    <div>
                      <h2 className="text-xl font-bold text-slate-900">{formTitle || selectedExam.name}</h2>
                      {formDescription && <p className="text-xs text-slate-600 mt-1">{formDescription}</p>}
                    </div>
                  )}
                </div>

                {/* PREVIEW MODE */}
                {previewMode ? (
                  <div className="space-y-4">
                    {questions.map((q, idx) => (
                      <GoogleFormQuestionView
                        key={q.id}
                        question={q}
                        indexNumber={q.questionType === 'SECTION_HEADER' ? undefined : idx + 1}
                        value={previewAnswers[q.id]}
                        onChange={(val) => setPreviewAnswers((prev) => ({ ...prev, [q.id]: val }))}
                        isBangla={isBangla}
                        showCorrectHint
                      />
                    ))}
                  </div>
                ) : (
                  /* EDITOR MODE */
                  <div className="space-y-4">
                    {questions.map((q, idx) => {
                      const t = q.questionType;
                      const opts = parseQuestionOptions(q.options, t);

                      return (
                        <div
                          key={q.id}
                          className={`rounded-2xl border bg-white p-5 shadow-xs space-y-4 ${
                            t === 'SECTION_HEADER'
                              ? 'border-t-4 border-t-[#13884D] border-emerald-200 bg-emerald-50/30'
                              : 'border-slate-200 border-l-4 border-l-[#13884D]'
                          }`}
                        >
                          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-start">
                            <div className="md:col-span-7 space-y-2">
                              <input
                                value={q.prompt}
                                onChange={(e) => updateQuestion(q.id, { prompt: e.target.value })}
                                placeholder={
                                  t === 'SECTION_HEADER'
                                    ? isBangla
                                      ? 'সেকশনের নাম লিখুন...'
                                      : 'Section Title...'
                                    : isBangla
                                    ? 'প্রশ্নটি লিখুন...'
                                    : 'Question text...'
                                }
                                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-bold text-slate-900 focus:border-[#13884D] outline-none"
                              />
                              <input
                                value={q.description || ''}
                                onChange={(e) => updateQuestion(q.id, { description: e.target.value })}
                                placeholder={isBangla ? 'অতিরিক্ত নির্দেশনা বা ব্যাখ্যা (ঐচ্ছিক)' : 'Helper description (optional)'}
                                className="w-full px-3 py-1.5 rounded-lg border border-slate-100 bg-slate-50 text-xs text-slate-600 outline-none"
                              />
                            </div>
                            <div className="md:col-span-5">
                              <BrandedSelect
                                value={q.questionType}
                                onChange={(val) => changeQuestionType(q.id, val as GoogleFormQuestionType)}
                                options={QUESTION_TYPE_OPTIONS.map((o) => ({
                                  value: o.value,
                                  label: isBangla ? o.labelBn : o.labelEn,
                                }))}
                              />
                            </div>
                          </div>

                          {/* Options / Answer Key Editor by Question Type */}
                          {(t === 'MCQ' || t === 'CHECKBOX' || t === 'DROPDOWN') && Array.isArray(opts) && (
                            <div className="space-y-2 bg-slate-50/70 rounded-xl p-3.5 border border-slate-100">
                              <p className="text-[11px] font-bold text-slate-500">
                                {isBangla
                                  ? 'বিকল্পসমূহ (অটো-মার্কিংয়ের জন্য সঠিক উত্তর সিলেক্ট করুন)'
                                  : 'Options (Select Answer Key for Auto-Grading)'}
                              </p>
                              {opts.map((opt: string, oi: number) => {
                                const isMcqKey =
                                  (t === 'MCQ' || t === 'DROPDOWN') && String(q.correctAnswer ?? '') === String(opt);
                                const chkKeys = Array.isArray(q.correctAnswer) ? q.correctAnswer.map(String) : [];
                                const isChkKey = t === 'CHECKBOX' && chkKeys.includes(String(opt));

                                return (
                                  <div key={oi} className="flex items-center gap-2">
                                    {t === 'CHECKBOX' ? (
                                      <input
                                        type="checkbox"
                                        title="Mark correct answer"
                                        checked={isChkKey}
                                        onChange={(e) => {
                                          const next = e.target.checked
                                            ? Array.from(new Set([...chkKeys, String(opt)]))
                                            : chkKeys.filter((x) => x !== String(opt));
                                          updateQuestion(q.id, { correctAnswer: next });
                                        }}
                                        className="accent-[#13884D]"
                                      />
                                    ) : (
                                      <input
                                        type="radio"
                                        title="Mark correct answer"
                                        name={`key_${q.id}`}
                                        checked={isMcqKey}
                                        onChange={() => updateQuestion(q.id, { correctAnswer: opt })}
                                        className="accent-[#13884D]"
                                      />
                                    )}
                                    <input
                                      value={opt}
                                      onChange={(e) => {
                                        const nextOpts = [...opts];
                                        const oldVal = nextOpts[oi];
                                        nextOpts[oi] = e.target.value;
                                        let nextKey = q.correctAnswer;
                                        if (t === 'CHECKBOX' && Array.isArray(q.correctAnswer)) {
                                          nextKey = q.correctAnswer.map((x: string) =>
                                            x === oldVal ? e.target.value : x
                                          );
                                        } else if (q.correctAnswer === oldVal) {
                                          nextKey = e.target.value;
                                        }
                                        updateQuestion(q.id, { options: nextOpts, correctAnswer: nextKey });
                                      }}
                                      className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                                    />
                                    {opts.length > 1 && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const removed = opts[oi];
                                          const nextOpts = opts.filter((_: any, i: number) => i !== oi);
                                          let nextKey = q.correctAnswer;
                                          if (t === 'CHECKBOX' && Array.isArray(nextKey)) {
                                            nextKey = nextKey.filter((x: string) => x !== removed);
                                          } else if (nextKey === removed) {
                                            nextKey = '';
                                          }
                                          updateQuestion(q.id, { options: nextOpts, correctAnswer: nextKey });
                                        }}
                                        className="px-2 py-1 text-xs font-bold text-rose-600 hover:bg-rose-50 rounded-lg"
                                      >
                                        ×
                                      </button>
                                    )}
                                  </div>
                                );
                              })}
                              <button
                                type="button"
                                onClick={() =>
                                  updateQuestion(q.id, {
                                    options: [...opts, `${isBangla ? 'বিকল্প' : 'Option'} ${opts.length + 1}`],
                                  })
                                }
                                className="text-xs font-bold text-[#13884D] hover:underline pt-1"
                              >
                                + {isBangla ? 'আরও বিকল্প যোগ করুন' : 'Add Option'}
                              </button>
                            </div>
                          )}

                          {t === 'SHORT_ANSWER' && (
                            <div className="bg-slate-50 rounded-xl p-3 border border-slate-100">
                              <label className="block text-[11px] font-bold text-slate-500 mb-1">
                                {isBangla
                                  ? 'সঠিক উত্তর সংকেত (ঐচ্ছিক — অটো-চেকের জন্য)'
                                  : 'Exact Correct Text Answer (Optional for auto-check)'}
                              </label>
                              <input
                                value={String(q.correctAnswer ?? '')}
                                onChange={(e) => updateQuestion(q.id, { correctAnswer: e.target.value })}
                                placeholder={isBangla ? 'যেমন: ১৮ বা মক্কা' : 'Optional exact answer...'}
                                className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                              />
                            </div>
                          )}

                          {t === 'LINEAR_SCALE' && opts && (
                            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 bg-slate-50 rounded-xl p-3 border border-slate-100">
                              <div>
                                <label className="block text-[11px] font-bold text-slate-500">Min</label>
                                <input
                                  type="number"
                                  value={opts.min ?? 1}
                                  onChange={(e) =>
                                    updateQuestion(q.id, { options: { ...opts, min: Number(e.target.value) } })
                                  }
                                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] font-bold text-slate-500">Max</label>
                                <input
                                  type="number"
                                  value={opts.max ?? 5}
                                  onChange={(e) =>
                                    updateQuestion(q.id, { options: { ...opts, max: Number(e.target.value) } })
                                  }
                                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] font-bold text-slate-500">Min Label</label>
                                <input
                                  value={opts.minLabel ?? ''}
                                  onChange={(e) =>
                                    updateQuestion(q.id, { options: { ...opts, minLabel: e.target.value } })
                                  }
                                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] font-bold text-slate-500">Max Label</label>
                                <input
                                  value={opts.maxLabel ?? ''}
                                  onChange={(e) =>
                                    updateQuestion(q.id, { options: { ...opts, maxLabel: e.target.value } })
                                  }
                                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                                />
                              </div>
                            </div>
                          )}

                          {(t === 'MC_GRID' || t === 'CHECKBOX_GRID') && opts && (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-slate-50 rounded-xl p-3.5 border border-slate-100">
                              <div className="space-y-1.5">
                                <p className="text-[11px] font-bold text-slate-500">
                                  {isBangla ? 'সারিসমূহ (Rows)' : 'Rows'}
                                </p>
                                {(opts.rows || []).map((r: string, ri: number) => (
                                  <div key={ri} className="flex gap-1.5">
                                    <input
                                      value={r}
                                      onChange={(e) => {
                                        const nextRows = [...opts.rows];
                                        nextRows[ri] = e.target.value;
                                        updateQuestion(q.id, { options: { ...opts, rows: nextRows } });
                                      }}
                                      className="flex-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-xs"
                                    />
                                    {opts.rows.length > 1 && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          updateQuestion(q.id, {
                                            options: {
                                              ...opts,
                                              rows: opts.rows.filter((_: any, i: number) => i !== ri),
                                            },
                                          })
                                        }
                                        className="px-2 text-xs text-rose-600 font-bold"
                                      >
                                        ×
                                      </button>
                                    )}
                                  </div>
                                ))}
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateQuestion(q.id, {
                                      options: { ...opts, rows: [...opts.rows, `সারি ${opts.rows.length + 1}`] },
                                    })
                                  }
                                  className="text-xs font-bold text-[#13884D]"
                                >
                                  + {isBangla ? 'সারি যোগ করুন' : 'Add Row'}
                                </button>
                              </div>

                              <div className="space-y-1.5">
                                <p className="text-[11px] font-bold text-slate-500">
                                  {isBangla ? 'কলামসমূহ (Columns)' : 'Columns'}
                                </p>
                                {(opts.cols || []).map((c: string, ci: number) => (
                                  <div key={ci} className="flex gap-1.5">
                                    <input
                                      value={c}
                                      onChange={(e) => {
                                        const nextCols = [...opts.cols];
                                        nextCols[ci] = e.target.value;
                                        updateQuestion(q.id, { options: { ...opts, cols: nextCols } });
                                      }}
                                      className="flex-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-xs"
                                    />
                                    {opts.cols.length > 1 && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          updateQuestion(q.id, {
                                            options: {
                                              ...opts,
                                              cols: opts.cols.filter((_: any, i: number) => i !== ci),
                                            },
                                          })
                                        }
                                        className="px-2 text-xs text-rose-600 font-bold"
                                      >
                                        ×
                                      </button>
                                    )}
                                  </div>
                                ))}
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateQuestion(q.id, {
                                      options: { ...opts, cols: [...opts.cols, `কলাম ${opts.cols.length + 1}`] },
                                    })
                                  }
                                  className="text-xs font-bold text-[#13884D]"
                                >
                                  + {isBangla ? 'কলাম যোগ করুন' : 'Add Column'}
                                </button>
                              </div>
                            </div>
                          )}

                          {/* Question Footer Controls */}
                          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                            <div className="flex flex-wrap items-center gap-3">
                              {t !== 'SECTION_HEADER' && (
                                <>
                                  <div className="flex items-center gap-1.5">
                                    <span className="text-xs font-bold text-slate-500">
                                      {isBangla ? 'নম্বর:' : 'Points:'}
                                    </span>
                                    <input
                                      type="number"
                                      min={0}
                                      step="0.5"
                                      value={q.points}
                                      onChange={(e) => updateQuestion(q.id, { points: Number(e.target.value) || 0 })}
                                      className="w-16 px-2 py-1 rounded-lg border border-slate-200 text-xs font-numeric"
                                    />
                                  </div>
                                  <label className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 cursor-pointer">
                                    <input
                                      type="checkbox"
                                      checked={q.isRequired}
                                      onChange={(e) => updateQuestion(q.id, { isRequired: e.target.checked })}
                                      className="accent-[#13884D]"
                                    />
                                    <span>{isBangla ? 'বাধ্যতামূলক (Required)' : 'Required'}</span>
                                  </label>
                                </>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => moveQuestion(idx, -1)}
                                disabled={idx === 0}
                                className="px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-bold text-slate-600 disabled:opacity-40"
                              >
                                {isBangla ? 'উপরে' : 'Up'}
                              </button>
                              <button
                                type="button"
                                onClick={() => moveQuestion(idx, 1)}
                                disabled={idx === questions.length - 1}
                                className="px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-bold text-slate-600 disabled:opacity-40"
                              >
                                {isBangla ? 'নিচে' : 'Down'}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setQuestions((prev) => {
                                    const copy = [...prev];
                                    copy.splice(idx + 1, 0, makeEmptyQuestion('MCQ', idx + 1));
                                    return copy.map((x, i) => ({ ...x, orderIndex: i }));
                                  });
                                }}
                                className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-bold text-[#0B4D2C] hover:bg-emerald-100 cursor-pointer"
                              >
                                + {isBangla ? 'নিচে প্রশ্ন' : 'Add Below'}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const dup: ExamQuestionDraft = {
                                    ...JSON.parse(JSON.stringify(q)),
                                    id: `tmp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                                  };
                                  setQuestions((prev) => {
                                    const copy = [...prev];
                                    copy.splice(idx + 1, 0, dup);
                                    return copy.map((x, i) => ({ ...x, orderIndex: i }));
                                  });
                                }}
                                className="px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50"
                              >
                                {isBangla ? 'ডুপ্লিকেট' : 'Duplicate'}
                              </button>
                              {questions.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => setQuestions((prev) => prev.filter((x) => x.id !== q.id))}
                                  className="px-2.5 py-1 rounded-lg border border-rose-200 text-xs font-bold text-rose-700 hover:bg-rose-50"
                                >
                                  {isBangla ? 'মুছুন' : 'Delete'}
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}

                    {/* Google Form Add Toolbar */}
                    {isExamApprovedLocked ? (
                      <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                        <span className="font-bold text-[#0B4D2C]">
                          {selectedExam.questionPaperStatus === 'APPROVED_READY'
                            ? isBangla
                              ? 'অ্যাডমিন আপনার প্রশ্নপত্র অনুমোদন করেছেন। প্রশ্নপত্র আর পরিবর্তন বা মুছে ফেলা যাবে না — এখন শিক্ষার্থীদের কাছে পাঠাতে পারেন।'
                              : 'Admin approved this question paper (editing locked). Ready to send to your students.'
                            : isBangla
                            ? 'প্রশ্নপত্রটি শিক্ষার্থীদের জন্য প্রকাশিত ও সচল রয়েছে (সম্পাদনা ও মুছে ফেলা লক)।'
                            : 'This question paper is live for students (editing/deletion locked).'}
                        </span>
                        {selectedExam.questionPaperStatus === 'APPROVED_READY' && (
                          <button
                            type="button"
                            onClick={handleReleaseToStudents}
                            className="px-4 py-2 rounded-xl bg-[#13884D] text-white font-bold hover:bg-[#0F7642] cursor-pointer"
                          >
                            {isBangla ? 'শিক্ষার্থীদের কাছে পাঠান' : 'Send to Students'}
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="rounded-2xl border border-dashed border-emerald-300 bg-emerald-50/50 p-4 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => setQuestions((prev) => [...prev, makeEmptyQuestion('MCQ', prev.length)])}
                            className="px-3.5 py-2 rounded-xl bg-white border border-emerald-300 text-xs font-bold text-[#0F7642] hover:bg-emerald-100"
                          >
                            + {isBangla ? 'নতুন প্রশ্ন যোগ করুন' : 'Add Question'}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setQuestions((prev) => [...prev, makeEmptyQuestion('SECTION_HEADER', prev.length)])
                            }
                            className="px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50"
                          >
                            + {isBangla ? 'নতুন সেকশন যোগ করুন' : 'Add Section'}
                          </button>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={savingForm}
                            onClick={() => handleSaveForm(false)}
                            className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-slate-800 text-xs font-bold hover:bg-slate-50"
                          >
                            {isBangla ? 'খসড়া (DRAFT) সেভ করুন' : 'Save Draft'}
                          </button>
                          <button
                            type="button"
                            disabled={savingForm}
                            onClick={() => handleSaveForm(true)}
                            className="px-4 py-2 rounded-xl bg-[#13884D] text-white text-xs font-bold hover:bg-[#0F7642] shadow-xs"
                          >
                            {isBangla ? 'অ্যাডমিনের অনুমোদনে পাঠান' : 'Submit for Admin Approval'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: 80% ASSIGNMENT + 20% EXAM MARKS ENTRY */}
            {activeTab === 'marks' && (
              <div className="glass-3d-bento rounded-[26px] p-5 shadow-xs space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold text-[#0B4D2C] flex items-center gap-2">
                      <IconlyVector name="award" size={18} className="text-[#13884D]" />
                      <span>
                        {isBangla
                          ? 'নম্বর ও ফলাফল (অ্যাসাইনমেন্ট ৮০ + পরীক্ষা ২০ = ১০০)'
                          : 'Marks & Results (Assignment 80 + Exam 20 = 100)'}
                      </span>
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {isBangla
                        ? 'সকল অ্যাসাইনমেন্ট থেকে ৮০% ও পরীক্ষা (লিখিত/এমসিকিউ) থেকে ২০% নিয়ে মোট ১০০ নম্বরে হিসাব হবে (৫০-এর নিচে ফেইল)।'
                        : '80% from Assignments + 20% from Exam (Written/MCQ) = 100 total (<50 Fail).'}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleOpenAssignImport}
                      className="px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-300 text-[#0B4D2C] text-xs font-bold hover:bg-emerald-100 cursor-pointer"
                    >
                      {isBangla ? 'অ্যাসাইনমেন্ট নম্বর যোগ (৮০)' : 'Import Assignments (80)'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const headers = ['Roll', 'Student Name', 'Assignment (80)', 'Exam (20)', 'Total (100)', 'Grade'];
                        const csvRows = [headers.join(',')];
                        for (const st of filteredMarksStudents) {
                          const aVal = Number(practicalDraft[st.id] || 0);
                          const eVal = Number(writtenDraft[st.id] || 0);
                          const totalVal = Math.round((aVal + eVal) * 10) / 10;
                          const calc = computeClientGrade(
                            (practicalDraft[st.id] || writtenDraft[st.id]) ? String(totalVal) : '',
                            100,
                            50
                          );
                          const safeName = `"${String(st.user?.fullName || '').replace(/"/g, '""')}"`;
                          csvRows.push([st.studentIdNumber, safeName, aVal, eVal, totalVal, calc.grade].join(','));
                        }
                        const blob = new Blob(['\uFEFF' + csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = `${(selectedExam.name || 'results').replace(/\s+/g, '_')}.csv`;
                        a.click();
                        URL.revokeObjectURL(url);
                      }}
                      className="px-3.5 py-2 rounded-xl bg-sky-50 border border-sky-200 text-sky-900 text-xs font-bold hover:bg-sky-100 cursor-pointer"
                    >
                      {isBangla ? 'ফলাফল ডাউনলোড (CSV)' : 'Download Results (CSV)'}
                    </button>
                    <button
                      type="button"
                      disabled={savingMarks}
                      onClick={handleSaveTeacherMarks}
                      className="px-3.5 py-2 rounded-xl bg-white border border-[#13884D] text-[#0B4D2C] text-xs font-bold hover:bg-emerald-50 cursor-pointer"
                    >
                      {savingMarks
                        ? isBangla ? 'সংরক্ষণ হচ্ছে...' : 'Saving...'
                        : isBangla ? 'নম্বর সেভ করুন' : 'Save Marks'}
                    </button>
                    <button
                      type="button"
                      disabled={savingMarks || (selectedExam.results || []).length === 0}
                      onClick={handlePublishTeacherResults}
                      className="px-3.5 py-2 rounded-xl bg-[#13884D] text-white text-xs font-bold hover:bg-[#0F7642] disabled:opacity-50 cursor-pointer"
                    >
                      {isBangla ? 'ফলাফল প্রকাশ করুন' : 'Publish Results'}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">
                      {isBangla ? 'ব্যাচ ফিল্টার' : 'Batch Filter'}
                    </label>
                    <BrandedSelect
                      value={marksBatchFilter}
                      onChange={setMarksBatchFilter}
                      ariaLabel={isBangla ? 'ব্যাচ ফিল্টার' : 'Batch Filter'}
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
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">
                      {isBangla ? 'মূল্যায়ন নোট (ঐচ্ছিক)' : 'Evaluation Note (Optional)'}
                    </label>
                    <input
                      value={marksReason}
                      onChange={(e) => setMarksReason(e.target.value)}
                      placeholder={isBangla ? 'যেমন: অ্যাসাইনমেন্ট ও লিখিত/এমসিকিউ মূল্যায়ন' : 'Optional note...'}
                      className="w-full px-3.5 py-2 rounded-xl border border-emerald-200 bg-white text-xs outline-none focus:border-[#0B4D2C]"
                    />
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left border-collapse">
                    <thead>
                      <tr className="border-b border-emerald-100 bg-[#EAF7EE] text-[#0B4D2C]">
                        <th className="py-2.5 px-3 font-bold">{isBangla ? 'রোল ও নাম' : 'Roll & Student'}</th>
                        <th className="py-2.5 px-3 font-bold">{isBangla ? 'হাজিরা' : 'Attendance'}</th>
                        <th className="py-2.5 px-3 font-bold">{isBangla ? 'অ্যাসাইনমেন্ট (৮০)' : 'Assignment (80)'}</th>
                        <th className="py-2.5 px-3 font-bold">{isBangla ? 'পরীক্ষা (২০)' : 'Exam (20)'}</th>
                        <th className="py-2.5 px-3 font-bold">{isBangla ? 'মোট (১০০)' : 'Total (100)'}</th>
                        <th className="py-2.5 px-3 font-bold">{isBangla ? 'গ্রেড' : 'Grade'}</th>
                        <th className="py-2.5 px-3 font-bold">{isBangla ? 'অবস্থা' : 'Status'}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredMarksStudents.map((st: any) => {
                        const assignVal = practicalDraft[st.id] ?? '';
                        const examVal = writtenDraft[st.id] ?? '';
                        const hasAny = String(assignVal).trim() !== '' || String(examVal).trim() !== '';
                        const totalNum = hasAny
                          ? Math.round((Number(assignVal || 0) + Number(examVal || 0)) * 10) / 10
                          : null;
                        const calc = computeClientGrade(totalNum !== null ? String(totalNum) : '', 100, 50);
                        const existingRes = (selectedExam.results || []).find((r: any) => r.studentId === st.id);
                        return (
                          <tr key={st.id} className="border-b border-slate-100 hover:bg-emerald-50/30">
                            <td className="py-2.5 px-3">
                              <p className="font-bold text-slate-900">{st.user?.fullName}</p>
                              <p className="text-[11px] font-numeric text-slate-500">{st.studentIdNumber}</p>
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="w-28">
                                <BrandedSelect
                                  value={attDraft[st.id] || 'PRESENT'}
                                  onChange={(val) => setAttDraft((prev) => ({ ...prev, [st.id]: val }))}
                                  ariaLabel="Exam Attendance"
                                  options={[
                                    { value: 'PRESENT', label: 'PRESENT' },
                                    { value: 'ABSENT', label: 'ABSENT' },
                                    { value: 'EXCUSED', label: 'EXCUSED' },
                                  ]}
                                />
                              </div>
                            </td>
                            <td className="py-2.5 px-3">
                              <input
                                type="number"
                                step="0.5"
                                min={0}
                                max={80}
                                value={assignVal}
                                onChange={(e) =>
                                  setPracticalDraft((prev) => ({ ...prev, [st.id]: e.target.value }))
                                }
                                className="w-20 px-2 py-1.5 rounded-lg border border-emerald-200 bg-white font-numeric"
                              />
                            </td>
                            <td className="py-2.5 px-3">
                              <input
                                type="number"
                                step="0.5"
                                min={0}
                                max={20}
                                value={examVal}
                                onChange={(e) =>
                                  setWrittenDraft((prev) => ({ ...prev, [st.id]: e.target.value }))
                                }
                                className="w-20 px-2 py-1.5 rounded-lg border border-emerald-200 bg-white font-numeric"
                              />
                            </td>
                            <td className="py-2.5 px-3 font-bold font-numeric text-[#0B4D2C]">
                              {totalNum !== null ? `${d(totalNum)} / ${d(100)}` : '-'}
                            </td>
                            <td className="py-2.5 px-3 font-bold">
                              {calc.grade === 'F' ? (
                                <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-700 font-bold">
                                  {isBangla ? `F (ফেইল)` : 'F (Fail)'}
                                </span>
                              ) : calc.grade !== '-' ? (
                                <span className="text-[#0B4D2C] font-bold">
                                  {calc.grade} ({calc.pct})
                                </span>
                              ) : (
                                '-'
                              )}
                            </td>
                            <td className="py-2.5 px-3">
                              <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-bold text-[11px]">
                                {existingRes?.approvalStatus || 'NOT_ENTERED'}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* TAB 3: STUDENT ONLINE SUBMISSIONS GRADING */}
            {activeTab === 'submissions' && (
              <div className="glass-3d-bento rounded-[26px] p-5 shadow-xs space-y-4">
                <h2 className="text-base font-bold text-slate-900">
                  {isBangla
                    ? 'শিক্ষার্থীদের জমা দেওয়া অনলাইন উত্তরপত্র ও মূল্যায়ন'
                    : 'Submitted Online Exam Scripts & Grading'}
                </h2>
                {(selectedExam.attempts || []).length === 0 ? (
                  <p className="text-xs text-slate-500 py-8 text-center bg-slate-50 rounded-xl">
                    {isBangla
                      ? 'এখনো কোনো শিক্ষার্থী অনলাইনে এই পরীক্ষা জমা দেয়নি।'
                      : 'No student submissions yet.'}
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {selectedExam.attempts.map((att: any) => (
                      <div
                        key={att.id}
                        className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 flex items-center justify-between gap-3"
                      >
                        <div>
                          <p className="text-sm font-bold text-slate-900">
                            {att.student?.user?.fullName} ({att.student?.studentIdNumber})
                          </p>
                          <p className="text-xs text-slate-600 mt-0.5">
                            {isBangla ? 'অটো স্কোর:' : 'Auto Score:'} {d(att.autoScore)} |{' '}
                            {isBangla ? 'মোট ফর্ম স্কোর:' : 'Form Total:'} {d(att.totalAttemptScore)} |{' '}
                            {att.gradingStatus}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => openGradeAttempt(att)}
                          className="px-3.5 py-2 rounded-xl bg-[#13884D] text-white text-xs font-bold hover:bg-[#0F7642]"
                        >
                          {isBangla ? 'খাতা দেখুন ও নম্বর দিন' : 'Grade Script'}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </>
        ))}
      </div>

      {/* Create Examination Modal */}
      <AppModal
        open={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        title={editingExamId ? (isBangla ? 'পরীক্ষা সম্পাদনা করুন' : 'Edit Examination') : (isBangla ? 'নতুন পরীক্ষা যোগ করুন' : 'Add New Examination')}
      >
        <form onSubmit={handleCreateExam} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1">
              {isBangla ? 'পরীক্ষার নাম' : 'Exam Name'}
            </label>
            <input
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder={isBangla ? 'যেমন: সাপ্তাহিক বা মিড-টার্ম পরীক্ষা' : 'Exam name...'}
              className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-200 bg-white text-xs outline-none focus:border-[#0B4D2C]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">{isBangla ? 'ব্যাচ' : 'Batch'}</label>
              <BrandedSelect
                value={newLevel}
                onChange={(val) => {
                  setNewLevel(val);
                  if (!newBatchId && batches[0]) setNewBatchId(batches[0].id);
                }}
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

            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">{isBangla ? 'বিষয়' : 'Subject'}</label>
              <BrandedSelect
                value={newSubjectId}
                onChange={(val) => setNewSubjectId(val)}
                options={subjects.map((s: any) => ({
                  value: s.id,
                  label: isBangla ? s.nameBn || s.name : s.name,
                }))}
              />
            </div>
          </div>

          {/* English Level 1/2 or Dawah Alem/General inline sub-options */}
          {(() => {
            const subObj = subjects.find((x: any) => x.id === newSubjectId);
            const hay = `${subObj?.code || ''} ${subObj?.department || ''} ${subObj?.name || ''}`.toLowerCase();
            if (hay.includes('eng') || hay.includes('spoken')) {
              return (
                <div className="p-2.5 rounded-xl bg-[#F3F7F5] border border-emerald-100 flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-bold text-[#0B4D2C]">{isBangla ? 'ইংলিশ লেভেল:' : 'English Level:'}</span>
                  {(['LEVEL_1', 'LEVEL_2'] as const).map((lv) => (
                    <button
                      key={lv}
                      type="button"
                      onClick={() => setNewLevel(lv)}
                      className={`px-3 py-1 rounded-full font-bold border cursor-pointer ${
                        newLevel === lv ? 'bg-[#0B4D2C] text-white border-[#0B4D2C]' : 'bg-white text-[#0B4D2C] border-emerald-200'
                      }`}
                    >
                      {lv === 'LEVEL_1' ? (isBangla ? 'লেভেল ১' : 'Level 1') : (isBangla ? 'লেভেল ২' : 'Level 2')}
                    </button>
                  ))}
                </div>
              );
            }
            if (hay.includes('dawah') || hay.includes('দাওয়াহ')) {
              return (
                <div className="p-2.5 rounded-xl bg-[#F3F7F5] border border-emerald-100 flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-bold text-[#0B4D2C]">{isBangla ? 'দাওয়াহ গ্রুপ:' : 'Dawah Group:'}</span>
                  {(['ALEM', 'GENERAL'] as const).map((lv) => (
                    <button
                      key={lv}
                      type="button"
                      onClick={() => setNewLevel(lv)}
                      className={`px-3 py-1 rounded-full font-bold border cursor-pointer ${
                        newLevel === lv ? 'bg-[#0B4D2C] text-white border-[#0B4D2C]' : 'bg-white text-[#0B4D2C] border-emerald-200'
                      }`}
                    >
                      {lv === 'ALEM' ? (isBangla ? 'আলেম' : 'Alem') : (isBangla ? 'জেনারেল' : 'General')}
                    </button>
                  ))}
                </div>
              );
            }
            return null;
          })()}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">{isBangla ? 'ধরন' : 'Exam Type'}</label>
              <BrandedSelect
                value={newExamType}
                onChange={setNewExamType}
                options={[
                  { value: 'ONLINE_FORM', label: isBangla ? 'গুগল ফর্ম / অনলাইন' : 'Google Form / Online' },
                  { value: 'WRITTEN', label: isBangla ? 'লিখিত পরীক্ষা' : 'Written Exam' },
                ]}
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">{isBangla ? 'মোট নম্বর' : 'Total Marks'}</label>
              <input
                type="number"
                min={1}
                value={writtenMax}
                onChange={(e) => {
                  setWrittenMax(e.target.value);
                  setPracticalMax('0');
                  setVivaMax('0');
                }}
                className="w-full px-3 py-2.5 rounded-xl border border-emerald-200 bg-white text-xs font-numeric outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">{isBangla ? 'পাস নম্বর' : 'Pass Marks'}</label>
              <input
                type="number"
                min={1}
                value={newPassMarks}
                onChange={(e) => setNewPassMarks(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-emerald-200 bg-white text-xs font-numeric outline-none"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#F3F7F5] border border-emerald-100 text-xs font-semibold text-[#0B4D2C] cursor-pointer">
            <input
              type="checkbox"
              checked={requireAdminApproval}
              onChange={(e) => setRequireAdminApproval(e.target.checked)}
              className="rounded accent-[#0B4D2C]"
            />
            <span>{isBangla ? 'অ্যাডমিন থেকে অনুমতি নিয়ে পরীক্ষা শুরু করতে চাই (ঐচ্ছিক)' : 'Request Admin approval before publishing (Optional)'}</span>
          </label>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">{isBangla ? 'তারিখ' : 'Exam Date'}</label>
              <BrandedDatePicker value={newDate} onChange={setNewDate} />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">{isBangla ? 'সময় (মিনিট)' : 'Duration (min)'}</label>
              <input
                type="number"
                value={newDuration}
                onChange={(e) => setNewDuration(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-emerald-200 bg-white text-xs font-numeric outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">{isBangla ? 'শুরুর সময়' : 'Start Time'}</label>
              <input
                type="time"
                value={newStartTime}
                onChange={(e) => setNewStartTime(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-emerald-200 bg-white text-xs font-numeric outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">{isBangla ? 'শেষ সময়' : 'End Time'}</label>
              <input
                type="time"
                value={newEndTime}
                onChange={(e) => setNewEndTime(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-emerald-200 bg-white text-xs font-numeric outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1">{isBangla ? 'পরীক্ষার বিস্তারিত বিষয় / সিলেবাস' : 'Exam Details / Syllabus'}</label>
            <input
              type="text"
              value={newSyllabus}
              onChange={(e) => setNewSyllabus(e.target.value)}
              placeholder={isBangla ? 'কী কী বিষয়ে পরীক্ষা হবে বিস্তারিত লিখুন...' : 'Topics & instructions...'}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1">{isBangla ? 'গুগল ফর্ম লিংক (ঐচ্ছিক)' : 'Google Form Link (Optional)'}</label>
            <input
              type="url"
              value={newGoogleFormUrl}
              onChange={(e) => setNewGoogleFormUrl(e.target.value)}
              placeholder="https://docs.google.com/forms/..."
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1">
              {isBangla
                ? 'নির্দিষ্ট শিক্ষার্থী রোল (ঐচ্ছিক — খালি রাখলে পুরো ব্যাচ)'
                : 'Target Student Rolls (Optional — blank for whole batch)'}
            </label>
            <input
              type="text"
              value={newTargetStudentIds}
              onChange={(e) => setNewTargetStudentIds(e.target.value)}
              placeholder="3901, 3902"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                setShowCreateModal(false);
                setEditingExamId(null);
              }}
              className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold"
            >
              {isBangla ? 'বাতিল' : 'Cancel'}
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-[#13884D] text-white text-xs font-bold hover:bg-[#0F7642]"
            >
              {editingExamId ? (isBangla ? 'হালনাগাদ করুন' : 'Update') : isBangla ? 'তৈরি করুন' : 'Create'}
            </button>
          </div>
        </form>
      </AppModal>

      {/* Grade Online Submission Modal */}
      <AppModal
        open={Boolean(gradingAttempt)}
        onClose={() => setGradingAttempt(null)}
        title={
          gradingAttempt
            ? `${gradingAttempt.student?.user?.fullName} (${gradingAttempt.student?.studentIdNumber})`
            : ''
        }
      >
        {gradingAttempt && selectedExam && (
          <div className="space-y-4 max-h-[75vh] overflow-y-auto pr-1">
            {(() => {
              let ansMap: Record<string, any> = {};
              try {
                ansMap = JSON.parse(gradingAttempt.answersJson || '{}');
              } catch {
                ansMap = {};
              }
              return normalizeLoadedQuestions(selectedExam.questions || []).map((q, idx) => {
                if (q.questionType === 'SECTION_HEADER') return null;
                return (
                  <div key={q.id} className="space-y-2 border border-slate-200 rounded-xl p-3 bg-slate-50/50">
                    <GoogleFormQuestionView
                      question={q}
                      indexNumber={idx + 1}
                      value={ansMap[q.id]}
                      readOnly
                      isBangla={isBangla}
                      showCorrectHint
                    />
                    <div className="flex items-center justify-end gap-2 pt-1">
                      <span className="text-xs font-bold text-slate-600">
                        {isBangla ? `নম্বর দিন (সর্বোচ্চ ${q.points}):` : `Score (Max ${q.points}):`}
                      </span>
                      <input
                        type="number"
                        step="0.5"
                        min={0}
                        max={q.points}
                        value={attemptScores[q.id] ?? '0'}
                        onChange={(e) => setAttemptScores((prev) => ({ ...prev, [q.id]: e.target.value }))}
                        className="w-20 px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-xs font-numeric"
                      />
                    </div>
                  </div>
                );
              });
            })()}

            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-200">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  {isBangla ? `ব্যবহারিক নম্বর (${selectedExam.practicalMaxMarks})` : 'Practical Marks'}
                </label>
                <input
                  type="number"
                  step="0.5"
                  value={attemptPractical}
                  onChange={(e) => setAttemptPractical(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-numeric"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  {isBangla ? `মৌখিক নম্বর (${selectedExam.vivaMaxMarks})` : 'Viva Marks'}
                </label>
                <input
                  type="number"
                  step="0.5"
                  value={attemptViva}
                  onChange={(e) => setAttemptViva(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-numeric"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">
                {isBangla ? 'শিক্ষকের মন্তব্য' : 'Teacher Feedback'}
              </label>
              <input
                value={attemptFeedback}
                onChange={(e) => setAttemptFeedback(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setGradingAttempt(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold"
              >
                {isBangla ? 'বন্ধ করুন' : 'Close'}
              </button>
              <button
                type="button"
                onClick={submitGradeAttempt}
                className="px-4 py-2 rounded-xl bg-[#13884D] text-white text-xs font-bold hover:bg-[#0F7642]"
              >
                {isBangla ? 'মূল্যায়ন ও DRAFT ফলাফল সেভ করুন' : 'Save Grade to DRAFT'}
              </button>
            </div>
          </div>
        )}
      </AppModal>

      {/* Assignment Marks Auto-Sum Import Modal */}
      <AppModal
        open={showAssignImportModal}
        onClose={() => setShowAssignImportModal(false)}
        title={isBangla ? 'অ্যাসাইনমেন্টের মোট নম্বর যোগ করুন' : 'Import Total Assignment Marks'}
        subtitle={
          selectedExam
            ? `${selectedExam.title} • ${isBangla ? `ব্যবহারিক পূর্ণমান: ${d(selectedExam.practicalMaxMarks || 0)}` : `Practical Max: ${selectedExam.practicalMaxMarks || 0}`}`
            : ''
        }
        maxWidthClass="max-w-xl"
      >
        <div className="space-y-4 text-xs">
          {loadingAssignImport ? (
            <p className="py-6 text-center text-slate-500">{isBangla ? 'অ্যাসাইনমেন্ট নম্বর হিসাব হচ্ছে...' : 'Calculating...'}</p>
          ) : assignImportRows.length === 0 ? (
            <p className="py-6 text-center text-slate-500 bg-[#F3F7F5] rounded-xl">
              {isBangla ? 'এই ব্যাচের জন্য কোনো অ্যাসাইনমেন্ট পাওয়া যায়নি।' : 'No assignments found.'}
            </p>
          ) : (
            <>
              <div className="max-h-80 overflow-y-auto space-y-2 pr-1">
                {assignImportRows.map((r) => (
                  <div key={r.studentId} className="p-3 rounded-2xl bg-[#F3F7F5] border border-emerald-100 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-extrabold text-slate-900 truncate">{r.roll} — {r.name}</p>
                      <p className="text-[11px] text-slate-500 font-numeric">
                        {isBangla ? `মোট অ্যাসাইনমেন্ট: ${d(r.awarded)} / ${d(r.maxTotal)}` : `Assignments: ${r.awarded} / ${r.maxTotal}`}
                      </p>
                    </div>
                    <span className="px-3 py-1 rounded-full bg-emerald-100 text-[#0B4D2C] font-black font-numeric shrink-0">
                      {isBangla ? `ব্যবহারিক: ${d(r.scaledPractical)}` : `Practical: ${r.scaledPractical}`}
                    </span>
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={handleApplyAssignmentMarks}
                className="w-full py-2.5 rounded-xl bg-[#0B4D2C] text-white font-bold hover:bg-[#13884D] cursor-pointer"
              >
                {isBangla ? 'সব শিক্ষার্থীর ব্যবহারিক (Practical) নম্বরে যোগ করুন' : 'Apply to Practical Marks'}
              </button>
            </>
          )}
        </div>
      </AppModal>
    </DashboardShell>
  );
}
