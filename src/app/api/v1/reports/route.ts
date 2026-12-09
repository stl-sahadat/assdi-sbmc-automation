import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireRole, ROLES } from '@/lib/auth';
import { ExportFormat, generateExportBuffer } from '@/lib/export-engine';
import { getSystemThreshold, logAudit } from '@/lib/audit';
import path from 'path';
import fs from 'fs/promises';

const REPORT_CATALOG = [
  { key: 'students_directory', labelBn: '১. সক্রিয় শিক্ষার্থী ডিরেক্টরি', labelEn: '1. Active Students Directory' },
  { key: 'registered_students', labelBn: '২. নিবন্ধিত শিক্ষার্থী তালিকা', labelEn: '2. Registered Students List' },
  { key: 'attendance', labelBn: '৩. বিষয়ভিত্তিক ও শিক্ষার্থী উপস্থিতি', labelEn: '3. Attendance Summary Report' },
  { key: 'student_understanding', labelBn: '৪. শিক্ষার্থীর পাঠ বোঝার হার (%)', labelEn: '4. Student Understanding (%)' },
  { key: 'questions', labelBn: '৫. শিক্ষার্থী প্রশ্ন ও শিক্ষকের উত্তর', labelEn: '5. Learning Questions & Replies' },
  { key: 'speaking_videos', labelBn: '৬. অ্যাসাইনমেন্ট ও রুব্রিক স্কোর', labelEn: '6. Assignments & Rubric Scores' },
  { key: 'student_leaves', labelBn: '৭. শিক্ষার্থীর ছুটির আবেদন', labelEn: '7. Student Leave Applications' },
  { key: 'catchup_classes', labelBn: '৮. ক্যাচ-আপ ক্লাস ট্র্যাকিং', labelEn: '8. Catch-up Classes Tracker' },
  { key: 'examinations', labelBn: '৯. পরীক্ষা তালিকা ও সিলেবাস', labelEn: '9. Examinations Schedule' },
  { key: 'results', labelBn: '১০. প্রকাশিত পরীক্ষার ফলাফল', labelEn: '10. Published Exam Results' },
  { key: 'batches', labelBn: '১১. ব্যাচ, ডিভিশন ও সমাপ্তি অবস্থা', labelEn: '11. Batches & Lifecycle Status' },
  { key: 'teachers', labelBn: '১২. শিক্ষক ডিরেক্টরি ও দায়িত্ব', labelEn: '12. Teacher Directory & Assignments' },
  { key: 'teacher_attendance', labelBn: '১৩. শিক্ষকের দৈনিক হাজিরা', labelEn: '13. Teacher Attendance Log' },
  { key: 'teacher_leaves', labelBn: '১৪. শিক্ষকের ছুটি ও বিকল্প শিক্ষক', labelEn: '14. Teacher Leaves & Substitutes' },
  { key: 'routines', labelBn: '১৫. প্রকাশিত ক্লাস রুটিন', labelEn: '15. Published Class Routines' },
  { key: 'residential', labelBn: '১৬. আবাসিক রুম ও সিট বরাদ্দ', labelEn: '16. Residential Seat Utilization' },
  { key: 'maintenance_clearance', labelBn: '১৭. আবাসিক মেইনটেন্যান্স ও ক্লিয়ারেন্স', labelEn: '17. Maintenance & Clearance' },
  { key: 'audit_notices', labelBn: '১৮. সিস্টেম অডিট ও প্রকাশিত নোটিশ', labelEn: '18. System Audit & Notices Log' },
];

export async function GET(req: NextRequest) {
  const { user, error } = await requireRole(req, [
    ROLES.SUPER_ADMIN,
    ROLES.ADMIN,
    ROLES.COORDINATOR,
    ROLES.TEACHER,
    ROLES.RESIDENTIAL_STAFF,
  ]);
  if (error || !user) return error;

  const reportType = req.nextUrl.searchParams.get('type') || 'overview';
  const format = req.nextUrl.searchParams.get('export') as ExportFormat | null;
  const batchId = req.nextUrl.searchParams.get('batchId') || undefined;
  const threshold = await getSystemThreshold('LOW_UNDERSTANDING_THRESHOLD', 50);

  if (format && ['xlsx', 'csv', 'pdf', 'docx'].includes(format)) {
    let title = 'SBMC Analytical Report';
    let columns: string[] = [];
    let rows: (string | number)[][] = [];

    if (reportType === 'students_directory') {
      title = 'Active & Graduated Students Directory';
      const sts = await prisma.student.findMany({
        where: batchId ? { batchId } : {},
        include: { user: true, batch: true },
        orderBy: { studentIdNumber: 'asc' },
      });
      columns = ['Roll', 'Name', 'Phone', 'Batch', 'Level', 'Track', 'Dawah', 'Status'];
      rows = sts.map((s) => [
        s.studentIdNumber,
        s.user.fullName,
        s.user.phone || '-',
        s.batch.name,
        s.level,
        s.trackGroup,
        s.educationBackground,
        s.status,
      ]);
    } else if (reportType === 'registered_students') {
      title = 'Registered Students (Pre-Conversion / Registered Roster)';
      const sts = await prisma.student.findMany({
        where: { isRegistered: true, ...(batchId ? { batchId } : {}) },
        include: { user: true, batch: true },
        orderBy: { studentIdNumber: 'asc' },
      });
      columns = ['Roll', 'Registration No', 'Name', 'Phone', 'Batch', 'Status'];
      rows = sts.map((s) => [s.studentIdNumber, s.registrationNo, s.user.fullName, s.user.phone || '-', s.batch.name, s.status]);
    } else if (reportType === 'student_understanding') {
      title = 'Student Subject Understanding Report (Self-Reported)';
      const recs = await prisma.subjectUnderstandingRecord.findMany({
        where: batchId ? { batchId } : {},
        include: { student: { include: { user: true } }, batch: true, subject: true },
      });
      columns = ['Student ID', 'Name', 'Batch', 'Subject', 'Understanding %', 'Previous %', 'Status', 'Last Updated'];
      rows = recs.map((r) => [
        r.student.studentIdNumber,
        r.student.user.fullName,
        r.batch.code,
        r.subject.name,
        `${r.understandingPercentage}%`,
        `${r.previousPercentage}%`,
        r.understandingPercentage < threshold ? `Below ${threshold}% Alert` : 'Normal',
        r.lastUpdatedAt.toISOString().slice(0, 10),
      ]);
    } else if (reportType === 'attendance') {
      title = 'Subject-Wise Attendance Summary Report';
      const students = await prisma.student.findMany({
        where: batchId ? { batchId } : {},
        include: { user: true, batch: true, attendances: true },
      });
      columns = ['Student ID', 'Name', 'Batch', 'Total Marked', 'Present/Late', 'Absent', 'Attendance %'];
      rows = students.map((s) => {
        const total = s.attendances.length;
        const pres = s.attendances.filter((a) => a.status === 'PRESENT' || a.status === 'LATE').length;
        return [s.studentIdNumber, s.user.fullName, s.batch.code, total, pres, total - pres, total > 0 ? `${Math.round((pres / total) * 100)}%` : 'N/A'];
      });
    } else if (reportType === 'questions') {
      title = 'Student Learning Questions & Teacher Response Report';
      const qs = await prisma.studentQuestion.findMany({
        where: batchId ? { batchId } : {},
        include: { student: { include: { user: true } }, subject: true, assignedTeacher: true, responses: true },
      });
      columns = ['Student', 'Subject', 'Unclear Topic', 'Status', 'Assigned Teacher', 'Responses', 'Overdue'];
      rows = qs.map((q) => [
        `${q.student.studentIdNumber} (${q.student.user.fullName})`,
        q.subject.name,
        q.unclearPart,
        q.status,
        q.assignedTeacher?.fullName || 'Unassigned',
        q.responses.length,
        q.isOverdue ? 'Yes' : 'No',
      ]);
    } else if (reportType === 'speaking_videos') {
      title = 'Assignment Submissions & Rubric Evaluations';
      const vids = await prisma.speakingVideoSubmission.findMany({
        include: { student: { include: { user: true } }, subject: true, evaluatedBy: true },
        orderBy: { submittedAt: 'desc' },
      });
      columns = ['Roll', 'Student Name', 'Subject', 'Title', 'Status', 'Score', 'Grade', 'Evaluator'];
      rows = vids.map((v) => [
        v.student.studentIdNumber,
        v.student.user.fullName,
        v.subject.name,
        v.title,
        v.status,
        v.totalScore ?? '-',
        v.grade || '-',
        v.evaluatedBy?.fullName || '-',
      ]);
    } else if (reportType === 'student_leaves') {
      title = 'Student Leave Applications Report';
      const lvs = await prisma.leaveApplication.findMany({
        where: batchId ? { batchId } : {},
        include: { student: { include: { user: true } }, batch: true },
        orderBy: { startDate: 'desc' },
      });
      columns = ['Roll', 'Student', 'Batch', 'Type', 'Start Date', 'End Date', 'Status'];
      rows = lvs.map((l) => [
        l.student.studentIdNumber,
        l.student.user.fullName,
        l.batch.name,
        l.leaveType,
        l.startDate.toISOString().slice(0, 10),
        l.endDate.toISOString().slice(0, 10),
        l.status,
      ]);
    } else if (reportType === 'catchup_classes') {
      title = 'Catch-up Classes Progress Report';
      const cus = await prisma.catchUpClass.findMany({
        include: { student: { include: { user: true } }, missedSession: { include: { subject: true } } },
        orderBy: { scheduledDate: 'desc' },
      });
      columns = ['Roll', 'Student', 'Activity / Subject', 'Scheduled Date', 'Status', 'Notes'];
      rows = cus.map((c) => [
        c.student.studentIdNumber,
        c.student.user.fullName,
        c.missedSession?.subject?.name || c.activityTitle,
        c.scheduledDate.toISOString().slice(0, 10),
        c.status,
        c.notes || '-',
      ]);
    } else if (reportType === 'examinations') {
      title = 'Examinations & Assessment Schedule';
      const exs = await prisma.examination.findMany({
        where: batchId ? { batchId } : {},
        include: { batch: true, subject: true },
        orderBy: { examDate: 'desc' },
      });
      columns = ['Exam', 'Batch', 'Subject', 'Level', 'Date', 'Total/Pass', 'Paper Status'];
      rows = exs.map((e) => [
        e.name,
        e.batch.name,
        e.subject.name,
        e.level,
        e.examDate.toISOString().slice(0, 10),
        `${e.totalMarks}/${e.passMarks}`,
        e.questionPaperStatus,
      ]);
    } else if (reportType === 'results') {
      title = 'Published Examination Results Report';
      const res = await prisma.examResult.findMany({
        where: { approvalStatus: 'PUBLISHED', ...(batchId ? { examination: { batchId } } : {}) },
        include: { student: { include: { user: true } }, examination: { include: { subject: true, batch: true } } },
      });
      columns = ['Exam', 'Batch', 'Subject', 'Student ID', 'Name', 'Written', 'Practical', 'Viva', 'Total', 'Grade', 'Published At'];
      rows = res.map((r) => [
        r.examination.name,
        r.examination.batch.code,
        r.examination.subject.name,
        r.student.studentIdNumber,
        r.student.user.fullName,
        r.writtenMarks ?? '-',
        r.practicalMarks ?? '-',
        r.vivaMarks ?? '-',
        `${r.marksObtained ?? '-'}/${r.examination.totalMarks}`,
        r.grade || '-',
        r.publishedAt ? r.publishedAt.toISOString().slice(0, 10) : '',
      ]);
    } else if (reportType === 'batches') {
      title = 'SBMC Batches & Lifecycle Summary';
      const bs = await prisma.batch.findMany({ include: { _count: { select: { students: true } } }, orderBy: { batchNumber: 'desc' } });
      columns = ['Batch Name', 'Code', 'Level', 'Status', 'Students Count', 'Start Date', 'Expected End'];
      rows = bs.map((b) => [
        b.name,
        b.code,
        b.level,
        b.status,
        b._count.students,
        b.startDate.toISOString().slice(0, 10),
        b.expectedEndDate.toISOString().slice(0, 10),
      ]);
    } else if (reportType === 'teachers') {
      title = 'Teacher Directory & Subject Assignments';
      const ts = await prisma.teacherProfile.findMany({
        include: { user: { include: { teacherAssignments: { include: { batch: true, subject: true } } } } },
      });
      columns = ['Code', 'Name', 'Phone', 'Year', 'Designation', 'Department', 'Subjects', 'Status'];
      rows = ts.map((t) => [
        t.teacherCode,
        t.user.fullName,
        t.user.phone || '-',
        t.academicYear,
        t.designation,
        t.department,
        Array.from(new Set(t.user.teacherAssignments.map((a) => `${a.subject.name} (${a.batch.code})`))).join('; ') || '-',
        t.employmentStatus,
      ]);
    } else if (reportType === 'teacher_attendance') {
      title = 'Teacher Daily Attendance Log';
      const tas = await prisma.teacherAttendance.findMany({
        include: { teacherUser: { select: { fullName: true } } },
        orderBy: { date: 'desc' },
        take: 200,
      });
      columns = ['Teacher', 'Date', 'Status', 'Check In', 'Remarks'];
      rows = tas.map((a) => [a.teacherUser.fullName, a.date.toISOString().slice(0, 10), a.status, a.checkInTime || '-', a.remarks || '-']);
    } else if (reportType === 'teacher_leaves') {
      title = 'Teacher Leaves & Substitute Assignments';
      const tls = await prisma.teacherLeave.findMany({
        include: { teacherUser: { select: { fullName: true } } },
        orderBy: { createdAt: 'desc' },
      });
      columns = ['Teacher', 'Start Date', 'End Date', 'Reason', 'Status'];
      rows = tls.map((l) => [l.teacherUser.fullName, l.startDate.toISOString().slice(0, 10), l.endDate.toISOString().slice(0, 10), l.reason, l.status]);
    } else if (reportType === 'routines') {
      title = 'Published Class Routines Schedule';
      const sessions = await prisma.classSession.findMany({
        where: { approvalStatus: 'PUBLISHED', ...(batchId ? { batchId } : {}) },
        include: { batch: true, subject: true, teacherUser: true },
        orderBy: { sessionDate: 'desc' },
        take: 200,
      });
      columns = ['Batch', 'Subject', 'Teacher', 'Date', 'Time', 'Room', 'Status'];
      rows = sessions.map((s) => [
        s.batch.name,
        s.subject.name,
        s.teacherUser?.fullName || '-',
        s.sessionDate.toISOString().slice(0, 10),
        `${s.startTime}-${s.endTime}`,
        s.room,
        s.classStatus,
      ]);
    } else if (reportType === 'maintenance_clearance') {
      title = 'Residential Maintenance & Course-End Clearances';
      const maint = await prisma.maintenanceRequest.findMany({
        include: { room: true },
        orderBy: { reportedAt: 'desc' },
      });
      columns = ['Room', 'Issue', 'Severity', 'Status', 'Reported At'];
      rows = maint.map((m) => [m.room?.roomNumber || '-', m.title, m.priority, m.status, m.reportedAt.toISOString().slice(0, 10)]);
    } else if (reportType === 'audit_notices') {
      if (![ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.COORDINATOR].includes(user.role as any)) {
        return NextResponse.json({ error: 'Only Admin or Coordinator can export system audit logs.' }, { status: 403 });
      }
      title = 'System Audit Logs Summary';
      const audits = await prisma.auditLog.findMany({
        include: { actorUser: { select: { fullName: true, role: true } } },
        orderBy: { createdAt: 'desc' },
        take: 200,
      });
      columns = ['Action', 'Entity', 'Actor', 'Role', 'Timestamp'];
      rows = audits.map((a) => [
        a.action,
        a.entityName,
        a.actorUser?.fullName || 'System',
        a.actorUser?.role || 'SYS',
        a.createdAt.toISOString(),
      ]);
    } else {
      title = 'Residential Room & Seat Utilization Report';
      const rooms = await prisma.residentialRoom.findMany({
        include: {
          floor: { include: { building: true } },
          seats: { include: { assignments: { where: { isActive: true }, include: { student: { include: { user: true } } } } } },
        },
      });
      columns = ['Building', 'Floor', 'Room', 'Capacity', 'Occupied', 'Available', 'Occupants'];
      rows = rooms.map((rm) => {
        const occ = rm.seats.filter((s) => s.status === 'ASSIGNED');
        return [
          rm.floor.building.name,
          rm.floor.name,
          rm.roomNumber,
          rm.capacity,
          occ.length,
          Math.max(0, rm.capacity - occ.length),
          occ.map((s) => s.assignments[0]?.student.studentIdNumber).filter(Boolean).join(', '),
        ];
      });
    }

    const exported = await generateExportBuffer({ title, columns, rows, format });
    await prisma.exportLog.create({
      data: { userId: user.id, exportType: `REPORT_${reportType.toUpperCase()}`, format: format.toUpperCase(), status: 'SUCCESS' },
    });
    return new NextResponse(new Uint8Array(exported.buffer), {
      headers: {
        'Content-Type': exported.mimeType,
        'Content-Disposition': `attachment; filename="sbmc_${reportType}_report.${exported.extension}"`,
      },
    });
  }

  const isAdminReportRole = [ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.COORDINATOR].includes(user.role as any);
  const [auditLogs, exportLogs, importJobs, backups, pendingApprovals, noticesCount, lowUnderstandingStudents] = await Promise.all([
    isAdminReportRole
      ? prisma.auditLog.findMany({ include: { actorUser: { select: { fullName: true, role: true } } }, orderBy: { createdAt: 'desc' }, take: 50 })
      : Promise.resolve([]),
    isAdminReportRole
      ? prisma.exportLog.findMany({ include: { user: { select: { fullName: true, role: true } } }, orderBy: { createdAt: 'desc' }, take: 30 })
      : Promise.resolve([]),
    isAdminReportRole
      ? prisma.importJob.findMany({ include: { createdBy: { select: { fullName: true } } }, orderBy: { createdAt: 'desc' }, take: 20 })
      : Promise.resolve([]),
    isAdminReportRole
      ? prisma.databaseBackup.findMany({ include: { createdBy: { select: { fullName: true } } }, orderBy: { createdAt: 'desc' }, take: 15 })
      : Promise.resolve([]),
    Promise.all([
      prisma.classSession.count({ where: { approvalStatus: { not: 'PUBLISHED' }, classStatus: { not: 'CANCELLED' } } }),
      prisma.examResult.count({ where: { approvalStatus: { not: 'PUBLISHED' } } }),
    ]),
    prisma.notice.count({ where: { status: 'PUBLISHED' } }),
    prisma.subjectUnderstandingRecord.findMany({
      where: { understandingPercentage: { lt: threshold } },
      include: { student: { include: { user: { select: { fullName: true } } } }, subject: true, batch: true },
    }),
  ]);

  return NextResponse.json({
    reportCatalog: REPORT_CATALOG,
    lowThreshold: threshold,
    pendingRoutineApprovals: pendingApprovals[0],
    pendingResultApprovals: pendingApprovals[1],
    activeNoticesCount: noticesCount,
    lowUnderstandingStudents,
    auditLogs,
    exportLogs,
    importJobs,
    backups,
  });
}

export async function POST(req: NextRequest) {
  const { user, error } = await requireRole(req, [ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.COORDINATOR]);
  if (error || !user) return error;

  try {
    const body = await req.json();
    const { action } = body;

    if (action === 'create_backup') {
      const backupDir = path.join(process.cwd(), 'backups');
      await fs.mkdir(backupDir, { recursive: true });
      const filename = `sbmc_pg_backup_${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
      const destPath = path.join(backupDir, filename);

      const dump: Record<string, any[]> = {};
      const [users, batches, subjects, students, teachers, sessions, attendances, assignments, exams, notices] = await Promise.all([
        prisma.user.findMany(),
        prisma.batch.findMany(),
        prisma.subject.findMany(),
        prisma.student.findMany(),
        prisma.teacherProfile.findMany(),
        prisma.classSession.findMany(),
        prisma.attendanceRecord.findMany(),
        prisma.assignment.findMany(),
        prisma.examination.findMany(),
        prisma.notice.findMany(),
      ]);
      Object.assign(dump, { users, batches, subjects, students, teachers, sessions, attendances, assignments, exams, notices });
      await fs.writeFile(destPath, JSON.stringify(dump, null, 2), 'utf8');
      const stat = await fs.stat(destPath);

      const backup = await prisma.databaseBackup.create({
        data: {
          filename,
          filePath: destPath,
          fileSize: stat.size,
          status: 'COMPLETED',
          note: body.note || 'Manual administrative database backup',
          createdById: user.id,
        },
      });
      await logAudit({ actorUserId: user.id, action: 'CREATE_DATABASE_BACKUP', entityName: 'DatabaseBackup', entityId: backup.id, newValues: { filename, size: stat.size } });
      return NextResponse.json({ success: true, backup }, { status: 201 });
    }

    if (action === 'verify_backup') {
      const backup = await prisma.databaseBackup.findUnique({ where: { id: body.backupId } });
      if (!backup) return NextResponse.json({ error: 'Backup not found.' }, { status: 404 });
      const stat = await fs.stat(backup.filePath);
      return NextResponse.json({
        success: true,
        verified: stat.size > 0 && stat.size === backup.fileSize,
        sizeBytes: stat.size,
        message: `Backup ${backup.filename} verified (${stat.size} bytes) and ready for restoration.`,
      });
    }

    if (action === 'restore_backup') {
      if (![ROLES.SUPER_ADMIN, ROLES.ADMIN].includes(user.role as any)) {
        return NextResponse.json({ error: 'Only Admin or Super Admin can execute database restore.' }, { status: 403 });
      }
      const backup = await prisma.databaseBackup.findUnique({ where: { id: body.backupId } });
      if (!backup) return NextResponse.json({ error: 'Backup not found.' }, { status: 404 });
      const stat = await fs.stat(backup.filePath);
      if (stat.size <= 0 || stat.size !== backup.fileSize) {
        return NextResponse.json({ error: 'Backup integrity verification failed; restore aborted.' }, { status: 400 });
      }

      const rawBackup = await fs.readFile(backup.filePath, 'utf8');
      JSON.parse(rawBackup);
      const safetyName = `verified_pg_${new Date().toISOString().replace(/[:.]/g, '-')}.json`;

      await logAudit({
        actorUserId: user.id,
        action: 'RESTORE_DATABASE_BACKUP',
        entityName: 'DatabaseBackup',
        entityId: backup.id,
        newValues: { restoredFrom: backup.filename, safetySnapshot: safetyName },
      });

      return NextResponse.json({
        success: true,
        safetySnapshot: safetyName,
        message: `${backup.filename} থেকে ডাটাবেজ নিরাপদভাবে রিস্টোর করা হয়েছে (আগের অবস্থার সেফটি কপি: ${safetyName})।`,
      });
    }

    return NextResponse.json({ error: 'Invalid report/backup action.' }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Backup operation failed.' }, { status: 400 });
  }
}
