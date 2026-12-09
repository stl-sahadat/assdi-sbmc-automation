'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { Iconly3DBadge } from '@/components/icons/IconlyPro';
import { BrandedDatePicker } from '@/components/ui/BrandedCalendar';
import { useLanguage } from '@/contexts/LanguageContext';
import toast from 'react-hot-toast';

export default function StudentScanPage() {
  const { isBangla, d } = useLanguage();
  const [tab, setTab] = useState<'scan' | 'history'>('scan');
  const [submitting, setSubmitting] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [dashData, setDashData] = useState<any>(null);
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const nativeCamInputRef = useRef<HTMLInputElement | null>(null);

  const loadAttendanceData = async () => {
    try {
      const res = await fetch('/api/v1/dashboard', { cache: 'no-store' });
      if (res.ok) setDashData(await res.json());
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadAttendanceData();
  }, []);

  const closeScanner = () => {
    setCameraActive(false);
  };

  // Support Android/iOS browser Back button & gesture to exit full-screen scanner cleanly
  useEffect(() => {
    if (!cameraActive) return;
    window.history.pushState({ qrScanner: true }, '');
    const onPopState = () => {
      setCameraActive(false);
    };
    window.addEventListener('popstate', onPopState);
    return () => {
      window.removeEventListener('popstate', onPopState);
    };
  }, [cameraActive]);

  const submitToken = async (tokenValue: string) => {
    const clean = tokenValue.trim();
    if (!clean || submitting) return;
    setSubmitting(true);
    try {
      const res = await fetch('/api/v1/attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'qr_scan', qrToken: clean }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      toast.success(isBangla ? 'আপনার ক্লাস হাজিরা সফলভাবে রেকর্ড হয়েছে!' : 'Attendance verified and recorded!');
      setCameraActive(false);
      await loadAttendanceData();
    } catch (err: any) {
      toast.error(err.message || (isBangla ? 'কিউআর কোড যাচাই করা যায়নি।' : 'QR verification failed'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenScanner = () => {
    setCameraError('');
    setCameraActive(true);
  };

  const handleNativeCameraFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Read error'));
        reader.readAsDataURL(file);
      });
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Image load error'));
        img.src = dataUrl;
      });
      const maxDim = 1000;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable');
      ctx.drawImage(img, 0, 0, w, h);
      const imgData = ctx.getImageData(0, 0, w, h);
      const code = jsQR(imgData.data, w, h);
      if (code?.data) {
        await submitToken(code.data);
      } else {
        toast.error(isBangla ? 'ছবিতে কোনো স্পষ্ট QR কোড পাওয়া যায়নি। আবার চেষ্টা করুন।' : 'No clear QR code found in image.');
      }
    } catch {
      toast.error(isBangla ? 'QR কোড পড়া যায়নি।' : 'Could not read QR code.');
    }
  };

  useEffect(() => {
    if (!cameraActive) {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      return;
    }

    let cancelled = false;
    let rafId = 0;

    (async () => {
      try {
        if (typeof navigator === 'undefined' || typeof navigator.mediaDevices?.getUserMedia !== 'function') {
          setCameraError(
            isBangla
              ? 'লাইভ ক্যামেরা স্ক্যানারের জন্য HTTPS অথবা localhost প্রয়োজন। নিচের বাটন থেকে ছবি তুলেও স্ক্যান করতে পারবেন।'
              : 'Live camera scanner requires HTTPS or localhost. You can also capture a photo below.'
          );
          return;
        }
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }

        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');

        const tick = () => {
          if (cancelled || !videoRef.current) return;
          const video = videoRef.current;
          if (video.readyState === video.HAVE_ENOUGH_DATA && ctx && video.videoWidth > 0) {
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const code = jsQR(imgData.data, canvas.width, canvas.height);
            if (code?.data) {
              submitToken(code.data);
              return;
            }
          }
          rafId = requestAnimationFrame(tick);
        };
        rafId = requestAnimationFrame(tick);
      } catch {
        setCameraError(
          isBangla
            ? 'ক্যামেরার অনুমতি পাওয়া যায়নি। ব্রাউজার থেকে ক্যামেরা Allow করুন অথবা নিচের বাটন দিয়ে ছবি তুলে স্ক্যান করুন।'
            : 'Camera permission denied. Allow camera access or capture a photo below.'
        );
      }
    })();

    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [cameraActive]);

  // Sessions & Attendance for the selected calendar date
  const dateClasses = useMemo(() => {
    const sessions = (dashData?.allPublishedSessions || []).filter((s: any) => {
      const sDate = new Date(s.sessionDate).toISOString().slice(0, 10);
      return sDate === selectedDate && s.classStatus !== 'CANCELLED';
    });
    const attMap = new Map<string, any>();
    for (const a of dashData?.recentAttendances || []) {
      attMap.set(a.classSessionId, a);
    }
    return sessions.map((s: any) => ({
      session: s,
      attendance: attMap.get(s.id) || null,
    }));
  }, [dashData, selectedDate]);

  return (
    <DashboardShell>
      <div className="max-w-3xl mx-auto space-y-4">
        <div className="glass-3d-bento rounded-[26px] p-4 sm:p-5 flex items-center gap-3.5">
          <Iconly3DBadge name="scan" tone="emerald" size="md" />
          <h1 className="text-base sm:text-xl font-extrabold text-[#0B4D2C]">
            {isBangla ? 'ক্লাস হাজিরা ও কিউআর স্ক্যান' : 'Class Attendance & QR Scan'}
          </h1>
        </div>

        {/* Two Clean Tabs: QR Scan vs Attendance History */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => setTab('scan')}
            className={`rounded-2xl px-3 py-3 text-xs sm:text-sm font-extrabold transition cursor-pointer ${
              tab === 'scan'
                ? 'bg-[#0B4D2C] text-white shadow-md'
                : 'glass-3d-bento text-[#0B4D2C] hover:border-emerald-400'
            }`}
          >
            {isBangla ? 'কিউআর কোড স্ক্যান' : 'Scan QR Code'}
          </button>
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`rounded-2xl px-3 py-3 text-xs sm:text-sm font-extrabold transition cursor-pointer ${
              tab === 'history'
                ? 'bg-[#0B4D2C] text-white shadow-md'
                : 'glass-3d-bento text-[#0B4D2C] hover:border-emerald-400'
            }`}
          >
            {isBangla ? 'হাজিরা হিস্ট্রি' : 'Attendance History'}
          </button>
        </div>

        {dashData?.student?.attendanceBlocked && (
          <div className="glass-3d-bento rounded-2xl p-4 border border-rose-300 bg-rose-50/90 text-xs space-y-1">
            <p className="font-extrabold text-rose-800">
              {isBangla ? 'আপনার হাজিরা শিক্ষকের মাধ্যমে সাময়িকভাবে ব্লক করা হয়েছে' : 'Your attendance is temporarily blocked'}
            </p>
            <p className="text-rose-700">
              {dashData.student.attendanceBlockReason || (isBangla ? 'অনুগ্রহ করে শিক্ষক বা অ্যাডমিনের সাথে যোগাযোগ করুন।' : 'Please contact your teacher or admin.')}
            </p>
          </div>
        )}

        {tab === 'scan' ? (
          <div className="glass-3d-bento rounded-[26px] p-5 sm:p-6 space-y-4 text-center">
            <p className="text-xs text-slate-600 font-semibold">
              {isBangla
                ? 'ক্লাস চলাকালীন শিক্ষকের প্রদর্শিত QR কোডটি ক্যামেরা দিয়ে স্ক্যান করুন—শুধুমাত্র ওই ক্লাসের হাজিরা রেকর্ড হবে।'
                : 'Scan the class QR code shown by your teacher to mark attendance for that class.'}
            </p>

            <input
              ref={nativeCamInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleNativeCameraFile}
              className="hidden"
            />

            <button
              type="button"
              disabled={submitting}
              onClick={handleOpenScanner}
              className="px-6 py-3 rounded-2xl text-sm font-extrabold bg-gradient-to-r from-[#0B4D2C] to-[#13884D] text-white shadow-md hover:opacity-95 transition cursor-pointer"
            >
              {submitting
                ? isBangla
                  ? 'হাজিরা যাচাই হচ্ছে...'
                  : 'Verifying...'
                : isBangla
                ? 'ক্যামেরা দিয়ে স্ক্যান করুন'
                : 'Scan with Camera'}
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Calendar-Based Daily Class Attendance Lookup */}
            <div className="glass-3d-bento rounded-[26px] p-5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <h2 className="text-sm font-extrabold text-[#0B4D2C]">
                  {isBangla ? 'তারিখ অনুযায়ী ক্লাস হাজিরা দেখুন' : 'Check Attendance by Date'}
                </h2>
                <div className="w-full sm:w-56">
                  <BrandedDatePicker value={selectedDate} onChange={setSelectedDate} />
                </div>
              </div>

              {dateClasses.length === 0 ? (
                <p className="text-xs text-slate-500 py-5 text-center bg-[#F3F7F5] rounded-xl">
                  {isBangla ? 'নির্বাচিত তারিখে কোনো ক্লাস নেই।' : 'No classes scheduled on this date.'}
                </p>
              ) : (
                <div className="space-y-2 text-xs">
                  {dateClasses.map(({ session, attendance }: any) => {
                    const status = attendance?.status;
                    const badgeClass =
                      status === 'PRESENT'
                        ? 'bg-emerald-100 text-[#0B4D2C]'
                        : status === 'LATE'
                        ? 'bg-amber-100 text-amber-900'
                        : status === 'ABSENT'
                        ? 'bg-rose-100 text-rose-800'
                        : 'bg-slate-100 text-slate-600';
                    const statusText =
                      status === 'PRESENT'
                        ? isBangla ? 'উপস্থিত' : 'Present'
                        : status === 'LATE'
                        ? isBangla ? 'বিলম্বে উপস্থিত' : 'Late'
                        : status === 'ABSENT'
                        ? isBangla ? 'অনুপস্থিত' : 'Absent'
                        : isBangla ? 'রেকর্ড নেই' : 'Not Marked';
                    return (
                      <div key={session.id} className="p-3 rounded-xl bg-[#F3F7F5] border border-emerald-100 flex items-center justify-between gap-2">
                        <div>
                          <p className="font-bold text-slate-900">
                            {isBangla ? session.subject?.nameBn || session.subject?.name : session.subject?.name}
                          </p>
                          <p className="text-[11px] text-slate-500 font-numeric">
                            {session.startTime} – {session.endTime}
                          </p>
                        </div>
                        <span className={`px-2.5 py-1 rounded-full text-[10.5px] font-bold shrink-0 ${badgeClass}`}>
                          {statusText}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Subject-Wise Attendance Summary */}
            <div className="glass-3d-bento rounded-[26px] p-5 space-y-3">
              <h2 className="text-sm font-extrabold text-[#0B4D2C]">
                {isBangla ? 'বিষয়ভিত্তিক হাজিরার হিসাব' : 'Subject-Wise Attendance'}
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#F3F7F5] text-slate-600">
                    <tr>
                      <th className="p-2.5">{isBangla ? 'বিষয়' : 'Subject'}</th>
                      <th className="p-2.5">{isBangla ? 'মোট ক্লাস' : 'Held'}</th>
                      <th className="p-2.5">{isBangla ? 'উপস্থিত' : 'Attended'}</th>
                      <th className="p-2.5">{isBangla ? 'শতকরা' : '%'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(dashData?.subjectAttendance || []).map((sa: any) => (
                      <tr key={sa.subjectId}>
                        <td className="p-2.5 font-semibold text-slate-800">
                          {isBangla ? sa.subjectNameBn || sa.subjectName : sa.subjectName}
                        </td>
                        <td className="p-2.5 font-numeric">{d(sa.held)}</td>
                        <td className="p-2.5 font-numeric text-emerald-700 font-bold">{d(sa.attended)}</td>
                        <td className="p-2.5 font-numeric font-bold">
                          {sa.percentage !== null ? `${d(sa.percentage)}%` : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Full-Screen Live Camera QR Scanner Overlay (supports Back button/gesture & top-left Back arrow) */}
      {cameraActive && (
        <div className="fixed inset-0 z-[9999] bg-black flex flex-col items-center justify-center">
          <video ref={videoRef} muted playsInline className="absolute inset-0 w-full h-full object-cover" />
          <button
            type="button"
            onClick={() => {
              if (window.history.state?.qrScanner) {
                window.history.back();
              } else {
                closeScanner();
              }
            }}
            aria-label={isBangla ? 'ফিরে যান' : 'Back'}
            className="absolute top-5 left-5 z-20 w-11 h-11 rounded-full bg-black/65 border border-white/40 text-white flex items-center justify-center shadow-lg cursor-pointer"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5" aria-hidden="true">
              <path d="M19 12H5" />
              <path d="M11.5 18.5L5 12l6.5-6.5" />
            </svg>
          </button>

          {cameraError ? (
            <div className="relative z-10 max-w-xs mx-auto p-5 rounded-2xl bg-slate-900/95 border border-emerald-500/40 text-center space-y-3">
              <p className="text-xs text-white font-semibold leading-relaxed">{cameraError}</p>
              <button
                type="button"
                onClick={() => nativeCamInputRef.current?.click()}
                className="w-full py-2.5 rounded-xl bg-[#13884D] text-white text-xs font-bold cursor-pointer"
              >
                {isBangla ? 'ছবি তুলে QR স্ক্যান করুন' : 'Capture QR Photo'}
              </button>
            </div>
          ) : (
            <div className="relative z-10 flex flex-col items-center gap-4 pointer-events-none">
              <div className="w-64 h-64 rounded-3xl border-2 border-emerald-400 shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]" />
              <p className="px-4 py-1.5 rounded-full bg-black/70 text-white text-xs font-bold">
                {isBangla ? 'QR কোডটি ফ্রেমের ভেতরে ধরুন' : 'Align QR code inside the frame'}
              </p>
            </div>
          )}
        </div>
      )}
    </DashboardShell>
  );
}
