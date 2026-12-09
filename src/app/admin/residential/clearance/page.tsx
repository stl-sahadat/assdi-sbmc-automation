'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { ResidentialNavTabs } from '@/components/residential/ResidentialNavTabs';
import { BrandedSelect } from '@/components/ui/BrandedSelect';
import { ConfirmActionModal } from '@/components/ui/ConfirmActionModal';
import { useLanguage } from '@/contexts/LanguageContext';
import toast from 'react-hot-toast';

function matchesClearanceGroup(st: any, filterKey: string): boolean {
  if (!filterKey || filterKey === 'ALL') return true;
  if (filterKey === 'RESIDENTS_ONLY') return Boolean(st.seatId);
  if (filterKey.startsWith('CYCLE_')) return true;
  if (filterKey.startsWith('ROLL_')) return st.rollBatch === filterKey.replace('ROLL_', '');
  if (filterKey === 'CREATIVE_A' || filterKey === 'CREATIVE_B' || filterKey === 'BUSINESS') {
    return st.trackGroup === filterKey;
  }
  if (filterKey === 'LEVEL_1' || filterKey === 'LEVEL_2') return st.englishLevel === filterKey;
  return st.batchId === filterKey;
}

export default function ResidentialClearancePage() {
  const { isBangla, d } = useLanguage();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [batchFilter, setBatchFilter] = useState('ALL');
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});

  const [drafts, setDrafts] = useState<
    Record<
      string,
      {
        roomVacated: boolean;
        itemsReturned: boolean;
        noMaintenanceIssue: boolean;
        officerConfirmed: boolean;
        remarks: string;
      }
    >
  >({});

  const [confirmAction, setConfirmAction] = useState<
    | { type: 'toggle_feature'; nextEnabled: boolean }
    | { type: 'save_clearance'; studentId: string; studentName: string }
    | { type: 'bulk_save'; targetStudents: any[] }
    | null
  >(null);
  const [submitting, setSubmitting] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/v1/residential', { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        setData(json);
        const map: Record<string, any> = {};
        for (const c of json.clearances || []) {
          map[c.studentId] = {
            roomVacated: Boolean(c.roomVacated),
            itemsReturned: Boolean(c.itemsReturned),
            noMaintenanceIssue: Boolean(c.noMaintenanceIssue),
            officerConfirmed: Boolean(c.officerConfirmed),
            remarks: c.remarks || '',
          };
        }
        setDrafts(map);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const clearanceEnabled = Boolean(data?.clearanceEnabled);
  const allStudents = useMemo(() => data?.students || [], [data]);

  const batchOptions = useMemo(() => {
    const cycleLabel = data?.activeCycleLabel || '39-41';
    const rolls = new Set<string>(['39', '40', '41']);
    for (const st of allStudents) {
      if (st.rollBatch) rolls.add(String(st.rollBatch));
    }
    return [
      { value: 'ALL', label: isBangla ? 'সকল শিক্ষার্থী' : 'All Students' },
      { value: 'RESIDENTS_ONLY', label: isBangla ? 'শুধু আবাসিক সিটধারী' : 'Assigned Residents Only' },
      { value: `CYCLE_${cycleLabel}`, label: `SBMC (${cycleLabel})` },
      ...Array.from(rolls)
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
        .map((r) => ({ value: `ROLL_${r}`, label: `SBMC ${r}` })),
      { value: 'CREATIVE_A', label: `Creative A (${cycleLabel})` },
      { value: 'CREATIVE_B', label: `Creative B (${cycleLabel})` },
      { value: 'BUSINESS', label: `Business (${cycleLabel})` },
    ];
  }, [allStudents, data?.activeCycleLabel, isBangla]);

  const students = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allStudents.filter((s: any) => {
      if (!matchesClearanceGroup(s, batchFilter)) return false;
      if (!q) return true;
      return (
        s.studentIdNumber.toLowerCase().includes(q) ||
        (s.user?.fullName || '').toLowerCase().includes(q) ||
        (s.seatLabel || '').toLowerCase().includes(q)
      );
    });
  }, [allStudents, batchFilter, search]);

  const executeConfirmed = async () => {
    if (!confirmAction) return;
    setSubmitting(true);
    try {
      let payload: any = null;
      if (confirmAction.type === 'toggle_feature') {
        payload = { action: 'toggle_clearance_feature', isEnabled: confirmAction.nextEnabled };
      } else if (confirmAction.type === 'save_clearance') {
        const dRow = drafts[confirmAction.studentId] || {
          roomVacated: false,
          itemsReturned: false,
          noMaintenanceIssue: false,
          officerConfirmed: false,
          remarks: '',
        };
        payload = {
          action: 'update_clearance',
          studentId: confirmAction.studentId,
          ...dRow,
        };
      } else if (confirmAction.type === 'bulk_save') {
        payload = {
          action: 'bulk_update_clearance',
          records: confirmAction.targetStudents.map((st: any) => ({
            studentId: st.id,
            ...getRow(st.id),
          })),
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

      if (confirmAction.type === 'toggle_feature') {
        toast.success(
          confirmAction.nextEnabled
            ? isBangla ? 'আবাসিক ক্লিয়ারেন্স চালু করা হয়েছে।' : 'Clearance enabled.'
            : isBangla ? 'আবাসিক ক্লিয়ারেন্স বন্ধ করা হয়েছে (পূর্বের ডেটা সুরক্ষিত আছে)।' : 'Clearance disabled (data preserved).'
        );
      } else {
        toast.success(isBangla ? 'ক্লিয়ারেন্স তথ্য সংরক্ষিত হয়েছে!' : 'Clearance updated!');
      }

      setConfirmAction(null);
      await loadData();
    } finally {
      setSubmitting(false);
    }
  };

  const getRow = (studentId: string) =>
    drafts[studentId] || {
      roomVacated: false,
      itemsReturned: false,
      noMaintenanceIssue: false,
      officerConfirmed: false,
      remarks: '',
    };

  const setRowField = (studentId: string, field: string, value: any) => {
    setDrafts((prev) => ({
      ...prev,
      [studentId]: { ...getRow(studentId), [field]: value },
    }));
  };

  const targetBulkStudents = useMemo(() => {
    const chosen = students.filter((s: any) => selectedIds[s.id]);
    return chosen.length > 0 ? chosen : students;
  }, [students, selectedIds]);

  const bulkSetField = (field: 'roomVacated' | 'itemsReturned' | 'noMaintenanceIssue' | 'officerConfirmed', value: boolean) => {
    setDrafts((prev) => {
      const next = { ...prev };
      for (const st of targetBulkStudents) {
        next[st.id] = { ...(next[st.id] || getRow(st.id)), [field]: value };
      }
      return next;
    });
  };

  const bulkSetAllFour = (value: boolean) => {
    setDrafts((prev) => {
      const next = { ...prev };
      for (const st of targetBulkStudents) {
        const cur = next[st.id] || getRow(st.id);
        next[st.id] = {
          ...cur,
          roomVacated: value,
          itemsReturned: value,
          noMaintenanceIssue: value,
          officerConfirmed: value,
        };
      }
      return next;
    });
  };

  const allSelected = students.length > 0 && students.every((s: any) => selectedIds[s.id]);

  return (
    <DashboardShell>
      <div className="space-y-5">
        <ResidentialNavTabs
          summary={data?.summary}
          clearanceEnabled={data?.clearanceEnabled}
          reportType="clearance"
        />

        {/* Non-Destructive Toggle Card */}
        <div className="glass-3d-bento rounded-[26px] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              {isBangla ? 'কোর্স-শেষ ঐচ্ছিক আবাসিক ক্লিয়ারেন্স নিয়ন্ত্রণ' : 'Optional Course-End Residential Clearance'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {isBangla
                ? 'কোর্স শেষে প্রয়োজন অনুযায়ী চালু বা বন্ধ করা যায়—বন্ধ করলে আগের কোনো ডেটা মুছে যাবে না।'
                : 'Can be turned ON or OFF anytime at course completion without deleting existing records.'}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setConfirmAction({ type: 'toggle_feature', nextEnabled: !clearanceEnabled })}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold text-white cursor-pointer transition shrink-0 ${
              clearanceEnabled ? 'bg-amber-600 hover:bg-amber-700' : 'bg-[#0B4D2C] hover:bg-[#13884D]'
            }`}
          >
            {clearanceEnabled
              ? isBangla ? 'ক্লিয়ারেন্স মডিউল বন্ধ করুন' : 'Disable Clearance Module'
              : isBangla ? 'ক্লিয়ারেন্স মডিউল চালু করুন' : 'Enable Clearance Module'}
          </button>
        </div>

        {/* Clearance Checklist Table */}
        <div className="glass-3d-bento rounded-[26px] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                {isBangla ? 'শিক্ষার্থীভিত্তিক ছাড়পত্র চেকলিস্ট' : 'Student Clearance Checklist'}
              </h3>
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[#0B4D2C] text-xs font-bold font-numeric">
                {d(students.length)} {isBangla ? 'জন' : 'students'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <div className="w-48">
                <BrandedSelect
                  ariaLabel="Batch Filter"
                  value={batchFilter}
                  onChange={setBatchFilter}
                  options={batchOptions}
                />
              </div>
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={isBangla ? 'রোল, নাম বা রুম লিখলেই অটো সার্চ হবে...' : 'Auto-search roll, name or room...'}
                className="w-full sm:w-64 px-3.5 py-2 rounded-xl border border-emerald-200/80 dark:border-slate-700 bg-white/85 dark:bg-slate-900/70 outline-none focus:border-[#0B4D2C]"
              />
            </div>
          </div>

          {/* Full Bulk Control Bar */}
          {clearanceEnabled && students.length > 0 && (
            <div className="p-3 rounded-2xl bg-emerald-50/60 dark:bg-slate-900/60 border border-emerald-200/80 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-bold text-[#0B4D2C] mr-1">
                  {isBangla
                    ? `বাল্ক কন্ট্রোল (${d(targetBulkStudents.length)} জন):`
                    : `Bulk (${targetBulkStudents.length}):`}
                </span>
                <button
                  type="button"
                  onClick={() => bulkSetAllFour(true)}
                  className="px-2.5 py-1 rounded-lg bg-white border border-emerald-300 text-[#0B4D2C] font-bold cursor-pointer hover:bg-emerald-50"
                >
                  {isBangla ? 'সবগুলো টিক দিন' : 'Check All'}
                </button>
                <button
                  type="button"
                  onClick={() => bulkSetAllFour(false)}
                  className="px-2.5 py-1 rounded-lg bg-white border border-rose-200 text-rose-700 font-bold cursor-pointer hover:bg-rose-50"
                >
                  {isBangla ? 'সব টিক উঠান' : 'Uncheck All'}
                </button>
              </div>
              <button
                type="button"
                onClick={() => setConfirmAction({ type: 'bulk_save', targetStudents: targetBulkStudents })}
                className="px-4 py-1.5 rounded-xl bg-gradient-to-r from-[#0B4D2C] to-[#13884D] text-white font-bold cursor-pointer shadow-xs"
              >
                {isBangla
                  ? `একসাথে সংরক্ষণ করুন (${d(targetBulkStudents.length)} জন)`
                  : `Save All (${targetBulkStudents.length})`}
              </button>
            </div>
          )}

          {!clearanceEnabled && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-900">
              {isBangla
                ? 'ক্লিয়ারেন্স মডিউলটি বর্তমানে বন্ধ অবস্থায় রয়েছে (শুধু পূর্বের রেকর্ড দেখা যাচ্ছে; ওপরে ক্লিক করে যেকোনো সময় চালু করতে পারবেন)।'
                : 'Clearance module is currently disabled (existing records are safely preserved).'}
            </div>
          )}

          {loading ? (
            <p className="text-xs text-slate-500 py-8 text-center">
              {isBangla ? 'ক্লিয়ারেন্স তথ্য লোড হচ্ছে...' : 'Loading clearance checklist...'}
            </p>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-emerald-100 dark:border-slate-700">
              <table className="w-full text-xs text-left min-w-[780px]">
                <thead className="bg-emerald-50/70 dark:bg-emerald-950/50 text-[#0B4D2C] dark:text-emerald-200 font-extrabold">
                  <tr>
                    <th className="p-3 text-center w-10">
                      <input
                        type="checkbox"
                        checked={allSelected}
                        onChange={(e) => {
                          const next: Record<string, boolean> = {};
                          if (e.target.checked) {
                            for (const s of students) next[s.id] = true;
                          }
                          setSelectedIds(next);
                        }}
                        aria-label="Select all students"
                        className="rounded border-emerald-300 text-[#0B4D2C] cursor-pointer"
                      />
                    </th>
                    <th className="p-3">{isBangla ? 'রোল ও নাম' : 'Roll & Name'}</th>
                    <th className="p-3">{isBangla ? 'সিট / ব্যাচ' : 'Seat / Batch'}</th>
                    <th className="p-3 text-center">
                      <div>{isBangla ? 'রুম খালি' : 'Room Vacated'}</div>
                      {clearanceEnabled && (
                        <button type="button" onClick={() => bulkSetField('roomVacated', true)} className="text-[9.5px] underline text-[#0B4D2C] cursor-pointer">
                          {isBangla ? 'সব টিক' : 'All'}
                        </button>
                      )}
                    </th>
                    <th className="p-3 text-center">
                      <div>{isBangla ? 'মালামাল ফেরত' : 'Items Returned'}</div>
                      {clearanceEnabled && (
                        <button type="button" onClick={() => bulkSetField('itemsReturned', true)} className="text-[9.5px] underline text-[#0B4D2C] cursor-pointer">
                          {isBangla ? 'সব টিক' : 'All'}
                        </button>
                      )}
                    </th>
                    <th className="p-3 text-center">
                      <div>{isBangla ? 'ক্ষতি/মেরামত নেই' : 'No Issue'}</div>
                      {clearanceEnabled && (
                        <button type="button" onClick={() => bulkSetField('noMaintenanceIssue', true)} className="text-[9.5px] underline text-[#0B4D2C] cursor-pointer">
                          {isBangla ? 'সব টিক' : 'All'}
                        </button>
                      )}
                    </th>
                    <th className="p-3 text-center">
                      <div>{isBangla ? 'অফিসার অনুমোদন' : 'Officer OK'}</div>
                      {clearanceEnabled && (
                        <button type="button" onClick={() => bulkSetField('officerConfirmed', true)} className="text-[9.5px] underline text-[#0B4D2C] cursor-pointer">
                          {isBangla ? 'সব টিক' : 'All'}
                        </button>
                      )}
                    </th>
                    <th className="p-3">{isBangla ? 'মন্তব্য' : 'Remarks'}</th>
                    <th className="p-3 text-right">{isBangla ? 'সংরক্ষণ' : 'Save'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-emerald-100/70 dark:divide-slate-800">
                  {students.map((st: any) => {
                    const row = getRow(st.id);
                    return (
                      <tr key={st.id} className="hover:bg-emerald-50/30">
                        <td className="p-3 text-center">
                          <input
                            type="checkbox"
                            checked={Boolean(selectedIds[st.id])}
                            onChange={(e) =>
                              setSelectedIds((prev) => ({ ...prev, [st.id]: e.target.checked }))
                            }
                            aria-label={`Select ${st.studentIdNumber}`}
                            className="rounded border-emerald-300 text-[#0B4D2C] cursor-pointer"
                          />
                        </td>
                        <td className="p-3">
                          <span className="font-mono font-bold text-[#0B4D2C]">{st.studentIdNumber}</span>
                          <div className="font-bold text-slate-900 dark:text-white">{st.user?.fullName}</div>
                        </td>
                        <td className="p-3 text-slate-600 font-semibold">
                          <div>{st.seatLabel || '—'}</div>
                          <div className="text-[10px] text-slate-400">{st.batchName || ''}</div>
                        </td>
                        <td className="p-3 text-center">
                          <input
                            type="checkbox"
                            disabled={!clearanceEnabled}
                            checked={row.roomVacated}
                            onChange={(e) => setRowField(st.id, 'roomVacated', e.target.checked)}
                            className="rounded border-emerald-300 text-[#0B4D2C] cursor-pointer"
                          />
                        </td>
                        <td className="p-3 text-center">
                          <input
                            type="checkbox"
                            disabled={!clearanceEnabled}
                            checked={row.itemsReturned}
                            onChange={(e) => setRowField(st.id, 'itemsReturned', e.target.checked)}
                            className="rounded border-emerald-300 text-[#0B4D2C] cursor-pointer"
                          />
                        </td>
                        <td className="p-3 text-center">
                          <input
                            type="checkbox"
                            disabled={!clearanceEnabled}
                            checked={row.noMaintenanceIssue}
                            onChange={(e) => setRowField(st.id, 'noMaintenanceIssue', e.target.checked)}
                            className="rounded border-emerald-300 text-[#0B4D2C] cursor-pointer"
                          />
                        </td>
                        <td className="p-3 text-center">
                          <input
                            type="checkbox"
                            disabled={!clearanceEnabled}
                            checked={row.officerConfirmed}
                            onChange={(e) => setRowField(st.id, 'officerConfirmed', e.target.checked)}
                            className="rounded border-emerald-300 text-[#0B4D2C] cursor-pointer"
                          />
                        </td>
                        <td className="p-3">
                          <input
                            type="text"
                            disabled={!clearanceEnabled}
                            value={row.remarks}
                            onChange={(e) => setRowField(st.id, 'remarks', e.target.value)}
                            placeholder={isBangla ? 'মন্তব্য...' : 'Remarks...'}
                            className="w-full px-2.5 py-1.5 rounded-lg border border-emerald-200/80 bg-white dark:bg-slate-900 text-[11px]"
                          />
                        </td>
                        <td className="p-3 text-right">
                          <button
                            type="button"
                            disabled={!clearanceEnabled}
                            onClick={() =>
                              setConfirmAction({
                                type: 'save_clearance',
                                studentId: st.id,
                                studentName: `${st.studentIdNumber} — ${st.user?.fullName}`,
                              })
                            }
                            className="px-3 py-1 rounded-lg bg-[#0B4D2C] text-white font-bold cursor-pointer disabled:opacity-40"
                          >
                            {isBangla ? 'সংরক্ষণ' : 'Save'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <ConfirmActionModal
        open={Boolean(confirmAction)}
        onClose={() => setConfirmAction(null)}
        onConfirm={executeConfirmed}
        loading={submitting}
        tone={confirmAction?.type === 'toggle_feature' && !confirmAction.nextEnabled ? 'warning' : 'emerald'}
        title={
          confirmAction?.type === 'toggle_feature'
            ? confirmAction.nextEnabled
              ? isBangla ? 'আবাসিক ক্লিয়ারেন্স চালু নিশ্চিতকরণ' : 'Enable Residential Clearance'
              : isBangla ? 'আবাসিক ক্লিয়ারেন্স বন্ধ নিশ্চিতকরণ' : 'Disable Residential Clearance'
            : confirmAction?.type === 'bulk_save'
            ? isBangla ? 'একসাথে ক্লিয়ারেন্স সংরক্ষণ নিশ্চিতকরণ' : 'Confirm Bulk Save Clearance'
            : isBangla ? 'ক্লিয়ারেন্স সংরক্ষণ নিশ্চিতকরণ' : 'Confirm Save Clearance'
        }
        message={
          confirmAction?.type === 'toggle_feature'
            ? confirmAction.nextEnabled
              ? isBangla
                ? 'কোর্স-শেষ আবাসিক ক্লিয়ারেন্স মডিউলটি চালু করতে চান?'
                : 'Enable the optional course-end residential clearance module?'
              : isBangla
              ? 'ক্লিয়ারেন্স মডিউলটি বন্ধ করতে চান? (পূর্বের কোনো ক্লিয়ারেন্স রেকর্ড মুছে যাবে না)'
              : 'Disable the clearance module? (Existing clearance records are kept intact.)'
            : confirmAction?.type === 'bulk_save'
            ? isBangla
              ? `আপনি কি নির্বাচিত ${d(confirmAction.targetStudents.length)} জন শিক্ষার্থীর ক্লিয়ারেন্স একসাথে সংরক্ষণ করতে চান?`
              : `Save clearance checklists for ${confirmAction.targetStudents.length} students?`
            : confirmAction?.type === 'save_clearance'
            ? isBangla
              ? `"${confirmAction.studentName}"-এর আবাসিক ছাড়পত্রের তথ্য সংরক্ষণ করতে চান?`
              : `Save clearance checklist for "${confirmAction.studentName}"?`
            : ''
        }
      />
    </DashboardShell>
  );
}
