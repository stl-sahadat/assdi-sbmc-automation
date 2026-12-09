'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { AppModal } from '@/components/ui/AppModal';
import { BrandedDatePicker } from '@/components/ui/BrandedCalendar';
import { BrandedSelect } from '@/components/ui/BrandedSelect';
import { IconlyVector } from '@/components/icons/IconlyPro';
import { TRACK_GROUP_OPTIONS } from '@/lib/group-labels';
import { useLanguage } from '@/contexts/LanguageContext';
import toast from 'react-hot-toast';

export interface ParsedStudentRow {
  rollNo: string;
  fullName: string;
  phone: string;
  fatherName: string;
  batchName: string;
  email?: string;
  dateOfBirth?: string;
  bloodGroup?: string;
  address?: string;
  nidNumber?: string;
  birthCertNumber?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  trackGroup?: string;
  level?: string;
  educationBackground?: string;
}

export interface ParsedSheetGroup {
  name: string;
  students: ParsedStudentRow[];
}

interface BatchUploadModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: () => Promise<void> | void;
  existingRolls: Set<string>;
  existingBatchNames: string[];
  initialBatchName?: string;
}

function defaultStartDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function defaultEndDate(startStr?: string): string {
  const base = startStr ? new Date(startStr) : new Date();
  if (isNaN(base.getTime())) return new Date().toISOString().slice(0, 10);
  base.setMonth(base.getMonth() + 3);
  return base.toISOString().slice(0, 10);
}

function toEnDigits(val: unknown): string {
  return String(val ?? '').replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d)));
}

export function BatchUploadModal({
  open,
  onClose,
  onSuccess,
  existingRolls,
  existingBatchNames,
  initialBatchName = '',
}: BatchUploadModalProps) {
  const { isBangla, d } = useLanguage();

  const [batchName, setBatchName] = useState(initialBatchName);
  const [trackGroup, setTrackGroup] = useState('');
  const [startDate, setStartDate] = useState(defaultStartDate);
  const [expectedEndDate, setExpectedEndDate] = useState(() => defaultEndDate(defaultStartDate()));

  const [importFileName, setImportFileName] = useState('');
  const [sourceType, setSourceType] = useState<'EXCEL' | 'DOCX' | 'PDF' | 'GOOGLE_SHEET'>('EXCEL');
  const [sheetUrl, setSheetUrl] = useState('');
  const [loadingFile, setLoadingFile] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [sheets, setSheets] = useState<ParsedSheetGroup[]>([]);
  const [selectedTab, setSelectedTab] = useState<string>('__ALL__');
  const [renameMap, setRenameMap] = useState<Record<string, string>>({});
  const [previewBatchFilter, setPreviewBatchFilter] = useState<string>('ALL');
  const [previewSearch, setPreviewSearch] = useState('');

  useEffect(() => {
    if (open) {
      const today = defaultStartDate();
      setBatchName(initialBatchName);
      setStartDate(today);
      setExpectedEndDate(defaultEndDate(today));
      setImportFileName('');
      setSheetUrl('');
      setSheets([]);
      setSelectedTab('__ALL__');
      setRenameMap({});
      setPreviewBatchFilter('ALL');
      setPreviewSearch('');
    }
  }, [open, initialBatchName]);

  const activeRawRows = useMemo(() => {
    if (sheets.length === 0) return [];
    if (selectedTab === '__ALL__') {
      const seen = new Set<string>();
      const combined: ParsedStudentRow[] = [];
      for (const sh of sheets) {
        for (const st of sh.students) {
          const key = toEnDigits(st.rollNo).trim().toLowerCase();
          if (!seen.has(key)) {
            seen.add(key);
            combined.push(st);
          }
        }
      }
      return combined;
    }
    return sheets.find((s) => s.name === selectedTab)?.students || [];
  }, [sheets, selectedTab]);

  const enrichedRows = useMemo(() => {
    const manualBatch = batchName.trim();
    return activeRawRows.map((row, idx) => {
      const detected = row.batchName.trim() || 'SBMC Batch';
      const resolvedBatch = manualBatch || renameMap[detected]?.trim() || detected;
      const cleanRoll = toEnDigits(row.rollNo).replace(/[#,\s]/g, '').trim().toLowerCase();
      const isExisting = existingRolls.has(cleanRoll);
      return {
        ...row,
        idx,
        detectedBatch: detected,
        resolvedBatch,
        isExisting,
      };
    });
  }, [activeRawRows, batchName, renameMap, existingRolls]);

  const detectedBatchGroups = useMemo(() => {
    const map = new Map<string, { detected: string; total: number; newCount: number }>();
    for (const r of enrichedRows) {
      const cur = map.get(r.detectedBatch) || { detected: r.detectedBatch, total: 0, newCount: 0 };
      cur.total += 1;
      if (!r.isExisting) cur.newCount += 1;
      map.set(r.detectedBatch, cur);
    }
    return Array.from(map.values());
  }, [enrichedRows]);

  const resolvedBatchSummary = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of enrichedRows) {
      map.set(r.resolvedBatch, (map.get(r.resolvedBatch) || 0) + 1);
    }
    return Array.from(map.entries());
  }, [enrichedRows]);

  const filteredPreviewRows = useMemo(() => {
    const q = toEnDigits(previewSearch.trim().toLowerCase());
    return enrichedRows.filter((r) => {
      if (previewBatchFilter !== 'ALL' && r.resolvedBatch !== previewBatchFilter) return false;
      if (!q) return true;
      return (
        toEnDigits(r.rollNo).toLowerCase().includes(q) ||
        r.fullName.toLowerCase().includes(q) ||
        r.fatherName.toLowerCase().includes(q) ||
        r.phone.toLowerCase().includes(q) ||
        r.resolvedBatch.toLowerCase().includes(q)
      );
    });
  }, [enrichedRows, previewBatchFilter, previewSearch]);

  const newRows = enrichedRows.filter((r) => !r.isExisting);
  const existingCount = enrichedRows.length - newRows.length;

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setLoadingFile(true);
    setImportFileName(file.name);
    setRenameMap({});
    setPreviewBatchFilter('ALL');
    const lower = file.name.toLowerCase();
    setSourceType(lower.endsWith('.docx') ? 'DOCX' : lower.endsWith('.pdf') ? 'PDF' : 'EXCEL');

    try {
      const fd = new FormData();
      fd.append('file', file);
      if (batchName.trim()) fd.append('batchName', batchName.trim());

      const res = await fetch('/api/v1/batches/import', {
        method: 'POST',
        body: fd,
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || (isBangla ? 'ফাইল পড়া যায়নি।' : 'Could not parse file.'));
        setSheets([]);
        return;
      }

      const parsedSheets: ParsedSheetGroup[] = json.sheets || [];
      setSheets(parsedSheets);
      setSelectedTab(parsedSheets.length > 1 ? '__ALL__' : parsedSheets[0]?.name || '__ALL__');
      const totalCount = parsedSheets.reduce((sum, s) => sum + s.students.length, 0);
      if (totalCount === 0) {
        toast.error(isBangla ? 'ফাইল থেকে শিক্ষার্থীর তথ্য পাওয়া যায়নি।' : 'No student rows found in file.');
      } else {
        toast.success(
          isBangla ? `ফাইল থেকে ${d(totalCount)} জন শিক্ষার্থীর তথ্য পাওয়া গেছে।` : `Loaded ${totalCount} students from file.`
        );
      }
    } catch {
      toast.error(isBangla ? 'ফাইল প্রসেস করতে সমস্যা হয়েছে।' : 'Failed to process file.');
    } finally {
      setLoadingFile(false);
    }
  };

  const handleLoadUrl = async () => {
    const url = sheetUrl.trim();
    if (!url) {
      toast.error(isBangla ? 'গুগল শিট বা গুগল ডক্সের লিংক দিন।' : 'Paste a Google Sheet or Docs URL.');
      return;
    }

    setLoadingFile(true);
    setRenameMap({});
    setPreviewBatchFilter('ALL');
    setSourceType('GOOGLE_SHEET');

    try {
      const res = await fetch('/api/v1/batches/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'fetch_url',
          url,
          batchName: batchName.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || (isBangla ? 'লিংক থেকে ডেটা লোড করা যায়নি।' : 'Failed to load URL.'));
        return;
      }

      const parsedSheets: ParsedSheetGroup[] = json.sheets || [];
      setImportFileName(json.fileName || 'Google Sheet');
      setSheets(parsedSheets);
      setSelectedTab(parsedSheets.length > 1 ? '__ALL__' : parsedSheets[0]?.name || '__ALL__');
      const totalCount = parsedSheets.reduce((sum, s) => sum + s.students.length, 0);
      if (totalCount === 0) {
        toast.error(isBangla ? 'শিট থেকে কোনো শিক্ষার্থীর তথ্য পাওয়া যায়নি।' : 'No student rows detected.');
      } else {
        toast.success(
          isBangla ? `শিট থেকে ${d(totalCount)} জন শিক্ষার্থী লোড হয়েছে।` : `Loaded ${totalCount} students.`
        );
      }
    } catch {
      toast.error(isBangla ? 'শিট লোড করতে নেটওয়ার্ক সমস্যা হয়েছে।' : 'Network error loading URL.');
    } finally {
      setLoadingFile(false);
    }
  };

  const handleSubmit = async () => {
    if (!startDate || !expectedEndDate || new Date(expectedEndDate) <= new Date(startDate)) {
      toast.error(isBangla ? 'ব্যাচ সমাপ্তির তারিখ অবশ্যই শুরুর তারিখের পর হতে হবে।' : 'End date must be after start date.');
      return;
    }

    // Mode A: File or Google Sheet has parsed student rows -> import batches + students together
    if (enrichedRows.length > 0) {
      if (newRows.length === 0) {
        toast.error(isBangla ? 'এই ফাইলের সকল শিক্ষার্থী ইতিমধ্যেই ডেটাবেজে রয়েছে।' : 'All students already exist in database.');
        return;
      }

      setSubmitting(true);
      try {
        const res = await fetch('/api/v1/batches/import', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'commit_import',
            sourceType,
            fileName: importFileName || 'Batch Sheet Import',
            startDate,
            expectedEndDate,
            trackGroup: trackGroup || undefined,
            skipDuplicates: true,
            students: newRows.map((r) => ({
              rollNo: r.rollNo,
              fullName: r.fullName,
              phone: r.phone,
              fatherName: r.fatherName,
              batchName: r.resolvedBatch,
              email: r.email,
              dateOfBirth: r.dateOfBirth,
              bloodGroup: r.bloodGroup,
              address: r.address,
              nidNumber: r.nidNumber,
              birthCertNumber: r.birthCertNumber,
              emergencyContactName: r.emergencyContactName,
              emergencyContactPhone: r.emergencyContactPhone,
              trackGroup: r.trackGroup,
              level: r.level,
              educationBackground: r.educationBackground,
            })),
          }),
        });
        const json = await res.json();
        if (!res.ok) {
          toast.error(json.error || (isBangla ? 'সংরক্ষণ করা যায়নি।' : 'Import failed.'));
          return;
        }
        toast.success(json.message || (isBangla ? 'ব্যাচ ও শিক্ষার্থী সংরক্ষিত হয়েছে!' : 'Saved successfully!'));
        await onSuccess();
        onClose();
      } catch {
        toast.error(isBangla ? 'সার্ভারের সাথে সংযোগ পাওয়া যায়নি।' : 'Connection error.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Mode B: No file uploaded -> create batch directly with Name + Start Date + End Date
    const cleanName = batchName.trim();
    if (!cleanName) {
      toast.error(
        isBangla
          ? 'ব্যাচের নাম লিখুন অথবা সরাসরি শিট, ডক্স বা এক্সেল ফাইল আপলোড করুন।'
          : 'Enter a batch name or upload a sheet/docx/excel file.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/v1/batches', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: cleanName,
          startDate,
          expectedEndDate,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || (isBangla ? 'ব্যাচ তৈরি করা যায়নি।' : 'Failed to create batch.'));
        return;
      }
      toast.success(isBangla ? `"${cleanName}" ব্যাচ তৈরি হয়েছে!` : `Batch "${cleanName}" created!`);
      await onSuccess();
      onClose();
    } catch {
      toast.error(isBangla ? 'সার্ভারের সাথে সংযোগ পাওয়া যায়নি।' : 'Connection error.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppModal
      open={open}
      onClose={() => !submitting && onClose()}
      title={isBangla ? 'নতুন ব্যাচ তৈরি ও শিট আপলোড' : 'Create Batch & Import Sheet'}
      subtitle={
        isBangla
          ? 'ব্যাচের নাম বা বিভাগ নির্বাচন করুন অথবা সরাসরি ফাইল / লিংক আপলোড করুন'
          : 'Enter batch or division name, or upload a file / link directly'
      }
      maxWidthClass="max-w-3xl"
    >
      <div className="space-y-4">
        {/* Step 1: Batch/Division Name + Start Date + End Date */}
        <div className="glass-emerald-card-subtle p-4 rounded-2xl space-y-3 border border-emerald-200/70">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-extrabold text-[#0B4D2C] dark:text-emerald-300 text-xs sm:text-sm">
              {isBangla ? 'ব্যাচ ও বিভাগের নাম ও সময়সূচি' : 'Batch, Division & Schedule'}
            </h3>
            <span className="text-[11px] font-semibold text-slate-500">
              {isBangla
                ? 'শিট আপলোড করলে নাম ফাঁকা রাখলেও ফাইল থেকে নেবে'
                : 'Optional if included in the uploaded file'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-6">
              <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-200 mb-1">
                {isBangla ? 'ব্যাচের নাম বা বিভাগের নাম' : 'Batch or Division Name'}
              </label>
              <input
                type="text"
                value={batchName}
                onChange={(e) => setBatchName(e.target.value)}
                placeholder={isBangla ? 'যেমন: SBMC 44 বা Creative A (39-41)' : 'e.g. SBMC 44 or Creative A'}
                className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-[#0B4D2C]"
              />
            </div>

            <div className="sm:col-span-6">
              <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-200 mb-1">
                {isBangla ? 'বিভাগ (ঐচ্ছিক)' : 'Division (Optional)'}
              </label>
              <BrandedSelect
                ariaLabel={isBangla ? 'বিভাগ নির্বাচন করুন' : 'Select Division'}
                value={trackGroup}
                onChange={setTrackGroup}
                options={[
                  { value: '', label: isBangla ? 'সব বিভাগ / নির্ধারিত নয়' : 'All / Unspecified' },
                  ...TRACK_GROUP_OPTIONS.map((t) => ({ value: t.key, label: t.en })),
                ]}
              />
            </div>

            <div className="sm:col-span-6">
              <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-200 mb-1">
                {isBangla ? 'শুরুর তারিখ' : 'Start Date'}
              </label>
              <BrandedDatePicker
                value={startDate}
                onChange={setStartDate}
                label={isBangla ? 'শুরুর তারিখ' : 'Start Date'}
              />
            </div>

            <div className="sm:col-span-6">
              <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-200 mb-1">
                {isBangla ? 'সমাপ্তির তারিখ' : 'End Date'}
              </label>
              <BrandedDatePicker
                value={expectedEndDate}
                onChange={setExpectedEndDate}
                label={isBangla ? 'সমাপ্তির তারিখ' : 'End Date'}
              />
            </div>
          </div>

          {existingBatchNames.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              <span className="text-[11px] text-slate-500 font-semibold">
                {isBangla ? 'বিদ্যমান ব্যাচ:' : 'Existing batches:'}
              </span>
              {existingBatchNames.map((bName) => (
                <button
                  key={bName}
                  type="button"
                  onClick={() => setBatchName(bName)}
                  className={`px-2.5 py-0.5 rounded-lg border text-[11px] font-bold cursor-pointer transition ${
                    batchName.trim().toLowerCase() === bName.toLowerCase()
                      ? 'bg-[#0B4D2C] text-white border-[#0B4D2C]'
                      : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-emerald-200 dark:border-slate-700 hover:bg-emerald-50'
                  }`}
                >
                  {bName}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Step 2: Upload Excel / CSV / DOCX / PDF OR Google Sheet / Docs URL */}
        <div className="glass-emerald-card-subtle p-4 rounded-2xl space-y-3 border border-emerald-200/70">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-extrabold text-[#0B4D2C] dark:text-emerald-300 text-xs sm:text-sm">
              {isBangla ? 'PDF, শিট, ডক্স বা এক্সেল ফাইল আপলোড অথবা গুগল শিট লিংক' : 'Upload PDF, Sheet, Docs, Excel or Google Sheet URL'}
            </h3>
            {importFileName && (
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-[#0B4D2C] text-[11px] font-bold truncate max-w-[200px]">
                {importFileName}
              </span>
            )}
          </div>

          <label className="border-2 border-dashed border-emerald-300 hover:border-[#0B4D2C] rounded-2xl p-4 cursor-pointer transition flex flex-col sm:flex-row items-center justify-center gap-3 bg-white/90 dark:bg-slate-900/70 hover:bg-emerald-50/50">
            <input
              type="file"
              accept=".xlsx,.xls,.csv,.docx,.pdf"
              onChange={handleFileSelect}
              className="hidden"
            />
            <div className="w-10 h-10 rounded-2xl bg-[#EAF7EE] border border-[#CDEED8] flex items-center justify-center text-[#0B4D2C] shrink-0">
              <IconlyVector name="upload" size={20} />
            </div>
            <div className="text-center sm:text-left">
              <span className="font-extrabold text-xs sm:text-sm text-[#0B4D2C] dark:text-emerald-300 block">
                {loadingFile
                  ? isBangla ? 'ফাইল পড়া হচ্ছে...' : 'Reading file...'
                  : importFileName
                  ? isBangla ? `ফাইল পরিবর্তন করতে ক্লিক করুন — ${importFileName}` : `Change file — ${importFileName}`
                  : isBangla ? 'সরাসরি ফাইল আপলোড করুন' : 'Upload File Directly'}
              </span>
            </div>
          </label>

          <div className="pt-2 border-t border-emerald-100 dark:border-slate-700/70 space-y-1.5">
            <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block">
              {isBangla ? 'ইউআরএল লিংক:' : 'URL Link:'}
            </span>
            <div className="flex items-center gap-2">
              <input
                type="url"
                value={sheetUrl}
                onChange={(e) => setSheetUrl(e.target.value)}
                placeholder="https://docs.google.com/spreadsheets/d/..."
                className="flex-1 px-3.5 py-2 bg-white dark:bg-slate-900 border border-emerald-200 dark:border-slate-700 focus:border-[#0B4D2C] rounded-xl text-xs font-medium text-slate-900 dark:text-white outline-none"
              />
              <button
                type="button"
                disabled={loadingFile}
                onClick={handleLoadUrl}
                className="px-4 py-2 bg-[#0B4D2C] hover:bg-[#083820] text-white text-xs font-bold rounded-xl transition cursor-pointer shrink-0 disabled:opacity-50"
              >
                {loadingFile ? (isBangla ? 'লোড হচ্ছে...' : 'Loading...') : isBangla ? 'লোড করুন' : 'Load URL'}
              </button>
            </div>
          </div>
        </div>

        {/* Step 3: Multi-tab selector (if workbook has multiple sheets) */}
        {sheets.length > 1 && (
          <div className="glass-emerald-card-subtle p-3.5 rounded-2xl space-y-2 border border-emerald-200/70">
            <label className="font-extrabold text-[#0B4D2C] dark:text-emerald-300 text-xs block">
              {isBangla ? `শিট ট্যাব নির্বাচন করুন (${d(sheets.length)}টি ট্যাব)` : `Select Sheet Tab (${sheets.length} tabs)`}
            </label>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setSelectedTab('__ALL__');
                  setPreviewBatchFilter('ALL');
                }}
                className={`px-3 py-1.5 rounded-xl border text-[11px] font-extrabold transition cursor-pointer ${
                  selectedTab === '__ALL__'
                    ? 'bg-[#0B4D2C] text-white border-[#0B4D2C]'
                    : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-emerald-200'
                }`}
              >
                {isBangla ? 'সকল ট্যাব একসাথে' : 'All Tabs Combined'}
              </button>
              {sheets.map((sh) => (
                <button
                  key={sh.name}
                  type="button"
                  onClick={() => {
                    setSelectedTab(sh.name);
                    setPreviewBatchFilter('ALL');
                  }}
                  className={`px-3 py-1.5 rounded-xl border text-[11px] font-bold transition cursor-pointer ${
                    selectedTab === sh.name
                      ? 'bg-[#0B4D2C] text-white border-[#0B4D2C]'
                      : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-emerald-200'
                  }`}
                >
                  {sh.name} ({d(sh.students.length)})
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Step 4: Auto-detected Batches Rename Mapping (when batchName field is left blank) */}
        {enrichedRows.length > 0 && !batchName.trim() && detectedBatchGroups.length > 0 && (
          <div className="glass-emerald-card-subtle p-3.5 rounded-2xl space-y-2 border border-emerald-200/70">
            <div className="flex items-center justify-between gap-2">
              <span className="font-extrabold text-[#0B4D2C] dark:text-emerald-300 text-xs">
                {isBangla ? 'স্বয়ংক্রিয়ভাবে শনাক্তকৃত ব্যাচসমূহ' : 'Auto-Detected Batches'}
              </span>
              <span className="text-[10.5px] text-slate-500 font-semibold">
                {isBangla ? 'প্রয়োজনে ব্যাচের নাম পরিবর্তন করতে পারেন' : 'Rename if needed'}
              </span>
            </div>
            <div className="space-y-1.5 max-h-36 overflow-y-auto pr-0.5">
              {detectedBatchGroups.map((grp) => (
                <div
                  key={grp.detected}
                  className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 p-2 rounded-xl bg-white dark:bg-slate-900 border border-emerald-200/80 dark:border-slate-700"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-slate-800 text-[#0B4D2C] dark:text-emerald-300 text-[11px] font-bold truncate max-w-[180px]">
                      {grp.detected}
                    </span>
                    <span className="text-[11px] font-bold text-slate-500">
                      {isBangla ? `${d(grp.total)} জন • নতুন ${d(grp.newCount)}` : `${grp.total} total • ${grp.newCount} new`}
                    </span>
                  </div>
                  <input
                    type="text"
                    value={renameMap[grp.detected] !== undefined ? renameMap[grp.detected] : grp.detected}
                    onChange={(e) => setRenameMap((prev) => ({ ...prev, [grp.detected]: e.target.value }))}
                    className="w-full sm:w-52 px-2.5 py-1 bg-[#F4FAF6] dark:bg-slate-800 border border-emerald-200 dark:border-slate-700 rounded-lg text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-[#0B4D2C]"
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Step 5: Student Preview Table */}
        {enrichedRows.length > 0 && (
          <div className="glass-emerald-card-subtle p-3.5 rounded-2xl space-y-3 border border-emerald-200/70">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-extrabold text-xs text-[#0B4D2C] dark:text-emerald-300">
                {isBangla
                  ? `শিক্ষার্থী প্রিভিউ (${d(resolvedBatchSummary.length)}টি ব্যাচ)`
                  : `Student Preview (${resolvedBatchSummary.length} batches)`}
              </span>
              <div className="flex items-center gap-1.5">
                <span className="px-2.5 py-0.5 rounded-full bg-[#0B4D2C] text-white font-bold text-[10.5px]">
                  {isBangla ? `নতুন: ${d(newRows.length)} জন` : `New: ${newRows.length}`}
                </span>
                {existingCount > 0 && (
                  <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300 font-bold text-[10.5px]">
                    {isBangla ? `আগে আছে: ${d(existingCount)} জন` : `Existing: ${existingCount}`}
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setPreviewBatchFilter('ALL')}
                  className={`px-2.5 py-1 rounded-xl border text-[11px] font-bold cursor-pointer ${
                    previewBatchFilter === 'ALL'
                      ? 'bg-[#0B4D2C] text-white border-[#0B4D2C]'
                      : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-emerald-200'
                  }`}
                >
                  {isBangla ? `সব (${d(enrichedRows.length)})` : `All (${enrichedRows.length})`}
                </button>
                {resolvedBatchSummary.map(([bName, count]) => (
                  <button
                    key={bName}
                    type="button"
                    onClick={() => setPreviewBatchFilter(bName)}
                    className={`px-2.5 py-1 rounded-xl border text-[11px] font-bold cursor-pointer ${
                      previewBatchFilter === bName
                        ? 'bg-[#0B4D2C] text-white border-[#0B4D2C]'
                        : 'bg-white dark:bg-slate-800 text-[#0B4D2C] dark:text-emerald-300 border-emerald-200'
                    }`}
                  >
                    {bName}: {d(count)}
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={previewSearch}
                onChange={(e) => setPreviewSearch(e.target.value)}
                placeholder={isBangla ? 'রোল বা নাম দিয়ে খুঁজুন...' : 'Search roll or name...'}
                className="w-full sm:w-44 px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-emerald-200 dark:border-slate-700 rounded-xl text-[11px] font-semibold outline-none focus:border-[#0B4D2C]"
              />
            </div>

            <div className="max-h-60 overflow-auto modal-scroll-clean rounded-xl border border-emerald-200 dark:border-slate-700 bg-white dark:bg-slate-900">
              <table className="w-full text-left text-[11px] min-w-[560px]">
                <thead className="bg-[#EAF7EE] dark:bg-emerald-950/60 border-b border-emerald-200 dark:border-slate-700 sticky top-0 text-[#0B4D2C] dark:text-emerald-200 font-extrabold">
                  <tr>
                    <th className="p-2 w-12 text-center">{isBangla ? 'ক্রমিক' : 'SL'}</th>
                    <th className="p-2">{isBangla ? 'রোল নম্বর' : 'Roll No'}</th>
                    <th className="p-2">{isBangla ? 'শিক্ষার্থীর নাম' : 'Student Name'}</th>
                    <th className="p-2">{isBangla ? 'পিতার নাম' : "Father's Name"}</th>
                    <th className="p-2">{isBangla ? 'ফোন নম্বর' : 'Phone'}</th>
                    {enrichedRows.some((r) => r.email) && <th className="p-2">{isBangla ? 'ইমেইল' : 'Email'}</th>}
                    {enrichedRows.some((r) => r.bloodGroup) && <th className="p-2 text-center">{isBangla ? 'রক্ত' : 'Blood'}</th>}
                    <th className="p-2">{isBangla ? 'ব্যাচ' : 'Batch'}</th>
                    <th className="p-2 text-center">{isBangla ? 'অবস্থা' : 'Status'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredPreviewRows.map((row, idx) => (
                    <tr key={`${row.rollNo}-${row.idx}`} className={row.isExisting ? 'bg-amber-50/50 dark:bg-amber-950/20' : ''}>
                      <td className="p-2 text-center font-mono font-bold text-slate-500">{d(idx + 1)}</td>
                      <td className="p-2 font-mono font-bold text-[#0B4D2C] dark:text-emerald-300">{row.rollNo}</td>
                      <td className="p-2 font-semibold text-slate-900 dark:text-white">{row.fullName}</td>
                      <td className="p-2 text-slate-600 dark:text-slate-300">{row.fatherName || '—'}</td>
                      <td className="p-2 font-mono text-slate-700 dark:text-slate-300">{row.phone || '—'}</td>
                      {enrichedRows.some((r) => r.email) && (
                        <td className="p-2 text-slate-600 dark:text-slate-300">{row.email || '—'}</td>
                      )}
                      {enrichedRows.some((r) => r.bloodGroup) && (
                        <td className="p-2 text-center font-bold text-slate-700 dark:text-slate-300">{row.bloodGroup || '—'}</td>
                      )}
                      <td className="p-2 font-bold text-[#0B4D2C] dark:text-emerald-300">{row.resolvedBatch}</td>
                      <td className="p-2 text-center">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            row.isExisting
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-emerald-100 text-[#0B4D2C]'
                          }`}
                        >
                          {row.isExisting ? (isBangla ? 'আগে আছে' : 'Existing') : isBangla ? 'নতুন' : 'New'}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {filteredPreviewRows.length === 0 && (
                    <tr>
                      <td colSpan={9} className="p-5 text-center text-slate-400 font-semibold">
                        {isBangla ? 'এই ফিল্টারে কোনো শিক্ষার্থী পাওয়া যায়নি।' : 'No matching students.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <p className="text-[10.5px] font-semibold text-slate-500">
              {isBangla
                ? 'ফাইলে যেসব তথ্য রয়েছে তা সরাসরি যুক্ত হবে; অনুপস্থিত তথ্যগুলো খালি থাকবে এবং শিক্ষার্থী নিজের প্রোফাইল থেকে যোগ করে নিতে পারবে।'
                : 'Available fields are imported directly; missing fields stay blank for students to complete from their profile.'}
            </p>
          </div>
        )}

        {/* Footer Actions */}
        <div className="pt-2 border-t border-emerald-100 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-bold text-slate-500">
            {enrichedRows.length > 0
              ? isBangla
                ? `${d(newRows.length)} জন নতুন শিক্ষার্থী ডেটাবেজে সংরক্ষিত হবে`
                : `${newRows.length} new students ready to save`
              : ''}
          </span>

          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer transition"
            >
              {isBangla ? 'বাতিল' : 'Cancel'}
            </button>
            <button
              type="button"
              disabled={submitting || (enrichedRows.length > 0 && newRows.length === 0)}
              onClick={handleSubmit}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#06381F] via-[#0B4D2C] to-[#12633D] text-white text-xs font-extrabold shadow-sm cursor-pointer transition disabled:opacity-45 disabled:cursor-not-allowed"
            >
              {submitting
                ? isBangla ? 'সংরক্ষণ হচ্ছে...' : 'Saving...'
                : enrichedRows.length > 0
                ? isBangla ? `ব্যাচ ও শিক্ষার্থী সংরক্ষণ (${d(newRows.length)})` : `Save Batch & Students (${newRows.length})`
                : isBangla ? 'ব্যাচ তৈরি করুন' : 'Create Batch'}
            </button>
          </div>
        </div>
      </div>
    </AppModal>
  );
}
