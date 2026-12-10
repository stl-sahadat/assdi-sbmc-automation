'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { useLanguage } from '@/contexts/LanguageContext';
import { useAuth } from '@/contexts/AuthContext';
import { IconlyVector } from '@/components/icons/IconlyPro';
import { AsSunnahBrandBackground } from '@/components/layout/AsSunnahBrandBackground';
import { AnimatedBrandShowcase } from '@/components/auth/AnimatedBrandShowcase';
import { AnimatedEmeraldGlassCard } from '@/components/auth/AnimatedEmeraldGlassCard';
import toast from 'react-hot-toast';

function UniqueEyeToggleIcon({ visible }: { visible: boolean }) {
  return (
    <svg viewBox="0 0 28 28" fill="none" className="w-6 h-6" aria-hidden="true">
      <defs>
        <linearGradient id="eyeIrisGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#34D399" />
          <stop offset="55%" stopColor="#059669" />
          <stop offset="100%" stopColor="#0B4D2C" />
        </linearGradient>
        <linearGradient id="eyeRimGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#10B981" />
          <stop offset="100%" stopColor="#065F46" />
        </linearGradient>
      </defs>
      <path
        d="M3.5 14C5.7 9.4 9.6 7 14 7C18.4 7 22.3 9.4 24.5 14C22.3 18.6 18.4 21 14 21C9.6 21 5.7 18.6 3.5 14Z"
        fill="rgba(16, 185, 129, 0.10)"
        stroke="url(#eyeRimGrad)"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="14" cy="14" r="3.9" fill="url(#eyeIrisGrad)" />
      <circle cx="12.7" cy="12.7" r="1.2" fill="#FFFFFF" fillOpacity="0.92" />
      {visible && (
        <>
          <path d="M5.5 22.5L22.5 5.5" stroke="#FFFFFF" strokeWidth="3.6" strokeLinecap="round" />
          <path d="M5.5 22.5L22.5 5.5" stroke="#0F7642" strokeWidth="2.1" strokeLinecap="round" />
        </>
      )}
    </svg>
  );
}

const PANEL_OPTIONS = [
  { key: 'COORDINATOR', labelBn: 'কোঅর্ডিনেটর প্যানেল', labelEn: 'Coordinator Panel', phone: '01700000003', pw: 'CoordPass2026!' },
  { key: 'TEACHER', labelBn: 'টিচার প্যানেল', labelEn: 'Teacher Panel', phone: '01711000101', pw: 'TeacherPass2026!' },
  { key: 'STUDENT', labelBn: 'স্টুডেন্ট প্যানেল', labelEn: 'Student Panel', phone: '3901', pw: 'StudentPass2026!' },
] as const;

type PanelKey = (typeof PANEL_OPTIONS)[number]['key'];
type CardView = 'LOGIN' | 'REGISTER' | 'FORGOT';

interface OpenBatch {
  id: string;
  code: string;
  name: string;
}

export default function LoginPage() {
  const router = useRouter();
  const { isBangla, toggleLang } = useLanguage();
  const { refreshUser, setSessionUser } = useAuth();

  const [cardView, setCardView] = useState<CardView>('LOGIN');
  const [selectedPanel, setSelectedPanel] = useState<PanelKey>('STUDENT');
  const [phone, setPhone] = useState<string>(PANEL_OPTIONS[2].phone);
  const [password, setPassword] = useState<string>(PANEL_OPTIONS[2].pw);
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);

  // Forgot Password view state
  const [forgotPhone, setForgotPhone] = useState('');
  const [forgotReason, setForgotReason] = useState('');
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotSuccessMsg, setForgotSuccessMsg] = useState('');

  // In-place Registration view state
  const [batches, setBatches] = useState<OpenBatch[]>([]);
  const [regName, setRegName] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regShowPw, setRegShowPw] = useState(false);
  const [regBackground, setRegBackground] = useState<'GENERAL' | 'ALIYA' | 'QAWMI'>('GENERAL');
  const [regBatchId, setRegBatchId] = useState('');
  const [regLoading, setRegLoading] = useState(false);

  useEffect(() => {
    if (cardView !== 'REGISTER') return;
    fetch('/api/v1/auth/register')
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data.batches)) {
          setBatches(data.batches);
          if (data.batches.length > 0 && !regBatchId) {
            setRegBatchId(data.batches[0].id);
          }
        }
      })
      .catch(() => {});
  }, [cardView, regBatchId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch('/api/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, password, panel: selectedPanel }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || (isBangla ? 'নাম্বার বা পাসওয়ার্ড সঠিক নয়।' : 'Invalid phone number or password.'));
        return;
      }
      if (data.user) {
        setSessionUser(data.user);
      }
      toast.success(isBangla ? 'সফলভাবে লগইন হয়েছে।' : 'Signed in successfully.');
      router.push(data.redirectPath || '/admin');
    } catch {
      toast.error(isBangla ? 'সার্ভারের সাথে সংযোগ পাওয়া যায়নি।' : 'Connection error.');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotLoading(true);
    setForgotSuccessMsg('');
    try {
      const res = await fetch('/api/v1/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: forgotPhone, reason: forgotReason }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || (isBangla ? 'অনুরোধ পাঠানো যায়নি।' : 'Request failed.'));
        return;
      }
      setForgotSuccessMsg(
        data.message ||
          (isBangla
            ? 'আপনার পাসওয়ার্ড রিসেট অনুরোধ কোঅর্ডিনেটর টিমের কাছে পাঠানো হয়েছে।'
            : 'Password reset request sent to the coordinator team.')
      );
      toast.success(isBangla ? 'পাসওয়ার্ড রিসেট অনুরোধ পাঠানো হয়েছে।' : 'Reset request sent.');
    } catch {
      toast.error(isBangla ? 'সার্ভারের সাথে সংযোগ পাওয়া যায়নি।' : 'Connection error.');
    } finally {
      setForgotLoading(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegLoading(true);
    try {
      const res = await fetch('/api/v1/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: regName,
          phone: regPhone,
          password: regPassword,
          educationBackground: regBackground,
          batchId: regBatchId || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || (isBangla ? 'রেজিস্ট্রেশন সম্পন্ন হয়নি।' : 'Registration failed.'));
        return;
      }
      await refreshUser();
      toast.success(
        isBangla
          ? `রেজিস্ট্রেশন সফল হয়েছে! আইডি: ${data.studentIdNumber}`
          : `Registered successfully! ID: ${data.studentIdNumber}`
      );
      router.push(data.redirectPath || '/student');
    } catch {
      toast.error(isBangla ? 'সার্ভারের সাথে সংযোগ পাওয়া যায়নি।' : 'Connection error.');
    } finally {
      setRegLoading(false);
    }
  };

  return (
    <div className="min-h-screen relative bg-[#F4FAF6]/80 dark:bg-[#07131d] flex flex-col justify-between items-center p-4 sm:p-8 overflow-x-hidden">
      {/* Stationary Organic Emerald Corner Waves */}
      <AsSunnahBrandBackground showWatermark={false} />

      {/* Minimal Top Bar */}
      <header className="relative z-10 w-full max-w-6xl flex items-center justify-end">
        <button
          type="button"
          onClick={toggleLang}
          className="px-3.5 py-2 rounded-xl glass-emerald-card-subtle text-[#0B4D2C] hover:bg-emerald-50 text-xs font-bold shadow-xs transition cursor-pointer"
        >
          {isBangla ? 'English' : 'বাংলা'}
        </button>
      </header>

      {/* Dual-Side Desktop Layout: Minimal Animated Left Brand Card + Animated Right Auth Card */}
      <main className="relative z-10 w-full max-w-5xl my-4 sm:my-6 grid grid-cols-1 lg:grid-cols-12 items-center gap-8 lg:gap-12">
        {/* LEFT SIDE: Pure PNG Emblem + Institution Name + Address inside Animated Green Glass */}
        <AnimatedBrandShowcase isBangla={isBangla} />

        {/* RIGHT SIDE: Animated Frosted Glass Card with In-Place Login / Register / Forgot Views */}
        <motion.section
          initial={{ opacity: 0, x: 16 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ type: 'spring', stiffness: 260, damping: 24, delay: 0.05 }}
          className="lg:col-span-6 flex justify-center lg:justify-start"
        >
          <AnimatedEmeraldGlassCard
            className="w-full max-w-[435px]"
            innerClassName="p-5 sm:p-8"
            beamDurationSeconds={11}
            showBottomWave={false}
          >
            {/* Mobile Compact Logo Only (Hidden on Desktop) */}
            <div className="lg:hidden flex justify-center mb-4">
              <motion.img
                src="/images/as-sunnah-hd-logo.png"
                alt="আস-সুন্নাহ"
                animate={{ y: [-3, 3, -3] }}
                transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
                className="w-16 h-16 object-contain drop-shadow-sm"
              />
            </div>

            <AnimatePresence mode="wait">
              {/* ==================== VIEW 1: LOGIN ==================== */}
              {cardView === 'LOGIN' && (
                <motion.div
                  key="login-view"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.22 }}
                >
                  <div className="mb-5 text-center">
                    <h2 className="text-xl sm:text-[22px] font-bold text-slate-900">
                      {isBangla ? 'স্বাগতম! আপনার অ্যাকাউন্টে প্রবেশ করুন' : 'Welcome Back! Sign In'}
                    </h2>
                    <p className="text-xs text-slate-500 mt-1">
                      {isBangla
                        ? 'আপনার নির্ধারিত নাম্বার ও পাসওয়ার্ড দিন'
                        : 'Enter your assigned phone number and password'}
                    </p>
                  </div>

                  <form onSubmit={handleSubmit} className="space-y-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        {isBangla ? 'নাম্বার' : 'Phone Number'}
                      </label>
                      <div className="relative">
                        <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#13884D]">
                          <IconlyVector name="phone" size={18} />
                        </span>
                        <input
                          type="tel"
                          inputMode="numeric"
                          autoComplete="tel"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          required
                          className="w-full pl-11 pr-4 py-3 rounded-xl border border-emerald-200/80 bg-white/85 focus:bg-white focus:border-[#13884D] focus:ring-2 focus:ring-emerald-500/20 outline-none text-sm font-semibold text-slate-900"
                          placeholder="017XXXXXXXX"
                        />
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="block text-xs font-bold text-slate-700">
                          {isBangla ? 'পাসওয়ার্ড' : 'Password'}
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            setForgotPhone(phone);
                            setForgotSuccessMsg('');
                            setCardView('FORGOT');
                          }}
                          className="text-[11px] font-bold text-[#0F7642] hover:text-[#0B4D2C] hover:underline transition cursor-pointer"
                        >
                          {isBangla ? 'পাসওয়ার্ড ভুলে গেছেন?' : 'Forgot Password?'}
                        </button>
                      </div>
                      <div className="relative">
                        <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#13884D]">
                          <IconlyVector name="shield" size={18} />
                        </span>
                        <input
                          type={showPw ? 'text' : 'password'}
                          autoComplete="current-password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          required
                          className="w-full pl-11 pr-12 py-3 rounded-xl border border-emerald-200/80 bg-white/85 focus:bg-white focus:border-[#13884D] focus:ring-2 focus:ring-emerald-500/20 outline-none text-sm font-semibold text-slate-900"
                          placeholder="••••••••"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPw((prev) => !prev)}
                          aria-label={showPw ? (isBangla ? 'পাসওয়ার্ড লুকান' : 'Hide password') : (isBangla ? 'পাসওয়ার্ড দেখুন' : 'Show password')}
                          title={showPw ? (isBangla ? 'পাসওয়ার্ড লুকান' : 'Hide password') : (isBangla ? 'পাসওয়ার্ড দেখুন' : 'Show password')}
                          className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg hover:bg-emerald-50 active:scale-90 transition-all cursor-pointer flex items-center justify-center"
                        >
                          <UniqueEyeToggleIcon visible={showPw} />
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full py-3 rounded-xl bg-gradient-to-r from-[#0B4D2C] to-[#13884D] hover:opacity-95 text-white font-bold text-sm shadow-lg shadow-emerald-900/15 transition cursor-pointer disabled:opacity-60"
                    >
                      {loading
                        ? isBangla ? 'যাচাই করা হচ্ছে...' : 'Signing In...'
                        : isBangla ? 'লগইন করুন' : 'Sign In'}
                    </button>
                  </form>

                  {/* 3 Panel Demo Quick Selector */}
                  <div className="mt-5 pt-4 border-t border-emerald-100/80">
                    <p className="text-[11px] font-bold text-slate-500 mb-2.5 text-center">
                      {isBangla ? 'নিচের প্যানেল নির্বাচন করুন' : 'Select a Panel Below'}
                    </p>
                    <div className="grid grid-cols-3 gap-2">
                      {PANEL_OPTIONS.map((p) => (
                        <button
                          key={p.key}
                          type="button"
                          onClick={() => {
                            setSelectedPanel(p.key);
                            setPhone(p.phone);
                            setPassword(p.pw);
                          }}
                          className={`px-1.5 py-2.5 rounded-xl border text-center transition cursor-pointer ${
                            selectedPanel === p.key
                              ? 'bg-[#EAF7EE] border-[#13884D] text-[#0B4D2C] shadow-xs'
                              : 'bg-white/75 border-slate-200/80 text-slate-700 hover:bg-emerald-50/60'
                          }`}
                        >
                          <div className="text-[11px] font-bold leading-tight">{isBangla ? p.labelBn : p.labelEn}</div>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* In-Place Switch to Registration View */}
                  <div className="mt-4 pt-3.5 border-t border-emerald-100/80 flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-600">
                      {isBangla ? 'নতুন শিক্ষার্থী?' : 'New student?'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setCardView('REGISTER')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-50/90 hover:bg-emerald-100 border border-emerald-300/80 text-[#0B4D2C] font-bold transition cursor-pointer"
                    >
                      <IconlyVector name="users" size={14} className="text-[#13884D]" />
                      <span>{isBangla ? 'রেজিস্টার করুন' : 'Register Now'}</span>
                    </button>
                  </div>
                </motion.div>
              )}

              {/* ==================== VIEW 2: IN-PLACE STUDENT REGISTRATION ==================== */}
              {cardView === 'REGISTER' && (
                <motion.div
                  key="register-view"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -12 }}
                  transition={{ duration: 0.24 }}
                >
                  <div className="mb-4 text-center">
                    <h2 className="text-xl sm:text-[22px] font-bold text-slate-900">
                      {isBangla ? 'নতুন শিক্ষার্থী রেজিস্ট্রেশন' : 'New Student Registration'}
                    </h2>
                    <p className="text-xs text-slate-500 mt-1">
                      {isBangla
                        ? 'এসবিএমসি কোর্সে নতুন স্টুডেন্ট অ্যাকাউন্ট তৈরি করুন'
                        : 'Create your SBMC student account'}
                    </p>
                  </div>

                  <form onSubmit={handleRegisterSubmit} className="space-y-3.5">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        {isBangla ? 'শিক্ষার্থীর পূর্ণ নাম' : 'Full Name'}
                      </label>
                      <input
                        type="text"
                        required
                        value={regName}
                        onChange={(e) => setRegName(e.target.value)}
                        placeholder={isBangla ? 'যেমন: মো. আব্দুল্লাহ আল মামুন' : 'Full Name'}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-200/80 bg-white/90 focus:bg-white focus:border-[#13884D] outline-none text-sm font-semibold text-slate-900"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        {isBangla ? 'মোবাইল নাম্বার' : 'Mobile Number'}
                      </label>
                      <input
                        type="tel"
                        inputMode="numeric"
                        required
                        value={regPhone}
                        onChange={(e) => setRegPhone(e.target.value)}
                        placeholder="017XXXXXXXX"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-200/80 bg-white/90 focus:bg-white focus:border-[#13884D] outline-none text-sm font-semibold text-slate-900"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        {isBangla ? 'নতুন পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)' : 'Password (min 6 chars)'}
                      </label>
                      <div className="relative">
                        <input
                          type={regShowPw ? 'text' : 'password'}
                          autoComplete="new-password"
                          required
                          minLength={6}
                          value={regPassword}
                          onChange={(e) => setRegPassword(e.target.value)}
                          placeholder="••••••••"
                          className="w-full pl-3.5 pr-12 py-2.5 rounded-xl border border-emerald-200/80 bg-white/90 focus:bg-white focus:border-[#13884D] outline-none text-sm font-semibold text-slate-900"
                        />
                        <button
                          type="button"
                          onClick={() => setRegShowPw((prev) => !prev)}
                          aria-label={regShowPw ? (isBangla ? 'পাসওয়ার্ড লুকান' : 'Hide password') : (isBangla ? 'পাসওয়ার্ড দেখুন' : 'Show password')}
                          className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-lg hover:bg-emerald-50 cursor-pointer flex items-center justify-center"
                        >
                          <UniqueEyeToggleIcon visible={regShowPw} />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1.5">
                          {isBangla ? 'শিক্ষা মাধ্যম' : 'Education Stream'}
                        </label>
                        <select
                          value={regBackground}
                          onChange={(e) => setRegBackground(e.target.value as 'GENERAL' | 'ALIYA' | 'QAWMI')}
                          className="w-full px-3 py-2.5 rounded-xl border border-emerald-200/80 bg-white/90 focus:border-[#13884D] outline-none text-xs font-bold text-slate-800"
                        >
                          <option value="GENERAL">{isBangla ? 'সাধারণ' : 'General'}</option>
                          <option value="ALIYA">{isBangla ? 'আলিয়া' : 'Aliya'}</option>
                          <option value="QAWMI">{isBangla ? 'কওমি' : 'Qawmi'}</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1.5">
                          {isBangla ? 'ব্যাচ' : 'Batch'}
                        </label>
                        <select
                          value={regBatchId}
                          onChange={(e) => setRegBatchId(e.target.value)}
                          className="w-full px-3 py-2.5 rounded-xl border border-emerald-200/80 bg-white/90 focus:border-[#13884D] outline-none text-xs font-bold text-slate-800"
                        >
                          {batches.length === 0 ? (
                            <option value="">{isBangla ? 'নতুন ব্যাচে স্বয়ংক্রিয় যুক্ত' : 'Auto Assign Batch'}</option>
                          ) : (
                            batches.map((b) => (
                              <option key={b.id} value={b.id}>
                                {b.name} ({b.code})
                              </option>
                            ))
                          )}
                        </select>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={regLoading}
                      className="w-full py-3 rounded-xl bg-gradient-to-r from-[#0B4D2C] to-[#13884D] hover:opacity-95 text-white font-bold text-sm shadow-lg shadow-emerald-900/15 transition cursor-pointer disabled:opacity-60"
                    >
                      {regLoading
                        ? isBangla ? 'নিবন্ধন হচ্ছে...' : 'Registering...'
                        : isBangla ? 'রেজিস্টার সম্পন্ন করুন' : 'Complete Registration'}
                    </button>
                  </form>

                  <div className="mt-4 pt-3.5 border-t border-emerald-100/80 flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-600">
                      {isBangla ? 'ইতিমধ্যে অ্যাকাউন্ট আছে?' : 'Already have an account?'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setCardView('LOGIN')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white/85 hover:bg-emerald-50 border border-emerald-300/80 text-[#0B4D2C] font-bold transition cursor-pointer"
                    >
                      <span>{isBangla ? 'লগইনে ফিরে যান' : 'Back to Login'}</span>
                    </button>
                  </div>
                </motion.div>
              )}

              {/* ==================== VIEW 3: IN-PLACE FORGOT PASSWORD ==================== */}
              {cardView === 'FORGOT' && (
                <motion.div
                  key="forgot-view"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -12 }}
                  transition={{ duration: 0.24 }}
                  className="space-y-4"
                >
                  <div className="text-center">
                    <h2 className="text-xl sm:text-[22px] font-bold text-slate-900">
                      {isBangla ? 'পাসওয়ার্ড পুনরুদ্ধার' : 'Password Recovery'}
                    </h2>
                    <p className="text-xs text-slate-500 mt-1">
                      {isBangla
                        ? 'কোঅর্ডিনেটর টিমের কাছে রিসেট অনুরোধ পাঠান'
                        : 'Send a reset request to the coordinator team'}
                    </p>
                  </div>

                  {forgotSuccessMsg ? (
                    <div className="rounded-2xl bg-emerald-50/90 border border-emerald-200 p-4 text-sm text-[#0B4D2C] font-semibold space-y-3">
                      <div className="flex items-center gap-2 font-bold">
                        <IconlyVector name="tick" size={18} className="text-[#13884D]" />
                        <span>{isBangla ? 'অনুরোধ সম্পন্ন হয়েছে' : 'Request Submitted'}</span>
                      </div>
                      <p className="text-xs leading-relaxed text-slate-700">{forgotSuccessMsg}</p>
                      <button
                        type="button"
                        onClick={() => setCardView('LOGIN')}
                        className="w-full py-2.5 rounded-xl bg-[#0B4D2C] text-white text-xs font-bold cursor-pointer"
                      >
                        {isBangla ? 'লগইনে ফিরে যান' : 'Back to Login'}
                      </button>
                    </div>
                  ) : (
                    <form onSubmit={handleForgotSubmit} className="space-y-3.5">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1.5">
                          {isBangla ? 'নিবন্ধিত মোবাইল নাম্বার' : 'Registered Phone Number'}
                        </label>
                        <input
                          type="tel"
                          inputMode="numeric"
                          required
                          value={forgotPhone}
                          onChange={(e) => setForgotPhone(e.target.value)}
                          placeholder="017XXXXXXXX"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-200/80 bg-white/90 focus:bg-white focus:border-[#13884D] outline-none text-sm font-semibold text-slate-900"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1.5">
                          {isBangla ? 'সংক্ষিপ্ত তথ্য (ঐচ্ছিক)' : 'Note (Optional)'}
                        </label>
                        <textarea
                          rows={2}
                          value={forgotReason}
                          onChange={(e) => setForgotReason(e.target.value)}
                          placeholder={isBangla ? 'আপনার নাম বা ব্যাচের তথ্য লিখতে পারেন' : 'Your name or batch info'}
                          className="w-full px-3.5 py-2 rounded-xl border border-emerald-200/80 bg-white/90 focus:bg-white focus:border-[#13884D] outline-none text-sm text-slate-900 resize-none"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={forgotLoading}
                        className="w-full py-3 rounded-xl bg-gradient-to-r from-[#0B4D2C] to-[#13884D] text-white text-sm font-bold shadow-lg shadow-emerald-900/15 cursor-pointer disabled:opacity-60"
                      >
                        {forgotLoading
                          ? isBangla ? 'পাঠানো হচ্ছে...' : 'Sending...'
                          : isBangla ? 'অনুরোধ পাঠান' : 'Send Request'}
                      </button>
                    </form>
                  )}

                  <div className="pt-3.5 border-t border-emerald-100/80 flex justify-center">
                    <button
                      type="button"
                      onClick={() => setCardView('LOGIN')}
                      className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-white/85 hover:bg-emerald-50 border border-emerald-300/80 text-[#0B4D2C] text-xs font-bold transition cursor-pointer"
                    >
                      <span>{isBangla ? 'লগইনে ফিরে যান' : 'Back to Login'}</span>
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </AnimatedEmeraldGlassCard>
        </motion.section>
      </main>

      <footer className="relative z-10 text-center text-xs text-slate-600">
        {isBangla
          ? '© ২০২৬ আস-সুন্নাহ স্কিল ডেভেলপমেন্ট ইনস্টিটিউট (ASSDI) • ঢাকা, বাংলাদেশ'
          : '© 2026 As-Sunnah Skill Development Institute (ASSDI) • Dhaka, Bangladesh'}
      </footer>
    </div>
  );
}
