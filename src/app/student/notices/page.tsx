'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { useLanguage } from '@/contexts/LanguageContext';

export default function StudentNoticesPage() {
  const { isBangla, d } = useLanguage();
  const [tab, setTab] = useState<'new' | 'history'>('new');
  const [sourceFilter, setSourceFilter] = useState<'ALL' | 'TEACHER' | 'ADMIN'>('ALL');
  const [subjectFilter, setSubjectFilter] = useState('ALL');
  const [notices, setNotices] = useState<any[]>([]);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const loadNotices = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/v1/notices', { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        setNotices(json.notices || []);
        setNotifications(json.notifications || []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadNotices();
  }, []);

  const acknowledge = async (noticeId: string) => {
    const res = await fetch('/api/v1/notices', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'acknowledge', noticeId }),
    });
    if (res.ok) {
      await loadNotices();
    }
  };

  const unreadNotifs = notifications.filter((n: any) => !n.isRead);

  const subjectNames = useMemo(() => {
    const set = new Set<string>();
    for (const n of notices) {
      if (n.summary) set.add(String(n.summary));
    }
    return Array.from(set);
  }, [notices]);

  const filteredNotices = useMemo(() => {
    return notices.filter((n: any) => {
      const isTeacher = n.label === 'CLASS NOTICE';
      if (sourceFilter === 'TEACHER' && !isTeacher) return false;
      if (sourceFilter === 'ADMIN' && isTeacher) return false;
      if (subjectFilter !== 'ALL' && n.summary !== subjectFilter) return false;
      return true;
    });
  }, [notices, sourceFilter, subjectFilter]);

  return (
    <DashboardShell>
      <div className="space-y-4 max-w-3xl mx-auto">
        <div className="glass-3d-bento rounded-[26px] p-5">
          <h1 className="text-base sm:text-lg font-extrabold text-[#0B4D2C]">
            {isBangla ? 'জরুরি নোটিশ ও নোটিফিকেশন' : 'Urgent Notices & Notifications'}
          </h1>
        </div>

        {/* Two Clean Tabs: New Notifications vs Notice & Notification History */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => setTab('new')}
            className={`rounded-2xl px-3 py-3 text-xs sm:text-sm font-extrabold transition cursor-pointer ${
              tab === 'new'
                ? 'bg-[#0B4D2C] text-white shadow-md'
                : 'glass-3d-bento text-[#0B4D2C] hover:border-emerald-400'
            }`}
          >
            {isBangla ? `নতুন নোটিফিকেশন (${d(unreadNotifs.length)})` : `New Notifications (${unreadNotifs.length})`}
          </button>
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`rounded-2xl px-3 py-3 text-xs sm:text-sm font-extrabold transition cursor-pointer ${
              tab === 'history'
                ? 'bg-[#0B4D2C] text-white shadow-md'
                : 'glass-3d-bento text-[#0B4D2C] hover:border-emerald-400'
            }`}
          >
            {isBangla ? `নোটিফিকেশন হিস্ট্রি (${d(notices.length + notifications.length)})` : `History (${notices.length + notifications.length})`}
          </button>
        </div>

        {tab === 'history' && (
          <div className="glass-3d-bento rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="inline-flex rounded-xl bg-[#F3F7F5] p-1 border border-emerald-200 font-bold gap-1">
              {([
                { id: 'ALL', bn: 'সব নোটিশ', en: 'All' },
                { id: 'TEACHER', bn: 'শিক্ষকের নোটিশ', en: 'Teacher' },
                { id: 'ADMIN', bn: 'অ্যাডমিন নোটিশ', en: 'Admin' },
              ] as const).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setSourceFilter(f.id)}
                  className={`px-3 py-1 rounded-lg cursor-pointer ${sourceFilter === f.id ? 'bg-[#0B4D2C] text-white' : 'text-[#0B4D2C]'}`}
                >
                  {isBangla ? f.bn : f.en}
                </button>
              ))}
            </div>
            {subjectNames.length > 0 && (
              <select
                value={subjectFilter}
                onChange={(e) => setSubjectFilter(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-emerald-200 bg-white text-xs font-bold text-[#0B4D2C] outline-none"
              >
                <option value="ALL">{isBangla ? 'সকল বিষয়' : 'All Subjects'}</option>
                {subjectNames.map((name) => (
                  <option key={name} value={name}>{name}</option>
                ))}
              </select>
            )}
          </div>
        )}

        {loading ? (
          <div className="glass-3d-bento rounded-[24px] p-8 text-center text-xs text-slate-500">
            {isBangla ? 'লোড হচ্ছে...' : 'Loading...'}
          </div>
        ) : tab === 'new' ? (
          <div className="space-y-3">
            {unreadNotifs.length === 0 ? (
              <div className="glass-3d-bento rounded-[24px] p-8 text-center text-xs text-slate-500">
                {isBangla ? 'কোনো নতুন অপঠিত নোটিফিকেশন নেই।' : 'No unread notifications.'}
              </div>
            ) : (
              unreadNotifs.map((nf: any) => (
                <div key={nf.id} className="glass-3d-bento rounded-[22px] p-4 space-y-1.5 border-l-4 border-[#0B4D2C]">
                  <h2 className="text-sm font-extrabold text-slate-900">{nf.title}</h2>
                  <p className="text-xs text-slate-700 leading-relaxed">{nf.body}</p>
                  <span className="text-[10.5px] text-slate-400 font-numeric block">
                    {nf.createdAt ? d(new Date(nf.createdAt).toISOString().slice(0, 10)) : ''}
                  </span>
                </div>
              ))
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {filteredNotices.map((n: any) => (
              <div key={n.id} className="glass-3d-bento rounded-[22px] p-4 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="text-sm font-extrabold text-slate-900">{n.title}</h2>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[#0B4D2C] shrink-0">
                    {n.priority || 'NORMAL'}
                  </span>
                </div>
                <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">{n.content}</p>
                <div className="flex items-center justify-between pt-1 text-[11px] text-slate-400">
                  <span className="font-numeric">{n.createdAt ? d(new Date(n.createdAt).toISOString().slice(0, 10)) : ''}</span>
                  {n.requiresAck && !n.acknowledged && (
                    <button
                      type="button"
                      onClick={() => acknowledge(n.id)}
                      className="px-3 py-1 rounded-lg bg-[#0B4D2C] text-white text-[11px] font-bold cursor-pointer"
                    >
                      {isBangla ? 'স্বীকৃতি দিন' : 'Acknowledge'}
                    </button>
                  )}
                </div>
              </div>
            ))}
            {notifications.map((nf: any) => (
              <div key={nf.id} className="glass-3d-bento rounded-[22px] p-4 space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="text-xs font-extrabold text-slate-900">{nf.title}</h2>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 shrink-0">
                    {nf.isRead ? (isBangla ? 'পঠিত' : 'Read') : isBangla ? 'নতুন' : 'New'}
                  </span>
                </div>
                <p className="text-xs text-slate-600">{nf.body}</p>
                <span className="text-[10.5px] text-slate-400 font-numeric block">
                  {nf.createdAt ? d(new Date(nf.createdAt).toISOString().slice(0, 10)) : ''}
                </span>
              </div>
            ))}
            {notices.length === 0 && notifications.length === 0 && (
              <div className="glass-3d-bento rounded-[24px] p-8 text-center text-xs text-slate-500">
                {isBangla ? 'কোনো নোটিশ হিস্ট্রি নেই।' : 'No notice history.'}
              </div>
            )}
          </div>
        )}
      </div>
    </DashboardShell>
  );
}
