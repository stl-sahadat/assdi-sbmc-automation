'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { Iconly3DBadge } from '@/components/icons/IconlyPro';
import { BrandedSelect } from '@/components/ui/BrandedSelect';
import { BrandedDatePicker } from '@/components/ui/BrandedCalendar';
import { useLanguage } from '@/contexts/LanguageContext';
import toast from 'react-hot-toast';

export default function AdminNoticesPage() {
  const { isBangla, d } = useLanguage();
  const [data, setData] = useState<any>({ notices: [], emailLogs: [], batches: [], students: [] });
  const [editingNoticeId, setEditingNoticeId] = useState<string | null>(null);
  const [noticeSourceFilter, setNoticeSourceFilter] = useState<'ALL' | 'ADMIN' | 'TEACHER'>('ALL');

  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [content, setContent] = useState('');
  const [label, setLabel] = useState('URGENT ANNOUNCEMENT');
  const [priority, setPriority] = useState('HIGH');
  const [targetAudience, setTargetAudience] = useState('ALL');
  const [targetBatchId, setTargetBatchId] = useState('');
  const [targetLevel, setTargetLevel] = useState('LEVEL_1');
  const [selectedStudentRolls, setSelectedStudentRolls] = useState<string[]>([]);
  const [studentRollFilter, setStudentRollFilter] = useState('');
  const [selectedTeacherIds, setSelectedTeacherIds] = useState<string[]>([]);
  const [teacherFilter, setTeacherFilter] = useState('');
  const [showInBanner, setShowInBanner] = useState(true);
  const [requireAck, setRequireAck] = useState(true);
  const [sendEmail, setSendEmail] = useState(true);
  const [expiresAt, setExpiresAt] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadNotices = async () => {
    const res = await fetch('/api/v1/notices', { cache: 'no-store' });
    if (res.ok) {
      const json = await res.json();
      setData(json);
      if (!targetBatchId && json.batches?.[0]) setTargetBatchId(json.batches[0].id);
    }
  };

  useEffect(() => {
    loadNotices();
  }, []);

  const batchOptions = useMemo(
    () => (data.batches || []).map((b: any) => ({ value: b.id, label: b.name })),
    [data.batches]
  );

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const payload = editingNoticeId
        ? {
            action: 'update_notice',
            noticeId: editingNoticeId,
            title: title.trim(),
            summary: summary.trim(),
            content: content.trim(),
            label,
            priority,
            showInBanner,
            expiresAt: expiresAt ? `${expiresAt}T23:59:59` : null,
          }
        : {
            title: title.trim(),
            summary: summary.trim(),
            content: content.trim(),
            label,
            priority,
            targetAudience,
            targetBatchId: targetAudience === 'BATCH' ? targetBatchId : null,
            targetLevel: targetAudience === 'LEVEL' ? targetLevel : null,
            targetStudentIds:
              targetAudience === 'SELECTED_STUDENTS' ? selectedStudentRolls.join(',') : null,
            targetTeacherIds:
              targetAudience === 'SELECTED_TEACHERS' ? selectedTeacherIds.join(',') : null,
            showInBanner,
            requireAck,
            sendEmail,
            expiresAt: expiresAt ? `${expiresAt}T23:59:59` : null,
          };

      const res = await fetch('/api/v1/notices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        toast.success(
          editingNoticeId
            ? isBangla
              ? 'নোটিশ হালনাগাদ করা হয়েছে!'
              : 'Notice updated!'
            : isBangla
            ? 'নোটিশ ও ব্রেকিং-নিউজ ব্যানার প্রকাশিত হয়েছে!'
            : 'Notice & banner published!'
        );
        setEditingNoticeId(null);
        setTitle('');
        setSummary('');
        setContent('');
        setExpiresAt('');
        setSelectedStudentRolls([]);
        setSelectedTeacherIds([]);
        await loadNotices();
      } else {
        toast.error(isBangla ? 'নোটিশ প্রকাশ করা যায়নি।' : 'Failed to publish notice');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DashboardShell>
      <div className="space-y-6">
        <div className="glass-3d-bento rounded-[26px] p-5 flex items-center gap-4">
          <Iconly3DBadge name="bell" tone="rose" size="lg" floating />
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              {isBangla ? 'ব্রেকিং-নিউজ ব্যানার, নোটিশ ও ইমেইল অটোমেশন' : 'Breaking-News Banner & Notice Management'}
            </h1>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {isBangla
                ? 'প্রায়োরিটি লেভেল, ব্যাচ/লেভেল/টিচার/স্টাফ টার্গেটিং, মেয়াদোত্তীর্ণ তারিখ, স্বীকৃতি (Acknowledgment) ও ইমেইল ডেলিভারি লগ।'
                : 'Configure priority levels, audience targeting, banner visibility, expiration, acknowledgments & email logs.'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={handlePublish} className="lg:col-span-5 glass-3d-bento rounded-[26px] p-5 space-y-3 text-xs h-fit">
            <h2 className="text-base font-black text-slate-900 dark:text-white">
              {isBangla ? 'নতুন নোটিশ তৈরি ও প্রকাশ' : 'Create & Publish Notice'}
            </h2>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              placeholder={isBangla ? 'নোটিশের শিরোনাম লিখুন' : 'Headline / Notice Title'}
              className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-200 bg-white font-semibold outline-none focus:border-[#0B4D2C]"
            />
            <input
              type="text"
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder={isBangla ? 'ব্যানারের সংক্ষিপ্ত সারাংশ (ঐচ্ছিক)' : 'Short banner summary'}
              className="w-full px-3.5 py-2 rounded-xl border border-emerald-200 bg-white outline-none focus:border-[#0B4D2C]"
            />
            <textarea
              rows={3}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              required
              placeholder={isBangla ? 'নোটিশের বিস্তারিত বিবরণ...' : 'Full notice details...'}
              className="w-full px-3.5 py-2 rounded-xl border border-emerald-200 bg-white outline-none focus:border-[#0B4D2C]"
            />
            <div className="grid grid-cols-2 gap-2">
              <BrandedSelect
                ariaLabel="Label"
                value={label}
                onChange={setLabel}
                options={[
                  { value: 'IMPORTANT NOTICE', label: isBangla ? 'জরুরি নোটিশ (IMPORTANT)' : 'IMPORTANT NOTICE' },
                  { value: 'URGENT ANNOUNCEMENT', label: isBangla ? 'বিশেষ ঘোষণা (URGENT)' : 'URGENT ANNOUNCEMENT' },
                  { value: 'BREAKING NEWS', label: isBangla ? 'ব্রেকিং নিউজ (BREAKING)' : 'BREAKING NEWS' },
                ]}
              />
              <BrandedSelect
                ariaLabel="Priority"
                value={priority}
                onChange={setPriority}
                options={[
                  { value: 'CRITICAL', label: isBangla ? 'সর্বোচ্চ (CRITICAL)' : 'CRITICAL' },
                  { value: 'HIGH', label: isBangla ? 'উচ্চ (HIGH)' : 'HIGH' },
                  { value: 'NORMAL', label: isBangla ? 'সাধারণ (NORMAL)' : 'NORMAL' },
                  { value: 'INFORMATIONAL', label: isBangla ? 'তথ্যমূলক (INFO)' : 'INFORMATIONAL' },
                ]}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <BrandedSelect
                ariaLabel="Target Audience"
                value={targetAudience}
                onChange={setTargetAudience}
                options={[
                  { value: 'ALL', label: isBangla ? 'সকল অনুমোদিত ব্যবহারকারী' : 'All Authorized Users' },
                  { value: 'BATCH', label: isBangla ? 'নির্দিষ্ট ব্যাচ (Batch)' : 'Specific Batch' },
                  { value: 'LEVEL', label: isBangla ? 'নির্দিষ্ট লেভেল (Level 1/2)' : 'Specific Level' },
                  { value: 'SELECTED_STUDENTS', label: isBangla ? 'নির্বাচিত শিক্ষার্থী (Rolls)' : 'Selected Students' },
                  { value: 'TEACHERS', label: isBangla ? 'সকল শিক্ষক' : 'All Teachers' },
                  { value: 'SELECTED_TEACHERS', label: isBangla ? 'নির্দিষ্ট শিক্ষক(গণ)' : 'Selected Teachers' },
                  { value: 'RESIDENTIAL_STAFF', label: isBangla ? 'আবাসিক স্টাফ' : 'Residential Staff' },
                  { value: 'ADMINS', label: isBangla ? 'শুধুমাত্র অ্যাডমিন' : 'Administrators' },
                ]}
              />
              <BrandedDatePicker
                value={expiresAt}
                onChange={setExpiresAt}
                placeholderBn="মেয়াদ শেষের তারিখ (ঐচ্ছিক)"
                placeholderEn="Expires On (Optional)"
              />
            </div>

            {targetAudience === 'BATCH' && batchOptions.length > 0 && (
              <BrandedSelect
                ariaLabel="Target Batch"
                value={targetBatchId}
                onChange={setTargetBatchId}
                options={batchOptions}
              />
            )}
            {targetAudience === 'LEVEL' && (
              <BrandedSelect
                ariaLabel="Target Level"
                value={targetLevel}
                onChange={setTargetLevel}
                options={[
                  { value: 'LEVEL_1', label: 'Level 1' },
                  { value: 'LEVEL_2', label: 'Level 2' },
                ]}
              />
            )}
            {targetAudience === 'SELECTED_STUDENTS' && (
              <div className="rounded-xl border border-emerald-200 bg-white p-3 space-y-2">
                <input
                  type="text"
                  value={studentRollFilter}
                  onChange={(e) => setStudentRollFilter(e.target.value)}
                  placeholder={isBangla ? 'রোল বা নাম লিখে শিক্ষার্থী বাছাই করুন...' : 'Filter student roll or name...'}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 text-xs"
                />
                <div className="max-h-32 overflow-y-auto space-y-1">
                  {(data.students || [])
                    .filter((s: any) => {
                      const q = studentRollFilter.trim().toLowerCase();
                      if (!q) return true;
                      return (
                        String(s.studentIdNumber || '').toLowerCase().includes(q) ||
                        String(s.user?.fullName || '').toLowerCase().includes(q)
                      );
                    })
                    .slice(0, 40)
                    .map((s: any) => {
                      const checked = selectedStudentRolls.includes(s.studentIdNumber);
                      return (
                        <label key={s.id} className="flex items-center gap-2 text-xs cursor-pointer">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              setSelectedStudentRolls((prev) =>
                                e.target.checked
                                  ? [...prev, s.studentIdNumber]
                                  : prev.filter((x) => x !== s.studentIdNumber)
                              )
                            }
                            className="accent-[#0B4D2C]"
                          />
                          <span className="font-mono font-bold text-[#0B4D2C]">{s.studentIdNumber}</span>
                          <span className="text-slate-700 truncate">{s.user?.fullName}</span>
                        </label>
                      );
                    })}
                </div>
                <p className="text-[11px] font-bold text-[#0B4D2C]">
                  {isBangla ? `নির্বাচিত: ${d(selectedStudentRolls.length)} জন` : `Selected: ${selectedStudentRolls.length}`}
                </p>
              </div>
            )}

            {targetAudience === 'SELECTED_TEACHERS' && (
              <div className="rounded-xl border border-emerald-200 bg-white p-3 space-y-2">
                <input
                  type="text"
                  value={teacherFilter}
                  onChange={(e) => setTeacherFilter(e.target.value)}
                  placeholder={isBangla ? 'শিক্ষকের নাম বা আইডি লিখে খুঁজুন...' : 'Filter teacher name or ID...'}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 text-xs"
                />
                <div className="max-h-32 overflow-y-auto space-y-1">
                  {(data.teachers || [])
                    .filter((t: any) => {
                      const q = teacherFilter.trim().toLowerCase();
                      if (!q) return true;
                      return (
                        String(t.loginId || '').toLowerCase().includes(q) ||
                        String(t.fullName || '').toLowerCase().includes(q)
                      );
                    })
                    .map((t: any) => {
                      const checked = selectedTeacherIds.includes(t.id);
                      return (
                        <label key={t.id} className="flex items-center gap-2 text-xs cursor-pointer">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              setSelectedTeacherIds((prev) =>
                                e.target.checked ? [...prev, t.id] : prev.filter((x) => x !== t.id)
                              )
                            }
                            className="accent-[#0B4D2C]"
                          />
                          <span className="font-mono font-bold text-[#0B4D2C]">{t.loginId}</span>
                          <span className="text-slate-700 truncate">{t.fullName}</span>
                        </label>
                      );
                    })}
                </div>
                <p className="text-[11px] font-bold text-[#0B4D2C]">
                  {isBangla ? `নির্বাচিত শিক্ষক: ${d(selectedTeacherIds.length)} জন` : `Selected Teachers: ${selectedTeacherIds.length}`}
                </p>
              </div>
            )}

            <div className="space-y-1.5 pt-1 text-slate-700">
              <label className="flex items-center gap-2 font-semibold cursor-pointer">
                <input type="checkbox" checked={showInBanner} onChange={(e) => setShowInBanner(e.target.checked)} className="accent-[#0B4D2C]" />
                <span>{isBangla ? 'ড্যাশবোর্ডের শীর্ষ ব্রেকিং-নিউজ ব্যানারে দেখান' : 'Show in Top Breaking-News Banner'}</span>
              </label>
              <label className="flex items-center gap-2 font-semibold cursor-pointer">
                <input type="checkbox" checked={requireAck} onChange={(e) => setRequireAck(e.target.checked)} className="accent-[#0B4D2C]" />
                <span>{isBangla ? 'ব্যবহারকারীর স্বীকৃতি (Acknowledgment) বাধ্যতামূলক' : 'Require User Acknowledgment'}</span>
              </label>
              <label className="flex items-center gap-2 font-semibold cursor-pointer">
                <input type="checkbox" checked={sendEmail} onChange={(e) => setSendEmail(e.target.checked)} className="accent-[#0B4D2C]" />
                <span>{isBangla ? 'ইমেইল নোটিফিকেশন পাঠান' : 'Dispatch Email Notification'}</span>
              </label>
            </div>
            <div className="flex gap-2">
              {editingNoticeId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingNoticeId(null);
                    setTitle('');
                    setSummary('');
                    setContent('');
                    setExpiresAt('');
                  }}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 font-bold"
                >
                  {isBangla ? 'বাতিল' : 'Cancel'}
                </button>
              )}
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-[#0B4D2C] to-[#13884D] text-white font-bold cursor-pointer disabled:opacity-60"
              >
                {submitting
                  ? isBangla
                    ? 'সংরক্ষণ হচ্ছে...'
                    : 'Saving...'
                  : editingNoticeId
                  ? isBangla
                    ? 'নোটিশ আপডেট করুন'
                    : 'Update Notice'
                  : isBangla
                  ? 'নোটিশ প্রকাশ করুন'
                  : 'Publish Notice'}
              </button>
            </div>
          </form>

          <div className="lg:col-span-7 space-y-5">
            <div className="glass-3d-bento rounded-[26px] p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-black text-slate-900 dark:text-white">
                  {isBangla ? `প্রকাশিত নোটিশ ও স্বীকৃতি (${d((data.notices || []).length)})` : 'Notices & Acknowledgment Tracking'}
                </h2>
                <div className="inline-flex rounded-xl bg-[#F3F7F5] p-1 border border-emerald-200 text-xs font-bold gap-1">
                  {([
                    { id: 'ALL', bn: 'সব', en: 'All' },
                    { id: 'ADMIN', bn: 'অ্যাডমিন', en: 'Admin' },
                    { id: 'TEACHER', bn: 'শিক্ষকের ক্লাস নোটিশ', en: 'Teacher Notices' },
                  ] as const).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setNoticeSourceFilter(f.id)}
                      className={`px-2.5 py-1 rounded-lg cursor-pointer ${noticeSourceFilter === f.id ? 'bg-[#0B4D2C] text-white' : 'text-[#0B4D2C]'}`}
                    >
                      {isBangla ? f.bn : f.en}
                    </button>
                  ))}
                </div>
              </div>
              {(data.notices || []).length === 0 ? (
                <p className="text-xs text-slate-500 py-6 text-center">
                  {isBangla ? 'এখনো কোনো নোটিশ প্রকাশ করা হয়নি।' : 'No notices published yet.'}
                </p>
              ) : (
                (data.notices || []).filter((n: any) => {
                  const isTeacher = n.label === 'CLASS NOTICE';
                  if (noticeSourceFilter === 'TEACHER') return isTeacher;
                  if (noticeSourceFilter === 'ADMIN') return !isTeacher;
                  return true;
                }).map((n: any) => (
                  <div key={n.id} className="p-3.5 rounded-xl glass-emerald-card-subtle border border-emerald-200/70 space-y-1.5 text-xs">
                    <div className="flex justify-between items-center gap-2">
                      <span className="font-bold text-[#0B4D2C]">
                        {n.label} • {n.priority} • {n.targetAudience}
                        {n.targetLevel ? ` (${n.targetLevel})` : ''}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-white font-bold">{n.status}</span>
                    </div>
                    <h3 className="text-sm font-bold text-slate-900">{n.title}</h3>
                    {n.summary && <p className="text-slate-600">{n.summary}</p>}
                    <div className="flex justify-between items-center text-slate-600 pt-1">
                      <span>
                        {isBangla ? 'স্বীকৃতি:' : 'Acknowledgments:'} <strong className="font-numeric">{d(n.acknowledgmentCount || 0)}</strong> |{' '}
                        {isBangla ? 'ব্যানার:' : 'Banner:'} <strong>{n.showInBanner ? (isBangla ? 'হ্যাঁ' : 'Yes') : (isBangla ? 'না' : 'No')}</strong>
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingNoticeId(n.id);
                            setTitle(n.title || '');
                            setSummary(n.summary || '');
                            setContent(n.content || '');
                            setLabel(n.label || 'IMPORTANT NOTICE');
                            setPriority(n.priority || 'NORMAL');
                            setShowInBanner(Boolean(n.showInBanner));
                            setExpiresAt(n.expiresAt ? new Date(n.expiresAt).toISOString().slice(0, 10) : '');
                          }}
                          className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-slate-700 font-bold cursor-pointer"
                        >
                          {isBangla ? 'এডিট' : 'Edit'}
                        </button>
                        {n.status !== 'ARCHIVED' && (
                          <button
                            type="button"
                            onClick={async () => {
                              await fetch('/api/v1/notices', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ action: 'archive', noticeId: n.id }),
                              });
                              toast.success(isBangla ? 'নোটিশ আর্কাইভ করা হয়েছে।' : 'Notice archived.');
                              await loadNotices();
                            }}
                            className="px-2.5 py-1 rounded-lg bg-slate-200 text-slate-800 font-bold cursor-pointer"
                          >
                            {isBangla ? 'আর্কাইভ' : 'Archive'}
                          </button>
                        )}
                        {n.status === 'PUBLISHED' && (
                          <button
                            type="button"
                            onClick={async () => {
                              await fetch('/api/v1/notices', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ action: 'expire', noticeId: n.id }),
                              });
                              toast.success(isBangla ? 'নোটিশটির মেয়াদ শেষ করা হয়েছে।' : 'Notice expired.');
                              await loadNotices();
                            }}
                            className="px-2.5 py-1 rounded-lg bg-rose-100 text-rose-700 font-bold cursor-pointer"
                          >
                            {isBangla ? 'মেয়াদ শেষ করুন' : 'Expire Now'}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="glass-3d-bento rounded-[26px] p-5 space-y-2">
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                {isBangla ? `ইমেইল নোটিফিকেশন ডেলিভারি লগ (${d((data.emailLogs || []).length)})` : 'Email Notification Logs'}
              </h3>
              <div className="max-h-48 overflow-y-auto space-y-1.5">
                {(data.emailLogs || []).length === 0 ? (
                  <p className="text-xs text-slate-500 py-4 text-center">{isBangla ? 'কোনো ইমেইল লগ নেই।' : 'No email logs yet.'}</p>
                ) : (
                  (data.emailLogs || []).map((em: any) => (
                    <div key={em.id} className="p-2.5 rounded-lg bg-white/80 border border-emerald-100 text-xs flex justify-between gap-2">
                      <span className="truncate">
                        <strong>{em.recipientEmail}</strong> — {em.subject}
                      </span>
                      <span className="font-bold text-[#0B4D2C] shrink-0">{em.status}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </DashboardShell>
  );
}
