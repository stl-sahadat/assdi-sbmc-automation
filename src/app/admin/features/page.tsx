'use client';

import React, { useEffect, useState } from 'react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { Iconly3DBadge } from '@/components/icons/IconlyPro';
import { useLanguage } from '@/contexts/LanguageContext';
import toast from 'react-hot-toast';

export default function AdminFeaturesPage() {
  const { isBangla } = useLanguage();
  const [data, setData] = useState<any>({ features: [], customFields: [], settings: [], history: [] });
  const [fieldKey, setFieldKey] = useState('');
  const [labelEn, setLabelEn] = useState('');
  const [labelBn, setLabelBn] = useState('');
  const [entityType, setEntityType] = useState('STUDENT');

  const loadData = async () => {
    const res = await fetch('/api/v1/features', { cache: 'no-store' });
    if (res.ok) setData(await res.json());
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleToggle = async (featureKey: string, isEnabled: boolean) => {
    const res = await fetch('/api/v1/features', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'toggle_feature', featureKey, isEnabled }),
    });
    if (res.ok) {
      toast.success(`Feature ${isEnabled ? 'enabled' : 'disabled'} (existing data preserved).`);
      await loadData();
    }
  };

  const handleAddField = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/v1/features', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'create_custom_field', fieldKey, labelEn, labelBn, entityType }),
    });
    if (res.ok) {
      toast.success('Custom field added!');
      setFieldKey('');
      setLabelEn('');
      setLabelBn('');
      await loadData();
    }
  };

  return (
    <DashboardShell>
      <div className="space-y-6">
        <div className="glass-3d-bento rounded-[26px] p-5 shadow-xs flex items-center gap-4">
          <Iconly3DBadge name="setting" tone="emerald" size="lg" />
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              {isBangla ? 'ফিচার, ঐচ্ছিক ফিল্ড ও থ্রেশহোল্ড কন্ট্রোল প্যানেল' : 'Admin Feature & Custom Field Management'}
            </h1>
            <p className="text-xs text-slate-500">
              {isBangla
                ? 'কোনো ফিচার বন্ধ বা হাইড করলেও পুরোনো ডেটা মুছে যাবে না; কনফিগারেশন পরিবর্তনের ইতিহাস ও রিস্টোর সুবিধা রয়েছে।'
                : 'Enable/disable modules without deleting data, manage custom fields & configurable thresholds with restore history.'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Feature Toggles */}
          <div className="glass-3d-bento rounded-[26px] p-5 shadow-xs space-y-3">
            <h2 className="text-base font-bold text-slate-900">{isBangla ? 'মডিউল ও ফিল্ড টগল' : 'Optional Features & Modules'}</h2>
            {(data.features || []).map((f: any) => (
              <div key={f.id} className="p-3.5 rounded-xl bg-[#F3F7F5] border border-emerald-100 flex items-center justify-between gap-3 text-xs">
                <div>
                  <p className="font-bold text-slate-900">{isBangla ? f.nameBn : f.name}</p>
                  <p className="text-slate-500">{f.description}</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleToggle(f.featureKey, !f.isEnabled)}
                  className={`px-3.5 py-1.5 rounded-xl font-bold cursor-pointer shrink-0 ${
                    f.isEnabled ? 'bg-[#13884D] text-white' : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {f.isEnabled ? 'ENABLED' : 'DISABLED'}
                </button>
              </div>
            ))}
          </div>

          {/* Configurable Thresholds & Custom Fields */}
          <div className="space-y-5">
            <div className="glass-3d-bento rounded-[26px] p-5 shadow-xs space-y-3">
              <h2 className="text-base font-bold text-slate-900">{isBangla ? 'কনফিগারেবল সিস্টেম থ্রেশহোল্ড' : 'Configurable System Thresholds'}</h2>
              {(data.settings || []).map((s: any) => (
                <div key={s.key} className="p-3 rounded-xl bg-slate-50 flex items-center justify-between gap-2 text-xs">
                  <div>
                    <strong className="text-slate-900">{s.key}</strong>
                    <p className="text-[11px] text-slate-500">{s.description}</p>
                  </div>
                  <input
                    type="text"
                    defaultValue={s.value}
                    onBlur={async (e) => {
                      if (e.target.value !== s.value) {
                        await fetch('/api/v1/features', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ action: 'update_setting', key: s.key, value: e.target.value }),
                        });
                        toast.success(`Updated ${s.key}`);
                        await loadData();
                      }
                    }}
                    className="w-20 px-2.5 py-1.5 rounded-lg border border-slate-200 font-numeric font-bold text-center"
                  />
                </div>
              ))}
            </div>

            <form onSubmit={handleAddField} className="glass-3d-bento rounded-[26px] p-5 shadow-xs space-y-3 text-xs">
              <h2 className="text-base font-bold text-slate-900">{isBangla ? 'নতুন কাস্টম ফিল্ড যোগ করুন' : 'Add Custom Field'}</h2>
              <div className="grid grid-cols-2 gap-2">
                <input type="text" value={fieldKey} onChange={(e) => setFieldKey(e.target.value)} required placeholder="field_key (e.g. blood_donor)" className="px-3 py-2 rounded-xl border border-slate-200" />
                <select value={entityType} onChange={(e) => setEntityType(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200">
                  <option value="STUDENT">STUDENT</option>
                  <option value="BATCH">BATCH</option>
                  <option value="TEACHER">TEACHER</option>
                  <option value="RESIDENTIAL">RESIDENTIAL</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input type="text" value={labelEn} onChange={(e) => setLabelEn(e.target.value)} required placeholder="English Label" className="px-3 py-2 rounded-xl border border-slate-200" />
                <input type="text" value={labelBn} onChange={(e) => setLabelBn(e.target.value)} placeholder="Bangla Label" className="px-3 py-2 rounded-xl border border-slate-200" />
              </div>
              <button type="submit" className="w-full py-2.5 rounded-xl bg-[#0B2545] text-white font-bold cursor-pointer">Create Custom Field</button>
            </form>
          </div>
        </div>

        {/* Configuration Change History & Restore */}
        {data.history?.length > 0 && (
          <div className="glass-3d-bento rounded-[26px] p-5 shadow-xs space-y-2.5">
            <h2 className="text-base font-bold text-slate-900">{isBangla ? 'কনফিগারেশন পরিবর্তনের ইতিহাস' : 'Configuration Change History'}</h2>
            {data.history.map((h: any) => (
              <div key={h.id} className="p-3 rounded-xl bg-slate-50 flex justify-between items-center text-xs">
                <div>
                  <strong>{h.configKey}</strong> ({h.configType}): {h.previousVal ?? 'null'} → <strong>{h.newVal}</strong>
                  <span className="text-slate-500 ml-2">by {h.changedBy?.fullName}</span>
                </div>
                {h.previousVal !== null && (
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await fetch('/api/v1/features', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ action: 'restore_config', historyId: h.id }),
                      });
                      if (res.ok) {
                        toast.success('Previous configuration restored!');
                        await loadData();
                      }
                    }}
                    className="px-3 py-1 rounded-lg border border-slate-200 bg-white font-bold cursor-pointer"
                  >
                    Restore
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </DashboardShell>
  );
}
