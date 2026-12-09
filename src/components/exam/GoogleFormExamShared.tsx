'use client';

import React from 'react';

export type GoogleFormQuestionType =
  | 'SHORT_ANSWER'
  | 'PARAGRAPH'
  | 'MCQ'
  | 'CHECKBOX'
  | 'DROPDOWN'
  | 'LINEAR_SCALE'
  | 'MC_GRID'
  | 'CHECKBOX_GRID'
  | 'DATE'
  | 'TIME'
  | 'FILE_LINK'
  | 'SECTION_HEADER';

export interface GridOptions {
  rows: string[];
  cols: string[];
}

export interface LinearScaleOptions {
  min: number;
  max: number;
  minLabel?: string;
  maxLabel?: string;
}

export interface ExamQuestionDraft {
  id: string;
  orderIndex: number;
  sectionTitle?: string;
  sectionDescription?: string;
  questionType: GoogleFormQuestionType;
  prompt: string;
  description?: string;
  options: any; // string[] | GridOptions | LinearScaleOptions | null
  correctAnswer: any;
  points: number;
  isRequired: boolean;
}

export const QUESTION_TYPE_OPTIONS: Array<{
  value: GoogleFormQuestionType;
  labelBn: string;
  labelEn: string;
}> = [
  { value: 'MCQ', labelBn: 'মাল্টিপল চয়েস (MCQ)', labelEn: 'Multiple Choice' },
  { value: 'CHECKBOX', labelBn: 'চেকবক্স (একাধিক উত্তর)', labelEn: 'Checkboxes' },
  { value: 'DROPDOWN', labelBn: 'ড্রপডাউন তালিকা', labelEn: 'Dropdown' },
  { value: 'SHORT_ANSWER', labelBn: 'সংক্ষিপ্ত উত্তর (Short Answer)', labelEn: 'Short Answer' },
  { value: 'PARAGRAPH', labelBn: 'বিস্তারিত লিখিত (Paragraph)', labelEn: 'Paragraph' },
  { value: 'LINEAR_SCALE', labelBn: 'লিনিয়ার স্কেল (১-৫ / ১-১০)', labelEn: 'Linear Scale' },
  { value: 'MC_GRID', labelBn: 'মাল্টিপল চয়েস গ্রিড', labelEn: 'Multiple Choice Grid' },
  { value: 'CHECKBOX_GRID', labelBn: 'চেকবক্স গ্রিড', labelEn: 'Checkbox Grid' },
  { value: 'DATE', labelBn: 'তারিখ ইনপুট (Date)', labelEn: 'Date' },
  { value: 'TIME', labelBn: 'সময় ইনপুট (Time)', labelEn: 'Time' },
  { value: 'FILE_LINK', labelBn: 'ফাইল / ড্রাইভ লিংক', labelEn: 'File / Drive Link' },
  { value: 'SECTION_HEADER', labelBn: 'নতুন সেকশন হেডার', labelEn: 'Section Break' },
];

export function parseQuestionOptions(raw: unknown, type: GoogleFormQuestionType): any {
  if (raw && typeof raw === 'object' && !Array.isArray(raw) && (type === 'MC_GRID' || type === 'CHECKBOX_GRID' || type === 'LINEAR_SCALE')) {
    return raw;
  }
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'string' && raw.trim()) {
    try {
      return JSON.parse(raw);
    } catch {
      return [];
    }
  }
  if (type === 'MCQ' || type === 'CHECKBOX' || type === 'DROPDOWN') {
    return ['বিকল্প ১', 'বিকল্প ২', 'বিকল্প ৩', 'বিকল্প ৪'];
  }
  if (type === 'LINEAR_SCALE') {
    return { min: 1, max: 5, minLabel: 'দুর্বল', maxLabel: 'চমৎকার' };
  }
  if (type === 'MC_GRID' || type === 'CHECKBOX_GRID') {
    return { rows: ['সারি ১', 'সারি ২'], cols: ['কলাম ১', 'কলাম ২', 'কলাম ৩'] };
  }
  return null;
}

export function parseCorrectAnswer(raw: unknown): any {
  if (raw === undefined || raw === null || raw === '') return '';
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw);
    } catch {
      return raw;
    }
  }
  return raw;
}

export function normalizeLoadedQuestions(questions: any[]): ExamQuestionDraft[] {
  return (questions || []).map((q: any, idx: number) => ({
    id: q.id || `q_${idx}_${Date.now()}`,
    orderIndex: q.orderIndex ?? idx,
    sectionTitle: q.sectionTitle || '',
    sectionDescription: q.sectionDescription || '',
    questionType: (q.questionType || 'MCQ') as GoogleFormQuestionType,
    prompt: q.prompt || '',
    description: q.description || '',
    options: parseQuestionOptions(q.optionsJson ?? q.options, q.questionType || 'MCQ'),
    correctAnswer: parseCorrectAnswer(q.correctAnswerJson ?? q.correctAnswer),
    points: Number(q.points ?? 1),
    isRequired: q.isRequired !== false,
  }));
}

export function computeSplitTotal(written?: string | number | null, practical?: string | number | null, viva?: string | number | null): string {
  const nums = [written, practical, viva]
    .map((v) => (v === undefined || v === null || v === '' ? null : Number(v)))
    .filter((n): n is number => n !== null && Number.isFinite(n));
  if (nums.length === 0) return '';
  return String(Math.round(nums.reduce((a, b) => a + b, 0) * 100) / 100);
}

interface InteractiveQuestionProps {
  question: ExamQuestionDraft;
  indexNumber?: number;
  value: any;
  onChange?: (val: any) => void;
  readOnly?: boolean;
  isBangla: boolean;
  showCorrectHint?: boolean;
}

export function GoogleFormQuestionView({
  question,
  indexNumber,
  value,
  onChange,
  readOnly = false,
  isBangla,
  showCorrectHint = false,
}: InteractiveQuestionProps) {
  const t = question.questionType;
  const opts = parseQuestionOptions(question.options, t);
  const setVal = (v: any) => {
    if (!readOnly && onChange) onChange(v);
  };

  if (t === 'SECTION_HEADER') {
    return (
      <div className="rounded-2xl border-t-4 border-[#13884D] bg-emerald-50/70 border border-emerald-200 p-4">
        <h3 className="text-base font-bold text-[#0F7642]">{question.prompt}</h3>
        {question.description && <p className="text-xs text-slate-600 mt-1">{question.description}</p>}
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            {indexNumber !== undefined && (
              <span className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-[#13884D]/10 text-[#0F7642] text-xs font-bold font-numeric">
                {indexNumber}
              </span>
            )}
            <h4 className="text-sm font-bold text-slate-900">
              {question.prompt}
              {question.isRequired && <span className="text-rose-600 ml-1">*</span>}
            </h4>
          </div>
          {question.description && <p className="text-xs text-slate-500 pl-8">{question.description}</p>}
        </div>
        <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px] font-bold font-numeric">
          {question.points} {isBangla ? 'নম্বর' : 'pts'}
        </span>
      </div>

      {t === 'SHORT_ANSWER' && (
        <input
          type="text"
          disabled={readOnly}
          value={String(value ?? '')}
          onChange={(e) => setVal(e.target.value)}
          placeholder={isBangla ? 'সংক্ষিপ্ত উত্তর লিখুন...' : 'Your short answer...'}
          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-slate-50/50 focus:bg-white focus:border-[#13884D] outline-none"
        />
      )}

      {t === 'PARAGRAPH' && (
        <textarea
          rows={4}
          disabled={readOnly}
          value={String(value ?? '')}
          onChange={(e) => setVal(e.target.value)}
          placeholder={isBangla ? 'বিস্তারিত উত্তর লিখুন...' : 'Write your detailed answer...'}
          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-slate-50/50 focus:bg-white focus:border-[#13884D] outline-none"
        />
      )}

      {t === 'MCQ' && Array.isArray(opts) && (
        <div className="space-y-2">
          {opts.map((opt: string, idx: number) => {
            const checked = String(value ?? '') === String(opt);
            return (
              <label
                key={idx}
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl border cursor-pointer transition ${
                  checked ? 'border-[#13884D] bg-emerald-50/60' : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <input
                  type="radio"
                  disabled={readOnly}
                  name={`q_${question.id}`}
                  checked={checked}
                  onChange={() => setVal(opt)}
                  className="accent-[#13884D]"
                />
                <span className="text-sm text-slate-800">{opt}</span>
              </label>
            );
          })}
        </div>
      )}

      {t === 'CHECKBOX' && Array.isArray(opts) && (
        <div className="space-y-2">
          {opts.map((opt: string, idx: number) => {
            const arr = Array.isArray(value) ? value.map(String) : [];
            const checked = arr.includes(String(opt));
            return (
              <label
                key={idx}
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl border cursor-pointer transition ${
                  checked ? 'border-[#13884D] bg-emerald-50/60' : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <input
                  type="checkbox"
                  disabled={readOnly}
                  checked={checked}
                  onChange={(e) => {
                    const next = e.target.checked
                      ? Array.from(new Set([...arr, String(opt)]))
                      : arr.filter((x) => x !== String(opt));
                    setVal(next);
                  }}
                  className="accent-[#13884D]"
                />
                <span className="text-sm text-slate-800">{opt}</span>
              </label>
            );
          })}
        </div>
      )}

      {t === 'DROPDOWN' && Array.isArray(opts) && (
        <select
          disabled={readOnly}
          value={String(value ?? '')}
          onChange={(e) => setVal(e.target.value)}
          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:border-[#13884D] outline-none"
        >
          <option value="">{isBangla ? 'একটি বিকল্প নির্বাচন করুন' : 'Choose an option'}</option>
          {opts.map((opt: string, idx: number) => (
            <option key={idx} value={opt}>
              {opt}
            </option>
          ))}
        </select>
      )}

      {t === 'LINEAR_SCALE' && opts && (
        <div className="flex flex-wrap items-center gap-3 py-2">
          {opts.minLabel && <span className="text-xs font-semibold text-slate-500">{opts.minLabel}</span>}
          <div className="flex flex-wrap gap-2">
            {Array.from(
              { length: Math.max(1, (Number(opts.max ?? 5) - Number(opts.min ?? 1)) + 1) },
              (_, i) => Number(opts.min ?? 1) + i
            ).map((num) => {
              const selected = String(value ?? '') === String(num);
              return (
                <button
                  key={num}
                  type="button"
                  disabled={readOnly}
                  onClick={() => setVal(String(num))}
                  className={`w-9 h-9 rounded-xl border text-xs font-bold font-numeric transition ${
                    selected
                      ? 'bg-[#13884D] text-white border-[#13884D]'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-emerald-50'
                  }`}
                >
                  {num}
                </button>
              );
            })}
          </div>
          {opts.maxLabel && <span className="text-xs font-semibold text-slate-500">{opts.maxLabel}</span>}
        </div>
      )}

      {(t === 'MC_GRID' || t === 'CHECKBOX_GRID') && opts?.rows && opts?.cols && (
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-slate-600">
                <th className="py-2 pr-3 text-left font-bold"></th>
                {opts.cols.map((c: string, ci: number) => (
                  <th key={ci} className="py-2 px-3 text-center font-bold">{c}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {opts.rows.map((r: string, ri: number) => {
                const gridVal = value && typeof value === 'object' ? value : {};
                return (
                  <tr key={ri} className="border-b border-slate-100">
                    <td className="py-2.5 pr-3 font-semibold text-slate-800">{r}</td>
                    {opts.cols.map((c: string, ci: number) => {
                      if (t === 'MC_GRID') {
                        const checked = String(gridVal[r] ?? '') === String(c);
                        return (
                          <td key={ci} className="py-2.5 px-3 text-center">
                            <input
                              type="radio"
                              disabled={readOnly}
                              name={`grid_${question.id}_${ri}`}
                              checked={checked}
                              onChange={() => setVal({ ...gridVal, [r]: c })}
                              className="accent-[#13884D]"
                            />
                          </td>
                        );
                      }
                      const rowArr = Array.isArray(gridVal[r]) ? gridVal[r].map(String) : [];
                      const checked = rowArr.includes(String(c));
                      return (
                        <td key={ci} className="py-2.5 px-3 text-center">
                          <input
                            type="checkbox"
                            disabled={readOnly}
                            checked={checked}
                            onChange={(e) => {
                              const nextRow = e.target.checked
                                ? Array.from(new Set([...rowArr, String(c)]))
                                : rowArr.filter((x) => x !== String(c));
                              setVal({ ...gridVal, [r]: nextRow });
                            }}
                            className="accent-[#13884D]"
                          />
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {t === 'DATE' && (
        <input
          type="date"
          disabled={readOnly}
          value={String(value ?? '')}
          onChange={(e) => setVal(e.target.value)}
          className="px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white"
        />
      )}

      {t === 'TIME' && (
        <input
          type="time"
          disabled={readOnly}
          value={String(value ?? '')}
          onChange={(e) => setVal(e.target.value)}
          className="px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white"
        />
      )}

      {t === 'FILE_LINK' && (
        <input
          type="url"
          disabled={readOnly}
          value={String(value ?? '')}
          onChange={(e) => setVal(e.target.value)}
          placeholder="https://drive.google.com/..."
          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-slate-50/50 focus:bg-white focus:border-[#13884D] outline-none"
        />
      )}

      {showCorrectHint && question.correctAnswer !== '' && question.correctAnswer !== null && question.correctAnswer !== undefined && (
        <div className="pt-1 text-[11px] font-semibold text-emerald-700">
          {isBangla ? 'উত্তর সংকেত (Answer Key): ' : 'Answer Key: '}
          {typeof question.correctAnswer === 'object'
            ? JSON.stringify(question.correctAnswer)
            : String(question.correctAnswer)}
        </div>
      )}
    </div>
  );
}
