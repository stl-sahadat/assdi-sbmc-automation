'use client';

import React, { useEffect, useState } from 'react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { Iconly3DBadge, IconlyVector } from '@/components/icons/IconlyPro';
import { BrandedDatePicker } from '@/components/ui/BrandedCalendar';
import { useLanguage } from '@/contexts/LanguageContext';
import toast from 'react-hot-toast';

export default function StudentLeavePage() {
  const { isBangla, d } = useLanguage();
  const [data, setData] = useState<any>(null);
  const [leaveStart, setLeaveStart] = useState('');
  const [leaveEnd, setLeaveEnd] = useState('');
  const [leaveReason, setLeaveReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadAll = async () => {
    const res = await fetch('/api/v1/dashboard', { cache: 'no-store' });
    if (res.ok) setData(await res.json());
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleLeaveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!leaveStart || !leaveEnd || !leaveReason.trim()) return;
    setSubmitting(true);
    try {
      const res = await fetch('/api/v1/leave', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'apply', startDate: leaveStart, endDate: leaveEnd, reason: leaveReason }),
      });
      if (res.ok) {
        toast.success(isBangla ? 'ছুটির আবেদন জমা হয়েছে।' : 'Leave application submitted.');
        setLeaveStart('');
        setLeaveEnd('');
        setLeaveReason('');
        await loadAll();
      } else {
        toast.error(isBangla ? 'ছুটির আবেদন পাঠানো যায়নি।' : 'Failed to submit leave.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DashboardShell>
      <div className="space-y-4 max-w-3xl mx-auto">
        <div className="glass-3d-bento rounded-[26px] p-4 sm:p-5 flex items-center gap-3.5">
          <Iconly3DBadge name="calendar" tone="emerald" size="md" />
          <h1 className="text-base sm:text-xl font-extrabold text-[#0B4D2C]">
            {isBangla ? 'ছুটির আবেদন' : 'Leave Application'}
          </h1>
        </div>

        <div className="glass-3d-bento rounded-[26px] p-5 space-y-4">
          <h2 className="text-sm font-extrabold text-[#0B4D2C] flex items-center gap-2">
            <IconlyVector name="clock" size={17} className="text-[#13884D]" />
            <span>{isBangla ? 'নতুন ছুটির আবেদন করুন' : 'Apply for Leave'}</span>
          </h2>

          <form onSubmit={handleLeaveSubmit} className="space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <BrandedDatePicker value={leaveStart} onChange={setLeaveStart} label={isBangla ? 'শুরুর তারিখ' : 'From Date'} />
              <BrandedDatePicker value={leaveEnd} onChange={setLeaveEnd} label={isBangla ? 'শেষের তারিখ' : 'To Date'} />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {isBangla ? 'ছুটির কারণ' : 'Reason for Leave'}
              </label>
              <textarea
                rows={3}
                required
                value={leaveReason}
                onChange={(e) => setLeaveReason(e.target.value)}
                placeholder={isBangla ? 'ছুটির কারণ বিস্তারিত লিখুন...' : 'Write your leave reason...'}
                className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-200 bg-white"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 rounded-xl bg-[#0B4D2C] text-white font-bold hover:bg-[#13884D] disabled:opacity-50 cursor-pointer"
            >
              {submitting ? (isBangla ? 'জমা হচ্ছে...' : 'Submitting...') : isBangla ? 'আবেদন জমা দিন' : 'Submit Leave Request'}
            </button>
          </form>
        </div>

        <div className="glass-3d-bento rounded-[26px] p-5 space-y-3">
          <h2 className="text-sm font-extrabold text-[#0B4D2C]">
            {isBangla ? 'পূর্বের ছুটির আবেদনসমূহ' : 'Leave History'}
          </h2>
          {(data?.leaveApplications || []).length === 0 ? (
            <p className="text-xs text-slate-500 py-5 text-center bg-[#F3F7F5] rounded-xl">
              {isBangla ? 'এখনো কোনো ছুটির আবেদন করা হয়নি।' : 'No leave applications yet.'}
            </p>
          ) : (
            <div className="space-y-2 text-xs">
              {(data?.leaveApplications || []).map((lv: any) => (
                <div key={lv.id} className="p-3 rounded-xl bg-[#F3F7F5] border border-emerald-100 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900 truncate">{lv.reason}</p>
                    <p className="text-[11px] text-slate-500 font-numeric">
                      {lv.startDate ? d(new Date(lv.startDate).toISOString().slice(0, 10)) : ''} →{' '}
                      {lv.endDate ? d(new Date(lv.endDate).toISOString().slice(0, 10)) : ''}
                    </p>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-white border border-emerald-200 text-[#0B4D2C] text-[10.5px] font-bold shrink-0">
                    {lv.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </DashboardShell>
  );
}
