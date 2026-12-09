import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireRole, ROLES } from '@/lib/auth';
import { createInAppNotification, logAudit } from '@/lib/audit';
import { ExportFormat, generateExportBuffer } from '@/lib/export-engine';

export async function GET(req: NextRequest) {
  const { user, error } = await requireRole(req, [
    ROLES.SUPER_ADMIN,
    ROLES.ADMIN,
    ROLES.COORDINATOR,
    ROLES.TEACHER,
    ROLES.RESIDENTIAL_STAFF,
    ROLES.STUDENT,
  ]);
  if (error || !user) return error;

  const isStaff = user.role !== ROLES.STUDENT;
  if (!isStaff && !user.studentProfile) {
    return NextResponse.json({
      applications: [],
      catchUps: [],
      sessions: [],
      batches: [],
      students: [],
      overdueReturnsCount: 0,
    });
  }
  const where: any = {};
  if (!isStaff && user.studentProfile) {
    where.studentId = user.studentProfile.id;
  }

  const [applicationsRaw, catchUps, sessions, batches, students] = await Promise.all([
    prisma.leaveApplication.findMany({
      where,
      include: {
        student: {
          include: {
            user: { select: { fullName: true, phone: true } },
            batch: true,
          },
        },
        catchUpClasses: { include: { missedSession: { include: { subject: true } } } },
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.catchUpClass.findMany({
      where: !isStaff && user.studentProfile ? { studentId: user.studentProfile.id } : {},
      include: {
        student: {
          include: {
            user: { select: { fullName: true, phone: true } },
            batch: true,
          },
        },
        missedSession: { include: { subject: true, batch: true } },
        leaveApplication: true,
      },
      orderBy: { scheduledDate: 'asc' },
    }),
    prisma.classSession.findMany({
      where: { approvalStatus: 'PUBLISHED' },
      include: { subject: true, batch: true, topic: true },
      orderBy: { sessionDate: 'desc' },
      take: 120,
    }),
    isStaff ? prisma.batch.findMany({ orderBy: { name: 'asc' } }) : Promise.resolve([]),
    isStaff
      ? prisma.student.findMany({
          where: { status: 'ACTIVE' },
          select: {
            id: true,
            studentIdNumber: true,
            batchId: true,
            user: { select: { fullName: true } },
            batch: { select: { id: true, name: true, code: true } },
          },
          orderBy: { studentIdNumber: 'asc' },
        })
      : Promise.resolve([]),
  ]);

  // Auto-detect missed published class sessions falling within each leave window
  const applications = applicationsRaw.map((app) => {
    const startDay = new Date(app.startDate);
    startDay.setHours(0, 0, 0, 0);
    const endDay = new Date(app.endDate);
    endDay.setHours(23, 59, 59, 999);
    const missedSessions = sessions
      .filter((s) => {
        if (s.batchId !== app.student?.batchId) return false;
        const d = new Date(s.sessionDate);
        return d >= startDay && d <= endDay;
      })
      .map((s) => ({
        id: s.id,
        sessionDate: s.sessionDate,
        startTime: s.startTime,
        endTime: s.endTime,
        subjectName: s.subject?.name || '',
        subjectNameBn: s.subject?.nameBn || s.subject?.name || '',
        topicTitle: s.topic?.title || '',
      }));
    return { ...app, missedSessions };
  });

  // Export support (PDF, DOCX, XLSX, CSV)
  const sp = req.nextUrl.searchParams;
  const exportFormat = sp.get('export') as ExportFormat | null;
  const reportType = sp.get('report') || 'leave';
  if (isStaff && exportFormat && ['pdf', 'docx', 'xlsx', 'csv'].includes(exportFormat)) {
    let title = 'SBMC Leave Applications Report';
    let columns: string[] = [];
    let rows: (string | number)[][] = [];

    if (reportType === 'catchup') {
      title = 'SBMC Scheduled Catch-up Classes Report';
      columns = ['Roll', 'Student', 'Batch', 'Activity Title', 'Missed Subject', 'Scheduled Date', 'Status'];
      rows = catchUps.map((c) => [
        c.student?.studentIdNumber || '-',
        c.student?.user?.fullName || '-',
        c.student?.batch?.name || '-',
        c.activityTitle,
        c.missedSession?.subject?.name || '-',
        new Date(c.scheduledDate).toISOString().slice(0, 10),
        c.status,
      ]);
    } else {
      columns = ['Roll', 'Student', 'Batch', 'Type', 'Start Date', 'End Date', 'Reason', 'Status', 'Review Note'];
      rows = applications.map((lv) => [
        lv.student?.studentIdNumber || '-',
        lv.student?.user?.fullName || '-',
        lv.student?.batch?.name || '-',
        lv.leaveType,
        new Date(lv.startDate).toISOString().slice(0, 10),
        new Date(lv.endDate).toISOString().slice(0, 10),
        lv.reason,
        lv.status,
        lv.reviewNote || '-',
      ]);
    }

    const exported = await generateExportBuffer({ title, columns, rows, format: exportFormat });
    return new NextResponse(new Uint8Array(exported.buffer), {
      headers: {
        'Content-Type': exported.mimeType,
        'Content-Disposition': `attachment; filename="sbmc_${reportType}.${exported.extension}"`,
      },
    });
  }

  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const overdueReturns = applications
    .filter((a) => {
      if (a.status !== 'APPROVED' || a.actualReturn) return false;
      const due = new Date(a.expectedReturn || a.endDate);
      return due.getTime() < startOfToday.getTime();
    })
    .map((a) => {
      const due = new Date(a.expectedReturn || a.endDate);
      const overdueDays = Math.max(1, Math.floor((startOfToday.getTime() - due.getTime()) / 86400000));
      return {
        id: a.id,
        studentId: a.studentId,
        studentIdNumber: a.student?.studentIdNumber || '',
        studentName: a.student?.user?.fullName || '',
        batchName: a.student?.batch?.name || '',
        expectedReturn: a.expectedReturn || a.endDate,
        overdueDays,
        reason: a.reason,
      };
    });

  const summary = {
    totalApplications: applications.length,
    pendingLeaves: applications.filter((a) => a.status === 'PENDING').length,
    approvedLeaves: applications.filter((a) => a.status === 'APPROVED').length,
    rejectedLeaves: applications.filter((a) => a.status === 'REJECTED').length,
    overdueReturnsCount: overdueReturns.length,
    totalCatchUps: catchUps.length,
    pendingCatchUps: catchUps.filter((c) => c.status !== 'COMPLETED').length,
    completedCatchUps: catchUps.filter((c) => c.status === 'COMPLETED').length,
  };

  return NextResponse.json({ applications, catchUps, sessions, batches, students, overdueReturns, summary });
}

export async function POST(req: NextRequest) {
  const { user, error } = await requireRole(req, [
    ROLES.SUPER_ADMIN,
    ROLES.ADMIN,
    ROLES.COORDINATOR,
    ROLES.TEACHER,
    ROLES.RESIDENTIAL_STAFF,
    ROLES.STUDENT,
  ]);
  if (error || !user) return error;

  try {
    const body = await req.json();
    const { action } = body;

    if (!action || action === 'apply' || action === 'admin_create_leave') {
      const isStaff = user.role !== ROLES.STUDENT;
      if (!isStaff && action === 'admin_create_leave') {
        return NextResponse.json({ error: 'শুধুমাত্র স্টাফ ও অ্যাডমিন সরাসরি অনুমোদিত ছুটি তৈরি করতে পারবেন।' }, { status: 403 });
      }
      const studentId = user.role === 'STUDENT' ? user.studentProfile?.id : body.studentId;
      if (!studentId) return NextResponse.json({ error: 'শিক্ষার্থী নির্বাচন করুন।' }, { status: 400 });

      const reason = String(body.reason || '').trim();
      if (!body.startDate || !body.endDate || !reason) {
        return NextResponse.json({ error: 'শুরুর তারিখ, শেষ তারিখ ও ছুটির কারণ অবশ্যই দিতে হবে।' }, { status: 400 });
      }

      const student = await prisma.student.findUnique({ where: { id: studentId } });
      if (!student) return NextResponse.json({ error: 'শিক্ষার্থী পাওয়া যায়নি।' }, { status: 404 });

      const autoApprove = isStaff && action === 'admin_create_leave' && body.autoApprove === true;
      const app = await prisma.leaveApplication.create({
        data: {
          studentId: student.id,
          batchId: student.batchId,
          leaveType: body.leaveType || 'ACADEMIC_AND_RESIDENTIAL',
          startDate: new Date(body.startDate),
          endDate: new Date(body.endDate),
          expectedReturn: body.expectedReturn ? new Date(body.expectedReturn) : new Date(body.endDate),
          reason,
          status: autoApprove ? 'APPROVED' : 'PENDING',
          ...(autoApprove
            ? {
                reviewedById: user.id,
                reviewedAt: new Date(),
                reviewNote: String(body.reviewNote || 'অ্যাডমিন কর্তৃক সরাসরি অনুমোদিত ছুটি'),
              }
            : {}),
        },
      });
      await logAudit({
        actorUserId: user.id,
        action: autoApprove ? 'ADMIN_CREATE_APPROVED_LEAVE' : 'CREATE_LEAVE_APPLICATION',
        entityName: 'LeaveApplication',
        entityId: app.id,
        newValues: app,
      });
      return NextResponse.json({ success: true, application: app }, { status: 201 });
    }

    if (user.role === 'STUDENT') {
      return NextResponse.json({ error: 'শুধুমাত্র স্টাফ ও অ্যাডমিন ছুটি রিভিউ বা ক্যাচ-আপ নির্ধারণ করতে পারবেন।' }, { status: 403 });
    }

    if (action === 'review_leave') {
      const { id, status, reviewNote } = body;
      const app = await prisma.leaveApplication.update({
        where: { id },
        data: {
          status: status === 'APPROVED' ? 'APPROVED' : 'REJECTED',
          reviewNote: String(reviewNote || '').trim() || null,
          reviewedById: user.id,
          reviewedAt: new Date(),
        },
        include: { student: true },
      });

      await createInAppNotification({
        userId: app.student.userId,
        type: 'SYSTEM',
        title: `ছুটির আবেদন ${app.status === 'APPROVED' ? 'অনুমোদিত' : 'প্রত্যাখ্যাত'} হয়েছে`,
        body: String(reviewNote || '').trim() || `আপনার ছুটির আবেদন ${app.status === 'APPROVED' ? 'অনুমোদিত' : 'বাতিল'} করা হয়েছে।`,
        linkUrl: '/student',
      });

      await logAudit({
        actorUserId: user.id,
        action: `LEAVE_${app.status}`,
        entityName: 'LeaveApplication',
        entityId: app.id,
        newValues: { reviewNote },
      });
      return NextResponse.json({ success: true, application: app });
    }

    if (action === 'schedule_catchup') {
      const studentId = String(body.studentId || '').trim();
      const activityTitle = String(body.activityTitle || '').trim();
      if (!studentId || !body.scheduledDate || !activityTitle) {
        return NextResponse.json({ error: 'শিক্ষার্থী, তারিখ ও ক্যাচ-আপ টপিক অবশ্যই দিতে হবে।' }, { status: 400 });
      }
      const student = await prisma.student.findUnique({ where: { id: studentId } });
      if (!student) return NextResponse.json({ error: 'শিক্ষার্থী পাওয়া যায়নি।' }, { status: 404 });

      const catchUp = await prisma.catchUpClass.create({
        data: {
          studentId,
          leaveApplicationId: body.leaveApplicationId || null,
          missedSessionId: body.missedSessionId || null,
          scheduledDate: new Date(body.scheduledDate),
          activityTitle,
          notes: String(body.notes || '').trim() || null,
          status: 'PENDING',
          assignedById: user.id,
        },
      });

      await createInAppNotification({
        userId: student.userId,
        type: 'SYSTEM',
        title: 'নতুন ক্যাচ-আপ ক্লাস নির্ধারিত হয়েছে',
        body: `"${activityTitle}" — নির্ধারিত তারিখ: ${new Date(body.scheduledDate).toISOString().slice(0, 10)}`,
        linkUrl: '/student',
      });

      await logAudit({
        actorUserId: user.id,
        action: 'SCHEDULE_CATCHUP',
        entityName: 'CatchUpClass',
        entityId: catchUp.id,
        newValues: catchUp,
      });
      return NextResponse.json({ success: true, catchUp }, { status: 201 });
    }

    if (action === 'update_catchup') {
      const id = String(body.id || '').trim();
      if (!id) return NextResponse.json({ error: 'Catch-up ID required.' }, { status: 400 });
      const updated = await prisma.catchUpClass.update({
        where: { id },
        data: {
          ...(body.scheduledDate ? { scheduledDate: new Date(body.scheduledDate) } : {}),
          ...(body.activityTitle ? { activityTitle: String(body.activityTitle).trim() } : {}),
          notes: body.notes !== undefined ? String(body.notes || '').trim() || null : undefined,
          missedSessionId: body.missedSessionId !== undefined ? body.missedSessionId || null : undefined,
        },
      });
      await logAudit({
        actorUserId: user.id,
        action: 'UPDATE_CATCHUP',
        entityName: 'CatchUpClass',
        entityId: id,
        newValues: updated,
      });
      return NextResponse.json({ success: true, catchUp: updated });
    }

    if (action === 'delete_catchup') {
      const id = String(body.id || '').trim();
      if (!id) return NextResponse.json({ error: 'Catch-up ID required.' }, { status: 400 });
      await prisma.catchUpClass.delete({ where: { id } });
      await logAudit({
        actorUserId: user.id,
        action: 'DELETE_CATCHUP',
        entityName: 'CatchUpClass',
        entityId: id,
      });
      return NextResponse.json({ success: true });
    }

    if (action === 'complete_catchup') {
      const updated = await prisma.catchUpClass.update({
        where: { id: body.id },
        data: { status: 'COMPLETED', completedAt: new Date() },
        include: { student: true },
      });
      if (updated.student?.userId) {
        await createInAppNotification({
          userId: updated.student.userId,
          type: 'SYSTEM',
          title: 'ক্যাচ-আপ ক্লাস সম্পন্ন হিসেবে চিহ্নিত হয়েছে',
          body: `"${updated.activityTitle}" সফলভাবে সম্পন্ন হয়েছে।`,
          linkUrl: '/student',
        });
      }
      await logAudit({
        actorUserId: user.id,
        action: 'COMPLETE_CATCHUP',
        entityName: 'CatchUpClass',
        entityId: updated.id,
      });
      return NextResponse.json({ success: true, catchUp: updated });
    }

    if (action === 'mark_return') {
      const leaveId = String(body.leaveId || body.id || '').trim();
      if (!leaveId) return NextResponse.json({ error: 'Leave ID required.' }, { status: 400 });
      const returnDate = body.actualReturn ? new Date(body.actualReturn) : new Date();
      const updated = await prisma.leaveApplication.update({
        where: { id: leaveId },
        data: { actualReturn: returnDate },
        include: { student: true },
      });
      await logAudit({
        actorUserId: user.id,
        action: 'MARK_LEAVE_RETURN',
        entityName: 'LeaveApplication',
        entityId: leaveId,
        newValues: { actualReturn: returnDate },
      });
      return NextResponse.json({ success: true, application: updated });
    }

    return NextResponse.json({ error: 'অজানা অ্যাকশন।' }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Leave operation failed.' }, { status: 400 });
  }
}
