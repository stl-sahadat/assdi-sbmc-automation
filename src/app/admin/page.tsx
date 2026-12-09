'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, ReferenceLine } from 'recharts';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { SpotlightCard } from '@/components/ui/SpotlightCard';
import { BrandedDateRangePicker } from '@/components/ui/BrandedCalendar';
import { Iconly3DBadge, IconlyVector } from '@/components/icons/IconlyPro';
import { useLanguage } from '@/contexts/LanguageContext';

export default function AdminDashboardPage() {
  const { isBangla, d } = useLanguage();
  const [data, setData] = useState<any>(null);
  const [startDate, setStartDate] = useState<string | null>(null);
  const [endDate, setEndDate] = useState<string | null>(null);

  useEffect(() => {
    const qs = new URLSearchParams();
    if (startDate) {
      qs.set('from', startDate);
      qs.set('to', endDate || startDate);
    }
    const qStr = qs.toString();
    fetch(`/api/v1/dashboard${qStr ? `?${qStr}` : ''}`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => setData(j));
  }, [startDate, endDate]);

  const kpis = data?.kpis || {};
  const todayAtt = kpis.todayAttendance || { present: 0, late: 0, absent: 0, excused: 0, sick: 0 };
  const speakingProg = kpis.speakingProgress || {
    totalStudents: 0,
    submittedStudents: 0,
    totalVideos: 0,
    evaluatedCount: 0,
    pendingReviewCount: 0,
    submissionPercent: 0,
    evaluatedPercent: 0,
  };

  const rawChartItems = (data?.subjectUnderstandingSummary || []).filter((s: any) => s.responsesCount > 0);
  const chartData = rawChartItems.map((s: any, idx: number) => {
    const val = Number(s.averagePercent ?? 0);
    const prevVal = idx > 0 ? Number(rawChartItems[idx - 1]?.averagePercent ?? val) : val;
    const delta = Math.round((val - prevVal) * 10) / 10;
    const labelSource = isBangla ? s.subjectNameBn || s.subjectName : s.subjectName;
    const shortName = String(labelSource || '').split('(')[0].trim().split(' ').slice(0, 2).join(' ');
    return {
      name: shortName,
      fullName: labelSource,
      understanding: val,
      responses: s.responsesCount,
      delta,
    };
  });

  const marketStats = (() => {
    if (chartData.length === 0) return { avg: 0, high: 0, low: 0, lastDelta: 0 };
    const vals = chartData.map((c: any) => c.understanding);
    const avg = Math.round((vals.reduce((a: number, b: number) => a + b, 0) / vals.length) * 10) / 10;
    const high = Math.max(...vals);
    const low = Math.min(...vals);
    const lastDelta = chartData[chartData.length - 1]?.delta ?? 0;
    return { avg, high, low, lastDelta };
  })();

  const urgentTasks = [
    {
      href: '/admin/feedback',
      count: Number(kpis.overdueQuestions || 0),
      labelBn: '২৪ ঘণ্টার বেশি উত্তরহীন প্রশ্ন (জরুরি)',
      labelEn: 'Overdue Questions (>24h)',
      tone: 'rose',
    },
    {
      href: '/admin/feedback',
      count: Number(kpis.openQuestions || 0),
      labelBn: 'অমীমাংসিত শিক্ষার্থী প্রশ্ন',
      labelEn: 'Open Student Questions',
      tone: 'amber',
    },
    {
      href: '/admin/routines',
      count: Number(kpis.pendingRoutineApprovals || 0),
      labelBn: 'রুটিন অনুমোদন বাকি (২-ধাপ)',
      labelEn: 'Pending Routine Approvals',
      tone: 'amber',
    },
    {
      href: '/admin/examinations',
      count: Number(kpis.pendingResultApprovals || 0),
      labelBn: 'পরীক্ষার রেজাল্ট অনুমোদন বাকি',
      labelEn: 'Pending Result Approvals',
      tone: 'amber',
    },
    {
      href: '/admin/leave',
      count: Number(kpis.pendingLeaves || 0),
      labelBn: 'অপেক্ষমাণ ছুটির আবেদন',
      labelEn: 'Pending Leave Applications',
      tone: 'sky',
    },
    {
      href: '/admin/speaking-videos',
      count: Number(kpis.speakingVideosPending || 0),
      labelBn: 'রিভিউ বাকি অ্যাসাইনমেন্ট',
      labelEn: 'Assignments Pending Review',
      tone: 'sky',
    },
    {
      href: '/admin/residential',
      count: Number(kpis.maintenancePending || 0),
      labelBn: 'আবাসিক মেইনটেন্যান্স অনুরোধ',
      labelEn: 'Pending Hostel Maintenance',
      tone: 'amber',
    },
  ];

  const activeUrgentTasks = urgentTasks.filter((t) => t.count > 0);

  return (
    <DashboardShell>
      <div className="space-y-5">
        {/* Compact Date-Range Calendar Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-bold text-slate-600 dark:text-slate-300">
            {startDate
              ? isBangla
                ? 'নির্বাচিত তারিখের পরিসংখ্যান প্রদর্শিত হচ্ছে'
                : 'Showing statistics for selected date range'
              : isBangla
              ? 'কেন্দ্রীয় কমান্ড ড্যাশবোর্ড'
              : 'Command Dashboard'}
          </div>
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
        </div>

        {/* Live 6 Clickable KPI Shortcut Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
          <Link href="/admin/batches" className="block group">
            <SpotlightCard className="p-4 h-full transition-all group-hover:border-[#0B4D2C] group-hover:-translate-y-0.5 cursor-pointer">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold">
                    {isBangla ? 'সক্রিয় শিক্ষার্থী' : 'Active Students'}
                  </p>
                  <p className="text-2xl font-bold font-numeric mt-1 dark:text-white">{d(kpis.totalStudents || 0)}</p>
                </div>
                <Iconly3DBadge name="users" tone="emerald" size="sm" />
              </div>
            </SpotlightCard>
          </Link>

          <Link href="/admin/batches" className="block group">
            <SpotlightCard className="p-4 h-full transition-all group-hover:border-[#0B4D2C] group-hover:-translate-y-0.5 cursor-pointer">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold">
                    {isBangla ? 'সক্রিয় ব্যাচ' : 'Active Batches'}
                  </p>
                  <p className="text-2xl font-bold font-numeric mt-1 dark:text-white">
                    {d(kpis.activeBatches || 0)} / {d(kpis.totalBatches || 0)}
                  </p>
                </div>
                <Iconly3DBadge name="category" tone="navy" size="sm" />
              </div>
            </SpotlightCard>
          </Link>

          <Link href="/admin/teachers" className="block group">
            <SpotlightCard className="p-4 h-full transition-all group-hover:border-[#0B4D2C] group-hover:-translate-y-0.5 cursor-pointer">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold">
                    {isBangla ? 'মোট শিক্ষক' : 'SBMC Teachers'}
                  </p>
                  <p className="text-2xl font-bold font-numeric mt-1 dark:text-white">{d(kpis.totalTeachers || 0)}</p>
                </div>
                <Iconly3DBadge name="user" tone="sky" size="sm" />
              </div>
            </SpotlightCard>
          </Link>

          <Link href="/admin/attendance" className="block group">
            <SpotlightCard className="p-4 h-full transition-all group-hover:border-[#0B4D2C] group-hover:-translate-y-0.5 cursor-pointer">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold">
                    {isBangla ? 'গড় উপস্থিতি' : 'Attendance Rate'}
                  </p>
                  <p className="text-2xl font-bold font-numeric mt-1 dark:text-white">
                    {d(kpis.overallAttendanceRate || 0)}%
                  </p>
                </div>
                <Iconly3DBadge name="tick" tone="emerald" size="sm" />
              </div>
            </SpotlightCard>
          </Link>

          <Link href="/admin/feedback" className="block group">
            <SpotlightCard className="p-4 h-full transition-all group-hover:border-[#0B4D2C] group-hover:-translate-y-0.5 cursor-pointer">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold">
                    {isBangla ? 'অমীমাংসিত প্রশ্ন' : 'Open Questions'}
                  </p>
                  <p className="text-2xl font-bold font-numeric text-rose-600 dark:text-rose-400 mt-1">
                    {d(kpis.openQuestions || 0)}
                  </p>
                  {Number(kpis.overdueQuestions || 0) > 0 && (
                    <p className="text-[10px] font-semibold text-rose-500 dark:text-rose-300">
                      {isBangla ? `জরুরি: ${d(kpis.overdueQuestions)}টি` : `Overdue: ${kpis.overdueQuestions}`}
                    </p>
                  )}
                </div>
                <Iconly3DBadge name="chat" tone="rose" size="sm" />
              </div>
            </SpotlightCard>
          </Link>

          <Link href="/admin/residential" className="block group">
            <SpotlightCard className="p-4 h-full transition-all group-hover:border-[#0B4D2C] group-hover:-translate-y-0.5 cursor-pointer">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold">
                    {isBangla ? 'আবাসিক সিট' : 'Hostel Seats'}
                  </p>
                  <p className="text-2xl font-bold font-numeric mt-1 dark:text-white">
                    {d(kpis.occupiedSeats || 0)} / {d(kpis.totalSeats || 0)}
                  </p>
                </div>
                <Iconly3DBadge name="building" tone="amber" size="sm" />
              </div>
            </SpotlightCard>
          </Link>
        </div>

        {/* Main Command Center: Understanding Chart + Today's Classes Card + Urgent To-Do + Speaking Video Progress */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left Column: Subject Understanding Chart & Today's Classes Snapshot */}
          <div className="lg:col-span-7 space-y-5">
            <div className="glass-3d-bento rounded-[26px] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    {isBangla ? 'বিষয়ভিত্তিক পাঠ বোঝার হার (%)' : 'Subject-Wise Lesson Understanding (%)'}
                  </h2>
                  {chartData.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 mt-1.5 text-[11px] font-bold font-numeric">
                      <span className="px-2 py-0.5 rounded-md bg-[#EAF7EE] text-[#0B4D2C] border border-[#CDEED8]">
                        {isBangla ? `গড়: ${d(marketStats.avg)}%` : `Avg: ${marketStats.avg}%`}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-md border ${
                          marketStats.lastDelta >= 0
                            ? 'bg-emerald-50 text-[#13884D] border-emerald-200'
                            : 'bg-rose-50 text-rose-700 border-rose-200'
                        }`}
                      >
                        {marketStats.lastDelta >= 0 ? '▲' : '▼'} {marketStats.lastDelta >= 0 ? '+' : ''}
                        {d(marketStats.lastDelta)}%
                      </span>
                      <span className="text-slate-500">
                        {isBangla
                          ? `সর্বোচ্চ: ${d(marketStats.high)}% · সর্বনিম্ন: ${d(marketStats.low)}%`
                          : `High: ${marketStats.high}% · Low: ${marketStats.low}%`}
                      </span>
                    </div>
                  )}
                </div>
                <Link href="/admin/feedback" className="text-xs font-bold text-[#13884D] dark:text-emerald-300 hover:underline shrink-0">
                  {isBangla ? 'বিস্তারিত মনিটর' : 'Open Feedback Hub'}
                </Link>
              </div>
              <div className="h-64 w-full">
                {chartData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={chartData} margin={{ top: 14, right: 14, left: -14, bottom: 20 }}>
                      <defs>
                        <linearGradient id="tradingEmeraldFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#13884D" stopOpacity={0.42} />
                          <stop offset="75%" stopColor="#10B981" stopOpacity={0.12} />
                          <stop offset="100%" stopColor="#10B981" stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 4" stroke="rgba(16, 185, 129, 0.16)" />
                      <XAxis
                        dataKey="name"
                        interval={0}
                        angle={-14}
                        textAnchor="end"
                        height={52}
                        tick={{ fontSize: 10.5, fill: '#475569', fontWeight: 600 }}
                        axisLine={{ stroke: '#CDEED8' }}
                        tickLine={false}
                      />
                      <YAxis
                        domain={[0, 100]}
                        tick={{ fontSize: 11, fill: '#475569' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <ReferenceLine
                        y={50}
                        stroke="#F43F5E"
                        strokeDasharray="4 4"
                        strokeOpacity={0.65}
                      />
                      <Tooltip
                        content={({ active, payload }) => {
                          if (!active || !payload?.length) return null;
                          const item = payload[0]?.payload;
                          return (
                            <div className="rounded-xl bg-[#06381F] text-white px-3.5 py-2.5 text-xs shadow-xl border border-emerald-400/30 space-y-0.5">
                              <p className="font-bold text-emerald-100">{item.fullName}</p>
                              <div className="flex items-center gap-2 font-numeric">
                                <span className="text-base font-black text-white">{d(item.understanding)}%</span>
                                <span className={item.delta >= 0 ? 'text-emerald-300 font-bold' : 'text-rose-300 font-bold'}>
                                  {item.delta >= 0 ? '▲' : '▼'} {item.delta >= 0 ? '+' : ''}{d(item.delta)}%
                                </span>
                              </div>
                              <p className="text-[10.5px] text-emerald-200/80">
                                {isBangla ? `মতামত: ${d(item.responses)} জন` : `Responses: ${item.responses}`}
                              </p>
                            </div>
                          );
                        }}
                      />
                      <Area
                        type="linear"
                        dataKey="understanding"
                        stroke="#0B4D2C"
                        strokeWidth={2.6}
                        fill="url(#tradingEmeraldFill)"
                        dot={{ r: 4, fill: '#FFFFFF', stroke: '#13884D', strokeWidth: 2.2 }}
                        activeDot={{ r: 6, fill: '#13884D', stroke: '#FFFFFF', strokeWidth: 2 }}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-sm text-slate-500 glass-emerald-card-subtle rounded-xl">
                    {isBangla ? 'এখনও কোনো পাঠ বোঝার তথ্য পাওয়া যায়নি।' : 'No lesson understanding records yet.'}
                  </div>
                )}
              </div>
            </div>

            {/* Today's Classes & Attendance Direct Card -> /admin/attendance */}
            <Link
              href="/admin/attendance"
              className="block glass-3d-bento rounded-[26px] p-5 hover:border-[#0B4D2C] transition group"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white group-hover:text-[#0B4D2C] transition-colors">
                    {isBangla ? 'আজকের ক্লাস এবং উপস্থিতি বিস্তারিত' : "Today's Classes & Attendance Details"}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {isBangla
                      ? 'উপস্থিত, দেরি, অনুপস্থিত ও অসুস্থ/ছুটিতে থাকা সব ছাত্রের তালিকা দেখতে ক্লিক করুন'
                      : 'Click to inspect Present, Late, Absent & Sick/Leave details for every student'}
                  </p>
                </div>
                <span className="text-xs font-extrabold text-[#0B4D2C] dark:text-emerald-300 shrink-0">
                  {isBangla ? 'বিস্তারিত দেখুন →' : 'View Roster →'}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                <div className="p-3 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200/70">
                  <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block">
                    {isBangla ? 'আজকের ক্লাস (সম্পন্ন / বাকি)' : 'Classes (Done / Left)'}
                  </span>
                  <span className="text-base font-black font-numeric text-[#0B4D2C] dark:text-emerald-200 mt-0.5 block">
                    {d(kpis.todayCompletedSessions || 0)} / {d(kpis.todayRemainingSessions || 0)}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-white/90 dark:bg-slate-900 border border-emerald-200/70">
                  <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block">
                    {isBangla ? 'আজ উপস্থিত' : 'Present Today'}
                  </span>
                  <span className="text-base font-black font-numeric text-[#0B4D2C] dark:text-emerald-300 mt-0.5 block">
                    {d(todayAtt.present + todayAtt.late)}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-rose-50/70 dark:bg-rose-950/20 border border-rose-200/70">
                  <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block">
                    {isBangla ? 'আজ অনুপস্থিত' : 'Absent Today'}
                  </span>
                  <span className="text-base font-black font-numeric text-rose-700 dark:text-rose-300 mt-0.5 block">
                    {d(todayAtt.absent)}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-sky-50/70 dark:bg-sky-950/20 border border-sky-200/70">
                  <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block">
                    {isBangla ? 'অসুস্থ / ছুটি' : 'Sick / Leave'}
                  </span>
                  <span className="text-base font-black font-numeric text-sky-800 dark:text-sky-200 mt-0.5 block">
                    {d(todayAtt.excused)}
                  </span>
                </div>
              </div>
            </Link>
          </div>

          {/* Right Column: Urgent To-Do List + Speaking Video Progress */}
          <div className="lg:col-span-5 space-y-5">
            {/* Urgent Administrative To-Do List */}
            <div className="glass-3d-bento rounded-[26px] p-5 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  {isBangla ? 'জরুরি প্রশাসনিক কাজের তালিকা' : 'Urgent Administrative To-Do'}
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold font-numeric bg-emerald-50 text-[#0B4D2C] border border-emerald-200">
                  {isBangla ? `${d(activeUrgentTasks.length)}টি জরুরি` : `${activeUrgentTasks.length} Urgent`}
                </span>
              </div>

              {activeUrgentTasks.length === 0 ? (
                <div className="p-4 rounded-2xl glass-emerald-card-subtle border border-emerald-200/80 text-xs space-y-2">
                  <p className="font-bold text-[#0B4D2C] dark:text-emerald-300">
                    {isBangla
                      ? 'এই মুহূর্তে কোনো জরুরি বা পেন্ডিং অনুমোদন বাকি নেই।'
                      : 'All administrative queues and approvals are clear right now.'}
                  </p>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {urgentTasks.slice(0, 4).map((t) => (
                      <Link
                        key={t.labelEn}
                        href={t.href}
                        className="px-2.5 py-1 rounded-xl bg-white/90 dark:bg-slate-900 border border-emerald-200/70 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:border-[#0B4D2C] transition"
                      >
                        {isBangla ? t.labelBn : t.labelEn} →
                      </Link>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="space-y-2 text-xs">
                  {activeUrgentTasks.map((t) => (
                    <Link
                      key={t.labelEn}
                      href={t.href}
                      className="px-3.5 py-2.5 rounded-xl glass-emerald-card-subtle hover:border-[#0B4D2C] transition flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <IconlyVector name="tick" size={16} className="text-[#0B4D2C] shrink-0" />
                        <span className="font-bold text-slate-800 dark:text-slate-100 truncate">
                          {isBangla ? t.labelBn : t.labelEn}
                        </span>
                      </div>
                      <span
                        className={`px-2.5 py-0.5 rounded-full font-numeric text-[11px] font-extrabold shrink-0 ${
                          t.tone === 'rose'
                            ? 'bg-rose-600 text-white'
                            : t.tone === 'amber'
                            ? 'bg-amber-100 text-amber-900 border border-amber-200'
                            : 'bg-[#0B4D2C] text-white'
                        }`}
                      >
                        {d(t.count)}
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </div>

            {/* Assignments Progress Card -> /admin/speaking-videos */}
            <Link
              href="/admin/speaking-videos"
              className="block glass-3d-bento rounded-[26px] p-5 space-y-3.5 hover:border-[#0B4D2C] transition group"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white group-hover:text-[#0B4D2C] transition-colors">
                    {isBangla ? 'অ্যাসাইনমেন্ট অগ্রগতি' : 'Assignment Progress'}
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {isBangla ? 'গ্রুপ ও ব্যাচভিত্তিক অ্যাসাইনমেন্ট জমার % এবং মূল্যায়ন দেখতে ক্লিক করুন' : 'Click for batch & group assignment progress'}
                  </p>
                </div>
                <span className="text-xs font-extrabold text-[#0B4D2C] dark:text-emerald-300 shrink-0">
                  {isBangla ? 'বিস্তারিত →' : 'Details →'}
                </span>
              </div>

              <div className="space-y-2.5 text-xs">
                <div className="space-y-1">
                  <div className="flex items-center justify-between font-bold">
                    <span className="text-slate-700 dark:text-slate-200">
                      {isBangla
                        ? `অ্যাসাইনমেন্ট জমা (${d(speakingProg.submittedStudents)} / ${d(speakingProg.totalStudents)} জন)`
                        : `Submitted (${speakingProg.submittedStudents} / ${speakingProg.totalStudents})`}
                    </span>
                    <span className="font-numeric text-[#0B4D2C] dark:text-emerald-300">
                      {d(speakingProg.submissionPercent)}%
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-emerald-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#0B4D2C] to-[#13884D] transition-all duration-300"
                      style={{ width: `${speakingProg.submissionPercent}%` }}
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between font-bold">
                    <span className="text-slate-700 dark:text-slate-200">
                      {isBangla
                        ? `মূল্যায়ন সম্পন্ন (${d(speakingProg.evaluatedCount)} / ${d(speakingProg.totalVideos)}টি)`
                        : `Evaluated (${speakingProg.evaluatedCount} / ${speakingProg.totalVideos})`}
                    </span>
                    <span className="font-numeric text-sky-800 dark:text-sky-300">
                      {d(speakingProg.evaluatedPercent)}%
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-sky-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-sky-600 to-teal-500 transition-all duration-300"
                      style={{ width: `${speakingProg.evaluatedPercent}%` }}
                    />
                  </div>
                </div>
              </div>
            </Link>
          </div>
        </div>
      </div>
    </DashboardShell>
  );
}
