'use client';

import React from 'react';
import { AppModal } from './AppModal';
import { useLanguage } from '@/contexts/LanguageContext';

export interface ConfirmActionModalProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void> | void;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'warning' | 'emerald';
  loading?: boolean;
}

/**
 * Reusable centered confirmation popup for all delete, add, status-toggle,
 * and bulk-mutation actions across SBMC panels so accidental clicks never mutate data.
 */
export function ConfirmActionModal({
  open,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel,
  cancelLabel,
  tone = 'emerald',
  loading = false,
}: ConfirmActionModalProps) {
  const { isBangla } = useLanguage();

  const btnStyle =
    tone === 'danger'
      ? 'bg-rose-600 hover:bg-rose-700 text-white'
      : 'bg-gradient-to-r from-[#0B4D2C] to-[#13884D] hover:opacity-95 text-white';

  return (
    <AppModal open={open} onClose={() => !loading && onClose()} title={title} maxWidthClass="max-w-md">
      <div className="space-y-4">
        <div
          className={`p-3.5 rounded-2xl border text-xs font-semibold leading-relaxed ${
            tone === 'danger'
              ? 'bg-rose-50/90 border-rose-200 text-rose-900 dark:bg-rose-950/30 dark:border-rose-800 dark:text-rose-200'
              : 'glass-emerald-card-subtle border-emerald-200/80 text-slate-700 dark:text-slate-200'
          }`}
        >
          {message}
        </div>

        <div className="flex justify-end gap-2">
          <button
            type="button"
            disabled={loading}
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            {cancelLabel || (isBangla ? 'বাতিল করুন' : 'Cancel')}
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => onConfirm()}
            className={`px-5 py-2 rounded-xl text-xs font-bold cursor-pointer transition disabled:opacity-50 ${btnStyle}`}
          >
            {loading
              ? isBangla ? 'অপেক্ষা করুন...' : 'Processing...'
              : confirmLabel || (isBangla ? 'হ্যাঁ, নিশ্চিত করুন' : 'Yes, Confirm')}
          </button>
        </div>
      </div>
    </AppModal>
  );
}
