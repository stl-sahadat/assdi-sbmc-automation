'use client';

import React, { useEffect, useState } from 'react';
import { AppModal } from '@/components/ui/AppModal';
import { IconlyVector } from '@/components/icons/IconlyPro';
import { formatDawahLabel, formatEnglishLevelLabel, formatTrackLabel } from '@/lib/group-labels';
import { useLanguage } from '@/contexts/LanguageContext';
import toast from 'react-hot-toast';

interface ParsedUpdateRow {
  rollNo: string;
  trackGroup?: string | null;
  level?: string | null;
  educationBackground?: string | null;
}

interface GroupDivisionModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: () => Promise<void> | void;
}

export function GroupDivisionModal({ open, onClose, onSuccess }: GroupDivisionModalProps) {
  const { isBangla, d } = useLanguage();
  const [fileName, setFileName] = useState('');
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [updates, setUpdates] = useState<ParsedUpdateRow[]>([]);

  useEffect(() => {
    if (open) {
      setFileName('');
      setUpdates([]);
    }
  }, [open]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setParsing(true);
    setFileName(file.name);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/v1/students/assign-groups', {
        method: 'POST',
        body: fd,
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || (isBangla ? 'শিট পড়া যায়নি।' : 'Could not parse sheet.'));
        setUpdates([]);
        return;
      }
      const list: ParsedUpdateRow[] = json.updates || [];
      setUpdates(list);
      if (list.length === 0) {
        toast.error(
          isBangla
            ? 'শিটে রোল ও গ্রুপ/লেভেল/দাওয়াহ কলাম পাওয়া যায়নি।'
            : 'No Roll + Group/Level/Education columns detected.'
        );
      } else {
        toast.success(
          isBangla
            ? `${d(list.length)} জন শিক্ষার্থীর বিভাগ তথ্য পাওয়া গেছে।`
            : `Detected ${list.length} division records.`
        );
      }
    } catch {
      toast.error(isBangla ? 'ফাইল প্রসেস করতে সমস্যা হয়েছে।' : 'File parsing error.');
    } finally {
      setParsing(false);
    }
  };

  const handleCommit = async () => {
    if (updates.length === 0) return;
    setSaving(true);
    try {
      const res = await fetch('/api/v1/students/assign-groups', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'sheet_update', updates }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || (isBangla ? 'আপডেট ব্যর্থ হয়েছে।' : 'Failed to update groups.'));
        return;
      }
      toast.success(json.message || (isBangla ? 'সফলভাবে হালনাগাদ হয়েছে!' : 'Groups updated!'));
      setUpdates([]);
      setFileName('');
      await onSuccess();
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppModal
      open={open}
      onClose={() => !saving && onClose()}
      title={isBangla ? 'শিট থেকে গ্রুপ, ইংলিশ লেভেল ও দাওয়াহ ভাগ' : 'Assign Groups & English Levels from Sheet'}
      subtitle={
        isBangla
          ? '১০ দিন পর পরীক্ষার ফলাফল অনুযায়ী Roll, Group, Level ও Dawah/Education কলামসহ Excel আপলোড করুন'
          : 'Upload Excel/CSV with Roll, Group (Creative A/B/Business), Level (1/2), and Dawah columns'
      }
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-4">
        <label className="border-2 border-dashed border-emerald-300 hover:border-[#0B4D2C] rounded-2xl p-5 text-center cursor-pointer transition flex flex-col sm:flex-row items-center justify-center gap-3 bg-white/90 dark:bg-slate-900">
          <input type="file" accept=".xlsx,.xls,.csv" onChange={handleFileChange} className="hidden" />
          <div className="w-10 h-10 rounded-2xl bg-[#EAF7EE] border border-[#CDEED8] flex items-center justify-center text-[#0B4D2C]">
            <IconlyVector name="upload" size={20} />
          </div>
          <div className="text-center sm:text-left">
            <span className="font-extrabold text-xs sm:text-sm text-[#0B4D2C] dark:text-emerald-300 block">
              {parsing
                ? isBangla ? 'শিট পড়া হচ্ছে...' : 'Parsing sheet...'
                : fileName
                ? `${isBangla ? 'নির্বাচিত ফাইল:' : 'Selected:'} ${fileName}`
                : isBangla ? 'Excel (.xlsx / .csv) ফাইল নির্বাচন করুন' : 'Select Excel (.xlsx / .csv) File'}
            </span>
            <span className="text-[11px] text-slate-500 block mt-0.5">
              {isBangla
                ? 'কলামের নাম: Roll, Group (Creative A / Creative B / Business), Level (Level 1 / Level 2), Education (General / Aliya / Qawmi)'
                : 'Columns: Roll, Group, English Level, Education/Dawah'}
            </span>
          </div>
        </label>

        {updates.length > 0 && (
          <div className="glass-emerald-card-subtle p-3.5 rounded-2xl border border-emerald-200/70 space-y-2">
            <div className="flex items-center justify-between text-xs font-extrabold text-[#0B4D2C] dark:text-emerald-300">
              <span>{isBangla ? 'আপডেট প্রিভিউ' : 'Update Preview'}</span>
              <span>{isBangla ? `মোট ${d(updates.length)} জন` : `${updates.length} rows`}</span>
            </div>
            <div className="max-h-60 overflow-auto modal-scroll-clean rounded-xl border border-emerald-200 dark:border-slate-700 bg-white dark:bg-slate-900">
              <table className="w-full text-left text-[11px]">
                <thead className="bg-[#EAF7EE] dark:bg-emerald-950/60 text-[#0B4D2C] dark:text-emerald-200 font-extrabold sticky top-0">
                  <tr>
                    <th className="p-2">{isBangla ? 'রোল নম্বর' : 'Roll No'}</th>
                    <th className="p-2">{isBangla ? 'মূল ক্লাস গ্রুপ' : 'Trade Group'}</th>
                    <th className="p-2">{isBangla ? 'ইংলিশ লেভেল' : 'English Level'}</th>
                    <th className="p-2">{isBangla ? 'দাওয়াহ / মাধ্যম' : 'Dawah'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {updates.map((u, idx) => (
                    <tr key={`${u.rollNo}-${idx}`}>
                      <td className="p-2 font-mono font-bold text-[#0B4D2C]">{u.rollNo}</td>
                      <td className="p-2 font-semibold">
                        {u.trackGroup ? formatTrackLabel(u.trackGroup, null, isBangla) : '—'}
                      </td>
                      <td className="p-2 font-semibold">
                        {u.level ? formatEnglishLevelLabel(u.level, null, isBangla) : '—'}
                      </td>
                      <td className="p-2 font-semibold">
                        {u.educationBackground ? formatDawahLabel(u.educationBackground, null, isBangla) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <div className="pt-2 border-t border-emerald-100 dark:border-slate-800 flex justify-end gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
          >
            {isBangla ? 'বাতিল' : 'Cancel'}
          </button>
          <button
            type="button"
            disabled={saving || updates.length === 0}
            onClick={handleCommit}
            className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#06381F] to-[#13884D] text-white text-xs font-extrabold cursor-pointer disabled:opacity-45"
          >
            {saving
              ? isBangla ? 'হালনাগাদ হচ্ছে...' : 'Updating...'
              : isBangla ? `রোল অনুযায়ী আপডেট করুন (${d(updates.length)})` : `Apply Updates (${updates.length})`}
          </button>
        </div>
      </div>
    </AppModal>
  );
}
