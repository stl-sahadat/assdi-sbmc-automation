'use client';

import React, { useEffect, useState } from 'react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { Iconly3DBadge, IconlyVector } from '@/components/icons/IconlyPro';
import { AppModal } from '@/components/ui/AppModal';
import { BrandedSelect } from '@/components/ui/BrandedSelect';
import { BrandedDatePicker } from '@/components/ui/BrandedCalendar';
import { ConfirmActionModal } from '@/components/ui/ConfirmActionModal';
import { FileDownloadMenu } from '@/components/ui/FileDownloadMenu';
import { useLanguage } from '@/contexts/LanguageContext';
import toast from 'react-hot-toast';

interface ImportedTeacherRow {
  fullName: string;
  phone: string;
  academicYear?: string;
  password?: string;
  designation?: string;
  department?: string;
}

interface ParsedSheetTab {
  name: string;
  teachers: ImportedTeacherRow[];
}

export default function AdminTeachersPage() {
  const { isBangla, d } = useLanguage();
  const [teachers, setTeachers] = useState<any[]>([]);
  const [batchesList, setBatchesList] = useState<any[]>([]);
  const [subjectsList, setSubjectsList] = useState<any[]>([]);
  const [teacherLeaves, setTeacherLeaves] = useState<any[]>([]);
  const [recentAttendances, setRecentAttendances] = useState<any[]>([]);
  const [scheduleConflicts, setScheduleConflicts] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState<'directory' | 'attendance' | 'leave'>('directory');

  const [loadingList, setLoadingList] = useState(true);
  const [search, setSearch] = useState('');
  const [yearFilter, setYearFilter] = useState('ALL');

  // Subject Assignment Modal State
  const [assignModalTeacher, setAssignModalTeacher] = useState<any>(null);
  const [assignBatchId, setAssignBatchId] = useState('');
  const [assignSubjectId, setAssignSubjectId] = useState('');

  // Teacher Attendance Form State
  const [attTeacherId, setAttTeacherId] = useState('');
  const [attDate, setAttDate] = useState(new Date().toISOString().slice(0, 10));
  const [attStatus, setAttStatus] = useState('PRESENT');
  const [attRemarks, setAttRemarks] = useState('');

  // Teacher Leave & Substitute Form State
  const [lvTeacherId, setLvTeacherId] = useState('');
  const [lvStart, setLvStart] = useState('');
  const [lvEnd, setLvEnd] = useState('');
  const [lvReason, setLvReason] = useState('');
  const [lvSubId, setLvSubId] = useState('');
  const [reviewSubTargets, setReviewSubTargets] = useState<Record<string, string>>({});

  // Confirm Modal State for Workload/Attendance/Leave
  const [confirmAction, setConfirmAction] = useState<
    | { type: 'assign_subject' }
    | { type: 'unassign_subject'; assignmentId: string; label: string }
    | { type: 'record_attendance' }
    | { type: 'request_leave' }
    | { type: 'review_leave'; leave: any; status: 'APPROVED' | 'REJECTED'; substituteUserId: string }
    | null
  >(null);
  const [submittingAction, setSubmittingAction] = useState(false);

  const [showAddModal, setShowAddModal] = useState(false);
  const [modalTab, setModalTab] = useState<'single' | 'import'>('single');

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [academicYear, setAcademicYear] = useState(String(new Date().getFullYear()));
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [designation, setDesignation] = useState('Instructor');
  const [department, setDepartment] = useState('Business Operations');
  const [photoUrl, setPhotoUrl] = useState('');
  const [submittingSingle, setSubmittingSingle] = useState(false);

  const [importFileName, setImportFileName] = useState('');
  const [googleSheetUrl, setGoogleSheetUrl] = useState('');
  const [parsedSheets, setParsedSheets] = useState<ParsedSheetTab[]>([]);
  const [selectedSheetName, setSelectedSheetName] = useState('');
  const [parsingFile, setParsingFile] = useState(false);
  const [submittingBulk, setSubmittingBulk] = useState(false);

  const loadTeachers = async (q = search, silent = false) => {
    if (!silent) setLoadingList(true);
    try {
      const res = await fetch(`/api/v1/teachers${q.trim() ? `?search=${encodeURIComponent(q.trim())}` : ''}`, { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        setTeachers(data.teachers || []);
        setBatchesList(data.batches || []);
        setSubjectsList(data.subjects || []);
        setTeacherLeaves(data.teacherLeaves || []);
        setRecentAttendances(data.recentAttendances || []);
        setScheduleConflicts(data.scheduleConflicts || []);
      }
    } finally {
      if (!silent) setLoadingList(false);
    }
  };

  useEffect(() => {
    loadTeachers('', false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadTeachers(search, true);
    }, 180);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  const resetModalState = () => {
    setFullName('');
    setPhone('');
    setAcademicYear(String(new Date().getFullYear()));
    setPassword('');
    setShowPw(false);
    setImportFileName('');
    setGoogleSheetUrl('');
    setParsedSheets([]);
    setSelectedSheetName('');
    setPhotoUrl('');
  };

  const handleCreateTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingSingle(true);
    try {
      const res = await fetch('/api/v1/teachers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create_teacher',
          fullName,
          phone,
          academicYear,
          password,
          designation,
          department,
          photoUrl: photoUrl || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || (isBangla ? 'শিক্ষক যুক্ত করা যায়নি।' : 'Failed to add teacher.'));
        return;
      }
      toast.success(isBangla ? 'নতুন শিক্ষক তালিকাভুক্ত হয়েছে!' : 'Teacher added to list!');
      resetModalState();
      setShowAddModal(false);
      await loadTeachers(search);
    } catch {
      toast.error(isBangla ? 'সার্ভারের সাথে সংযোগ পাওয়া যায়নি।' : 'Connection error.');
    } finally {
      setSubmittingSingle(false);
    }
  };

  const handleFileUploadSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setParsingFile(true);
    setImportFileName(file.name);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/v1/teachers', { method: 'POST', body: fd });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || (isBangla ? 'ফাইল পড়া যায়নি।' : 'Failed to parse file.'));
        return;
      }
      const sheets: ParsedSheetTab[] = json.sheets || [];
      setParsedSheets(sheets);
      setSelectedSheetName(sheets.length > 1 ? '__ALL__' : sheets[0]?.name || '');
      toast.success(
        isBangla
          ? `ফাইল থেকে ${d(sheets.reduce((s, sh) => s + sh.teachers.length, 0))} জন শিক্ষকের তথ্য পাওয়া গেছে`
          : `Parsed ${sheets.reduce((s, sh) => s + sh.teachers.length, 0)} teacher rows`
      );
    } catch {
      toast.error(isBangla ? 'ফাইল প্রসেস করতে সমস্যা হয়েছে।' : 'File parsing error.');
    } finally {
      setParsingFile(false);
    }
  };

  const handleLoadGoogleSheet = async () => {
    const url = googleSheetUrl.trim();
    if (!url) {
      toast.error(isBangla ? 'গুগল শিট লিংক দিন।' : 'Enter a Google Sheet URL.');
      return;
    }
    setParsingFile(true);
    try {
      const res = await fetch('/api/v1/teachers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'fetch_google_sheet', url }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || (isBangla ? 'গুগল শিট লোড করা যায়নি।' : 'Failed to load sheet.'));
        return;
      }
      const sheets: ParsedSheetTab[] = json.sheets || [];
      setImportFileName(json.fileName || 'Google Sheet');
      setParsedSheets(sheets);
      setSelectedSheetName(sheets.length > 1 ? '__ALL__' : sheets[0]?.name || '');
      toast.success(isBangla ? 'গুগল শিট সরাসরি লোড হয়েছে!' : 'Google Sheet loaded!');
    } catch {
      toast.error(isBangla ? 'গুগল শিট লোড করতে সমস্যা হয়েছে।' : 'Google Sheet error.');
    } finally {
      setParsingFile(false);
    }
  };

  const previewRows: ImportedTeacherRow[] =
    selectedSheetName === '__ALL__'
      ? parsedSheets.flatMap((s) => s.teachers)
      : parsedSheets.find((s) => s.name === selectedSheetName)?.teachers || [];

  const handleBulkSave = async () => {
    if (previewRows.length === 0) {
      toast.error(isBangla ? 'ইমপোর্ট করার মতো কোনো শিক্ষক পাওয়া যায়নি।' : 'No teachers to import.');
      return;
    }
    setSubmittingBulk(true);
    try {
      const res = await fetch('/api/v1/teachers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'bulk_create_teachers', teachers: previewRows }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || (isBangla ? 'ইমপোর্ট সম্পন্ন হয়নি।' : 'Bulk import failed.'));
        return;
      }
      if (!json.createdCount) {
        toast.error(
          json.skipped?.[0]?.reason ||
            (isBangla ? 'কোনো নতুন শিক্ষক যুক্ত করা যায়নি।' : 'No new teachers could be added.')
        );
        return;
      }
      toast.success(
        isBangla
          ? `${d(json.createdCount || 0)} জন শিক্ষক যুক্ত হয়েছে`
          : `${json.createdCount} teachers added`
      );
      resetModalState();
      setShowAddModal(false);
      await loadTeachers(search);
    } catch {
      toast.error(isBangla ? 'সার্ভারের সাথে সংযোগ পাওয়া যায়নি।' : 'Connection error.');
    } finally {
      setSubmittingBulk(false);
    }
  };

  const handleDeleteTeacher = async (id: string, name: string) => {
    const res = await fetch(`/api/v1/teachers?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (res.ok) {
      toast.success(isBangla ? `${name} তালিকা থেকে সরানো হয়েছে।` : `${name} removed.`);
      await loadTeachers(search);
    } else {
      toast.error(isBangla ? 'সরানো যায়নি।' : 'Failed to delete teacher.');
    }
  };

  const distinctYears = Array.from(new Set(teachers.map((t) => t.academicYear).filter(Boolean)));
  const visibleTeachers =
    yearFilter === 'ALL' ? teachers : teachers.filter((t) => String(t.academicYear) === yearFilter);

  const teacherDropdownOptions = teachers.map((t) => ({
    value: t.user?.id || t.userId,
    label: `${t.user?.fullName || ''} (${t.teacherCode})`,
  }));
  const batchDropdownOptions = batchesList.map((b) => ({ value: b.id, label: b.name }));
  const subjectDropdownOptions = subjectsList.map((s) => ({
    value: s.id,
    label: isBangla ? s.nameBn || s.name : s.name,
  }));

  const executeTeacherSubAction = async () => {
    if (!confirmAction) return;
    setSubmittingAction(true);
    try {
      let payload: any = null;
      if (confirmAction.type === 'assign_subject') {
        payload = {
          action: 'assign_subject',
          teacherUserId: assignModalTeacher.user?.id,
          batchId: assignBatchId,
          subjectId: assignSubjectId,
        };
      } else if (confirmAction.type === 'unassign_subject') {
        payload = { action: 'unassign_subject', assignmentId: confirmAction.assignmentId };
      } else if (confirmAction.type === 'record_attendance') {
        payload = {
          action: 'record_attendance',
          teacherUserId: attTeacherId,
          date: attDate,
          status: attStatus,
          remarks: attRemarks.trim(),
        };
      } else if (confirmAction.type === 'request_leave') {
        payload = {
          action: 'request_teacher_leave',
          teacherUserId: lvTeacherId,
          startDate: lvStart,
          endDate: lvEnd,
          reason: lvReason.trim(),
          substituteUserId: lvSubId || null,
        };
      } else if (confirmAction.type === 'review_leave') {
        payload = {
          action: 'review_teacher_leave',
          id: confirmAction.leave.id,
          status: confirmAction.status,
          substituteUserId: confirmAction.substituteUserId || null,
          applyToRoutines: true,
        };
      }

      const res = await fetch('/api/v1/teachers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || (isBangla ? 'কাজটি সম্পন্ন করা যায়নি।' : 'Operation failed.'));
        return;
      }

      if (confirmAction.type === 'assign_subject') {
        toast.success(isBangla ? 'শিক্ষকের সাথে বিষয় ও ব্যাচ যুক্ত হয়েছে!' : 'Subject assigned!');
        setAssignModalTeacher(null);
      } else if (confirmAction.type === 'unassign_subject') {
        toast.success(isBangla ? 'বিষয় অ্যাসাইনমেন্ট সরানো হয়েছে।' : 'Subject unassigned.');
      } else if (confirmAction.type === 'record_attendance') {
        toast.success(isBangla ? 'শিক্ষকের হাজিরা রেকর্ড হয়েছে!' : 'Teacher attendance recorded!');
        setAttRemarks('');
      } else if (confirmAction.type === 'request_leave') {
        toast.success(isBangla ? 'শিক্ষকের ছুটির আবেদন সংরক্ষিত হয়েছে!' : 'Teacher leave recorded!');
        setLvReason('');
      } else if (confirmAction.type === 'review_leave') {
        const affected = Number(json.affectedSessionsCount || 0);
        toast.success(
          isBangla
            ? affected > 0
              ? `ছুটি ${confirmAction.status} হয়েছে ও বিকল্প শিক্ষক দেওয়ায় ${d(affected)}টি ক্লাস DRAFT রিসেট হয়েছে!`
              : `শিক্ষকের ছুটি ${confirmAction.status} হয়েছে!`
            : `Leave updated!`
        );
      }
      setConfirmAction(null);
      await loadTeachers(search, true);
    } finally {
      setSubmittingAction(false);
    }
  };

  return (
    <DashboardShell>
      <div className="space-y-6">
        {/* Top Header Card */}
        <div className="glass-3d-bento rounded-3xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 relative z-20">
          <div className="flex items-center gap-3.5">
            <Iconly3DBadge name="user" tone="emerald" size="lg" />
            <div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-white">
                {isBangla ? 'শিক্ষক ব্যবস্থাপনা, ওয়ার্কলোড ও বিকল্প শিক্ষক' : 'Teachers, Workload & Substitute'}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isBangla
                  ? `মোট শিক্ষক: ${d(teachers.length)} জন | শিডিউল কনফ্লিক্ট: ${d(scheduleConflicts.length)}টি`
                  : `Total Teachers: ${teachers.length} | Conflicts: ${scheduleConflicts.length}`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <FileDownloadMenu
              isBangla={isBangla}
              buildUrl={(fmt) =>
                `/api/v1/teachers?export=${fmt}${search ? `&search=${encodeURIComponent(search)}` : ''}`
              }
            />

            <button
              type="button"
              onClick={() => {
                setModalTab('single');
                setShowAddModal(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#0B4D2C] to-[#13884D] hover:opacity-95 text-white text-xs font-bold shadow-md shadow-emerald-900/15 transition cursor-pointer"
            >
              <IconlyVector name="user" size={16} />
              <span>{isBangla ? 'নতুন শিক্ষক' : 'New Teacher'}</span>
            </button>
          </div>
        </div>

        {/* Clean 3-Tab Switcher for Card 7 */}
        <div className="inline-flex flex-wrap gap-2 p-1.5 rounded-2xl bg-white/80 dark:bg-slate-900/70 border border-emerald-200/80 shadow-xs text-xs font-bold">
          {(
            [
              { key: 'directory', labelBn: 'শিক্ষক তালিকা ও ওয়ার্কলোড', labelEn: 'Directory & Workload' },
              { key: 'attendance', labelBn: 'শিক্ষকের হাজিরা', labelEn: 'Teacher Attendance' },
            ] as const
          ).map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setActiveTab(t.key)}
              className={`px-4 py-2 rounded-xl cursor-pointer transition ${
                activeTab === t.key
                  ? 'bg-[#0B4D2C] text-white shadow-xs'
                  : 'text-slate-700 hover:bg-emerald-50'
              }`}
            >
              {isBangla ? t.labelBn : t.labelEn}
            </button>
          ))}
        </div>

        {/* Conflict Banner */}
        {scheduleConflicts.length > 0 && (
          <div className="rounded-2xl border-2 border-amber-300 bg-amber-50/75 p-4 text-xs space-y-1">
            <strong className="text-amber-900 block">
              {isBangla ? 'শিক্ষক শিডিউল কনফ্লিক্ট সতর্কতা:' : 'Teacher Schedule Conflict Warning:'}
            </strong>
            {scheduleConflicts.map((c, idx) => (
              <p key={idx} className="text-amber-800 font-semibold">• {c.message}</p>
            ))}
          </div>
        )}

        {activeTab === 'attendance' ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!attTeacherId) {
                  toast.error(isBangla ? 'শিক্ষক নির্বাচন করুন।' : 'Select teacher.');
                  return;
                }
                setConfirmAction({ type: 'record_attendance' });
              }}
              className="lg:col-span-5 glass-3d-bento rounded-[26px] p-5 space-y-3 text-xs h-fit"
            >
              <h2 className="text-base font-black text-slate-900">{isBangla ? 'শিক্ষকের হাজিরা এন্ট্রি' : 'Record Teacher Attendance'}</h2>
              <BrandedSelect ariaLabel="Teacher" placeholder={isBangla ? 'শিক্ষক নির্বাচন করুন' : 'Select Teacher'} value={attTeacherId} onChange={setAttTeacherId} options={teacherDropdownOptions} />
              <BrandedDatePicker value={attDate} onChange={setAttDate} label={isBangla ? 'তারিখ' : 'Date'} />
              <BrandedSelect
                ariaLabel="Attendance Status"
                value={attStatus}
                onChange={setAttStatus}
                options={[
                  { value: 'PRESENT', label: isBangla ? 'উপস্থিত (PRESENT)' : 'Present' },
                  { value: 'LATE', label: isBangla ? 'বিলম্বে উপস্থিত (LATE)' : 'Late' },
                  { value: 'ABSENT', label: isBangla ? 'অনুপস্থিত (ABSENT)' : 'Absent' },
                  { value: 'ON_LEAVE', label: isBangla ? 'ছুটিতে (ON_LEAVE)' : 'On Leave' },
                ]}
              />
              <input type="text" value={attRemarks} onChange={(e) => setAttRemarks(e.target.value)} placeholder={isBangla ? 'মন্তব্য (ঐচ্ছিক)' : 'Remarks (optional)'} className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-200 bg-white font-semibold" />
              <button type="submit" className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#0B4D2C] to-[#13884D] text-white font-bold cursor-pointer">
                {isBangla ? 'হাজিরা সংরক্ষণ করুন' : 'Save Attendance'}
              </button>
            </form>

            <div className="lg:col-span-7 glass-3d-bento rounded-[26px] p-5 space-y-3">
              <h3 className="text-sm font-black text-slate-900">{isBangla ? 'সাম্প্রতিক শিক্ষক হাজিরা লগ' : 'Recent Teacher Attendance'}</h3>
              {recentAttendances.length === 0 ? (
                <p className="text-xs text-slate-500 py-6 text-center">{isBangla ? 'এখনো কোনো হাজিরা রেকর্ড নেই।' : 'No attendance recorded yet.'}</p>
              ) : (
                <div className="space-y-2">
                  {recentAttendances.map((a: any) => (
                    <div key={a.id} className="p-3 rounded-xl glass-emerald-card-subtle border border-emerald-100 flex items-center justify-between text-xs">
                      <div>
                        <strong className="text-slate-900">{a.teacherUser?.fullName}</strong>
                        <p className="text-[11px] text-slate-500 font-mono">{d(new Date(a.date).toISOString().slice(0, 10))} {a.remarks ? `• ${a.remarks}` : ''}</p>
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[#0B4D2C] font-bold">{a.status}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : activeTab === 'leave' ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!lvTeacherId || !lvStart || !lvEnd || !lvReason.trim()) {
                  toast.error(isBangla ? 'সব তথ্য পূরণ করুন।' : 'Fill all leave fields.');
                  return;
                }
                setConfirmAction({ type: 'request_leave' });
              }}
              className="lg:col-span-5 glass-3d-bento rounded-[26px] p-5 space-y-3 text-xs h-fit"
            >
              <h2 className="text-base font-black text-slate-900">{isBangla ? 'শিক্ষকের ছুটি ও বিকল্প প্রস্তাব' : 'Teacher Leave & Substitute'}</h2>
              <BrandedSelect ariaLabel="Teacher" placeholder={isBangla ? 'ছুটি প্রার্থী শিক্ষক' : 'Teacher'} value={lvTeacherId} onChange={setLvTeacherId} options={teacherDropdownOptions} />
              <div className="grid grid-cols-2 gap-2">
                <BrandedDatePicker value={lvStart} onChange={setLvStart} label={isBangla ? 'শুরু' : 'Start Date'} />
                <BrandedDatePicker value={lvEnd} onChange={setLvEnd} label={isBangla ? 'শেষ' : 'End Date'} />
              </div>
              <BrandedSelect ariaLabel="Substitute" placeholder={isBangla ? 'প্রস্তাবিত বিকল্প শিক্ষক (ঐচ্ছিক)' : 'Optional Substitute'} value={lvSubId} onChange={setLvSubId} options={teacherDropdownOptions} />
              <textarea rows={2} required value={lvReason} onChange={(e) => setLvReason(e.target.value)} placeholder={isBangla ? 'ছুটির কারণ...' : 'Reason...'} className="w-full px-3.5 py-2 rounded-xl border border-emerald-200 bg-white" />
              <button type="submit" className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#0B4D2C] to-[#13884D] text-white font-bold cursor-pointer">
                {isBangla ? 'শিক্ষকের ছুটি এন্ট্রি করুন' : 'Submit Teacher Leave'}
              </button>
            </form>

            <div className="lg:col-span-7 glass-3d-bento rounded-[26px] p-5 space-y-3">
              <h3 className="text-sm font-black text-slate-900">{isBangla ? 'শিক্ষকদের ছুটি ও বিকল্প নিয়োগ (রুটিন বদলালে ২-ধাপ নিয়ম প্রযোজ্য)' : 'Teacher Leaves & Substitute Assignment'}</h3>
              {teacherLeaves.length === 0 ? (
                <p className="text-xs text-slate-500 py-6 text-center">{isBangla ? 'কোনো শিক্ষকের ছুটির আবেদন নেই।' : 'No teacher leave requests.'}</p>
              ) : (
                <div className="space-y-3">
                  {teacherLeaves.map((lv: any) => (
                    <div key={lv.id} className="p-4 rounded-2xl glass-emerald-card-subtle border border-emerald-200 space-y-2.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <strong className="text-sm text-slate-900">{lv.teacherUser?.fullName}</strong>
                          <p className="text-[11px] font-mono text-[#0B4D2C] font-bold">
                            {d(new Date(lv.startDate).toISOString().slice(0, 10))} → {d(new Date(lv.endDate).toISOString().slice(0, 10))}
                          </p>
                        </div>
                        <span className="px-2.5 py-0.5 rounded-full bg-white border border-emerald-200 font-bold">{lv.status}</span>
                      </div>
                      <p className="text-slate-700">{lv.reason}</p>
                      {lv.status === 'PENDING' && (
                        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-emerald-100">
                          <div className="w-48">
                            <BrandedSelect
                              ariaLabel="Pick Substitute Teacher"
                              placeholder={isBangla ? 'বিকল্প শিক্ষক বেছে নিন' : 'Choose Substitute'}
                              value={reviewSubTargets[lv.id] ?? (lv.substituteUserId || '')}
                              onChange={(val) => setReviewSubTargets((prev) => ({ ...prev, [lv.id]: val }))}
                              options={teacherDropdownOptions}
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmAction({
                                type: 'review_leave',
                                leave: lv,
                                status: 'APPROVED',
                                substituteUserId: reviewSubTargets[lv.id] ?? (lv.substituteUserId || ''),
                              })
                            }
                            className="px-3.5 py-1.5 rounded-xl bg-[#0B4D2C] text-white font-bold cursor-pointer"
                          >
                            {isBangla ? 'অনুমোদন ও বিকল্প নিয়োগ' : 'Approve & Assign Sub'}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmAction({
                                type: 'review_leave',
                                leave: lv,
                                status: 'REJECTED',
                                substituteUserId: '',
                              })
                            }
                            className="px-3 py-1.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-bold cursor-pointer"
                          >
                            {isBangla ? 'বাতিল' : 'Reject'}
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
        /* Full-Width Teacher Directory & Workload Card */
        <div className="glass-3d-bento rounded-[26px] p-5 space-y-4">
          <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center">
            <div className="relative flex-1">
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={isBangla ? 'নাম, ফোন নাম্বার বা ইয়ার লিখলেই অটো সার্চ হবে...' : 'Type name, phone or year to auto-search...'}
                className="w-full px-3.5 py-2.5 pr-8 rounded-xl border border-emerald-200/80 bg-white/85 dark:bg-slate-900 text-xs font-semibold text-slate-900 dark:text-white outline-none focus:border-[#13884D]"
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
            {distinctYears.length > 0 && (
              <select
                value={yearFilter}
                onChange={(e) => setYearFilter(e.target.value)}
                className="px-3 py-2.5 rounded-xl border border-emerald-200/80 bg-white/85 dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-white outline-none"
              >
                <option value="ALL">{isBangla ? 'সকল ইয়ার' : 'All Years'}</option>
                {distinctYears.map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
              </select>
            )}
            <div className="px-3.5 py-2.5 rounded-xl bg-emerald-50/90 dark:bg-emerald-950/50 border border-emerald-200/80 text-[#0B4D2C] dark:text-emerald-200 text-xs font-extrabold font-numeric whitespace-nowrap text-center">
              {d(visibleTeachers.length)} {isBangla ? 'জন' : ''}
            </div>
          </div>

          {loadingList ? (
            <div className="py-12 text-center text-xs font-semibold text-slate-500">
              {isBangla ? 'শিক্ষক তালিকা লোড হচ্ছে...' : 'Loading teacher list...'}
            </div>
          ) : visibleTeachers.length === 0 ? (
            <div className="py-12 px-4 text-center glass-emerald-card-subtle rounded-2xl space-y-3">
              <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                {isBangla ? 'তালিকায় এখনো কোনো শিক্ষক যুক্ত করা হয়নি' : 'No teachers added yet'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isBangla
                  ? 'নতুন শিক্ষক যোগ করতে অথবা ফাইল আপলোড করতে উপরের নতুন শিক্ষক বাটনে ক্লিক করুন।'
                  : 'Click New Teacher above to add a teacher or import a spreadsheet.'}
              </p>
              <button
                type="button"
                onClick={() => {
                  setModalTab('single');
                  setShowAddModal(true);
                }}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#13884D] text-white text-xs font-bold cursor-pointer"
              >
                <IconlyVector name="user" size={15} />
                <span>{isBangla ? 'নতুন শিক্ষক' : 'New Teacher'}</span>
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-emerald-50/85 dark:bg-emerald-950/60 text-slate-700 dark:text-emerald-200">
                  <tr>
                    <th className="p-3 rounded-l-xl">{isBangla ? 'কোড' : 'Code'}</th>
                    <th className="p-3">{isBangla ? 'শিক্ষকের নাম' : 'Teacher Name'}</th>
                    <th className="p-3">{isBangla ? 'ফোন নাম্বার' : 'Phone Number'}</th>
                    <th className="p-3">{isBangla ? 'ইয়ার' : 'Year'}</th>
                    <th className="p-3">{isBangla ? 'বিভাগ ও পদবী' : 'Department'}</th>
                    <th className="p-3">{isBangla ? 'নির্ধারিত ব্যাচ-বিষয় ও ওয়ার্কলোড' : 'Subjects & Workload'}</th>
                    <th className="p-3 rounded-r-xl text-right">{isBangla ? 'অ্যাকশন' : 'Action'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-emerald-100/70 dark:divide-emerald-900/40">
                  {visibleTeachers.map((t) => (
                    <tr key={t.id} className="hover:bg-emerald-50/40 dark:hover:bg-emerald-950/30 transition">
                      <td className="p-3 font-numeric font-bold text-[#13884D] dark:text-emerald-300 whitespace-nowrap">
                        {t.teacherCode}
                      </td>
                      <td className="p-3">
                        <div className="flex items-center gap-2.5">
                          {t.photoUrl ? (
                            <img
                              src={t.photoUrl}
                              alt={t.user?.fullName || 'Teacher'}
                              className="w-8 h-8 rounded-full object-cover border border-emerald-200 shrink-0"
                            />
                          ) : (
                            <div className="w-8 h-8 rounded-full bg-emerald-100 text-[#0B4D2C] font-black text-xs flex items-center justify-center shrink-0">
                              {String(t.user?.fullName || 'T').slice(0, 1).toUpperCase()}
                            </div>
                          )}
                          <strong className="text-slate-900 dark:text-white block">{t.user?.fullName}</strong>
                        </div>
                      </td>
                      <td className="p-3 font-numeric font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                        {t.user?.phone || '-'}
                      </td>
                      <td className="p-3 font-numeric font-bold text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {t.academicYear || '2026'}
                      </td>
                      <td className="p-3 text-slate-600 dark:text-slate-300">
                        <span className="font-semibold block">{t.department}</span>
                        <span className="text-[11px] text-slate-500">{t.designation}</span>
                      </td>
                      <td className="p-3 text-slate-600 dark:text-slate-300 space-y-1">
                        <div className="flex flex-wrap gap-1">
                          {(t.user?.teacherAssignments || []).map((a: any) => (
                            <span key={a.id} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-50 border border-emerald-200 text-[10.5px] font-bold text-[#0B4D2C]">
                              {isBangla ? a.subject?.nameBn || a.subject?.name : a.subject?.name} ({a.batch?.name})
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmAction({
                                    type: 'unassign_subject',
                                    assignmentId: a.id,
                                    label: `${a.subject?.name} (${a.batch?.name})`,
                                  })
                                }
                                className="text-rose-600 hover:text-rose-800 cursor-pointer font-black"
                              >
                                ×
                              </button>
                            </span>
                          ))}
                        </div>
                        <div className="text-[10.5px] font-numeric font-bold text-slate-500">
                          {isBangla
                            ? `মোট ক্লাস: ${d((t.user?.taughtSessions || []).length)}টি | প্রশ্ন: ${d((t.user?.assignedQuestions || []).length)}টি`
                            : `Classes: ${(t.user?.taughtSessions || []).length} | Questions: ${(t.user?.assignedQuestions || []).length}`}
                        </div>
                      </td>
                      <td className="p-3 text-right whitespace-nowrap space-x-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setAssignBatchId(batchesList[0]?.id || '');
                            setAssignSubjectId(subjectsList[0]?.id || '');
                            setAssignModalTeacher(t);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-[#0B4D2C] text-[11px] font-bold cursor-pointer transition"
                        >
                          {isBangla ? '+ বিষয় দিন' : '+ Assign'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteTeacher(t.id, t.user?.fullName || t.teacherCode)}
                          className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-bold cursor-pointer transition"
                        >
                          {isBangla ? 'মুছুন' : 'Remove'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
        )}
      </div>

      {/* Assign Subject & Batch Modal */}
      <AppModal
        open={Boolean(assignModalTeacher)}
        onClose={() => setAssignModalTeacher(null)}
        title={isBangla ? 'শিক্ষককে ব্যাচ ও বিষয় নির্ধারণ' : 'Assign Subject & Batch'}
        maxWidthClass="max-w-md"
      >
        {assignModalTeacher && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setConfirmAction({ type: 'assign_subject' });
            }}
            className="space-y-3 text-xs"
          >
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 font-bold text-[#0B4D2C]">
              {assignModalTeacher.user?.fullName} ({assignModalTeacher.teacherCode})
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">{isBangla ? 'ব্যাচ' : 'Batch'}</label>
              <BrandedSelect ariaLabel="Batch" value={assignBatchId} onChange={setAssignBatchId} options={batchDropdownOptions} />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">{isBangla ? 'বিষয়' : 'Subject'}</label>
              <BrandedSelect ariaLabel="Subject" value={assignSubjectId} onChange={setAssignSubjectId} options={subjectDropdownOptions} />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setAssignModalTeacher(null)} className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 font-bold cursor-pointer">
                {isBangla ? 'বাতিল' : 'Cancel'}
              </button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-[#0B4D2C] text-white font-bold cursor-pointer">
                {isBangla ? 'নির্ধারণ করুন' : 'Assign'}
              </button>
            </div>
          </form>
        )}
      </AppModal>

      <ConfirmActionModal
        open={Boolean(confirmAction)}
        onClose={() => setConfirmAction(null)}
        onConfirm={executeTeacherSubAction}
        loading={submittingAction}
        tone={confirmAction?.type === 'unassign_subject' || (confirmAction?.type === 'review_leave' && confirmAction.status === 'REJECTED') ? 'danger' : 'emerald'}
        title={isBangla ? 'নিশ্চিতকরণ' : 'Confirm Action'}
        message={
          confirmAction?.type === 'review_leave' && confirmAction.status === 'APPROVED' && confirmAction.substituteUserId
            ? isBangla
              ? 'ছুটি অনুমোদন ও বিকল্প শিক্ষক নিয়োগ করলে ওই সময়ের ক্লাসগুলো রুটিনে DRAFT হিসেবে রিসেট হয়ে ২-ধাপ অনুমোদন চাইবে। নিশ্চিত তো?'
              : 'Approve leave and assign substitute teacher (resets affected routines to DRAFT)?'
            : isBangla
            ? 'আপনি কি এই কাজটি নিশ্চিতভাবে সম্পন্ন করতে চান?'
            : 'Proceed with this teacher management action?'
        }
      />

      {/* Centered Portal Modal for Adding Teacher or Uploading Teacher File */}
      <AppModal
        open={showAddModal}
        onClose={() => setShowAddModal(false)}
        title={isBangla ? 'নতুন শিক্ষক' : 'New Teacher'}
        subtitle={
          isBangla
            ? 'নাম, ফোন নাম্বার, ইয়ার ও পাসওয়ার্ড দিন অথবা শিক্ষকদের ফাইল আপলোড করুন'
            : 'Enter teacher details or upload a spreadsheet / PDF file'
        }
        maxWidthClass="max-w-2xl"
      >
        <div className="space-y-4">
          {/* Mode Switch Tabs */}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setModalTab('single')}
              className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-bold transition cursor-pointer border ${
                modalTab === 'single'
                  ? 'bg-[#EAF7EE] border-[#13884D] text-[#0B4D2C] shadow-xs'
                  : 'bg-white border-emerald-100 text-slate-600 hover:bg-emerald-50/50'
              }`}
            >
              {isBangla ? 'একক শিক্ষক ফর্ম' : 'Single Teacher Form'}
            </button>
            <button
              type="button"
              onClick={() => setModalTab('import')}
              className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-bold transition cursor-pointer border ${
                modalTab === 'import'
                  ? 'bg-[#EAF7EE] border-[#13884D] text-[#0B4D2C] shadow-xs'
                  : 'bg-white border-emerald-100 text-slate-600 hover:bg-emerald-50/50'
              }`}
            >
              {isBangla ? 'ফাইল বা গুগল শিট আপলোড' : 'Upload File or Sheet'}
            </button>
          </div>

          {modalTab === 'single' ? (
            <form
              onSubmit={handleCreateTeacher}
              className="space-y-3.5 bg-white/90 dark:bg-slate-800/70 p-4 rounded-2xl border border-emerald-100 dark:border-emerald-900/50"
            >
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                  {isBangla ? 'শিক্ষকের নাম' : 'Teacher Name'}
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder={isBangla ? 'শিক্ষকের পূর্ণ নাম লিখুন' : 'Enter teacher full name'}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-200 bg-white focus:border-[#13884D] outline-none text-sm font-semibold text-slate-900"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                    {isBangla ? 'ফোন নাম্বার' : 'Phone Number'}
                  </label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder={isBangla ? 'ফোন নাম্বার দিন' : 'Enter phone number'}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-200 bg-white focus:border-[#13884D] outline-none text-sm font-semibold text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                    {isBangla ? 'কোন ইয়ার' : 'Year'}
                  </label>
                  <input
                    type="text"
                    required
                    value={academicYear}
                    onChange={(e) => setAcademicYear(e.target.value)}
                    placeholder="2026"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-200 bg-white focus:border-[#13884D] outline-none text-sm font-semibold text-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                  {isBangla ? 'পাসওয়ার্ড' : 'Password'}
                </label>
                <div className="relative">
                  <input
                    type={showPw ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={isBangla ? 'কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড দিন' : 'Minimum 6 characters'}
                    className="w-full pl-3.5 pr-12 py-2.5 rounded-xl border border-emerald-200 bg-white focus:border-[#13884D] outline-none text-sm font-semibold text-slate-900"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((p) => !p)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 px-2 py-1 rounded-lg text-[11px] font-bold text-[#0F7642] hover:bg-emerald-50 cursor-pointer"
                  >
                    {showPw ? (isBangla ? 'লুকান' : 'Hide') : (isBangla ? 'দেখুন' : 'Show')}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                    {isBangla ? 'পদবী' : 'Designation'}
                  </label>
                  <input
                    type="text"
                    value={designation}
                    onChange={(e) => setDesignation(e.target.value)}
                    placeholder="Instructor"
                    className="w-full px-3.5 py-2 rounded-xl border border-emerald-200 bg-white outline-none text-xs font-semibold text-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                    {isBangla ? 'বিভাগ' : 'Department'}
                  </label>
                  <select
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-emerald-200 bg-white outline-none text-xs font-bold text-slate-800"
                  >
                    <option value="Business Operations">Business Operations</option>
                    <option value="Creative">Creative</option>
                    <option value="Common">Common</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                  {isBangla ? 'শিক্ষকের ছবি (ঐচ্ছিক)' : 'Teacher Photograph (Optional)'}
                </label>
                <div className="flex items-center gap-3">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const reader = new FileReader();
                      reader.onload = () => setPhotoUrl(String(reader.result || ''));
                      reader.readAsDataURL(f);
                    }}
                    className="text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-emerald-50 file:text-[#0F7642] file:font-bold"
                  />
                  {photoUrl && (
                    <img src={photoUrl} alt="Preview" className="w-10 h-10 rounded-full object-cover border border-emerald-200" />
                  )}
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 text-slate-700 font-bold cursor-pointer"
                >
                  {isBangla ? 'বাতিল' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={submittingSingle}
                  className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#0B4D2C] to-[#13884D] text-white font-bold shadow-md cursor-pointer disabled:opacity-60"
                >
                  {submittingSingle
                    ? isBangla ? 'সংরক্ষণ হচ্ছে...' : 'Saving...'
                    : isBangla ? 'সংরক্ষণ করুন' : 'Save'}
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-3.5">
              <div className="bg-white/95 p-4 rounded-2xl border border-emerald-100 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <label className="font-extrabold text-[#0B4D2C] text-xs sm:text-sm">
                    {isBangla ? '১. শিক্ষকদের তালিকা ফাইল দিন' : '1. Upload Teachers File'}
                  </label>
                  {importFileName && (
                    <span className="px-2.5 py-0.5 bg-[#EAF7EE] text-[#0B4D2C] border border-[#CDEED8] text-[10.5px] font-extrabold rounded-full truncate max-w-[180px]">
                      {importFileName}
                    </span>
                  )}
                </div>

                <label className="border-2 border-dashed border-emerald-300 hover:border-[#0B4D2C] rounded-2xl p-4 text-center cursor-pointer transition flex flex-col sm:flex-row items-center justify-center gap-3 bg-[#F9FDFB] hover:bg-emerald-50/40">
                  <input
                    type="file"
                    accept=".xlsx,.xls,.csv,.pdf"
                    onChange={handleFileUploadSelect}
                    className="hidden"
                  />
                  <div className="w-10 h-10 rounded-2xl bg-[#EAF7EE] border border-[#CDEED8] flex items-center justify-center text-[#0B4D2C] shrink-0">
                    <IconlyVector name="upload" size={20} />
                  </div>
                  <div className="text-center sm:text-left">
                    <span className="font-extrabold text-xs sm:text-sm text-[#0B4D2C] block">
                      {parsingFile
                        ? isBangla ? 'ফাইল পড়া হচ্ছে...' : 'Reading file...'
                        : importFileName
                        ? isBangla ? 'অন্য ফাইল পরিবর্তন করুন' : 'Change file'
                        : isBangla ? 'Excel, CSV বা PDF ফাইল নির্বাচন করুন' : 'Select Excel, CSV, or PDF file'}
                    </span>
                    <span className="text-[11px] text-slate-500 block mt-0.5">
                      {isBangla
                        ? 'ফাইল দিলে নাম, ফোন নাম্বার ও ইয়ার স্বয়ংক্রিয়ভাবে নিচে চলে আসবে'
                        : 'Automatically reads Teacher Name, Phone Number, and Year'}
                    </span>
                  </div>
                </label>

                <div className="pt-2 border-t border-emerald-100 space-y-1.5">
                  <span className="text-[11px] font-bold text-slate-700 block">
                    {isBangla ? 'অথবা সরাসরি গুগল শিট লিংক দিন:' : 'Or paste public Google Sheet URL:'}
                  </span>
                  <div className="flex items-center gap-2">
                    <input
                      type="url"
                      value={googleSheetUrl}
                      onChange={(e) => setGoogleSheetUrl(e.target.value)}
                      placeholder="https://docs.google.com/spreadsheets/d/..."
                      className="flex-1 px-3 py-2 bg-white border border-emerald-200 focus:border-[#0B4D2C] rounded-xl text-xs font-medium text-slate-900 outline-none"
                    />
                    <button
                      type="button"
                      disabled={parsingFile}
                      onClick={handleLoadGoogleSheet}
                      className="px-3.5 py-2 bg-[#0B4D2C] hover:bg-[#083820] text-white text-xs font-bold rounded-xl transition cursor-pointer shrink-0 disabled:opacity-50"
                    >
                      {isBangla ? 'শিট লোড করুন' : 'Load Sheet'}
                    </button>
                  </div>
                </div>
              </div>

              {parsedSheets.length > 0 && (
                <div className="bg-white/95 p-4 rounded-2xl border border-emerald-100 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-extrabold text-[#0B4D2C]">
                      {isBangla
                        ? `২. পাওয়া শিক্ষকদের তালিকা: ${d(previewRows.length)} জন`
                        : `2. Extracted Teachers: ${previewRows.length}`}
                    </span>
                    {parsedSheets.length > 1 && (
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedSheetName('__ALL__')}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer border ${
                            selectedSheetName === '__ALL__'
                              ? 'bg-[#0B4D2C] text-white border-[#0B4D2C]'
                              : 'bg-emerald-50 text-[#0B4D2C] border-emerald-200'
                          }`}
                        >
                          {isBangla ? 'সব ট্যাব' : 'All Tabs'}
                        </button>
                        {parsedSheets.map((s) => (
                          <button
                            key={s.name}
                            type="button"
                            onClick={() => setSelectedSheetName(s.name)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer border ${
                              selectedSheetName === s.name
                                ? 'bg-[#0B4D2C] text-white border-[#0B4D2C]'
                                : 'bg-emerald-50 text-[#0B4D2C] border-emerald-200'
                            }`}
                          >
                            {s.name}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="max-h-48 overflow-y-auto border border-emerald-100 rounded-xl">
                    <table className="w-full text-[11px] text-left">
                      <thead className="bg-[#F3F7F5] text-slate-700 sticky top-0">
                        <tr>
                          <th className="p-2">{isBangla ? 'নাম' : 'Name'}</th>
                          <th className="p-2">{isBangla ? 'ফোন নাম্বার' : 'Phone'}</th>
                          <th className="p-2">{isBangla ? 'ইয়ার' : 'Year'}</th>
                          <th className="p-2">{isBangla ? 'বিভাগ' : 'Department'}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {previewRows.map((row, i) => (
                          <tr key={`${row.phone}-${i}`}>
                            <td className="p-2 font-bold text-slate-900">{row.fullName}</td>
                            <td className="p-2 font-numeric">{row.phone}</td>
                            <td className="p-2 font-numeric">{row.academicYear}</td>
                            <td className="p-2">{row.department}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="flex justify-end gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => setShowAddModal(false)}
                      className="px-4 py-2.5 rounded-xl bg-slate-100 text-slate-700 font-bold cursor-pointer"
                    >
                      {isBangla ? 'বাতিল' : 'Cancel'}
                    </button>
                    <button
                      type="button"
                      disabled={submittingBulk || previewRows.length === 0}
                      onClick={handleBulkSave}
                      className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#0B4D2C] to-[#13884D] text-white font-bold shadow-md cursor-pointer disabled:opacity-60"
                    >
                      {submittingBulk
                        ? isBangla ? 'যুক্ত হচ্ছে...' : 'Importing...'
                        : isBangla ? 'সব শিক্ষক তালিকায় যুক্ত করুন' : 'Import All Teachers'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </AppModal>
    </DashboardShell>
  );
}
