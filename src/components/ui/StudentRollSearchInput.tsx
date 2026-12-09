'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useLanguage } from '@/contexts/LanguageContext';

export interface RollSearchStudentItem {
  id: string;
  studentIdNumber: string;
  user?: { fullName?: string | null } | null;
  batch?: { name?: string | null } | null;
  batchName?: string | null;
  seatLabel?: string | null;
}

interface StudentRollSearchInputProps {
  students: RollSearchStudentItem[];
  value: string;
  onChange: (studentId: string) => void;
  label?: string;
  placeholder?: string;
  required?: boolean;
}

export function StudentRollSearchInput({
  students,
  value,
  onChange,
  label,
  placeholder,
}: StudentRollSearchInputProps) {
  const { isBangla } = useLanguage();
  const [rollQuery, setRollQuery] = useState('');

  const selectedStudent = useMemo(
    () => students.find((s) => s.id === value) || null,
    [students, value]
  );

  // Keep input synced when pre-filled externally (e.g., via query param)
  useEffect(() => {
    if (selectedStudent && rollQuery !== selectedStudent.studentIdNumber) {
      setRollQuery(selectedStudent.studentIdNumber);
    } else if (!value && !selectedStudent) {
      // keep user typing state intact unless reset cleanly
    }
  }, [value, selectedStudent]);

  const matchingStudents = useMemo(() => {
    const q = rollQuery.trim().toLowerCase();
    if (!q || (selectedStudent && selectedStudent.studentIdNumber.toLowerCase() === q)) {
      return [];
    }
    return students
      .filter((s) => String(s.studentIdNumber || '').toLowerCase().includes(q))
      .slice(0, 6);
  }, [students, rollQuery, selectedStudent]);

  const handleInputChange = (raw: string) => {
    setRollQuery(raw);
    const trimmed = raw.trim().toLowerCase();
    if (!trimmed) {
      onChange('');
      return;
    }
    // Auto-select immediately when typed roll matches uniquely
    const exactMatch = students.find(
      (s) => String(s.studentIdNumber || '').trim().toLowerCase() === trimmed
    );
    if (exactMatch) {
      onChange(exactMatch.id);
    } else if (value) {
      onChange('');
    }
  };

  return (
    <div className="space-y-1.5 text-xs">
      {label && (
        <label className="block font-bold text-slate-700 dark:text-slate-200">
          {label}
        </label>
      )}

      <div className="relative flex items-center gap-2">
        <input
          type="text"
          value={rollQuery}
          onChange={(e) => handleInputChange(e.target.value)}
          placeholder={
            placeholder ||
            (isBangla ? 'রোল নম্বর লিখুন (যেমন: 3901)...' : 'Type Roll Number (e.g. 3901)...')
          }
          className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-200 bg-white dark:bg-slate-900 font-mono font-bold text-slate-900 dark:text-white outline-none focus:border-[#0B4D2C]"
        />
        {(rollQuery || selectedStudent) && (
          <button
            type="button"
            onClick={() => {
              setRollQuery('');
              onChange('');
            }}
            className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold shrink-0 cursor-pointer"
          >
            {isBangla ? 'রিসেট' : 'Clear'}
          </button>
        )}
      </div>

      {/* Selected Student Auto-Matched Name Display */}
      {selectedStudent && (
        <div className="p-2.5 rounded-xl bg-emerald-50/90 border border-emerald-300 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2 py-0.5 rounded-md bg-[#0B4D2C] text-white font-mono font-bold text-[11px]">
              {selectedStudent.studentIdNumber}
            </span>
            <strong className="text-slate-900 text-xs">
              {selectedStudent.user?.fullName || '—'}
            </strong>
          </div>
          {(selectedStudent.batch?.name || selectedStudent.batchName) && (
            <span className="text-[11px] font-bold text-[#0B4D2C]">
              {selectedStudent.batch?.name || selectedStudent.batchName}
            </span>
          )}
        </div>
      )}

      {/* Partial Roll Suggestions (Max 6 items, zero huge scrolling) */}
      {!selectedStudent && matchingStudents.length > 0 && (
        <div className="rounded-xl border border-emerald-200 bg-white dark:bg-slate-900 divide-y divide-emerald-100 shadow-sm overflow-hidden">
          {matchingStudents.map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() => {
                setRollQuery(st.studentIdNumber);
                onChange(st.id);
              }}
              className="w-full px-3 py-2 text-left flex items-center justify-between gap-2 hover:bg-emerald-50 transition cursor-pointer"
            >
              <div className="flex items-center gap-2">
                <span className="font-mono font-black text-[#0B4D2C]">{st.studentIdNumber}</span>
                <span className="font-bold text-slate-900 dark:text-white">
                  {st.user?.fullName || '—'}
                </span>
              </div>
              <span className="text-[10.5px] text-slate-500 font-semibold">
                {st.batch?.name || st.batchName || ''}
              </span>
            </button>
          ))}
        </div>
      )}

      {!selectedStudent && rollQuery.trim().length > 0 && matchingStudents.length === 0 && (
        <p className="text-[11px] text-amber-700 font-semibold">
          {isBangla
            ? `"${rollQuery.trim()}" রোলের কোনো শিক্ষার্থী পাওয়া যায়নি।`
            : `No student found with roll "${rollQuery.trim()}".`}
        </p>
      )}
    </div>
  );
}
