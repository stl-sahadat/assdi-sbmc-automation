'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { ResidentialNavTabs } from '@/components/residential/ResidentialNavTabs';
import { BrandedSelect } from '@/components/ui/BrandedSelect';
import { ConfirmActionModal } from '@/components/ui/ConfirmActionModal';
import { useLanguage } from '@/contexts/LanguageContext';
import toast from 'react-hot-toast';

export default function ResidentialMaintenancePage() {
  const { isBangla, d } = useLanguage();
  const [data, setData] = useState<any>(null);

  // Maintenance form
  const [maintTitle, setMaintTitle] = useState('');
  const [maintDesc, setMaintDesc] = useState('');
  const [maintPriority, setMaintPriority] = useState('NORMAL');
  const [maintBuildingId, setMaintBuildingId] = useState('');
  const [maintRoomId, setMaintRoomId] = useState('');
  const [maintResponsible, setMaintResponsible] = useState('');

  // Incident / Complaint form
  const [incStudentId, setIncStudentId] = useState('');
  const [incCategory, setIncCategory] = useState('COMPLAINT');
  const [incTitle, setIncTitle] = useState('');
  const [incDesc, setIncDesc] = useState('');

  // Confirm modal
  const [confirmAction, setConfirmAction] = useState<
    | { type: 'create_maintenance' }
    | { type: 'update_maintenance'; id: string; status: string; title: string }
    | { type: 'create_incident' }
    | { type: 'update_incident'; id: string; isVerified?: boolean; status?: string; title: string }
    | null
  >(null);
  const [submitting, setSubmitting] = useState(false);

  const loadData = async () => {
    const res = await fetch('/api/v1/residential', { cache: 'no-store' });
    if (res.ok) setData(await res.json());
  };

  useEffect(() => {
    loadData();
  }, []);

  const buildings = useMemo(() => data?.buildings || [], [data]);
  const students = useMemo(() => data?.students || [], [data]);
  const maintenance = useMemo(() => data?.maintenance || [], [data]);
  const incidents = useMemo(() => data?.incidents || [], [data]);

  const roomOptions = useMemo(() => {
    const list: Array<{ value: string; label: string }> = [];
    for (const b of buildings) {
      if (maintBuildingId && b.id !== maintBuildingId) continue;
      for (const fl of b.floors || []) {
        for (const rm of fl.rooms || []) {
          list.push({ value: rm.id, label: `${b.code} • R-${rm.roomNumber}` });
        }
      }
    }
    return list;
  }, [buildings, maintBuildingId]);

  const executeConfirmed = async () => {
    if (!confirmAction) return;
    setSubmitting(true);
    try {
      let payload: any = null;
      if (confirmAction.type === 'create_maintenance') {
        payload = {
          action: 'create_maintenance',
          buildingId: maintBuildingId || null,
          roomId: maintRoomId || null,
          title: maintTitle.trim(),
          description: maintDesc.trim(),
          priority: maintPriority,
          responsible: maintResponsible.trim() || 'Campus Maintenance',
        };
      } else if (confirmAction.type === 'update_maintenance') {
        payload = {
          action: 'update_maintenance',
          id: confirmAction.id,
          status: confirmAction.status,
        };
      } else if (confirmAction.type === 'create_incident') {
        payload = {
          action: 'create_incident',
          studentId: incStudentId || null,
          category: incCategory,
          title: incTitle.trim(),
          description: incDesc.trim(),
        };
      } else if (confirmAction.type === 'update_incident') {
        payload = {
          action: 'update_incident',
          id: confirmAction.id,
          ...(typeof confirmAction.isVerified === 'boolean' ? { isVerified: confirmAction.isVerified } : {}),
          ...(confirmAction.status ? { status: confirmAction.status } : {}),
        };
      }

      const res = await fetch('/api/v1/residential', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || (isBangla ? 'সংরক্ষণ করা যায়নি।' : 'Operation failed.'));
        return;
      }

      if (confirmAction.type === 'create_maintenance') {
        toast.success(isBangla ? 'মেইনটেন্যান্স টিকেট যুক্ত হয়েছে!' : 'Maintenance ticket logged!');
        setMaintTitle('');
        setMaintDesc('');
        setMaintResponsible('');
      } else if (confirmAction.type === 'create_incident') {
        toast.success(isBangla ? 'অভিযোগ রেকর্ড করা হয়েছে (যাচাই অপেক্ষমাণ)!' : 'Incident logged (Unverified pending review).');
        setIncTitle('');
        setIncDesc('');
        setIncStudentId('');
      } else {
        toast.success(isBangla ? 'অবস্থা আপডেট করা হয়েছে!' : 'Status updated!');
      }

      setConfirmAction(null);
      await loadData();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DashboardShell>
      <div className="space-y-5">
        <ResidentialNavTabs
          summary={data?.summary}
          clearanceEnabled={data?.clearanceEnabled}
          reportType="seats"
        />

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
          {/* Left: Maintenance Tickets */}
          <div className="glass-3d-bento rounded-[26px] p-5 space-y-4">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              {isBangla ? 'মেইনটেন্যান্স ও মেরামত টিকেট' : 'Maintenance & Repair Tickets'}
            </h2>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                setConfirmAction({ type: 'create_maintenance' });
              }}
              className="space-y-2.5 text-xs bg-white/75 dark:bg-slate-900/60 p-4 rounded-2xl border border-emerald-100 dark:border-slate-700"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <BrandedSelect
                  ariaLabel={isBangla ? 'ভবন' : 'Building'}
                  placeholder={isBangla ? 'ভবন (ঐচ্ছিক)' : 'Building (Optional)'}
                  value={maintBuildingId}
                  onChange={(val) => {
                    setMaintBuildingId(val);
                    setMaintRoomId('');
                  }}
                  options={[
                    { value: '', label: isBangla ? 'সকল ভবন' : 'All Buildings' },
                    ...buildings.map((b: any) => ({ value: b.id, label: b.name })),
                  ]}
                />
                <BrandedSelect
                  ariaLabel={isBangla ? 'রুম' : 'Room'}
                  placeholder={isBangla ? 'রুম (ঐচ্ছিক)' : 'Room (Optional)'}
                  value={maintRoomId}
                  onChange={setMaintRoomId}
                  options={[
                    { value: '', label: isBangla ? 'নির্দিষ্ট রুম নয়' : 'General / No Room' },
                    ...roomOptions,
                  ]}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <BrandedSelect
                  ariaLabel={isBangla ? 'গুরুত্ব' : 'Priority'}
                  value={maintPriority}
                  onChange={setMaintPriority}
                  options={[
                    { value: 'LOW', label: isBangla ? 'কম গুরুত্বপূর্ণ (Low)' : 'Low' },
                    { value: 'NORMAL', label: isBangla ? 'স্বাভাবিক (Normal)' : 'Normal' },
                    { value: 'HIGH', label: isBangla ? 'জরুরি (High)' : 'High' },
                    { value: 'URGENT', label: isBangla ? 'অতি জরুরি (Urgent)' : 'Urgent' },
                  ]}
                />
                <input
                  type="text"
                  value={maintResponsible}
                  onChange={(e) => setMaintResponsible(e.target.value)}
                  placeholder={isBangla ? 'দায়িত্বপ্রাপ্ত ব্যক্তি (ঐচ্ছিক)' : 'Assigned person (optional)'}
                  className="px-3 py-2 rounded-xl border border-emerald-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-semibold"
                />
              </div>

              <input
                type="text"
                value={maintTitle}
                onChange={(e) => setMaintTitle(e.target.value)}
                required
                placeholder={isBangla ? 'সমস্যার শিরোনাম (যেমন: রুম ১০৪-এর লাইট নষ্ট)' : 'Issue title (e.g. Room 104 Light)'}
                className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-semibold"
              />
              <textarea
                rows={2}
                value={maintDesc}
                onChange={(e) => setMaintDesc(e.target.value)}
                required
                placeholder={isBangla ? 'বিস্তারিত বিবরণ লিখুন...' : 'Issue description...'}
                className="w-full px-3.5 py-2 rounded-xl border border-emerald-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-semibold"
              />
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#0B4D2C] to-[#13884D] text-white font-bold cursor-pointer"
              >
                {isBangla ? 'মেইনটেন্যান্স টিকেট তৈরি করুন' : 'Create Maintenance Ticket'}
              </button>
            </form>

            <div className="space-y-2 max-h-96 overflow-y-auto pr-1 text-xs">
              {maintenance.length === 0 ? (
                <p className="text-slate-400 text-center py-4">
                  {isBangla ? 'কোনো মেইনটেন্যান্স টিকেট নেই।' : 'No maintenance tickets yet.'}
                </p>
              ) : (
                maintenance.map((m: any) => (
                  <div
                    key={m.id}
                    className="p-3.5 rounded-2xl glass-emerald-card-subtle border border-emerald-200/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                  >
                    <div className="space-y-0.5">
                      <div className="font-bold text-slate-900 dark:text-white">{m.title}</div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-300">{m.description}</div>
                      <div className="text-[10.5px] font-bold text-slate-500 font-numeric">
                        {m.building?.code ? `${m.building.code} ` : ''}
                        {m.room?.roomNumber ? `• R-${m.room.roomNumber} ` : ''}
                        • {m.priority} • {m.status} • {d(String(m.reportedAt).slice(0, 10))}
                      </div>
                    </div>
                    {m.status !== 'COMPLETED' && (
                      <div className="flex gap-1.5 shrink-0">
                        {m.status === 'PENDING' && (
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmAction({
                                type: 'update_maintenance',
                                id: m.id,
                                status: 'IN_PROGRESS',
                                title: m.title,
                              })
                            }
                            className="px-2.5 py-1 rounded-lg bg-amber-600 text-white font-bold cursor-pointer"
                          >
                            {isBangla ? 'চলমান' : 'Start'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmAction({
                              type: 'update_maintenance',
                              id: m.id,
                              status: 'COMPLETED',
                              title: m.title,
                            })
                          }
                          className="px-2.5 py-1 rounded-lg bg-[#0B4D2C] text-white font-bold cursor-pointer"
                        >
                          {isBangla ? 'সম্পন্ন' : 'Complete'}
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Right: Incidents & Complaints */}
          <div className="glass-3d-bento rounded-[26px] p-5 space-y-4">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              {isBangla ? 'অভিযোগ ও ইনসিডেন্ট ব্যবস্থাপনা' : 'Hostel Complaints & Incidents'}
            </h2>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                setConfirmAction({ type: 'create_incident' });
              }}
              className="space-y-2.5 text-xs bg-white/75 dark:bg-slate-900/60 p-4 rounded-2xl border border-rose-100 dark:border-slate-700"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <BrandedSelect
                  ariaLabel={isBangla ? 'সংশ্লিষ্ট শিক্ষার্থী' : 'Related Student'}
                  placeholder={isBangla ? 'শিক্ষার্থী (ঐচ্ছিক)' : 'Student (Optional)'}
                  value={incStudentId}
                  onChange={setIncStudentId}
                  options={[
                    { value: '', label: isBangla ? 'সাধারণ / নির্দিষ্ট কেউ নয়' : 'General / Unassigned' },
                    ...students.map((st: any) => ({
                      value: st.id,
                      label: `${st.studentIdNumber} — ${st.user?.fullName}`,
                    })),
                  ]}
                />
                <BrandedSelect
                  ariaLabel={isBangla ? 'ধরন' : 'Category'}
                  value={incCategory}
                  onChange={setIncCategory}
                  options={[
                    { value: 'COMPLAINT', label: isBangla ? 'সাধারণ অভিযোগ' : 'Complaint' },
                    { value: 'INCIDENT', label: isBangla ? 'অনাকাঙ্ক্ষিত ঘটনা' : 'Incident' },
                    { value: 'DISCIPLINARY', label: isBangla ? 'শৃঙ্খলাজনিত বিষয়' : 'Disciplinary' },
                  ]}
                />
              </div>

              <input
                type="text"
                value={incTitle}
                onChange={(e) => setIncTitle(e.target.value)}
                required
                placeholder={isBangla ? 'অভিযোগ বা ঘটনার সারসংক্ষেপ' : 'Complaint / incident summary'}
                className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-semibold"
              />
              <textarea
                rows={2}
                value={incDesc}
                onChange={(e) => setIncDesc(e.target.value)}
                required
                placeholder={isBangla ? 'বিস্তারিত তথ্য (যাচাই না করা পর্যন্ত অযাচাইকৃত অভিযোগ হিসেবে থাকবে)' : 'Details (stored as unverified allegation until verified)'}
                className="w-full px-3.5 py-2 rounded-xl border border-emerald-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-semibold"
              />
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-rose-700 hover:bg-rose-800 text-white font-bold cursor-pointer"
              >
                {isBangla ? 'অভিযোগ / ঘটনা লগ করুন' : 'Log Complaint / Incident'}
              </button>
            </form>

            <div className="space-y-2 max-h-96 overflow-y-auto pr-1 text-xs">
              {incidents.length === 0 ? (
                <p className="text-slate-400 text-center py-4">
                  {isBangla ? 'কোনো অভিযোগ বা ইনসিডেন্ট রেকর্ড নেই।' : 'No incidents or complaints recorded.'}
                </p>
              ) : (
                incidents.map((inc: any) => (
                  <div
                    key={inc.id}
                    className="p-3.5 rounded-2xl bg-rose-50/50 dark:bg-rose-950/20 border border-rose-200/70 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-slate-900 dark:text-white">{inc.title}</span>
                      <div className="flex items-center gap-1.5 text-[10.5px] font-bold">
                        <span
                          className={`px-2 py-0.5 rounded-full ${
                            inc.isVerified ? 'bg-emerald-100 text-[#0B4D2C]' : 'bg-amber-100 text-amber-900'
                          }`}
                        >
                          {inc.isVerified ? (isBangla ? 'যাচাইকৃত' : 'Verified') : isBangla ? 'অযাচাইকৃত অভিযোগ' : 'Unverified'}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-700">
                          {inc.status}
                        </span>
                      </div>
                    </div>
                    {inc.student && (
                      <div className="text-[11px] font-bold text-[#0B4D2C]">
                        {inc.student.studentIdNumber} — {inc.student.user?.fullName}
                      </div>
                    )}
                    <p className="text-[11px] text-slate-700 dark:text-slate-300">{inc.description}</p>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {!inc.isVerified && (
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmAction({
                              type: 'update_incident',
                              id: inc.id,
                              isVerified: true,
                              status: 'UNDER_REVIEW',
                              title: inc.title,
                            })
                          }
                          className="px-2.5 py-1 rounded-lg bg-amber-600 text-white font-bold text-[11px] cursor-pointer"
                        >
                          {isBangla ? 'যাচাই নিশ্চিত করুন' : 'Verify Fact'}
                        </button>
                      )}
                      {inc.status !== 'RESOLVED' && (
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmAction({
                              type: 'update_incident',
                              id: inc.id,
                              status: 'RESOLVED',
                              title: inc.title,
                            })
                          }
                          className="px-2.5 py-1 rounded-lg bg-[#0B4D2C] text-white font-bold text-[11px] cursor-pointer"
                        >
                          {isBangla ? 'সমাধান সম্পন্ন' : 'Mark Resolved'}
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      <ConfirmActionModal
        open={Boolean(confirmAction)}
        onClose={() => setConfirmAction(null)}
        onConfirm={executeConfirmed}
        loading={submitting}
        tone={confirmAction?.type === 'create_incident' ? 'warning' : 'emerald'}
        title={
          confirmAction?.type === 'create_maintenance'
            ? isBangla ? 'মেইনটেন্যান্স টিকেট নিশ্চিতকরণ' : 'Confirm Maintenance Ticket'
            : confirmAction?.type === 'update_maintenance'
            ? isBangla ? 'টিকেট অবস্থা পরিবর্তন নিশ্চিতকরণ' : 'Confirm Ticket Status Update'
            : confirmAction?.type === 'create_incident'
            ? isBangla ? 'অভিযোগ রেকর্ড নিশ্চিতকরণ' : 'Confirm Log Complaint'
            : isBangla ? 'অভিযোগ আপডেট নিশ্চিতকরণ' : 'Confirm Incident Update'
        }
        message={
          confirmAction?.type === 'create_maintenance'
            ? isBangla
              ? `"${maintTitle.trim()}" শিরোনামে নতুন মেইনটেন্যান্স টিকেট তৈরি করতে চান?`
              : `Create maintenance ticket "${maintTitle.trim()}"?`
            : confirmAction?.type === 'create_incident'
            ? isBangla
              ? `"${incTitle.trim()}" অভিযোগটি রেকর্ড করতে চান?`
              : `Record complaint "${incTitle.trim()}"?`
            : confirmAction && 'title' in confirmAction
            ? isBangla
              ? `"${confirmAction.title}"-এর অবস্থা আপডেট করতে চান?`
              : `Update status for "${confirmAction.title}"?`
            : ''
        }
      />
    </DashboardShell>
  );
}
