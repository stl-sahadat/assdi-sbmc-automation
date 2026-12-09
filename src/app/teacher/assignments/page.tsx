'use client';

import React from 'react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { AssignmentsSection } from '@/components/assignments/AssignmentsSection';

export default function TeacherAssignmentsPage() {
  return (
    <DashboardShell>
      <div className="max-w-6xl mx-auto">
        <AssignmentsSection mode="STAFF" detailBaseHref="/teacher/assignments" />
      </div>
    </DashboardShell>
  );
}
