'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { Iconly3DNavIcon } from '@/components/icons/Iconly3DNavIcon';
import { SpotlightCard } from '@/components/ui/SpotlightCard';
import { BrandedDateRangePicker } from '@/components/ui/BrandedCalendar';
import { useLanguage } from '@/contexts/LanguageContext';

export default function AdminAnalyticsPage() {
  const { isBangla, d } = useLanguage();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [startDate, setStartDate] = useState<string | null>(null);
  const [endDate, setEndDate] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    const qs = new URLSearchParams();
    if (startDate) {
      qs.set('from', startDate);
      qs.set('to', endDate || startDate);
    }
    const qStr = qs.toString();
    fetch(`/api/v1/analytics${qStr ? `?${qStr}` : ''}`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => setData(j))
      .finally(() => setLoading(false));
  }, [startDate, endDate]);

  const ov = data?.overview || {};
  const att = data?.attendance || {};
  const groups = data?.groups || {};
  const docs = data?.documents || {};
  const und = data?.understanding || {};
  const qs = data?.questions || {};
  const sp = data?.speaking || {};
  const res = data?.residential || {};
  const le = data?.leaveAndExams || {};

  const batchAndTrackChart = [
    ...(groups.rollBatches || []).map((rb: any) => ({ name: rb.label, count: rb.count })),
    ...(groups.tracks || []).map((t: any) => ({ name: t.label, count: t.count })),
  ];

  const attendanceStatusChart = [
    { name: isBangla ? 'উপস্থিত' : 'Present', count: att.presentCount || 0 },
    { name: isBangla ? 'বিলম্ব' : 'Late', count: att.lateCount || 0 },
    { name: isBangla ? 'অনুপস্থিত' : 'Absent', count: att.absentCount || 0 },
    { name: isBangla ? 'ছুটি/অসুস্থ' : 'Excused', count: att.excusedCount || 0 },
  ];

  const kpiCards = [
    {
      href: '/admin/attendance',
      label: isBangla ? 'গড় উপস্থিতির হার' : 'Attendance Rate',
      value: `${d(ov.overallAttendanceRate || 0)}%`,
      sub: isBangla
        ? `উপস্থিত রেকর্ড: ${d(att.presentCount || 0)}টি`
        : `Present records: ${att.presentCount || 0}`,
      tone: 'emerald',
    },
    {
      href: '/admin/feedback',
      label: isBangla ? 'গড় ক্লাস বোঝার হার' : 'Avg Understanding',
      value: `${d(ov.overallUnderstandingAvg || 0)}%`,
      sub: isBangla
        ? `কম বোঝা (<${d(und.lowThreshold || 50)}%): ${d(und.lowUnderstandingStudentsCount || 0)} জন`
        : `Low (<${und.lowThreshold || 50}%): ${und.lowUnderstandingStudentsCount || 0}`,
      tone: 'sky',
    },
    {
      href: '/admin/registered-students',
      label: isBangla ? 'নিবন্ধিত শিক্ষার্থী' : 'Registered Rate',
      value: `${d(ov.registeredCount || 0)} / ${d(ov.totalStudents || 0)}`,
      sub: isBangla
        ? `অনিবন্ধিত: ${d(ov.unregisteredCount || 0)} জন`
        : `Unregistered: ${ov.unregisteredCount || 0}`,
      tone: 'emerald',
    },
    {
      href: '/admin/speaking-videos',
      label: isBangla ? 'অ্যাসাইনমেন্ট জমার হার' : 'Assignment Submission Rate',
      value: `${d(ov.speakingSubmissionRate || 0)}%`,
      sub: isBangla
        ? `জমা: ${d(sp.submittedStudents || 0)} | মূল্যায়িত: ${d(sp.evaluatedCount || 0)}`
        : `Submitted: ${sp.submittedStudents || 0} | Reviewed: ${sp.evaluatedCount || 0}`,
      tone: 'sky',
    },
    {
      href: '/admin/feedback',
      label: isBangla ? 'প্রশ্ন সমাধানের হার' : 'Question Resolution',
      value: `${d(ov.questionResolutionRate || 0)}%`,
      sub: isBangla
        ? `অমীমাংসিত: ${d(qs.openQuestions || 0)} | জরুরি: ${d(qs.overdueQuestions || 0)}`
        : `Open: ${qs.openQuestions || 0} | Overdue: ${qs.overdueQuestions || 0}`,
      tone: 'amber',
    },
    {
      href: '/admin/residential',
      label: isBangla ? 'আবাসিক সিট ব্যবহার' : 'Hostel Occupancy',
      value: `${d(ov.hostelOccupancyRate || 0)}%`,
      sub: isBangla
        ? `বরাদ্দ: ${d(res.occupiedSeats || 0)} / ${d(res.totalSeats || 0)}`
        : `Occupied: ${res.occupiedSeats || 0} / ${res.totalSeats || 0}`,
      tone: 'amber',
    },
  ];

  return (
    <DashboardShell>
      <div className="space-y-5">
        {/* Header */}
        <div className="glass-3d-bento rounded-[26px] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <Iconly3DNavIcon name="chart" isActive size={40} />
            <div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-white">
                {isBangla ? 'সামগ্রিক অ্যানালিটিক্স ও পরিসংখ্যান' : 'Comprehensive System Analytics'}
              </h1>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {isBangla
                  ? 'উপস্থিতির হার, ব্যাচ-গ্রুপ বণ্টন, পাঠ বোঝার হার, ডকুমেন্ট, ক্লাসরুম ও সব মডিউলের লাইভ বিশ্লেষণ'
                  : 'Unified live analytics for attendance, batches, lesson understanding, documents, rooms, and all workflow modules'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <BrandedDateRangePicker
              startDate={startDate}
              endDate={endDate}
              onChange={(s, e) => {
                setStartDate(s);
                setEndDate(e);
              }}
              placeholderBn="তারিখ / সময়সীমা নির্বাচন করুন"
              placeholderEn="Select Date / Range"
            />
            {startDate && (
              <button
                type="button"
                onClick={() => {
                  setStartDate(null);
                  setEndDate(null);
                }}
                className="px-3 py-2 rounded-xl bg-white border border-emerald-200 text-[#0B4D2C] text-xs font-bold hover:bg-emerald-50 cursor-pointer"
              >
                {isBangla ? 'ফিল্টার সরান' : 'Clear Filter'}
              </button>
            )}
            <Link
              href="/admin/reports"
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#0B4D2C] to-[#13884D] text-white text-xs font-bold hover:opacity-95 shadow-sm shrink-0 text-center"
            >
              {isBangla ? 'বিস্তারিত রিপোর্ট ও এক্সপোর্ট →' : 'Reports & Export →'}
            </Link>
          </div>
        </div>

        {loading ? (
          <div className="glass-3d-bento rounded-3xl p-10 text-center text-xs font-semibold text-slate-500">
            {isBangla ? 'অ্যানালিটিক্স ডেটা লোড হচ্ছে...' : 'Loading analytics...'}
          </div>
        ) : (
          <>
            {/* Top 6 KPI Spotlight Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
              {kpiCards.map((card) => (
                <Link key={card.label} href={card.href} className="block group">
                  <SpotlightCard className="p-4 h-full transition-all group-hover:border-[#0B4D2C] group-hover:-translate-y-0.5 cursor-pointer space-y-1">
                    <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block">
                      {card.label}
                    </span>
                    <div className="text-2xl font-black font-numeric text-slate-900 dark:text-white">
                      {card.value}
                    </div>
                    <span className="text-[10.5px] font-semibold text-[#0B4D2C] dark:text-emerald-300 block">
                      {card.sub}
                    </span>
                  </SpotlightCard>
                </Link>
              ))}
            </div>

            {/* Charts Row: Batch/Group Breakdown + Attendance Breakdown */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-7 glass-3d-bento rounded-[26px] p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    {isBangla ? 'ব্যাচ ও ট্রেড গ্রুপ অনুযায়ী শিক্ষার্থী সংখ্যা' : 'Student Distribution by Batch & Trade Group'}
                  </h2>
                  <Link href="/admin/batches" className="text-xs font-bold text-[#0B4D2C] hover:underline">
                    {isBangla ? 'ব্যাচ দেখুন →' : 'Batches →'}
                  </Link>
                </div>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={batchAndTrackChart} margin={{ top: 10, right: 12, left: -12, bottom: 16 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} />
                      <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                      <Tooltip />
                      <Bar dataKey="count" fill="#0B4D2C" radius={[8, 8, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="lg:col-span-5 glass-3d-bento rounded-[26px] p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    {isBangla ? 'উপস্থিতির বিস্তারিত অনুপাত' : 'Attendance Status Breakdown'}
                  </h2>
                  <Link href="/admin/attendance" className="text-xs font-bold text-[#0B4D2C] hover:underline">
                    {isBangla ? 'হাজিরা দেখুন →' : 'Attendance →'}
                  </Link>
                </div>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={attendanceStatusChart} margin={{ top: 10, right: 12, left: -12, bottom: 16 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} />
                      <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                      <Tooltip />
                      <Bar dataKey="count" fill="#13884D" radius={[8, 8, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            {/* Detailed Live Breakdown Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
              {/* Trade Groups & Dawah */}
              <div className="glass-3d-bento rounded-[24px] p-4 space-y-3 text-xs">
                <h3 className="font-black text-slate-900 dark:text-white">
                  {isBangla ? 'ট্রেড গ্রুপ ও দাওয়াহ বণ্টন' : 'Trade Groups & Dawah'}
                </h3>
                <div className="space-y-1.5">
                  {[...(groups.tracks || []), ...(groups.dawah || [])].map((item: any) => (
                    <div
                      key={item.key}
                      className="flex items-center justify-between px-3 py-2 rounded-xl glass-emerald-card-subtle border border-emerald-200/60"
                    >
                      <span className="font-bold text-slate-800 dark:text-slate-100">{item.label}</span>
                      <span className="font-black font-numeric text-[#0B4D2C] dark:text-emerald-300">
                        {d(item.count)} {isBangla ? 'জন' : ''}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Document Completeness (Step 2) */}
              <div className="glass-3d-bento rounded-[24px] p-4 space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <h3 className="font-black text-slate-900 dark:text-white">
                    {isBangla ? 'ডকুমেন্ট ও প্রোফাইল সম্পূর্ণতা' : 'Document Completeness'}
                  </h3>
                  <Link href="/admin/registered-students" className="text-[11px] font-bold text-[#0B4D2C] hover:underline">
                    {isBangla ? 'তালিকা →' : 'List →'}
                  </Link>
                </div>
                <div className="space-y-2.5">
                  <div className="flex justify-between font-bold">
                    <span>{isBangla ? 'সম্পূর্ণ (ছবি + NID/জন্মনিবন্ধন)' : 'Complete Docs'}</span>
                    <span className="font-numeric text-[#0B4D2C]">{d(docs.completeCount || 0)} {isBangla ? 'জন' : ''}</span>
                  </div>
                  <div className="h-2.5 rounded-full bg-emerald-100 overflow-hidden">
                    <div
                      className="h-full bg-[#0B4D2C] rounded-full transition-all"
                      style={{ width: `${ov.docsCompletionRate || 0}%` }}
                    />
                  </div>
                  <div className="p-2.5 rounded-xl bg-rose-50/80 border border-rose-200/70 flex justify-between font-bold text-rose-800">
                    <span>{isBangla ? 'ডকুমেন্ট জমা বাকি' : 'Missing Docs'}</span>
                    <span className="font-numeric">{d(docs.missingCount || 0)} {isBangla ? 'জন' : ''}</span>
                  </div>
                </div>
              </div>

              {/* Understanding & Questions (Step 4) */}
              <div className="glass-3d-bento rounded-[24px] p-4 space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <h3 className="font-black text-slate-900 dark:text-white">
                    {isBangla ? 'বোঝার হার ও প্রশ্নোত্তর' : 'Understanding & Questions'}
                  </h3>
                  <Link href="/admin/feedback" className="text-[11px] font-bold text-[#0B4D2C] hover:underline">
                    {isBangla ? 'মনিটর →' : 'Monitor →'}
                  </Link>
                </div>
                <div className="space-y-2">
                  <div className="p-2.5 rounded-xl glass-emerald-card-subtle flex justify-between font-bold">
                    <span>{isBangla ? 'মোট ফিডব্যাক জমা' : 'Total Feedbacks'}</span>
                    <span className="font-numeric">{d(und.responsesCount || 0)}</span>
                  </div>
                  <div className="p-2.5 rounded-xl glass-emerald-card-subtle flex justify-between font-bold">
                    <span>{isBangla ? 'অপেক্ষমাণ / সময়োত্তীর্ণ প্রশ্ন' : 'Open / Overdue Qs'}</span>
                    <span className="font-numeric text-rose-700">
                      {d(qs.openQuestions || 0)} / {d(qs.overdueQuestions || 0)}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-xl glass-emerald-card-subtle flex justify-between font-bold">
                    <span>{isBangla ? 'কম হাজিরা (<৭৫%)' : 'Low Attendance (<75%)'}</span>
                    <span className="font-numeric">{d(att.lowAttendanceStudentsCount || 0)} {isBangla ? 'জন' : ''}</span>
                  </div>
                </div>
              </div>

              {/* Leave, Exams & Teachers (Steps 4, 6, 7) */}
              <div className="glass-3d-bento rounded-[24px] p-4 space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <h3 className="font-black text-slate-900 dark:text-white">
                    {isBangla ? 'শিক্ষক, ছুটি ও পরীক্ষা' : 'Teachers, Leave & Exams'}
                  </h3>
                  <Link href="/admin/examinations" className="text-[11px] font-bold text-[#0B4D2C] hover:underline">
                    {isBangla ? 'বিস্তারিত →' : 'Details →'}
                  </Link>
                </div>
                <div className="space-y-2">
                  <div className="p-2.5 rounded-xl glass-emerald-card-subtle flex justify-between font-bold">
                    <span>{isBangla ? 'সক্রিয় শিক্ষক' : 'Active Teachers'}</span>
                    <span className="font-numeric">{d(ov.teachersCount || 0)} {isBangla ? 'জন' : ''}</span>
                  </div>
                  <div className="p-2.5 rounded-xl glass-emerald-card-subtle flex justify-between font-bold">
                    <span>{isBangla ? 'ছুটি (পেন্ডিং / অনুমোদিত)' : 'Leaves (Pending / Approved)'}</span>
                    <span className="font-numeric">
                      {d(le.pendingLeaves || 0)} / {d(le.approvedLeaves || 0)}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-xl glass-emerald-card-subtle flex justify-between font-bold">
                    <span>{isBangla ? 'পরীক্ষা ও প্রকাশিত ফল' : 'Exams / Published Results'}</span>
                    <span className="font-numeric">
                      {d(le.examsCount || 0)} / {d(le.publishedResultsCount || 0)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </DashboardShell>
  );
}
