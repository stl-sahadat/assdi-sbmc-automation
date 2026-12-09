'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, ReferenceLine } from 'recharts';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { AppModal } from '@/components/ui/AppModal';
import { useLanguage } from '@/contexts/LanguageContext';
import { DEFAULT_TEACHER_MENU_ITEMS, getOrderedTeacherMenu, TEACHER_MENU_EVENT, TeacherMenuBoxItem } from '@/lib/teacher-menu';
import toast from 'react-hot-toast';

export default function TeacherDashboardPage() {
  const { isBangla, d } = useLanguage();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [showTodayModal, setShowTodayModal] = useState(false);
  const [timerBusyId, setTimerBusyId] = useState<string | null>(null);
  const [menuBoxes, setMenuBoxes] = useState<TeacherMenuBoxItem[]>(DEFAULT_TEACHER_MENU_ITEMS);

  const loadDashboard = async () => {
    try {
      const res = await fetch('/api/v1/dashboard', { cache: 'no-store' });
      if (res.ok) setData(await res.json());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
    setMenuBoxes(getOrderedTeacherMenu());
    const onOrderChange = () => setMenuBoxes(getOrderedTeacherMenu());
    window.addEventListener(TEACHER_MENU_EVENT, onOrderChange);
    return () => window.removeEventListener(TEACHER_MENU_EVENT, onOrderChange);
  }, []);

  const handleSessionTimer = async (sessionId: string, action: 'start_class' | 'finish_class') => {
    setTimerBusyId(sessionId);
    try {
      const res = await fetch('/api/v1/routines', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, sessionId }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || 'Failed');
        return;
      }
      toast.success(
        action === 'start_class'
          ? isBangla ? 'ক্লাস শুরু হয়েছে!' : 'Class started!'
          : isBangla ? `ক্লাস সমাপ্ত! (${d(json.session?.actualDurationMinutes || 0)} মিনিট)` : 'Class finished!'
      );
      await loadDashboard();
    } finally {
      setTimerBusyId(null);
    }
  };

  const todaySessions = data?.todaySessions || [];
  const openQuestions = data?.kpis?.openQuestions || 0;
  const pendingLeaves = data?.teacherPendingLeavesCount ?? 0;

  return (
    <DashboardShell>
      <div className="space-y-5 max-w-6xl mx-auto">
          {/* MOBILE VIEW: Keep exact 3-box summary + 2-column Bento Menu */}
          <div className="lg:hidden space-y-4">
            <div className="grid grid-cols-3 gap-2 text-center">
              <Link
                href="/teacher/classes?tab=today"
                className="glass-3d-bento rounded-2xl px-2.5 py-2.5 border border-emerald-200 bg-emerald-50/75 hover:bg-emerald-100/80 transition"
              >
                <span className="block text-[10.5px] font-bold text-[#0B4D2C] truncate">
                  {isBangla ? 'আজকের ক্লাস' : "Today's Classes"}
                </span>
                <strong className="block text-base font-black text-[#0B4D2C] font-numeric mt-0.5">
                  {d(todaySessions.length)}
                </strong>
              </Link>
              <Link
                href="/teacher/questions"
                className="glass-3d-bento rounded-2xl px-2.5 py-2.5 border border-amber-200 bg-amber-50/80 hover:bg-amber-100/80 transition"
              >
                <span className="block text-[10.5px] font-bold text-amber-900 truncate">
                  {isBangla ? 'অপেক্ষমাণ প্রশ্ন' : 'Questions'}
                </span>
                <strong className="block text-base font-black text-amber-800 font-numeric mt-0.5">
                  {d(openQuestions)}
                </strong>
              </Link>
              <Link
                href="/teacher/my-leave"
                className="glass-3d-bento rounded-2xl px-2.5 py-2.5 border border-sky-200 bg-sky-50/80 hover:bg-sky-100/80 transition"
              >
                <span className="block text-[10.5px] font-bold text-sky-900 truncate">
                  {isBangla ? 'ছুটির আবেদন' : 'Leaves'}
                </span>
                <strong className="block text-base font-black text-sky-800 font-numeric mt-0.5">
                  {d(pendingLeaves)}
                </strong>
              </Link>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {menuBoxes.map((box) => (
                <Link
                  key={box.href}
                  href={box.href}
                  className="glass-3d-bento rounded-2xl px-3 py-3.5 flex items-center justify-center text-center min-h-[52px] hover:border-emerald-400 hover:bg-white/95 hover:shadow-md active:scale-[0.98] transition-all group"
                >
                  <h2 className="text-[11.5px] font-extrabold text-[#0B4D2C] dark:text-emerald-200 group-hover:text-[#13884D] leading-tight truncate">
                    {isBangla ? box.titleBn : box.titleEn}
                  </h2>
                </Link>
              ))}
            </div>
          </div>

          {/* DESKTOP VIEW: Admin-style Summary Dashboard (Sidebar handles navigation) */}
          <div className="hidden lg:block space-y-5">
            <div className="grid grid-cols-4 gap-3.5">
              <Link href="/teacher/classes?tab=today" className="glass-3d-bento rounded-2xl p-4 hover:border-emerald-400 transition">
                <span className="text-xs font-bold text-slate-500 block">{isBangla ? 'আজকের ক্লাস' : "Today's Classes"}</span>
                <strong className="text-2xl font-black text-[#0B4D2C] font-numeric mt-1 block">{d(todaySessions.length)}</strong>
                <span className="text-[11px] font-semibold text-[#13884D] mt-1 block">{isBangla ? 'সব দেখুন →' : 'View all →'}</span>
              </Link>
              <Link href="/teacher/classes" className="glass-3d-bento rounded-2xl p-4 hover:border-emerald-400 transition">
                <span className="text-xs font-bold text-slate-500 block">{isBangla ? 'মোট শিক্ষার্থী' : 'Assigned Students'}</span>
                <strong className="text-2xl font-black text-[#0B4D2C] font-numeric mt-1 block">{d(data?.assignedStudentsCount || 0)}</strong>
                <span className="text-[11px] font-semibold text-[#13884D] mt-1 block">{isBangla ? 'সম্পন্ন ক্লাস: ' + d(data?.teacherCompletedCount || 0) : 'Completed: ' + (data?.teacherCompletedCount || 0)}</span>
              </Link>
              <Link href="/teacher/questions" className="glass-3d-bento rounded-2xl p-4 hover:border-amber-400 transition">
                <span className="text-xs font-bold text-amber-800 block">{isBangla ? 'অপেক্ষমাণ প্রশ্ন' : 'Pending Questions'}</span>
                <strong className="text-2xl font-black text-amber-700 font-numeric mt-1 block">{d(openQuestions)}</strong>
                <span className="text-[11px] font-semibold text-amber-700 mt-1 block">{isBangla ? 'উত্তর দিন →' : 'Answer →'}</span>
              </Link>
              <Link href="/teacher/assignments" className="glass-3d-bento rounded-2xl p-4 hover:border-sky-400 transition">
                <span className="text-xs font-bold text-sky-900 block">{isBangla ? 'অ্যাসাইনমেন্ট ও ছুটি' : 'Assignments & Leaves'}</span>
                <strong className="text-2xl font-black text-sky-800 font-numeric mt-1 block">{d(data?.teacherAssignmentsCount || 0)}</strong>
                <span className="text-[11px] font-semibold text-sky-700 mt-1 block">{isBangla ? `ছুটি বাকি: ${d(pendingLeaves)}টি` : `Leaves: ${pendingLeaves}`}</span>
              </Link>
            </div>

            {(() => {
              const chartItems = (data?.teacherSubjectSummaries || [])
                .filter((sub: any) => sub.classesCount > 0 || sub.understandingCount > 0)
                .map((sub: any) => ({
                  name: String(isBangla ? sub.nameBn || sub.name : sub.name).slice(0, 18),
                  pct: sub.avgUnderstandingPct ?? 0,
                }));
              if (chartItems.length === 0) return null;
              return (
                <div className="glass-3d-bento rounded-[26px] p-5 space-y-2">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-extrabold text-[#0B4D2C]">
                      {isBangla ? 'বিষয়ভিত্তিক পাঠ বোঝার গ্রাফ (%)' : 'Subject Understanding Trend (%)'}
                    </h2>
                    <span className="text-[11px] font-bold text-[#13884D]">
                      {isBangla ? '৫০% স্ট্যান্ডার্ড লাইনসহ' : 'With 50% benchmark'}
                    </span>
                  </div>
                  <div className="h-52 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={chartItems} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                        <defs>
                          <linearGradient id="teacherChartFill" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#13884D" stopOpacity={0.35} />
                            <stop offset="95%" stopColor="#13884D" stopOpacity={0.02} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#D1FAE5" />
                        <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#0B4D2C' }} />
                        <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#0B4D2C' }} />
                        <Tooltip />
                        <ReferenceLine y={50} stroke="#D97706" strokeDasharray="4 4" />
                        <Area type="monotone" dataKey="pct" stroke="#0B4D2C" strokeWidth={2.5} fill="url(#teacherChartFill)" />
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
                  <Link href="/teacher/attendance" className="text-xs font-bold text-[#13884D] hover:underline">
                    {isBangla ? 'কিউআর হাজিরা →' : 'QR Attendance →'}
                  </Link>
                </div>
                {loading ? (
                  <p className="text-xs text-slate-500 py-6 text-center">{isBangla ? 'লোড হচ্ছে...' : 'Loading...'}</p>
                ) : todaySessions.length === 0 ? (
                  <p className="text-xs text-slate-500 py-6 text-center bg-[#F3F7F5] rounded-xl">
                    {isBangla ? 'আজ আপনার কোনো ক্লাস নির্ধারিত নেই।' : 'No classes scheduled today.'}
                  </p>
                ) : (
                  <div className="space-y-2">
                    {todaySessions.map((s: any) => (
                      <Link
                        key={s.id}
                        href={`/teacher/classes/${s.id}`}
                        className="p-3.5 rounded-2xl bg-[#F3F7F5] border border-emerald-100 hover:border-emerald-400 flex items-center justify-between gap-3 text-xs transition"
                      >
                        <div className="min-w-0">
                          <p className="font-bold text-[#0B4D2C] truncate">
                            {isBangla ? s.subject?.nameBn || s.subject?.name : s.subject?.name}
                          </p>
                          <p className="text-[11px] text-slate-600 font-numeric mt-0.5">
                            {s.startTime} – {s.endTime} • {s.room}
                          </p>
                        </div>
                        <span className="px-2.5 py-1 rounded-lg bg-white border border-emerald-200 text-[#0B4D2C] font-bold shrink-0">
                          {s.classStatus === 'COMPLETED' ? (isBangla ? 'সম্পন্ন' : 'Done') : isBangla ? 'হাজিরা →' : 'Open →'}
                        </span>
                      </Link>
                    ))}
                  </div>
                )}
              </div>

              <div className="col-span-5 glass-3d-bento rounded-[26px] p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-extrabold text-[#0B4D2C]">
                    {isBangla ? 'বিষয়ভিত্তিক পাঠ বোঝার হার' : 'Subject Understanding'}
                  </h2>
                  <Link href="/teacher/understanding" className="text-xs font-bold text-[#13884D] hover:underline">
                    {isBangla ? 'বিস্তারিত →' : 'Details →'}
                  </Link>
                </div>
                {(data?.teacherSubjectSummaries || []).length === 0 ? (
                  <p className="text-xs text-slate-500 py-6 text-center bg-[#F3F7F5] rounded-xl">
                    {isBangla ? 'এখনো কোনো ফিডব্যাক পাওয়া যায়নি।' : 'No understanding data yet.'}
                  </p>
                ) : (
                  <div className="space-y-2">
                    {(data?.teacherSubjectSummaries || [])
                      .filter((sub: any) => sub.classesCount > 0 || sub.understandingCount > 0)
                      .map((sub: any) => (
                        <div key={sub.subjectId} className="p-3 rounded-xl bg-[#F3F7F5] border border-emerald-100 flex items-center justify-between text-xs">
                          <span className="font-bold text-slate-800 truncate">
                            {isBangla ? sub.nameBn || sub.name : sub.name}
                          </span>
                          <span className="font-black font-numeric text-[#0B4D2C] shrink-0">
                            {sub.avgUnderstandingPct !== null && sub.avgUnderstandingPct !== undefined
                              ? `${d(sub.avgUnderstandingPct)}%`
                              : '—'}
                          </span>
                        </div>
                      ))}
                  </div>
                )}
              </div>
            </div>
          </div>
      </div>

      {/* Today's Classes Quick Popup */}
      <AppModal
        open={showTodayModal}
        onClose={() => setShowTodayModal(false)}
        title={isBangla ? 'আজকের ক্লাসসমূহ' : "Today's Classes"}
        subtitle={isBangla ? `মোট ${d(todaySessions.length)}টি নির্ধারিত ক্লাস` : `${todaySessions.length} scheduled classes`}
        maxWidthClass="max-w-lg"
      >
        <div className="space-y-3 text-xs">
          {todaySessions.map((s: any) => {
            const isDone = s.classStatus === 'COMPLETED';
            return (
              <div key={s.id} className="p-3.5 rounded-2xl bg-[#F3F7F5] border border-emerald-100 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-extrabold text-slate-900 text-sm">
                      {isBangla ? s.subject?.nameBn || s.subject?.name : s.subject?.name}
                    </p>
                    <p className="text-[11px] text-slate-600 font-numeric">
                      {s.batch?.name} • {s.startTime} – {s.endTime} • {s.room}
                    </p>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      isDone
                        ? 'bg-emerald-100 text-emerald-800'
                        : s.actualStartedAt
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-white text-slate-600 border border-slate-200'
                    }`}
                  >
                    {isDone
                      ? isBangla ? `সম্পন্ন (${d(s.actualDurationMinutes ?? 0)} মি.)` : `Done (${s.actualDurationMinutes ?? 0}m)`
                      : s.actualStartedAt
                      ? isBangla ? 'চলমান' : 'Live'
                      : isBangla ? 'নির্ধারিত' : 'Scheduled'}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2 pt-1">
                  {!s.actualStartedAt && !isDone && (
                    <button
                      type="button"
                      disabled={timerBusyId === s.id}
                      onClick={() => handleSessionTimer(s.id, 'start_class')}
                      className="px-3 py-1.5 rounded-xl bg-[#0B4D2C] text-white font-bold hover:bg-[#13884D] cursor-pointer"
                    >
                      {isBangla ? 'ক্লাস শুরু করুন' : 'Start Class'}
                    </button>
                  )}
                  {s.actualStartedAt && !s.actualEndedAt && (
                    <button
                      type="button"
                      disabled={timerBusyId === s.id}
                      onClick={() => handleSessionTimer(s.id, 'finish_class')}
                      className="px-3 py-1.5 rounded-xl bg-amber-600 text-white font-bold hover:bg-amber-700 cursor-pointer"
                    >
                      {isBangla ? 'ক্লাস সমাপ্ত করুন' : 'Finish Class'}
                    </button>
                  )}
                  <Link
                    href={`/teacher/attendance?sessionId=${s.id}`}
                    className="px-3 py-1.5 rounded-xl bg-white border border-emerald-300 text-[#0B4D2C] font-bold hover:bg-emerald-50"
                  >
                    {isBangla ? 'কিউআর হাজিরা →' : 'QR Attendance →'}
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      </AppModal>
    </DashboardShell>
  );
}
