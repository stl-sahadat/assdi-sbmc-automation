'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, ReferenceLine } from 'recharts';
import { QRCodeSVG } from 'qrcode.react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { IconlyVector } from '@/components/icons/IconlyPro';
import { AppModal } from '@/components/ui/AppModal';
import { useLanguage } from '@/contexts/LanguageContext';
import toast from 'react-hot-toast';

export default function StudentDashboardPage() {
  const { isBangla, d } = useLanguage();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [showIdCard, setShowIdCard] = useState(false);

  // Missing docs self-upload modal state
  const [showDocUploadModal, setShowDocUploadModal] = useState(false);
  const [docPhotoFile, setDocPhotoFile] = useState<File | null>(null);
  const [docNidFile, setDocNidFile] = useState<File | null>(null);
  const [nidNum, setNidNum] = useState('');
  const [birthCertNum, setBirthCertNum] = useState('');
  const [uploadingDocs, setUploadingDocs] = useState(false);

  // Post-class feedback popup (opens automatically when a class is completed)
  const [feedbackPct, setFeedbackPct] = useState(100);
  const [feedbackNote, setFeedbackNote] = useState('');
  const [feedbackQuestion, setFeedbackQuestion] = useState('');
  const [showFeedbackPopup, setShowFeedbackPopup] = useState(false);
  const [dismissedSessionId, setDismissedSessionId] = useState<string | null>(null);
  const [submittingFeedback, setSubmittingFeedback] = useState(false);

  const loadDashboard = async () => {
    try {
      const res = await fetch('/api/v1/dashboard', { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        setData(json);
        const latestDone = (json?.completedSessionsToday || [])[0];
        if (latestDone && latestDone.id !== dismissedSessionId) {
          setShowFeedbackPopup(true);
        } else {
          setShowFeedbackPopup(false);
        }
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const menuBoxes: Array<{
    href: string;
    titleBn: string;
    titleEn: string;
  }> = [
    { href: '/student/classes', titleBn: 'ক্লাস রুটিন ও বিষয়ভিত্তিক ক্লাস', titleEn: 'Routine & Classes' },
    { href: '/student/scan', titleBn: 'ক্লাস হাজিরা ও কিউআর স্ক্যান', titleEn: 'Attendance & QR Scan' },
    { href: '/student/questions', titleBn: 'শিক্ষককে প্রশ্ন করুন', titleEn: 'Ask My Teacher' },
    { href: '/student/resources', titleBn: 'পড়াশোনার উপকরণ', titleEn: 'Study Materials' },
    { href: '/student/assignments', titleBn: 'অ্যাসাইনমেন্ট', titleEn: 'Assignments' },
    { href: '/student/examinations', titleBn: 'অনলাইন পরীক্ষা ও ফলাফল', titleEn: 'Exams & Results' },
    { href: '/student/leave', titleBn: 'ছুটির আবেদন', titleEn: 'Leave Application' },
    { href: '/student/notices', titleBn: 'জরুরি নোটিশ', titleEn: 'Important Notices' },
  ];

  return (
    <DashboardShell>
      {loading || !data?.student ? (
        <div className="p-8 glass-3d-bento rounded-[26px] text-center text-sm text-slate-500">
          {isBangla ? 'শিক্ষার্থীর প্রোফাইল লোড হচ্ছে...' : 'Loading student profile...'}
        </div>
      ) : (
        <div className="space-y-4 max-w-6xl mx-auto">
          {data.student?.attendanceBlocked && (
            <div className="glass-3d-bento rounded-2xl p-3.5 border border-rose-300 bg-rose-50/85 flex items-center justify-between gap-2 text-xs">
              <div className="min-w-0">
                <p className="font-extrabold text-rose-800">
                  {isBangla ? 'আপনার হাজিরা শিক্ষকের মাধ্যমে সাময়িকভাবে ব্লক করা হয়েছে' : 'Your attendance is temporarily blocked'}
                </p>
                {data.student?.attendanceBlockReason && (
                  <p className="text-[11px] text-rose-700 mt-0.5">{data.student.attendanceBlockReason}</p>
                )}
              </div>
              <Link
                href="/student/scan"
                className="px-3 py-1.5 rounded-xl bg-rose-600 text-white font-bold hover:bg-rose-700 shrink-0"
              >
                {isBangla ? 'বিস্তারিত' : 'Details'}
              </Link>
            </div>
          )}

          {(data.missingDocs || []).length > 0 && (
            <div className="glass-3d-bento rounded-2xl p-3.5 border border-amber-300 bg-amber-50/70 flex items-center justify-between gap-2 text-xs">
              <span className="font-bold text-amber-900">
                {isBangla ? 'আপনার কিছু ডকুমেন্ট এখনো বাকি আছে' : 'Some documents are pending'}
              </span>
              <button
                type="button"
                onClick={() => setShowDocUploadModal(true)}
                className="px-3 py-1.5 rounded-xl bg-amber-400 text-slate-950 font-bold hover:bg-amber-300 cursor-pointer shrink-0"
              >
                {isBangla ? 'জমা দিন' : 'Upload'}
              </button>
            </div>
          )}

          {/* MOBILE VIEW: Exact 2-Column Bento Menu */}
          <div className="lg:hidden grid grid-cols-2 gap-2.5">
            {menuBoxes.map((box) => (
              <Link
                key={box.href}
                href={box.href}
                className="glass-3d-bento rounded-2xl px-3 py-3.5 flex items-center justify-center text-center min-h-[52px] hover:border-emerald-400 hover:-translate-y-0.5 active:scale-[0.98] transition group"
              >
                <h2 className="text-[11.5px] font-extrabold text-[#0B4D2C] dark:text-emerald-200 group-hover:text-[#13884D] leading-tight truncate">
                  {isBangla ? box.titleBn : box.titleEn}
                </h2>
              </Link>
            ))}
          </div>

          {/* DESKTOP VIEW: Admin-style Student Summary Dashboard */}
          <div className="hidden lg:block space-y-5">
            <div className="grid grid-cols-4 gap-3.5">
              <Link href="/student/classes" className="glass-3d-bento rounded-2xl p-4 hover:border-emerald-400 transition">
                <span className="text-xs font-bold text-slate-500 block">{isBangla ? 'আজকের ক্লাস' : "Today's Classes"}</span>
                <strong className="text-2xl font-black text-[#0B4D2C] font-numeric mt-1 block">{d((data.todaySessions || []).length)}</strong>
                <span className="text-[11px] font-semibold text-[#13884D] mt-1 block">{isBangla ? 'রুটিন দেখুন →' : 'Routine →'}</span>
              </Link>
              <Link href="/student/progress" className="glass-3d-bento rounded-2xl p-4 hover:border-emerald-400 transition">
                <span className="text-xs font-bold text-slate-500 block">{isBangla ? 'গড় বোঝার হার' : 'Learning Rate'}</span>
                <strong className="text-2xl font-black text-[#0B4D2C] font-numeric mt-1 block">{d(data.overallLearningPct ?? 0)}%</strong>
                <span className="text-[11px] font-semibold text-[#13884D] mt-1 block">{isBangla ? 'অগ্রগতি দেখুন →' : 'Progress →'}</span>
              </Link>
              <Link href="/student/assignments" className="glass-3d-bento rounded-2xl p-4 hover:border-amber-400 transition">
                <span className="text-xs font-bold text-amber-800 block">{isBangla ? 'বাকি অ্যাসাইনমেন্ট' : 'Pending Assignments'}</span>
                <strong className="text-2xl font-black text-amber-700 font-numeric mt-1 block">
                  {d((data.assignments || []).filter((a: any) => !a.mySubmission).length)}
                </strong>
                <span className="text-[11px] font-semibold text-amber-700 mt-1 block">{isBangla ? 'জমা দিন →' : 'Submit →'}</span>
              </Link>
              <Link href="/student/examinations" className="glass-3d-bento rounded-2xl p-4 hover:border-sky-400 transition">
                <span className="text-xs font-bold text-sky-900 block">{isBangla ? 'প্রকাশিত ফলাফল' : 'Exam Results'}</span>
                <strong className="text-2xl font-black text-sky-800 font-numeric mt-1 block">{d((data.publishedResults || []).length)}</strong>
                <span className="text-[11px] font-semibold text-sky-700 mt-1 block">{isBangla ? 'ফলাফল দেখুন →' : 'Results →'}</span>
              </Link>
            </div>

            {(() => {
              const chartItems = (data.subjectAttendance || []).map((sa: any) => ({
                name: String(isBangla ? sa.subjectNameBn || sa.subjectName : sa.subjectName).slice(0, 18),
                pct: sa.attendancePercentage ?? 0,
              }));
              if (chartItems.length === 0) return null;
              return (
                <div className="glass-3d-bento rounded-[26px] p-5 space-y-2">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-extrabold text-[#0B4D2C]">
                      {isBangla ? 'বিষয়ভিত্তিক উপস্থিতির গ্রাফ (%)' : 'Subject Attendance Trend (%)'}
                    </h2>
                    <span className="text-[11px] font-bold text-[#13884D]">
                      {isBangla ? '৫০% ন্যূনতম মানদণ্ড' : '50% benchmark'}
                    </span>
                  </div>
                  <div className="h-52 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={chartItems} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                        <defs>
                          <linearGradient id="studentChartFill" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#13884D" stopOpacity={0.35} />
                            <stop offset="95%" stopColor="#13884D" stopOpacity={0.02} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#D1FAE5" />
                        <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#0B4D2C' }} />
                        <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#0B4D2C' }} />
                        <Tooltip />
                        <ReferenceLine y={50} stroke="#D97706" strokeDasharray="4 4" />
                        <Area type="monotone" dataKey="pct" stroke="#0B4D2C" strokeWidth={2.5} fill="url(#studentChartFill)" />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              );
            })()}

            <div className="grid grid-cols-12 gap-5 items-start">
              <div className="col-span-7 glass-3d-bento rounded-[26px] p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-extrabold text-[#0B4D2C]">
                    {isBangla ? 'আজকের ক্লাসসমূহ' : "Today's Classes"}
                  </h2>
                  <Link href="/student/scan" className="text-xs font-bold text-[#13884D] hover:underline">
                    {isBangla ? 'কিউআর হাজিরা দিন →' : 'Scan QR →'}
                  </Link>
                </div>
                {(data.todaySessions || []).length === 0 ? (
                  <p className="text-xs text-slate-500 py-6 text-center bg-[#F3F7F5] rounded-xl">
                    {isBangla ? 'আজ কোনো ক্লাস নির্ধারিত নেই।' : 'No classes today.'}
                  </p>
                ) : (
                  <div className="space-y-2">
                    {(data.todaySessions || []).map((s: any) => (
                      <Link
                        key={s.id}
                        href="/student/classes"
                        className="p-3.5 rounded-2xl bg-[#F3F7F5] border border-emerald-100 hover:border-emerald-400 flex items-center justify-between gap-3 text-xs transition"
                      >
                        <div className="min-w-0">
                          <p className="font-bold text-[#0B4D2C] truncate">
                            {isBangla ? s.subject?.nameBn || s.subject?.name : s.subject?.name}
                          </p>
                          <p className="text-[11px] text-slate-600 font-numeric mt-0.5">
                            {s.startTime} – {s.endTime} • {s.teacherUser?.fullName || ''}
                          </p>
                        </div>
                        <span className="px-2.5 py-1 rounded-lg bg-white border border-emerald-200 text-[#0B4D2C] font-bold shrink-0">
                          {s.room}
                        </span>
                      </Link>
                    ))}
                  </div>
                )}
              </div>

              <div className="col-span-5 glass-3d-bento rounded-[26px] p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-extrabold text-[#0B4D2C]">
                    {isBangla ? 'বিষয়ভিত্তিক উপস্থিতি' : 'Subject Attendance'}
                  </h2>
                  <Link href="/student/progress" className="text-xs font-bold text-[#13884D] hover:underline">
                    {isBangla ? 'বিস্তারিত →' : 'Details →'}
                  </Link>
                </div>
                {(data.subjectAttendance || []).length === 0 ? (
                  <p className="text-xs text-slate-500 py-6 text-center bg-[#F3F7F5] rounded-xl">
                    {isBangla ? 'উপস্থিতির তথ্য এখনো নেই।' : 'No attendance records yet.'}
                  </p>
                ) : (
                  <div className="space-y-2">
                    {(data.subjectAttendance || []).map((sa: any) => (
                      <div key={sa.subjectId} className="p-3 rounded-xl bg-[#F3F7F5] border border-emerald-100 flex items-center justify-between text-xs">
                        <span className="font-bold text-slate-800 truncate">
                          {isBangla ? sa.subjectNameBn || sa.subjectName : sa.subjectName}
                        </span>
                        <span className="font-black font-numeric text-[#0B4D2C] shrink-0">
                          {d(sa.attendancePercentage ?? 0)}%
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Post-Class Completion Popup (Appears automatically when Teacher completes class) */}
          {(data.completedSessionsToday || []).length > 0 && (() => {
            const latestDone = data.completedSessionsToday[0];
            return (
              <AppModal
                open={showFeedbackPopup}
                onClose={() => {
                  setDismissedSessionId(latestDone.id);
                  setShowFeedbackPopup(false);
                }}
                title={isBangla ? 'ক্লাস সম্পন্ন হয়েছে' : 'Class Completed'}
                subtitle={`${isBangla ? latestDone.subject?.nameBn || latestDone.subject?.name : latestDone.subject?.name} • ${latestDone.teacherUser?.fullName || ''}`}
                maxWidthClass="max-w-md"
              >
                <div className="space-y-4 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-700">
                      {isBangla ? 'এই ক্লাসটি আপনি কতটুকু বুঝেছেন?' : 'How well did you understand this class?'}
                    </span>
                    <span className="text-lg font-black font-numeric text-[#0B4D2C]">{d(feedbackPct)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={feedbackPct}
                    onChange={(e) => setFeedbackPct(Number(e.target.value))}
                    className="w-full accent-[#0B4D2C] cursor-pointer"
                  />
                  <input
                    type="text"
                    value={feedbackNote}
                    onChange={(e) => setFeedbackNote(e.target.value)}
                    placeholder={isBangla ? 'মন্তব্য (ঐচ্ছিক)' : 'Optional note...'}
                    className="w-full px-3 py-2 rounded-xl border border-emerald-200 bg-white"
                  />
                  {feedbackPct < 100 && (
                    <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 space-y-2">
                      <label className="block font-bold text-amber-900">
                        {isBangla ? 'কোনো বিষয় বুঝতে সমস্যা থাকলে প্রশ্ন লিখুন (ঐচ্ছিক):' : 'Have a question? Ask the teacher (optional):'}
                      </label>
                      <textarea
                        rows={2}
                        value={feedbackQuestion}
                        onChange={(e) => setFeedbackQuestion(e.target.value)}
                        placeholder={isBangla ? 'কোন অংশ বুঝতে চান লিখুন...' : 'Write your question...'}
                        className="w-full px-3 py-2 rounded-xl border border-amber-200 bg-white"
                      />
                    </div>
                  )}
                  <button
                    type="button"
                    disabled={submittingFeedback}
                    onClick={async () => {
                      setSubmittingFeedback(true);
                      try {
                        const effectiveNote = feedbackNote.trim() || feedbackQuestion.trim();
                        const res = await fetch('/api/v1/understanding', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({
                            subjectId: latestDone.subjectId,
                            classSessionId: latestDone.id,
                            understandingPercentage: feedbackPct,
                            notes: effectiveNote,
                          }),
                        });
                        const json = await res.json();
                        if (!res.ok) throw new Error(json.error || 'Failed');
                        if (feedbackPct < 100 && feedbackQuestion.trim()) {
                          await fetch('/api/v1/questions', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                              action: 'create',
                              subjectId: latestDone.subjectId,
                              classSessionId: latestDone.id,
                              unclearPart: isBangla ? 'ক্লাস পরবর্তী প্রশ্ন' : 'Post-class question',
                              questionText: feedbackQuestion.trim(),
                              reportedUnderstanding: feedbackPct,
                            }),
                          });
                        }
                        toast.success(isBangla ? 'আপনার ফিডব্যাক সংরক্ষিত হয়েছে!' : 'Feedback submitted!');
                        setFeedbackNote('');
                        setFeedbackQuestion('');
                        setShowFeedbackPopup(false);
                        await loadDashboard();
                      } catch (err: any) {
                        toast.error(err.message || 'Failed');
                      } finally {
                        setSubmittingFeedback(false);
                      }
                    }}
                    className="w-full py-2.5 rounded-xl bg-[#0B4D2C] text-white font-bold hover:bg-[#13884D] disabled:opacity-50 cursor-pointer"
                  >
                    {submittingFeedback ? (isBangla ? 'জমা হচ্ছে...' : 'Saving...') : isBangla ? 'জমা দিন' : 'Submit'}
                  </button>
                </div>
              </AppModal>
            );
          })()}

          {/* Modals: Digital ID Card & Missing Docs Upload */}
          <AppModal
            open={showIdCard}
            onClose={() => setShowIdCard(false)}
            title={isBangla ? 'ডিজিটাল আইডি কার্ড' : 'SBMC Digital ID Card'}
            subtitle={isBangla ? 'আস-সুন্নাহ স্কিল ডেভেলপমেন্ট ইনস্টিটিউট' : 'As-Sunnah Skill Development Institute'}
            maxWidthClass="max-w-lg"
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div className="w-16 h-16 rounded-2xl bg-white border border-emerald-200 p-1.5 flex items-center justify-center shrink-0 overflow-hidden">
                    <img
                      src={data.student.photoUrl || '/images/as-sunnah-hd-logo.png'}
                      alt="Student"
                      className="w-full h-full object-cover rounded-xl"
                    />
                  </div>
                  <div>
                    <h4 className="text-lg font-bold text-slate-900">{data.student?.user?.fullName || ''}</h4>
                    <p className="text-xs font-bold font-numeric text-[#13884D]">
                      {isBangla ? 'রোল:' : 'ID:'} {data.student.studentIdNumber}
                    </p>
                    <p className="text-xs text-slate-500">
                      Reg: {data.student.registrationNo}
                    </p>
                  </div>
                </div>
                <div className="p-2 rounded-2xl bg-white border border-emerald-200 flex flex-col items-center shrink-0">
                  <QRCodeSVG value={`SBMC:ID:${data.student.studentIdNumber}`} size={72} />
                  <span className="text-[9.5px] font-mono font-bold text-[#0B4D2C] mt-1">
                    {data.student.studentIdNumber}
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap justify-end gap-2">
                <a
                  href={`/api/v1/students/${data.student.id}/export?format=png`}
                  className="px-4 py-2 rounded-xl border border-emerald-300 bg-emerald-50 text-[#0B4D2C] text-xs font-bold"
                >
                  {isBangla ? 'PNG কার্ড ডাউনলোড' : 'Download PNG Card'}
                </a>
                <button type="button" onClick={() => window.print()} className="px-4 py-2 rounded-xl bg-[#13884D] text-white text-xs font-bold cursor-pointer">
                  {isBangla ? 'প্রিন্ট করুন' : 'Print Card'}
                </button>
              </div>
            </div>
          </AppModal>

          <AppModal
            open={showDocUploadModal}
            onClose={() => setShowDocUploadModal(false)}
            title={isBangla ? 'বাকি ডকুমেন্ট, ছবি ও NID তথ্য জমা দিন' : 'Upload Missing Photo & NID'}
            maxWidthClass="max-w-md"
          >
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!docPhotoFile && !docNidFile && !nidNum.trim() && !birthCertNum.trim()) {
                  toast.error(isBangla ? 'ছবি, ফাইল অথবা NID/জন্মনিবন্ধন নম্বর দিন।' : 'Provide at least a file or number.');
                  return;
                }
                setUploadingDocs(true);
                try {
                  if (docPhotoFile) {
                    const fd = new FormData();
                    fd.append('docType', 'PHOTO');
                    fd.append('file', docPhotoFile);
                    const r1 = await fetch(`/api/v1/students/${data.student.id}/documents`, { method: 'POST', body: fd });
                    if (!r1.ok) throw new Error((await r1.json()).error || 'Photo upload failed');
                  }
                  if (docNidFile || nidNum.trim() || birthCertNum.trim()) {
                    const fd2 = new FormData();
                    fd2.append('docType', nidNum.trim() ? 'NID' : 'BIRTH_CERT');
                    if (docNidFile) fd2.append('file', docNidFile);
                    if (nidNum.trim()) fd2.append('nidNumber', nidNum.trim());
                    if (birthCertNum.trim()) fd2.append('birthCertNumber', birthCertNum.trim());
                    const r2 = await fetch(`/api/v1/students/${data.student.id}/documents`, { method: 'POST', body: fd2 });
                    if (!r2.ok) throw new Error((await r2.json()).error || 'Document update failed');
                  }
                  toast.success(isBangla ? 'ডকুমেন্ট সফলভাবে জমা হয়েছে!' : 'Documents saved!');
                  setShowDocUploadModal(false);
                  await loadDashboard();
                } catch (err: any) {
                  toast.error(err.message || 'Upload failed');
                } finally {
                  setUploadingDocs(false);
                }
              }}
              className="space-y-3 text-xs"
            >
              <div>
                <label className="block font-bold text-slate-700 mb-1">{isBangla ? 'ছবি (JPG/PNG)' : 'Photo'}</label>
                <input type="file" accept="image/*" onChange={(e) => setDocPhotoFile(e.target.files?.[0] || null)} className="w-full" />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">{isBangla ? 'NID / জন্মনিবন্ধন ফাইল' : 'NID / Birth Cert File'}</label>
                <input type="file" accept="image/*,.pdf" onChange={(e) => setDocNidFile(e.target.files?.[0] || null)} className="w-full" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input type="text" value={nidNum} onChange={(e) => setNidNum(e.target.value)} placeholder="NID" className="px-3 py-2 rounded-xl border border-slate-200 font-numeric" />
                <input type="text" value={birthCertNum} onChange={(e) => setBirthCertNum(e.target.value)} placeholder="Birth Cert" className="px-3 py-2 rounded-xl border border-slate-200 font-numeric" />
              </div>
              <button type="submit" disabled={uploadingDocs} className="w-full py-2.5 rounded-xl bg-[#0B4D2C] text-white font-bold cursor-pointer">
                {uploadingDocs ? (isBangla ? 'আপলোড হচ্ছে...' : 'Uploading...') : isBangla ? 'সংরক্ষণ করুন' : 'Save'}
              </button>
            </form>
          </AppModal>
        </div>
      )}
    </DashboardShell>
  );
}
