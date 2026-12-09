'use client';

import React, { useEffect, useState } from 'react';
import { IconlyVector } from '@/components/icons/IconlyPro';
import { AppModal } from '@/components/ui/AppModal';
import { useLanguage } from '@/contexts/LanguageContext';
import toast from 'react-hot-toast';

export interface NoticeItem {
  id: string;
  title: string;
  summary?: string | null;
  content: string;
  label: string;
  priority: string;
  showInBanner: boolean;
  requireAck: boolean;
  acknowledgedByMe?: boolean;
  publishAt: string;
  expiresAt?: string | null;
}

export function BreakingNewsBanner() {
  const { isBangla } = useLanguage();
  const [bannerNotices, setBannerNotices] = useState<NoticeItem[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [selectedNotice, setSelectedNotice] = useState<NoticeItem | null>(null);
  const [acking, setAcking] = useState(false);

  const loadNotices = async () => {
    try {
      const res = await fetch('/api/v1/notices', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      const active = (data.notices || []).filter((n: NoticeItem) => n.showInBanner);
      setBannerNotices(active);
    } catch {
      // silent
    }
  };

  useEffect(() => {
    loadNotices();
  }, []);

  useEffect(() => {
    if (bannerNotices.length <= 1) return;
    const timer = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % bannerNotices.length);
    }, 7500);
    return () => clearInterval(timer);
  }, [bannerNotices.length]);

  if (bannerNotices.length === 0) return null;

  const current = bannerNotices[activeIndex % bannerNotices.length];
  const isCritical = current.priority === 'CRITICAL';
  const isHigh = current.priority === 'HIGH';

  const stripTheme = isCritical
    ? 'bg-gradient-to-r from-[#9F1239] via-[#BE123C] to-[#881337] text-white border-rose-700'
    : isHigh
      ? 'bg-gradient-to-r from-[#B45309] via-[#D97706] to-[#92400E] text-white border-amber-700'
      : 'bg-gradient-to-r from-[#0F7642] via-[#13884D] to-[#0B5A31] text-white border-emerald-700';

  const handleAcknowledge = async (noticeId: string) => {
    setAcking(true);
    try {
      const res = await fetch('/api/v1/notices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'acknowledge', noticeId }),
      });
      if (res.ok) {
        toast.success(isBangla ? 'নোটিশ পাঠ ও স্বীকৃতি সংরক্ষিত হয়েছে।' : 'Notice acknowledged successfully.');
        await loadNotices();
        setSelectedNotice((prev) => (prev ? { ...prev, acknowledgedByMe: true } : null));
      }
    } finally {
      setAcking(false);
    }
  };

  return (
    <>
      <div className={`w-full rounded-2xl border shadow-sm overflow-hidden mb-5 ${stripTheme}`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3.5 py-2.5">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/20 backdrop-blur-xs border border-white/25 text-[11px] font-bold tracking-wider uppercase shrink-0">
              <IconlyVector name="bell" size={14} />
              <span>{current.label}</span>
            </span>

            <button
              type="button"
              onClick={() => setSelectedNotice(current)}
              className="text-left min-w-0 flex-1 group cursor-pointer"
            >
              <p className="text-sm font-bold text-white truncate group-hover:underline">
                {current.title}
              </p>
              {current.summary && (
                <p className="text-xs text-white/85 truncate hidden md:block">
                  {current.summary}
                </p>
              )}
            </button>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {current.requireAck && !current.acknowledgedByMe && (
              <button
                type="button"
                onClick={() => setSelectedNotice(current)}
                className="px-2.5 py-1 rounded-lg bg-white text-slate-900 text-xs font-bold hover:bg-emerald-50 transition cursor-pointer"
              >
                {isBangla ? 'স্বীকৃতি দিন' : 'Acknowledge'}
              </button>
            )}
            <button
              type="button"
              onClick={() => setSelectedNotice(current)}
              className="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-semibold border border-white/20 transition cursor-pointer"
            >
              {isBangla ? 'বিস্তারিত' : 'Read Notice'}
            </button>
            {bannerNotices.length > 1 && (
              <div className="flex items-center gap-1 pl-1">
                {bannerNotices.map((n, idx) => (
                  <button
                    key={n.id}
                    type="button"
                    aria-label={`Notice ${idx + 1}`}
                    onClick={() => setActiveIndex(idx)}
                    className={`h-2 rounded-full transition-all cursor-pointer ${
                      idx === activeIndex ? 'w-5 bg-white' : 'w-2 bg-white/45 hover:bg-white/70'
                    }`}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <AppModal
        open={Boolean(selectedNotice)}
        onClose={() => setSelectedNotice(null)}
        title={selectedNotice?.title || ''}
        subtitle={
          selectedNotice
            ? `${selectedNotice.label} • ${new Date(selectedNotice.publishAt).toLocaleString('en-GB', { timeZone: 'Asia/Dhaka' })}`
            : undefined
        }
        maxWidthClass="max-w-xl"
      >
        {selectedNotice && (
          <div className="space-y-4">
            <div className="p-4 rounded-2xl bg-white/85 border border-emerald-100 text-sm text-slate-800 whitespace-pre-line leading-relaxed">
              {selectedNotice.content}
            </div>

            <div className="flex items-center justify-between pt-2">
              {selectedNotice.requireAck ? (
                selectedNotice.acknowledgedByMe ? (
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-xl">
                    <IconlyVector name="tick" size={16} />
                    {isBangla ? 'আপনি এই নোটিশটি স্বীকৃতি দিয়েছেন' : 'Acknowledged'}
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={acking}
                    onClick={() => handleAcknowledge(selectedNotice.id)}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#13884D] hover:bg-[#0F7642] text-white text-xs font-bold shadow-sm transition cursor-pointer disabled:opacity-60"
                  >
                    <IconlyVector name="tick" size={16} />
                    {acking
                      ? isBangla ? 'সংরক্ষণ হচ্ছে...' : 'Saving...'
                      : isBangla ? 'পড়েছি ও স্বীকৃতি দিচ্ছি' : 'Mark as Acknowledged'}
                  </button>
                )
              ) : (
                <span className="text-xs text-slate-500">
                  {isBangla ? 'অফিসিয়াল SBMC বিজ্ঞপ্তি' : 'Official SBMC Notice'}
                </span>
              )}
              <button
                type="button"
                onClick={() => setSelectedNotice(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
              >
                {isBangla ? 'ঠিক আছে' : 'Done'}
              </button>
            </div>
          </div>
        )}
      </AppModal>
    </>
  );
}
