'use client';

import React, { useEffect, useState } from 'react';
import { AppModal } from '@/components/ui/AppModal';
import { BrandedDateRangePicker } from '@/components/ui/BrandedCalendar';
import { BrandedSelect } from '@/components/ui/BrandedSelect';
import { ConfirmActionModal } from '@/components/ui/ConfirmActionModal';
import { FileFormatBadgeIcon } from '@/components/ui/FileDownloadMenu';
import { IconlyVector } from '@/components/icons/IconlyPro';
import { useLanguage } from '@/contexts/LanguageContext';
import { useAuth } from '@/contexts/AuthContext';
import {
  ENGLISH_LEVEL_OPTIONS,
  formatDawahLabel,
  formatEnglishLevelLabel,
  formatTrackLabel,
  inferRollBatchNumber,
  TRACK_GROUP_OPTIONS,
} from '@/lib/group-labels';
import { getDocTypeLabel } from '@/lib/student-documents';
import toast from 'react-hot-toast';

interface StudentDetailsModalProps {
  student: any | null;
  onClose: () => void;
  onUpdated?: () => Promise<void> | void;
}

interface StudentDetailResponse {
  student: {
    id: string;
    studentIdNumber: string;
    registrationNo: string;
    fullName: string;
    phone?: string | null;
    email?: string | null;
    fatherName?: string | null;
    dateOfBirth?: string | null;
    bloodGroup?: string | null;
    address?: string | null;
    photoUrl?: string | null;
    emergencyContactName?: string | null;
    emergencyContactPhone?: string | null;
    nidNumber?: string | null;
    birthCertNumber?: string | null;
    isRegistered: boolean;
    status: string;
    courseCompletedAt?: string | null;
    courseCompletionNote?: string | null;
    admissionNumber?: string | null;
    admissionDate?: string | null;
    batchStartDate?: string | null;
    batchExpectedEndDate?: string | null;
    batchName: string;
    batchCode: string;
    cycleLabel?: string | null;
    trackGroup?: string;
    level?: string;
    educationBackground?: string;
    seatLabel?: string | null;
    missingDocs?: Array<{ key: string; bn: string; en: string }>;
  };
  documents?: Array<{
    id: string;
    docType: string;
    title: string;
    fileName: string;
    mimeType?: string | null;
    fileSize: number;
    version: number;
    uploadedAt: string;
  }>;
  speakingVideos?: Array<{
    id: string;
    title: string;
    subjectName: string;
    videoUrl?: string | null;
    hasLocalFile: boolean;
    fileName?: string | null;
    status: string;
    submittedAt: string;
  }>;
  metrics: {
    totalClasses: number;
    presentClasses: number;
    absentClasses: number;
    excusedClasses: number;
    absentDaysCount: number;
    attendancePercentage: number;
    avgUnderstandingPercentage: number | null;
    notUnderstoodCount: number;
    questionsCount: number;
    openQuestionsCount: number;
    complaintsCount: number;
    teacherReportsCount: number;
    leavesCount: number;
    examsCount: number;
  };
  subjectUnderstandings: Array<{
    id: string;
    subjectName: string;
    percentage: number;
    notes?: string | null;
  }>;
  notUnderstoodTopics: Array<{
    id: string;
    subjectName: string;
    topicTitle?: string | null;
    teacherName?: string | null;
    understandingPercent: number;
    comment?: string | null;
    date: string;
  }>;
  questions: Array<{
    id: string;
    subjectName: string;
    topicTitle?: string | null;
    teacherName?: string | null;
    unclearPart: string;
    questionText: string;
    reportedUnderstanding?: number | null;
    status: string;
    createdAt: string;
    latestResponse?: string | null;
  }>;
  complaints: Array<{
    id: string;
    title: string;
    category: string;
    description: string;
    status: string;
    reportedAt: string;
    targetPersonName?: string | null;
    targetPersonRole?: string | null;
    reportedByStudent: boolean;
    resolution?: string | null;
  }>;
  examResults?: Array<{
    id: string;
    examName: string;
    subjectName: string;
    totalMarks: number;
    writtenMarks?: number | null;
    practicalMarks?: number | null;
    vivaMarks?: number | null;
    marksObtained?: number | null;
    percentage?: number | null;
    grade?: string | null;
    isPassed: boolean;
    approvalStatus: string;
  }>;
  publishedRoutine?: Array<{
    id: string;
    subjectName: string;
    teacherName: string;
    sessionDate: string;
    startTime: string;
    endTime: string;
    room: string;
  }>;
  assignments?: Array<{
    id: string;
    title: string;
    subjectName: string;
    dueDate: string;
    maxMarks: number;
    status: string;
    marksAwarded?: number | null;
  }>;
  batchTransfers?: Array<{
    id: string;
    fromBatch: string;
    toBatch: string;
    fromLevel: string;
    toLevel: string;
    reason: string;
    transferredAt: string;
  }>;
  recentAuditLogs?: Array<{
    id: string;
    action: string;
    actorName: string;
    createdAt: string;
  }>;
  timeline: Array<{
    id: string;
    category: 'ATTENDANCE' | 'UNDERSTANDING' | 'QUESTION' | 'COMPLAINT' | 'LEAVE' | 'EXAM';
    date: string;
    title: string;
    detail: string;
    meta?: string;
    badge: string;
    tone: 'emerald' | 'rose' | 'amber' | 'blue' | 'slate';
  }>;
}

const EXPORT_SECTION_OPTIONS = [
  { key: 'personal', bn: 'ব্যক্তিগত', en: 'Personal' },
  { key: 'attendance', bn: 'হাজিরা', en: 'Attendance' },
  { key: 'understanding', bn: 'বোঝার হার', en: 'Understanding' },
  { key: 'questions', bn: 'প্রশ্নোত্তর', en: 'Questions' },
  { key: 'results', bn: 'রেজাল্ট', en: 'Results' },
  { key: 'residential', bn: 'রুম ও সিট', en: 'Room & Seat' },
  { key: 'leave', bn: 'ছুটি', en: 'Leave' },
];

export function StudentDetailsModal({ student, onClose, onUpdated }: StudentDetailsModalProps) {
  const { isBangla, d } = useLanguage();
  const { user } = useAuth();
  const canManageStudentDocs = user?.role !== 'TEACHER';

  const [startDate, setStartDate] = useState<string | null>(null);
  const [endDate, setEndDate] = useState<string | null>(null);
  const [data, setData] = useState<StudentDetailResponse | null>(null);
  const [loading, setLoading] = useState(false);

  // Edit Profile state
  const [isEditing, setIsEditing] = useState(false);
  const [editRoll, setEditRoll] = useState('');
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editFatherName, setEditFatherName] = useState('');
  const [editTrack, setEditTrack] = useState('COMMON');
  const [editLevel, setEditLevel] = useState('LEVEL_1');
  const [editDawah, setEditDawah] = useState('GENERAL');
  const [editEmergencyName, setEditEmergencyName] = useState('');
  const [editEmergencyPhone, setEditEmergencyPhone] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editDob, setEditDob] = useState('');
  const [editBloodGroup, setEditBloodGroup] = useState('');
  const [editIdMode, setEditIdMode] = useState<'NID' | 'BIRTH_CERT'>('NID');
  const [editIdValue, setEditIdValue] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Selective Export Sections & Clean Download Popups
  const [selectedSections, setSelectedSections] = useState<string[]>(EXPORT_SECTION_OPTIONS.map((s) => s.key));
  const [showDownloadModal, setShowDownloadModal] = useState(false);
  const [showSectionsModal, setShowSectionsModal] = useState(false);

  // Confirm modal for Doc delete & Profile save
  const [confirmAction, setConfirmAction] = useState<
    | { type: 'delete_doc'; docId: string; fileName: string }
    | { type: 'save_profile' }
    | null
  >(null);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    if (!student?.id) {
      setData(null);
      setIsEditing(false);
      return;
    }
    setStartDate(null);
    setEndDate(null);
    setIsEditing(false);
    setSelectedSections(EXPORT_SECTION_OPTIONS.map((s) => s.key));
    setShowDownloadModal(false);
    setShowSectionsModal(false);
  }, [student?.id]);

  const fetchDetails = async () => {
    if (!student?.id) return;
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (startDate) {
        qs.set('from', startDate);
        qs.set('to', endDate || startDate);
      }
      const query = qs.toString() ? `?${qs.toString()}` : '';
      const res = await fetch(`/api/v1/students/${student.id}/history${query}`, { cache: 'no-store' });
      if (res.ok) {
        const json: StudentDetailResponse = await res.json();
        setData(json);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!student?.id) return;
    fetchDetails();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [student?.id, startDate, endDate]);

  const openEditProfile = () => {
    const src = data?.student;
    setEditRoll(src?.studentIdNumber || student?.studentIdNumber || '');
    setEditName(src?.fullName || student?.user?.fullName || '');
    setEditPhone(src?.phone || student?.user?.phone || '');
    setEditFatherName(src?.fatherName || student?.fatherName || '');
    setEditTrack(src?.trackGroup || student?.trackGroup || 'COMMON');
    setEditLevel(src?.level || student?.level || 'LEVEL_1');
    setEditDawah(src?.educationBackground || student?.educationBackground || 'GENERAL');
    setEditEmergencyName(src?.emergencyContactName || student?.emergencyContactName || '');
    setEditEmergencyPhone(src?.emergencyContactPhone || student?.emergencyContactPhone || '');
    setEditAddress(src?.address || student?.address || '');
    setEditEmail(src?.email || student?.user?.email || '');
    setEditDob(src?.dateOfBirth || '');
    setEditBloodGroup(src?.bloodGroup || student?.bloodGroup || '');
    const currentNid = src?.nidNumber || student?.nidNumber || '';
    const currentBirth = src?.birthCertNumber || student?.birthCertNumber || '';
    if (currentNid) {
      setEditIdMode('NID');
      setEditIdValue(currentNid);
    } else if (currentBirth) {
      setEditIdMode('BIRTH_CERT');
      setEditIdValue(currentBirth);
    } else {
      setEditIdMode('NID');
      setEditIdValue('');
    }
    setIsEditing(true);
  };

  const executeSaveProfile = async () => {
    if (!student?.id) return;
    setSavingEdit(true);
    try {
      const res = await fetch('/api/v1/students', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: student.id,
          studentIdNumber: editRoll.trim(),
          fullName: editName.trim(),
          phone: editPhone.trim(),
          email: editEmail.trim() || null,
          dateOfBirth: editDob || null,
          bloodGroup: editBloodGroup.trim() || null,
          fatherName: editFatherName.trim(),
          trackGroup: editTrack,
          level: editLevel,
          educationBackground: editDawah,
          emergencyContactName: editEmergencyName.trim(),
          emergencyContactPhone: editEmergencyPhone.trim(),
          address: editAddress.trim(),
          nidNumber: editIdMode === 'NID' ? editIdValue.trim() || null : null,
          birthCertNumber: editIdMode === 'BIRTH_CERT' ? editIdValue.trim() || null : null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || (isBangla ? 'প্রোফাইল আপডেট করা যায়নি।' : 'Update failed.'));
        return;
      }
      toast.success(isBangla ? 'শিক্ষার্থীর তথ্য সফলভাবে আপডেট হয়েছে!' : 'Profile updated!');
      setIsEditing(false);
      await fetchDetails();
      if (onUpdated) await onUpdated();
    } finally {
      setSavingEdit(false);
    }
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!student?.id) return;
    setConfirmAction({ type: 'save_profile' });
  };

  const executeDeleteDoc = async (docId: string) => {
    if (!student?.id) return;
    const res = await fetch(`/api/v1/students/${student.id}/documents?docId=${encodeURIComponent(docId)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      toast.success(isBangla ? 'ডকুমেন্ট সরানো হয়েছে।' : 'Document removed.');
      await fetchDetails();
      if (onUpdated) await onUpdated();
    }
  };

  const handleDeleteDoc = (docId: string, fileName: string) => {
    setConfirmAction({ type: 'delete_doc', docId, fileName });
  };

  const handleConfirmModal = async () => {
    if (!confirmAction) return;
    setConfirming(true);
    try {
      if (confirmAction.type === 'delete_doc') {
        await executeDeleteDoc(confirmAction.docId);
      } else if (confirmAction.type === 'save_profile') {
        await executeSaveProfile();
      }
      setConfirmAction(null);
    } finally {
      setConfirming(false);
    }
  };

  const toggleExportSection = (key: string) => {
    setSelectedSections((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]
    );
  };

  const metrics = data?.metrics;
  const info = data?.student;
  const missingDocs = info?.missingDocs || student?.missingDocs || [];
  const documents = data?.documents || [];
  const speakingVideos = data?.speakingVideos || [];

  const formatDate = (iso: string) => {
    const dt = new Date(iso);
    if (isNaN(dt.getTime())) return iso;
    return d(dt.toISOString().slice(0, 10));
  };

  const attendanceAndLeaveEvents = (data?.timeline || []).filter(
    (ev) => ev.category === 'ATTENDANCE' || ev.category === 'LEAVE'
  );

  const sectionsQuery =
    selectedSections.length === EXPORT_SECTION_OPTIONS.length
      ? 'all'
      : selectedSections.length === 0
      ? 'none'
      : selectedSections.join(',');

  return (
    <AppModal
      open={Boolean(student)}
      onClose={onClose}
      title={info?.fullName || student?.user?.fullName || (isBangla ? 'শিক্ষার্থীর বিস্তারিত' : 'Student Details')}
      subtitle={
        student
          ? `${isBangla ? 'রোল' : 'Roll'}: ${info?.studentIdNumber || student.studentIdNumber} • ${
              isBangla ? 'ব্যাচ' : 'Batch'
            }: ${info?.batchName || student.batch?.name || '—'}`
          : undefined
      }
      maxWidthClass="max-w-5xl"
    >
      {student && (
        <div className="space-y-4">
          {/* Top Bar: Photo + Registration Status + Labels + Date Range Picker */}
          <div className="glass-emerald-card-subtle p-3 rounded-2xl border border-emerald-200/70 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {(info?.photoUrl || student.photoUrl) && (
                <img
                  src={info?.photoUrl || student.photoUrl}
                  alt={info?.fullName || student.user?.fullName || 'Photo'}
                  className="w-10 h-10 rounded-xl object-cover border border-emerald-300 shadow-2xs"
                />
              )}
              <span
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                  (info?.isRegistered ?? student.isRegistered)
                    ? 'bg-emerald-50 text-[#0B4D2C] border-emerald-200'
                    : 'bg-slate-100 text-slate-700 border-slate-200'
                }`}
              >
                {(info?.isRegistered ?? student.isRegistered)
                  ? isBangla ? 'নিবন্ধিত শিক্ষার্থী' : 'Registered Student'
                  : isBangla ? 'অনিবন্ধিত শিক্ষার্থী' : 'Unregistered Student'}
              </span>
              {(() => {
                const cycleRaw = info?.cycleLabel ?? student.cycleLabel ?? student.batch?.cycleLabel ?? null;
                const cycle = cycleRaw || null;
                const rollBatch = inferRollBatchNumber(info?.studentIdNumber || student.studentIdNumber);
                const track = info?.trackGroup ?? student.trackGroup ?? 'COMMON';
                const lvl = info?.level ?? student.level ?? 'LEVEL_1';
                const edu = info?.educationBackground ?? student.educationBackground ?? 'GENERAL';
                const trackLabel = formatTrackLabel(track, cycle, isBangla);
                return (
                  <>
                    {rollBatch && (
                      <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-white text-[#0B4D2C] border border-emerald-300">
                        {`SBMC ${rollBatch}`}
                      </span>
                    )}
                    {trackLabel && (
                      <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50/90 text-[#0B4D2C] border border-emerald-200/80">
                        {trackLabel}
                      </span>
                    )}
                    <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#EAF7EE] text-[#0B4D2C] border border-[#CDEED8]">
                      {formatEnglishLevelLabel(lvl, cycle, isBangla)}
                    </span>
                    <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#F3F7F5] text-[#0B4D2C] border border-emerald-200">
                      {formatDawahLabel(edu, cycle, isBangla)}
                    </span>
                  </>
                );
              })()}
            </div>

            <BrandedDateRangePicker
              startDate={startDate}
              endDate={endDate}
              onChange={(s, e) => {
                setStartDate(s);
                setEndDate(e);
              }}
              placeholderBn="তারিখ নির্বাচন করুন"
              placeholderEn="Select Date"
            />
          </div>

          {loading && !data ? (
            <div className="p-10 text-center text-xs font-semibold text-slate-500">
              {isBangla ? 'শিক্ষার্থীর বিস্তারিত তথ্য লোড হচ্ছে...' : 'Loading student details...'}
            </div>
          ) : (
            <div className="space-y-4">
              {/* Attendance, Understanding, Questions & Reports Summary */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                <div className="glass-emerald-card-subtle p-3 rounded-2xl border border-emerald-200/70">
                  <span className="text-[11px] font-bold text-slate-500 block">
                    {isBangla ? 'মোট ক্লাস' : 'Total Classes'}
                  </span>
                  <strong className="text-lg font-black font-numeric text-slate-900 dark:text-white">
                    {d(metrics?.totalClasses ?? 0)} {isBangla ? 'টি' : ''}
                  </strong>
                </div>

                <div className="glass-emerald-card-subtle p-3 rounded-2xl border border-emerald-200/70">
                  <span className="text-[11px] font-bold text-slate-500 block">
                    {isBangla ? 'উপস্থিত ক্লাস' : 'Attended'}
                  </span>
                  <strong className="text-lg font-black font-numeric text-[#0B4D2C] dark:text-emerald-300">
                    {d(metrics?.presentClasses ?? 0)} ({d(metrics?.attendancePercentage ?? student.attendancePercentage ?? 0)}%)
                  </strong>
                </div>

                <div className="glass-emerald-card-subtle p-3 rounded-2xl border border-emerald-200/70">
                  <span className="text-[11px] font-bold text-slate-500 block">
                    {isBangla ? 'অনুপস্থিত ক্লাস' : 'Absent Classes'}
                  </span>
                  <strong className="text-lg font-black font-numeric text-rose-700 dark:text-rose-400">
                    {d(metrics?.absentClasses ?? 0)} {isBangla ? 'টি' : ''}
                  </strong>
                </div>

                <div className="glass-emerald-card-subtle p-3 rounded-2xl border border-emerald-200/70">
                  <span className="text-[11px] font-bold text-slate-500 block">
                    {isBangla ? 'অনুপস্থিত দিন' : 'Absent Days'}
                  </span>
                  <strong className="text-lg font-black font-numeric text-rose-700 dark:text-rose-400">
                    {d(metrics?.absentDaysCount ?? 0)} {isBangla ? 'দিন' : 'days'}
                  </strong>
                </div>

                <div className="glass-emerald-card-subtle p-3 rounded-2xl border border-emerald-200/70">
                  <span className="text-[11px] font-bold text-slate-500 block">
                    {isBangla ? 'বুঝিনি / প্রশ্ন' : 'Unclear / Qs'}
                  </span>
                  <strong className="text-lg font-black font-numeric text-[#0B4D2C] dark:text-emerald-300">
                    {d(metrics?.notUnderstoodCount ?? 0)} / {d(metrics?.questionsCount ?? 0)}
                  </strong>
                </div>

                <div className="glass-emerald-card-subtle p-3 rounded-2xl border border-emerald-200/70">
                  <span className="text-[11px] font-bold text-slate-500 block">
                    {isBangla ? 'রিপোর্ট ও ছুটি' : 'Reports / Leave'}
                  </span>
                  <strong className="text-lg font-black font-numeric text-[#0B4D2C] dark:text-emerald-300">
                    {d(metrics?.complaintsCount ?? 0)} / {d(metrics?.leavesCount ?? 0)}
                  </strong>
                </div>
              </div>

              {/* Clean 2-Column Details Layout */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Left Column: Unclear Topics + Questions + Exams/Assignments/Routine/Completion */}
                <div className="space-y-4">
                  <div className="bg-white/90 dark:bg-slate-900/70 p-4 rounded-2xl border border-emerald-200/80 dark:border-slate-700 space-y-3">
                    <div className="flex items-center justify-between gap-2 border-b border-emerald-100 dark:border-slate-800 pb-2">
                      <h3 className="font-extrabold text-xs sm:text-sm text-[#0B4D2C] dark:text-emerald-300">
                        {isBangla ? 'কোন কোন বিষয়ে বোঝেনি ও প্রশ্ন করেছে' : 'Unclear Topics & Questions Asked'}
                      </h3>
                      {metrics?.avgUnderstandingPercentage !== null && metrics?.avgUnderstandingPercentage !== undefined && (
                        <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-[#0B4D2C] border border-emerald-200 text-[11px] font-bold">
                          {isBangla ? `গড় বোঝার হার: ${d(metrics.avgUnderstandingPercentage)}%` : `Avg: ${metrics.avgUnderstandingPercentage}%`}
                        </span>
                      )}
                    </div>

                    {data?.subjectUnderstandings && data.subjectUnderstandings.length > 0 && (
                      <div className="space-y-1.5">
                        {data.subjectUnderstandings.map((su) => (
                          <div key={su.id} className="space-y-1">
                            <div className="flex justify-between text-[11px] font-bold text-slate-700 dark:text-slate-200">
                              <span>{su.subjectName}</span>
                              <span className="font-numeric">{d(su.percentage)}%</span>
                            </div>
                            <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                              <div
                                className={`h-full rounded-full ${su.percentage < 60 ? 'bg-rose-500' : 'bg-[#13884D]'}`}
                                style={{ width: `${Math.min(100, Math.max(0, su.percentage))}%` }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="space-y-2 max-h-44 overflow-y-auto modal-scroll-clean">
                      {data?.notUnderstoodTopics.map((nt) => (
                        <div key={nt.id} className="p-2.5 rounded-xl bg-rose-50/70 dark:bg-rose-950/20 border border-rose-200/70 text-[11px] space-y-0.5">
                          <div className="flex items-center justify-between gap-2 font-bold text-rose-900 dark:text-rose-200">
                            <span>{nt.subjectName}{nt.topicTitle ? ` — ${nt.topicTitle}` : ''}</span>
                            <span className="font-numeric">{formatDate(nt.date)}</span>
                          </div>
                          <p className="text-rose-800 dark:text-rose-300">
                            {isBangla ? `পাঠ বোঝার হার: ${d(nt.understandingPercent)}%` : `Understanding: ${nt.understandingPercent}%`}
                            {nt.teacherName ? ` • ${isBangla ? 'শিক্ষক' : 'Teacher'}: ${nt.teacherName}` : ''}
                          </p>
                          {nt.comment && <p className="text-slate-700 dark:text-slate-300">{nt.comment}</p>}
                        </div>
                      ))}

                      {data?.questions.map((q) => (
                        <div key={q.id} className="p-2.5 rounded-xl bg-[#EAF7EE]/70 dark:bg-emerald-950/20 border border-[#CDEED8] text-[11px] space-y-1">
                          <div className="flex items-center justify-between gap-2 font-bold text-[#0B4D2C] dark:text-emerald-200">
                            <span>{q.subjectName}: {q.unclearPart}</span>
                            <span className="font-numeric">{formatDate(q.createdAt)}</span>
                          </div>
                          <p className="text-slate-700 dark:text-slate-200">{q.questionText}</p>
                          <div className="flex flex-wrap items-center justify-between gap-1 text-[10.5px] text-slate-500">
                            <span>{q.teacherName ? `${isBangla ? 'শিক্ষক' : 'Teacher'}: ${q.teacherName}` : ''}</span>
                            <span className="font-bold text-[#0B4D2C]">
                              {q.status === 'RESOLVED' || q.status === 'ANSWERED'
                                ? isBangla ? 'উত্তরিত' : 'Answered'
                                : isBangla ? 'অপেক্ষমাণ' : 'Pending'}
                            </span>
                          </div>
                        </div>
                      ))}

                      {(!data?.notUnderstoodTopics.length && !data?.questions.length) && (
                        <p className="text-xs text-slate-400 py-2 text-center">
                          {isBangla
                            ? 'নির্বাচিত সময়ে কোনো না বোঝা বিষয় বা প্রশ্ন পাওয়া যায়নি।'
                            : 'No unclear topics or questions recorded in this period.'}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Exams, Assignments, Routine & Completion Status (Moved to Left Column) */}
                  <div className="bg-white/90 dark:bg-slate-900/70 p-4 rounded-2xl border border-emerald-200/80 dark:border-slate-700 space-y-2.5 text-[11px]">
                    <div className="flex items-center justify-between gap-2 border-b border-emerald-100 pb-2">
                      <h3 className="font-extrabold text-xs text-[#0B4D2C] dark:text-emerald-300">
                        {isBangla ? 'পরীক্ষার ফলাফল, অ্যাসাইনমেন্ট, রুটিন ও সমাপ্তি' : 'Exams, Assignments, Routine & Completion'}
                      </h3>
                      {info?.status === 'COMPLETED' && (
                        <a
                          href={`/api/v1/batches?certificateForStudent=${student.id}`}
                          target="_blank"
                          rel="noreferrer"
                          className="px-2.5 py-0.5 rounded-lg bg-[#0B4D2C] text-white font-bold"
                        >
                          {isBangla ? 'সার্টিফিকেট PDF' : 'Certificate PDF'}
                        </a>
                      )}
                    </div>
                    <p className="text-slate-700 dark:text-slate-200">
                      <strong>{isBangla ? 'কোর্স অবস্থা: ' : 'Course Status: '}</strong>
                      {info?.status || student.status}
                      {info?.courseCompletedAt ? ` (${info.courseCompletedAt})` : ''}
                      {info?.courseCompletionNote ? ` — ${info.courseCompletionNote}` : ''}
                    </p>
                    {(data?.examResults || []).length > 0 && (
                      <div className="space-y-1">
                        <strong className="text-slate-700 block">{isBangla ? 'পরীক্ষার ফলাফল:' : 'Exam Results:'}</strong>
                        {(data?.examResults || []).slice(0, 4).map((er) => (
                          <div key={er.id} className="p-2 rounded-lg bg-emerald-50/60 border border-emerald-100 flex justify-between">
                            <span>{er.examName} ({er.subjectName})</span>
                            <span className="font-mono font-bold text-[#0B4D2C]">
                              {er.marksObtained ?? '-'}/{er.totalMarks} • {er.grade || '-'} ({er.approvalStatus})
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                    {(data?.assignments || []).length > 0 && (
                      <div className="space-y-1">
                        <strong className="text-slate-700 block">{isBangla ? 'অ্যাসাইনমেন্টসমূহ:' : 'Assignments:'}</strong>
                        {(data?.assignments || []).slice(0, 3).map((asg) => (
                          <div key={asg.id} className="p-2 rounded-lg bg-[#EAF7EE]/70 border border-[#CDEED8] flex justify-between">
                            <span>{asg.title} ({asg.subjectName})</span>
                            <span className="font-bold">{asg.status}{asg.marksAwarded !== null && asg.marksAwarded !== undefined ? ` • ${asg.marksAwarded}/${asg.maxMarks}` : ''}</span>
                          </div>
                        ))}
                      </div>
                    )}
                    {(data?.publishedRoutine || []).length > 0 && (
                      <div className="space-y-1">
                        <strong className="text-slate-700 block">{isBangla ? 'প্রকাশিত ক্লাস রুটিন:' : 'Class Routine:'}</strong>
                        {(data?.publishedRoutine || []).slice(0, 3).map((rt) => (
                          <div key={rt.id} className="flex justify-between text-slate-600">
                            <span>{rt.subjectName} ({rt.teacherName})</span>
                            <span className="font-mono">{rt.sessionDate} {rt.startTime}</span>
                          </div>
                        ))}
                      </div>
                    )}
                    {(data?.batchTransfers || []).length > 0 && (
                      <div className="space-y-1">
                        <strong className="text-slate-700 block">{isBangla ? 'ব্যাচ পরিবর্তন ইতিহাস:' : 'Batch Transfers:'}</strong>
                        {(data?.batchTransfers || []).slice(0, 2).map((bt) => (
                          <div key={bt.id} className="text-slate-600">
                            {bt.fromBatch} → {bt.toBatch} ({bt.transferredAt})
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {documents.length > 0 && (
                    <div className="bg-white/90 dark:bg-slate-900/70 p-4 rounded-2xl border border-emerald-200/80 dark:border-slate-700 space-y-2.5">
                      <div className="flex items-center justify-between gap-2 border-b border-emerald-100 dark:border-slate-800 pb-2">
                        <h3 className="font-extrabold text-xs sm:text-sm text-[#0B4D2C] dark:text-emerald-300">
                          {isBangla ? 'আপলোডকৃত ফাইল ও ডকুমেন্ট' : 'Uploaded Files & Documents'}
                        </h3>
                        <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-[#0B4D2C] text-[10.5px] font-bold font-numeric border border-emerald-200">
                          {d(documents.length)} {isBangla ? 'টি ফাইল' : 'Files'}
                        </span>
                      </div>
                      <div className="space-y-1.5 max-h-36 overflow-y-auto modal-scroll-clean text-[11px]">
                        {documents.map((doc) => (
                          <div
                            key={doc.id}
                            className="p-2 rounded-xl bg-emerald-50/50 dark:bg-slate-800/60 border border-emerald-100 dark:border-slate-700 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <span className="font-bold text-[#0B4D2C] dark:text-emerald-300">
                                {getDocTypeLabel(doc.docType, isBangla)}
                              </span>
                              <div className="text-[10.5px] text-slate-600 dark:text-slate-300 truncate">
                                {doc.fileName} (v{d(doc.version)})
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <a
                                href={`/api/v1/students/${student.id}/documents?docId=${encodeURIComponent(doc.id)}`}
                                className="px-2 py-1 rounded-lg bg-white border border-emerald-200 text-[#0B4D2C] font-bold hover:bg-emerald-50"
                              >
                                {isBangla ? 'ডাউনলোড' : 'Get'}
                              </a>
                              {canManageStudentDocs && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteDoc(doc.id, doc.fileName)}
                                  className="px-2 py-1 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 font-bold cursor-pointer"
                                >
                                  {isBangla ? 'মুছুন' : 'Del'}
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Right Column: Complaints + Attendance + Personal & Hostel Info */}
                <div className="space-y-4">
                  <div className="bg-white/90 dark:bg-slate-900/70 p-4 rounded-2xl border border-emerald-200/80 dark:border-slate-700 space-y-3">
                    <div className="flex items-center justify-between gap-2 border-b border-emerald-100 dark:border-slate-800 pb-2">
                      <h3 className="font-extrabold text-xs sm:text-sm text-[#0B4D2C] dark:text-emerald-300">
                        {isBangla ? 'শিক্ষকদের বিরুদ্ধে রিপোর্ট ও অভিযোগ' : 'Reports Against Teachers & Incidents'}
                      </h3>
                      <span className="px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11px] font-bold">
                        {d(data?.complaints.length ?? 0)}
                      </span>
                    </div>

                    <div className="space-y-2 max-h-40 overflow-y-auto modal-scroll-clean">
                      {data?.complaints.length ? (
                        data.complaints.map((c) => (
                          <div key={c.id} className="p-2.5 rounded-xl bg-[#F3F7F5] dark:bg-emerald-950/20 border border-emerald-200/80 text-[11px] space-y-1">
                            <div className="flex items-center justify-between gap-2 font-bold text-slate-900 dark:text-white">
                              <span>{c.title}</span>
                              <span className="font-numeric text-slate-500">{formatDate(c.reportedAt)}</span>
                            </div>
                            {c.targetPersonName && (
                              <p className="font-bold text-rose-700 dark:text-rose-300">
                                {isBangla ? 'সংশ্লিষ্ট শিক্ষক / ব্যক্তি: ' : 'Reported Against: '}
                                {c.targetPersonName}
                              </p>
                            )}
                            <p className="text-slate-700 dark:text-slate-300">{c.description}</p>
                          </div>
                        ))
                      ) : (
                        <p className="text-xs text-slate-400 py-2 text-center">
                          {isBangla
                            ? 'কোনো শিক্ষক বা বিষয়ের বিরুদ্ধে কোনো রিপোর্ট নেই।'
                            : 'No teacher reports or incident complaints recorded.'}
                        </p>
                      )}
                    </div>
                  </div>

                  {attendanceAndLeaveEvents.length > 0 && (
                    <div className="bg-white/90 dark:bg-slate-900/70 p-4 rounded-2xl border border-emerald-200/80 dark:border-slate-700 space-y-2.5">
                      <h3 className="font-extrabold text-xs text-[#0B4D2C] dark:text-emerald-300">
                        {isBangla ? 'ক্লাস উপস্থিতি ও ছুটির বিবরণ' : 'Attendance & Leave Log'}
                      </h3>
                      <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1 text-[11px]">
                        {attendanceAndLeaveEvents.map((ev) => (
                          <div key={ev.id} className="p-2 rounded-xl bg-emerald-50/40 dark:bg-slate-800/50 border border-emerald-100 dark:border-slate-700 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="font-bold text-slate-900 dark:text-white truncate">{ev.title}</div>
                              <div className="text-slate-500 truncate">{ev.detail}</div>
                            </div>
                            <span className="font-numeric font-bold text-slate-500 shrink-0">{formatDate(ev.date)}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Personal, Admission & Room-Seat Info with Inline Edit Mode */}
                  <div className="bg-white/90 dark:bg-slate-900/70 p-4 rounded-2xl border border-emerald-200/80 dark:border-slate-700 space-y-2.5">
                    <div className="flex items-center justify-between gap-2 border-b border-emerald-100 dark:border-slate-800 pb-2">
                      <h3 className="font-extrabold text-xs sm:text-sm text-[#0B4D2C] dark:text-emerald-300">
                        {isBangla ? 'ব্যক্তিগত, ভর্তি ও রুম-সিট তথ্য' : 'Personal, Admission & Seat Info'}
                      </h3>
                      {canManageStudentDocs && (!isEditing ? (
                        <button
                          type="button"
                          onClick={openEditProfile}
                          className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-[#0B4D2C] text-[11px] font-bold hover:bg-emerald-100 cursor-pointer"
                        >
                          {isBangla ? 'তথ্য এডিট' : 'Edit Info'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setIsEditing(false)}
                          className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-bold cursor-pointer"
                        >
                          {isBangla ? 'বাতিল' : 'Cancel'}
                        </button>
                      ))}
                    </div>

                    {isEditing ? (
                      <form onSubmit={handleSaveProfile} className="space-y-2.5 text-xs">
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={editRoll}
                            onChange={(e) => setEditRoll(e.target.value)}
                            required
                            placeholder={isBangla ? 'রোল নম্বর' : 'Roll No'}
                            className="px-2.5 py-1.5 rounded-xl border border-emerald-200 bg-white dark:bg-slate-900 font-semibold"
                          />
                          <input
                            type="text"
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            required
                            placeholder={isBangla ? 'শিক্ষার্থীর নাম' : 'Full Name'}
                            className="px-2.5 py-1.5 rounded-xl border border-emerald-200 bg-white dark:bg-slate-900 font-semibold"
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="tel"
                            value={editPhone}
                            onChange={(e) => setEditPhone(e.target.value)}
                            placeholder={isBangla ? 'মোবাইল নাম্বার' : 'Phone'}
                            className="px-2.5 py-1.5 rounded-xl border border-emerald-200 bg-white dark:bg-slate-900 font-semibold"
                          />
                          <input
                            type="text"
                            value={editFatherName}
                            onChange={(e) => setEditFatherName(e.target.value)}
                            placeholder={isBangla ? 'পিতার নাম' : "Father's Name"}
                            className="px-2.5 py-1.5 rounded-xl border border-emerald-200 bg-white dark:bg-slate-900 font-semibold"
                          />
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                          <BrandedSelect
                            ariaLabel="Group"
                            value={editTrack}
                            onChange={setEditTrack}
                            options={[
                              { value: 'COMMON', label: 'Common' },
                              ...TRACK_GROUP_OPTIONS.map((t) => ({ value: t.key, label: t.en })),
                            ]}
                          />
                          <BrandedSelect
                            ariaLabel="Level"
                            value={editLevel}
                            onChange={setEditLevel}
                            options={ENGLISH_LEVEL_OPTIONS.map((l) => ({ value: l.key, label: l.en }))}
                          />
                          <BrandedSelect
                            ariaLabel="Dawah"
                            value={editDawah}
                            onChange={setEditDawah}
                            options={[
                              { value: 'GENERAL', label: 'Dawah (General)' },
                              { value: 'ALIYA', label: 'Dawah (Aliya)' },
                              { value: 'QAWMI', label: 'Dawah (Qawmi)' },
                            ]}
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={editEmergencyName}
                            onChange={(e) => setEditEmergencyName(e.target.value)}
                            placeholder={isBangla ? 'জরুরি যোগাযোগকারীর নাম' : 'Emergency Name'}
                            className="px-2.5 py-1.5 rounded-xl border border-emerald-200 bg-white dark:bg-slate-900 font-semibold"
                          />
                          <input
                            type="tel"
                            value={editEmergencyPhone}
                            onChange={(e) => setEditEmergencyPhone(e.target.value)}
                            placeholder={isBangla ? 'জরুরি ফোন' : 'Emergency Phone'}
                            className="px-2.5 py-1.5 rounded-xl border border-emerald-200 bg-white dark:bg-slate-900 font-semibold"
                          />
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                          <input
                            type="email"
                            value={editEmail}
                            onChange={(e) => setEditEmail(e.target.value)}
                            placeholder={isBangla ? 'ইমেইল' : 'Email'}
                            className="px-2.5 py-1.5 rounded-xl border border-emerald-200 bg-white dark:bg-slate-900 font-semibold"
                          />
                          <input
                            type="date"
                            value={editDob}
                            onChange={(e) => setEditDob(e.target.value)}
                            title={isBangla ? 'জন্ম তারিখ' : 'Date of Birth'}
                            className="px-2.5 py-1.5 rounded-xl border border-emerald-200 bg-white dark:bg-slate-900 font-semibold"
                          />
                          <input
                            type="text"
                            value={editBloodGroup}
                            onChange={(e) => setEditBloodGroup(e.target.value)}
                            placeholder={isBangla ? 'রক্তের গ্রুপ (O+)' : 'Blood Group'}
                            className="px-2.5 py-1.5 rounded-xl border border-emerald-200 bg-white dark:bg-slate-900 font-semibold"
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <BrandedSelect
                            ariaLabel={isBangla ? 'পরিচয়পত্রের ধরন' : 'Identity Type'}
                            value={editIdMode}
                            onChange={(v) => setEditIdMode(v === 'BIRTH_CERT' ? 'BIRTH_CERT' : 'NID')}
                            options={[
                              { value: 'NID', label: isBangla ? 'NID নম্বর' : 'NID Number' },
                              { value: 'BIRTH_CERT', label: isBangla ? 'জন্মনিবন্ধন নম্বর' : 'Birth Cert No' },
                            ]}
                          />
                          <input
                            type="text"
                            value={editIdValue}
                            onChange={(e) => setEditIdValue(e.target.value)}
                            placeholder={
                              editIdMode === 'BIRTH_CERT'
                                ? isBangla ? 'জন্মনিবন্ধন নম্বর লিখুন' : 'Enter Birth Cert No'
                                : isBangla ? 'NID নম্বর লিখুন' : 'Enter NID Number'
                            }
                            className="px-2.5 py-1.5 rounded-xl border border-emerald-200 bg-white dark:bg-slate-900 font-semibold font-numeric"
                          />
                        </div>
                        <input
                          type="text"
                          value={editAddress}
                          onChange={(e) => setEditAddress(e.target.value)}
                          placeholder={isBangla ? 'ঠিকানা' : 'Address'}
                          className="w-full px-2.5 py-1.5 rounded-xl border border-emerald-200 bg-white dark:bg-slate-900 font-semibold"
                        />
                        <div className="flex justify-end">
                          <button
                            type="submit"
                            disabled={savingEdit}
                            className="px-4 py-1.5 rounded-xl bg-gradient-to-r from-[#0B4D2C] to-[#13884D] text-white font-bold cursor-pointer"
                          >
                            {savingEdit ? (isBangla ? 'সংরক্ষণ হচ্ছে...' : 'Saving...') : isBangla ? 'সংরক্ষণ করুন' : 'Save Changes'}
                          </button>
                        </div>
                      </form>
                    ) : (
                      <div className="grid grid-cols-2 gap-3 text-[11.5px]">
                        <div>
                          <span className="text-slate-500 block">{isBangla ? 'নাম' : 'Full Name'}</span>
                          <strong className="text-slate-900 dark:text-white">{info?.fullName || student.user?.fullName || '—'}</strong>
                        </div>
                        <div>
                          <span className="text-slate-500 block">{isBangla ? 'মোবাইল নাম্বার' : 'Mobile'}</span>
                          <strong className="font-numeric text-slate-900 dark:text-white">{info?.phone || student.user?.phone || '—'}</strong>
                        </div>
                        <div>
                          <span className="text-slate-500 block">{isBangla ? 'পিতার নাম' : "Father's Name"}</span>
                          <strong className="text-slate-900 dark:text-white">{info?.fatherName || student.fatherName || '—'}</strong>
                        </div>
                        <div>
                          <span className="text-slate-500 block">{isBangla ? 'ইমেইল' : 'Email'}</span>
                          <strong className="text-slate-900 dark:text-white break-all">{info?.email || student.user?.email || '—'}</strong>
                        </div>
                        <div>
                          <span className="text-slate-500 block">{isBangla ? 'জন্ম তারিখ' : 'Date of Birth'}</span>
                          <strong className="font-numeric text-slate-900 dark:text-white">{info?.dateOfBirth || '—'}</strong>
                        </div>
                        <div>
                          <span className="text-slate-500 block">{isBangla ? 'রক্তের গ্রুপ' : 'Blood Group'}</span>
                          <strong className="text-slate-900 dark:text-white">{info?.bloodGroup || student.bloodGroup || '—'}</strong>
                        </div>
                        {(() => {
                          const nidVal = info?.nidNumber || student.nidNumber;
                          const birthVal = info?.birthCertNumber || student.birthCertNumber;
                          return (
                            <div>
                              <span className="text-slate-500 block">
                                {nidVal
                                  ? isBangla ? 'NID নম্বর' : 'NID Number'
                                  : birthVal
                                    ? isBangla ? 'জন্মনিবন্ধন নম্বর' : 'Birth Cert No'
                                    : isBangla ? 'NID / জন্মনিবন্ধন নম্বর' : 'NID / Birth Cert No'}
                              </span>
                              <strong className="font-numeric text-slate-900 dark:text-white">
                                {nidVal || birthVal || '—'}
                              </strong>
                            </div>
                          );
                        })()}
                        <div>
                          <span className="text-slate-500 block">{isBangla ? 'রুম নাম্বার ও সিট' : 'Room & Seat'}</span>
                          <strong className="text-slate-900 dark:text-white">{info?.seatLabel || student.seatLabel || '—'}</strong>
                        </div>
                        <div>
                          <span className="text-slate-500 block">{isBangla ? 'নিবন্ধন ও তারিখ' : 'Registration'}</span>
                          <strong className="font-numeric text-slate-900 dark:text-white">
                            {(info?.isRegistered ?? student.isRegistered)
                              ? (info?.admissionDate ? `${isBangla ? 'নিবন্ধিত' : 'Registered'} (${info.admissionDate})` : (isBangla ? 'নিবন্ধিত' : 'Registered'))
                              : (isBangla ? 'অনিবন্ধিত' : 'Unregistered')}
                          </strong>
                        </div>
                        <div>
                          <span className="text-slate-500 block">{isBangla ? 'কোর্স সময়সীমা' : 'Course Duration'}</span>
                          <strong className="font-numeric text-slate-900 dark:text-white">
                            {info?.batchStartDate || '—'} → {info?.batchExpectedEndDate || '—'}
                          </strong>
                        </div>
                        <div>
                          <span className="text-slate-500 block">{isBangla ? 'জরুরি যোগাযোগ' : 'Emergency Contact'}</span>
                          <strong className="text-slate-900 dark:text-white">
                            {info?.emergencyContactName || student.emergencyContactName || '—'}
                            {(info?.emergencyContactPhone || student.emergencyContactPhone)
                              ? ` (${info?.emergencyContactPhone || student.emergencyContactPhone})`
                              : ''}
                          </strong>
                        </div>
                        <div>
                          <span className="text-slate-500 block">{isBangla ? 'ঠিকানা' : 'Address'}</span>
                          <strong className="text-slate-900 dark:text-white">{info?.address || student.address || '—'}</strong>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Missing Info Card at Bottom */}
              {(() => {
                const activeDocKeys = new Set(documents.map((doc) => String(doc.docType || '').toUpperCase()));
                const hasPhoto = Boolean(info?.photoUrl || student.photoUrl) || activeDocKeys.has('PHOTO');
                const hasIdInfo =
                  Boolean((info?.nidNumber || student.nidNumber || '').trim()) ||
                  Boolean((info?.birthCertNumber || student.birthCertNumber || '').trim()) ||
                  activeDocKeys.has('NID') ||
                  activeDocKeys.has('BIRTH_CERT');
                const items: Array<{ label: string; required?: boolean }> = [];
                if (!hasPhoto) {
                  items.push({ label: isBangla ? 'শিক্ষার্থীর ছবি' : 'Student Photo', required: true });
                }
                if (!hasIdInfo) {
                  items.push({ label: isBangla ? 'NID অথবা জন্মনিবন্ধন নম্বর' : 'NID or Birth Cert No', required: true });
                }
                if (!(info?.phone || student.user?.phone)) {
                  items.push({ label: isBangla ? 'মোবাইল নাম্বার' : 'Mobile Number' });
                }
                if (!(info?.emergencyContactPhone || student.emergencyContactPhone || info?.emergencyContactName || student.emergencyContactName)) {
                  items.push({ label: isBangla ? 'জরুরি যোগাযোগ' : 'Emergency Contact' });
                }
                if (!(info?.address || student.address)) {
                  items.push({ label: isBangla ? 'ঠিকানা' : 'Address' });
                }
                return (
                  <div
                    className={`p-3.5 rounded-2xl border flex flex-wrap items-center justify-between gap-2.5 text-xs ${
                      items.length === 0
                        ? 'bg-emerald-50/70 border-emerald-200 text-[#0B4D2C]'
                        : 'bg-rose-50/60 border-rose-200/80 text-rose-900'
                    }`}
                  >
                    <span className="font-extrabold">
                      {items.length === 0
                        ? isBangla ? 'তথ্যের অবস্থা: সকল তথ্য সম্পূর্ণ' : 'Profile Status: Complete'
                        : isBangla ? `বাকি তথ্য (${d(items.length)}টি):` : `Missing Information (${items.length}):`}
                    </span>
                    {items.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {items.map((it) => (
                          <span
                            key={it.label}
                            className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                              it.required
                                ? 'bg-rose-100 text-rose-800 border-rose-300'
                                : 'bg-white text-amber-800 border-amber-300'
                            }`}
                          >
                            {it.label}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          )}

          {/* Clean Compact Download Action Footer */}
          <div className="pt-3 border-t border-emerald-100 dark:border-slate-800 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setShowDownloadModal(true)}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-[#0B4D2C] to-[#13884D] text-white font-bold hover:opacity-95 transition shadow-xs cursor-pointer"
                >
                  <IconlyVector name="download" size={15} />
                  <span>{isBangla ? 'ডাউনলোড' : 'Download'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowSectionsModal(true)}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#EDF7F2] dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-500/30 text-[#0B4D2C] dark:text-emerald-300 font-bold hover:bg-emerald-100 transition cursor-pointer"
                >
                  <span>{isBangla ? 'ডাউনলোড অংশ' : 'Export Sections'}</span>
                  <span className="px-2 py-0.5 rounded-full bg-white dark:bg-slate-900 border border-emerald-200/80 text-[10.5px] font-extrabold font-numeric">
                    {selectedSections.length === EXPORT_SECTION_OPTIONS.length
                      ? isBangla ? 'সব' : 'All'
                      : `${d(selectedSections.length)}/${d(EXPORT_SECTION_OPTIONS.length)}`}
                  </span>
                </button>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
              >
                {isBangla ? 'বন্ধ করুন' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Popup 1: Download Format Selector (PDF, DOCX, XLSX, CSV, Card PNG, Full ZIP) */}
      <AppModal
        open={Boolean(student) && showDownloadModal}
        onClose={() => setShowDownloadModal(false)}
        title={isBangla ? 'ফাইল ডাউনলোড' : 'Download File'}
        subtitle={
          selectedSections.length === EXPORT_SECTION_OPTIONS.length
            ? isBangla ? 'সকল অংশ নির্বাচিত আছে — পছন্দের ফরম্যাট নির্বাচন করুন' : 'All sections selected — choose a format'
            : selectedSections.length === 0
            ? isBangla ? 'কোনো অংশ নির্বাচিত নেই (শুধু কার্ড ছবি ডাউনলোড করা যাবে)' : 'No sections selected (Card PNG available)'
            : isBangla
            ? `${d(selectedSections.length)}টি অংশ নির্বাচিত — পছন্দের ফরম্যাট নির্বাচন করুন`
            : `${selectedSections.length} sections selected — choose a format`
        }
        maxWidthClass="max-w-sm"
      >
        {student && (
          <div className="space-y-2 text-xs">
            {(
              [
                { fmt: 'pdf', label: 'PDF', sub: isBangla ? 'পূর্ণাঙ্গ পিডিএফ রিপোর্ট' : 'Full PDF document' },
                { fmt: 'docx', label: 'DOCX', sub: isBangla ? 'এডিটেবল ওয়ার্ড ফাইল' : 'Editable Word file' },
                { fmt: 'xlsx', label: 'XLSX', sub: isBangla ? 'এক্সেল স্প্রেডশিট' : 'Excel spreadsheet' },
                { fmt: 'csv', label: 'CSV', sub: isBangla ? 'কমা-সেপারেটেড ডেটা' : 'CSV tabular data' },
                { fmt: 'png', label: isBangla ? 'কার্ড পিএনজি (ছবি)' : 'Card PNG (Image)', sub: isBangla ? 'ডিজিটাল প্রোফাইল কার্ড ছবি' : 'Digital profile card image' },
                { fmt: 'zip', label: isBangla ? 'ছবি ও ভিডিওসহ (ZIP)' : 'Full Media (ZIP)', sub: isBangla ? 'সব ডকুমেন্ট ও মিডিয়া প্যাকেজ' : 'All documents & media archive' },
              ] as const
            ).map((item) => {
              const needsSections = item.fmt !== 'png';
              const disabled = needsSections && selectedSections.length === 0;
              if (disabled) {
                return (
                  <button
                    key={item.fmt}
                    type="button"
                    onClick={() => {
                      toast.error(isBangla ? 'আগে "ডাউনলোড অংশ" থেকে কমপক্ষে একটি অংশ নির্বাচন করুন।' : 'Select at least one section first.');
                      setShowDownloadModal(false);
                      setShowSectionsModal(true);
                    }}
                    className="w-full flex items-center justify-between gap-3 p-2.5 rounded-2xl border border-slate-200 bg-slate-50/70 text-slate-400 cursor-pointer text-left"
                  >
                    <div className="flex items-center gap-3">
                      <FileFormatBadgeIcon format={item.fmt} />
                      <div>
                        <div className="font-extrabold">{item.label}</div>
                        <div className="text-[10.5px]">{item.sub}</div>
                      </div>
                    </div>
                    <span className="text-[10px] font-bold">{isBangla ? 'অংশ নেই' : 'No sections'}</span>
                  </button>
                );
              }
              return (
                <a
                  key={item.fmt}
                  href={`/api/v1/students/${student.id}/export?format=${item.fmt}&sections=${encodeURIComponent(sectionsQuery)}`}
                  onClick={() => setShowDownloadModal(false)}
                  className="flex items-center justify-between gap-3 p-2.5 rounded-2xl border border-emerald-200/80 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-emerald-50/70 dark:hover:bg-emerald-950/40 hover:border-[#0B4D2C] transition"
                >
                  <div className="flex items-center gap-3">
                    <FileFormatBadgeIcon format={item.fmt} />
                    <div>
                      <div className="font-extrabold text-slate-900 dark:text-white">{item.label}</div>
                      <div className="text-[10.5px] text-slate-500">{item.sub}</div>
                    </div>
                  </div>
                  <IconlyVector name="download" size={16} className="text-[#0B4D2C] shrink-0" />
                </a>
              );
            })}
          </div>
        )}
      </AppModal>

      {/* Popup 2: Selective Export Sections Picker (Always shows Select All + Unselect All) */}
      <AppModal
        open={Boolean(student) && showSectionsModal}
        onClose={() => setShowSectionsModal(false)}
        title={isBangla ? 'ডাউনলোড অংশ নির্বাচন করুন' : 'Select Export Sections'}
        subtitle={isBangla ? 'কী কী তথ্য ডাউনলোড করবেন তা নির্বাচন বা আনসিলেক্ট করুন' : 'Choose which sections to include in your download'}
        maxWidthClass="max-w-sm"
      >
        <div className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setSelectedSections(EXPORT_SECTION_OPTIONS.map((s) => s.key))}
              className={`py-2 px-3 rounded-xl border font-extrabold cursor-pointer transition ${
                selectedSections.length === EXPORT_SECTION_OPTIONS.length
                  ? 'bg-[#0B4D2C] text-white border-[#0B4D2C]'
                  : 'bg-emerald-50 text-[#0B4D2C] border-emerald-200 hover:bg-emerald-100'
              }`}
            >
              {isBangla ? 'সব (All)' : 'Select All'}
            </button>
            <button
              type="button"
              onClick={() => setSelectedSections([])}
              className={`py-2 px-3 rounded-xl border font-extrabold cursor-pointer transition ${
                selectedSections.length === 0
                  ? 'bg-rose-600 text-white border-rose-600'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 hover:bg-slate-200'
              }`}
            >
              {isBangla ? 'সব বাতিল' : 'Unselect All'}
            </button>
          </div>

          <div className="space-y-1.5">
            {EXPORT_SECTION_OPTIONS.map((sec) => {
              const checked = selectedSections.includes(sec.key);
              return (
                <label
                  key={sec.key}
                  className={`flex items-center justify-between gap-2.5 p-2.5 rounded-xl border font-bold cursor-pointer transition ${
                    checked
                      ? 'bg-emerald-50/90 dark:bg-emerald-950/40 border-[#0B4D2C]/50 text-[#0B4D2C] dark:text-emerald-200'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-500'
                  }`}
                >
                  <span>{isBangla ? sec.bn : sec.en}</span>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleExportSection(sec.key)}
                    className="w-4 h-4 rounded border-emerald-300 text-[#0B4D2C] cursor-pointer"
                  />
                </label>
              );
            })}
          </div>

          <div className="pt-2 border-t border-emerald-100 dark:border-slate-800 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                setShowSectionsModal(false);
                setShowDownloadModal(true);
              }}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#0B4D2C] to-[#13884D] text-white font-bold cursor-pointer"
            >
              {isBangla ? 'ডাউনলোডে যান →' : 'Go to Download →'}
            </button>
            <button
              type="button"
              onClick={() => setShowSectionsModal(false)}
              className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
            >
              {isBangla ? 'সম্পন্ন' : 'Done'}
            </button>
          </div>
        </div>
      </AppModal>

      <ConfirmActionModal
        open={Boolean(confirmAction)}
        onClose={() => setConfirmAction(null)}
        onConfirm={handleConfirmModal}
        loading={confirming}
        tone={confirmAction?.type === 'delete_doc' ? 'danger' : 'emerald'}
        title={
          confirmAction?.type === 'delete_doc'
            ? isBangla ? 'ডকুমেন্ট মুছে ফেলা নিশ্চিতকরণ' : 'Confirm Document Removal'
            : isBangla ? 'প্রোফাইল পরিবর্তন নিশ্চিতকরণ' : 'Confirm Profile Update'
        }
        message={
          confirmAction?.type === 'delete_doc'
            ? isBangla
              ? `আপনি কি নিশ্চিতভাবে "${confirmAction.fileName}" ডকুমেন্টটি মুছে ফেলতে চান?`
              : `Are you sure you want to remove "${confirmAction.fileName}"?`
            : isBangla
            ? `আপনি কি নিশ্চিতভাবে "${editName.trim()}"-এর প্রোফাইলের পরিবর্তিত তথ্য সংরক্ষণ করতে চান?`
            : `Save updated profile details for "${editName.trim()}"?`
        }
      />
    </AppModal>
  );
}
