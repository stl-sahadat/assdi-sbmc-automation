'use client';

import React, { useEffect, useState } from 'react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { BrandedDatePicker } from '@/components/ui/BrandedCalendar';
import { useLanguage } from '@/contexts/LanguageContext';
import toast from 'react-hot-toast';

export default function TeacherPersonalLeavePage() {
  const { isBangla, d } = useLanguage();
  const [leaves, setLeaves] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [lvStart, setLvStart] = useState(() => new Date().toISOString().slice(0, 10));
  const [lvEnd, setLvEnd] = useState(() => new Date().toISOString().slice(0, 10));
  const [lvReason, setLvReason] = useState('');
  const [lvSubstitute, setLvSubstitute] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadLeaves = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/v1/teachers', { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        setLeaves(json.teacherLeaves || []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLeaves();
  }, []);

  const handleLeaveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lvReason.trim()) {
      toast.error(isBangla ? 'ছুটির কারণ লিখুন।' : 'Reason is required.');
      return;
    }
    setSubmitting(true);
    try {
      const combinedReason = lvSubstitute.trim()
        ? `${lvReason.trim()} (প্রস্তাবিত বিকল্প শিক্ষক: ${lvSubstitute.trim()})`
        : lvReason.trim();
      const res = await fetch('/api/v1/teachers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'request_teacher_leave',
          startDate: lvStart,
          endDate: lvEnd,
          reason: combinedReason,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || 'Failed');
        return;
      }
      toast.success(isBangla ? 'পার্সোনাল ছুটির আবেদন পাঠানো হয়েছে!' : 'Personal leave submitted!');
      setLvReason('');
      setLvSubstitute('');
      await loadLeaves();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DashboardShell>
      <div className="space-y-5 max-w-4xl mx-auto">
        <form onSubmit={handleLeaveSubmit} className="glass-3d-bento rounded-[26px] p-5 space-y-4 text-xs">
          <h2 className="text-sm font-extrabold text-[#0B4D2C]">
            {isBangla ? 'নতুন ছুটির আবেদন করুন' : 'Apply for Personal Leave'}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {isBangla ? 'শুরুর তারিখ' : 'Start Date'}
              </label>
              <BrandedDatePicker value={lvStart} onChange={(val) => setLvStart(val || lvStart)} />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {isBangla ? 'শেষ তারিখ' : 'End Date'}
              </label>
              <BrandedDatePicker value={lvEnd} onChange={(val) => setLvEnd(val || lvEnd)} />
            </div>
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">
              {isBangla ? 'প্রস্তাবিত বিকল্প শিক্ষক (ঐচ্ছিক)' : 'Suggested Substitute Teacher (Optional)'}
            </label>
            <input
              type="text"
              value={lvSubstitute}
              onChange={(e) => setLvSubstitute(e.target.value)}
              placeholder={isBangla ? 'যেমন: মাওলানা আব্দুর রহমান' : 'Optional substitute name'}
              className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-200 bg-white outline-none focus:border-[#0B4D2C]"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">
              {isBangla ? 'ছুটির কারণ' : 'Reason for Leave'}
            </label>
            <textarea
              rows={3}
              required
              value={lvReason}
              onChange={(e) => setLvReason(e.target.value)}
              placeholder={isBangla ? 'বিস্তারিত কারণ লিখুন...' : 'Enter leave reason...'}
              className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-200 bg-white outline-none focus:border-[#0B4D2C]"
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-[#0B4D2C] text-white font-bold hover:bg-[#13884D] cursor-pointer disabled:opacity-50"
          >
            {submitting ? (isBangla ? 'পাঠানো হচ্ছে...' : 'Submitting...') : isBangla ? 'আবেদন জমা দিন' : 'Submit Application'}
          </button>
        </form>

        <div className="glass-3d-bento rounded-[26px] p-5 space-y-3">
          <h2 className="text-sm font-extrabold text-[#0B4D2C]">
            {isBangla ? `আমার ছুটির ইতিহাস (${d(leaves.length)})` : `My Leave History (${leaves.length})`}
          </h2>
          {loading ? (
            <p className="text-xs text-slate-500 py-4 text-center">{isBangla ? 'লোড হচ্ছে...' : 'Loading...'}</p>
          ) : leaves.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center bg-[#F3F7F5] rounded-xl">
              {isBangla ? 'এখনো কোনো ছুটির আবেদন নেই।' : 'No leave applications yet.'}
            </p>
          ) : (
            <div className="space-y-2.5">
              {leaves.map((lv) => (
                <div key={lv.id} className="p-3.5 rounded-2xl bg-[#F3F7F5] border border-emerald-100 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900 font-numeric">
                      {d(new Date(lv.startDate).toISOString().slice(0, 10))} → {d(new Date(lv.endDate).toISOString().slice(0, 10))}
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-bold ${
                        lv.status === 'APPROVED'
                          ? 'bg-emerald-100 text-emerald-800'
                          : lv.status === 'REJECTED'
                          ? 'bg-rose-100 text-rose-700'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {lv.status}
                    </span>
                  </div>
                  <p className="text-slate-700">{lv.reason}</p>
                  {lv.reviewNote && (
                    <p className="text-[11px] text-[#0B4D2C] font-semibold">
                      {isBangla ? 'মন্তব্য:' : 'Note:'} {lv.reviewNote}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </DashboardShell>
  );
}
