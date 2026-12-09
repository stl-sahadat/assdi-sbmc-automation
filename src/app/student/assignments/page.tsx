'use client';

import React from 'react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { Iconly3DBadge } from '@/components/icons/IconlyPro';
import { AssignmentsSection } from '@/components/assignments/AssignmentsSection';
import { useLanguage } from '@/contexts/LanguageContext';

export default function StudentAssignmentsPage() {
  const { isBangla } = useLanguage();

  return (
    <DashboardShell>
      <div className="space-y-5 max-w-5xl mx-auto">
        <div className="glass-3d-bento rounded-[26px] p-5 flex items-center gap-3.5">
          <Iconly3DBadge name="video" tone="sky" size="lg" />
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              {isBangla ? 'অ্যাসাইনমেন্ট' : 'Assignments'}
            </h1>
            <p className="text-xs text-slate-500">
              {isBangla
                ? 'শিক্ষকদের দেওয়া অ্যাসাইনমেন্টসমূহ দেখুন এবং নির্ধারিত সময়ের মধ্যে লিংক/কাজ জমা দিন।'
                : 'View assignments given by your teachers and submit your work link.'}
            </p>
          </div>
        </div>

        <AssignmentsSection mode="STUDENT" />
      </div>
    </DashboardShell>
  );
}
