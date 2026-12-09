'use client';

import React, { useEffect, useState } from 'react';
import { AppModal } from '@/components/ui/AppModal';
import { ConfirmActionModal } from '@/components/ui/ConfirmActionModal';
import { useLanguage } from '@/contexts/LanguageContext';
import toast from 'react-hot-toast';

interface ThresholdSettingsModalProps {
  open: boolean;
  onClose: () => void;
  initialLowThreshold: number;
  initialOverdueHours: number;
  onSaved: () => Promise<void> | void;
}

export function ThresholdSettingsModal({
  open,
  onClose,
  initialLowThreshold,
  initialOverdueHours,
  onSaved,
}: ThresholdSettingsModalProps) {
  const { isBangla } = useLanguage();
  const [lowThreshold, setLowThreshold] = useState(String(initialLowThreshold || 50));
  const [overdueHours, setOverdueHours] = useState(String(initialOverdueHours || 24));
  const [confirmSave, setConfirmSave] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setLowThreshold(String(initialLowThreshold || 50));
      setOverdueHours(String(initialOverdueHours || 24));
    }
  }, [open, initialLowThreshold, initialOverdueHours]);

  const executeSave = async () => {
    setSaving(true);
    try {
      const res = await fetch('/api/v1/understanding', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update_thresholds',
          lowThreshold: Number(lowThreshold || 50),
          overdueHours: Number(overdueHours || 24),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || (isBangla ? 'সেটিংস সংরক্ষণ করা যায়নি।' : 'Failed to update settings.'));
        return;
      }
      toast.success(
        isBangla
          ? 'পাঠ বোঝার হার ও ওভারডিউ থ্রেশহোল্ড সফলভাবে হালনাগাদ হয়েছে!'
          : 'Thresholds updated successfully!'
      );
      setConfirmSave(false);
      onClose();
      await onSaved();
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <AppModal
        open={open}
        onClose={onClose}
        title={isBangla ? 'সতর্কতা থ্রেশহোল্ড সেটিংস' : 'Feedback Threshold Settings'}
        maxWidthClass="max-w-md"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setConfirmSave(true);
          }}
          className="space-y-4 text-xs"
        >
          <div className="space-y-1">
            <label className="block font-bold text-slate-700 dark:text-slate-200">
              {isBangla
                ? 'স্বল্প পাঠ বোঝার সতর্কতা সীমা (%)'
                : 'Low Understanding Alert Threshold (%)'}
            </label>
            <input
              type="number"
              min={5}
              max={95}
              required
              value={lowThreshold}
              onChange={(e) => setLowThreshold(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-200 bg-white dark:bg-slate-900 font-mono font-bold outline-none focus:border-[#0B4D2C]"
            />
            <p className="text-[11px] text-slate-500">
              {isBangla
                ? 'কোনো বিষয়ে এই শতাংশের কম বুঝতে পারলে শিক্ষার্থীকে সতর্কতা তালিকায় দেখানো হবে।'
                : 'Students reporting below this percentage are flagged for follow-up.'}
            </p>
          </div>

          <div className="space-y-1">
            <label className="block font-bold text-slate-700 dark:text-slate-200">
              {isBangla
                ? 'প্রশ্ন ওভারডিউ সময়সীমা (ঘণ্টা)'
                : 'Question Overdue Window (Hours)'}
            </label>
            <input
              type="number"
              min={1}
              max={168}
              required
              value={overdueHours}
              onChange={(e) => setOverdueHours(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-200 bg-white dark:bg-slate-900 font-mono font-bold outline-none focus:border-[#0B4D2C]"
            />
            <p className="text-[11px] text-slate-500">
              {isBangla
                ? 'শিক্ষার্থীর প্রশ্নে এত ঘণ্টার মধ্যে উত্তর না এলে সেটি ওভারডিউ হিসেবে চিহ্নিত হবে।'
                : 'Unanswered student questions older than this window turn overdue.'}
            </p>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 font-bold cursor-pointer"
            >
              {isBangla ? 'বাতিল' : 'Cancel'}
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#0B4D2C] to-[#13884D] text-white font-bold cursor-pointer"
            >
              {isBangla ? 'সংরক্ষণ করুন' : 'Save Thresholds'}
            </button>
          </div>
        </form>
      </AppModal>

      <ConfirmActionModal
        open={confirmSave}
        onClose={() => setConfirmSave(false)}
        onConfirm={executeSave}
        loading={saving}
        tone="emerald"
        title={isBangla ? 'থ্রেশহোল্ড পরিবর্তন নিশ্চিতকরণ' : 'Confirm Threshold Update'}
        message={
          isBangla
            ? `স্বল্প পাঠ বোঝার সীমা <${lowThreshold}% এবং প্রশ্ন ওভারডিউ সময়সীমা ${overdueHours} ঘণ্টা নির্ধারণ করতে চান?`
            : `Set understanding threshold to <${lowThreshold}% and overdue window to ${overdueHours}h?`
        }
      />
    </>
  );
}
