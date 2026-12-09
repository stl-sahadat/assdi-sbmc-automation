import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireRole, ROLES } from '@/lib/auth';
import { createInAppNotification, getSystemThreshold, logAudit, logEmailDispatch } from '@/lib/audit';

export async function GET(req: NextRequest) {
  const { user, error } = await requireRole(req, [
    ROLES.SUPER_ADMIN,
    ROLES.ADMIN,
    ROLES.COORDINATOR,
    ROLES.TEACHER,
    ROLES.STUDENT,
  ]);
  if (error || !user) return error;

  const overdueHours = await getSystemThreshold('QUESTION_OVERDUE_HOURS', 24);
  const cutoff = new Date(Date.now() - overdueHours * 3600000);

  const sp = req.nextUrl.searchParams;
  const statusFilter = sp.get('status');
  const batchId = sp.get('batchId');
  const subjectId = sp.get('subjectId');

  const where: any = {};
  if (statusFilter) where.status = statusFilter;
  if (batchId) where.batchId = batchId;
  if (subjectId) where.subjectId = subjectId;

  // Strict privacy & RBAC (Section 9.9)
  let teacherSubjectIds: string[] | null = null;
  if (user.role === 'STUDENT') {
    if (!user.studentProfile) {
      return NextResponse.json({ questions: [], teachers: [], subjects: [], overdueHours });
    }
    where.studentId = user.studentProfile.id;
  } else if (user.role === 'TEACHER') {
    const [tAssigns, tSessions] = await Promise.all([
      prisma.teacherAssignment.findMany({ where: { teacherUserId: user.id }, select: { subjectId: true } }),
      prisma.classSession.findMany({ where: { teacherUserId: user.id }, select: { subjectId: true } }),
    ]);
    teacherSubjectIds = Array.from(
      new Set([...tAssigns.map((a) => a.subjectId), ...tSessions.map((ss) => ss.subjectId)])
    );
    if (teacherSubjectIds.length > 0) {
      where.OR = [
        { assignedTeacherId: user.id },
        { assignedTeacherId: null, subjectId: { in: teacherSubjectIds } },
      ];
    } else {
      where.assignedTeacherId = user.id;
    }
  }

  const questions = await prisma.studentQuestion.findMany({
    where,
    include: {
      student: { include: { user: { select: { fullName: true, email: true } }, batch: true } },
      subject: true,
      topic: true,
      classSession: true,
      assignedTeacher: { select: { id: true, fullName: true, email: true } },
      responses: { include: { teacherUser: { select: { fullName: true } } }, orderBy: { respondedAt: 'asc' } },
      followups: { include: { sender: { select: { fullName: true, role: true } } }, orderBy: { createdAt: 'asc' } },
      statusHistory: { orderBy: { changedAt: 'asc' } },
    },
    orderBy: { createdAt: 'desc' },
  });

  // Update overdue flags dynamically based on configurable threshold (without penalizing teachers)
  const nowMs = Date.now();
  const enriched = questions.map((q) => {
    const waiting = ['SUBMITTED', 'AWAITING_TEACHER', 'REOPENED', 'FOLLOW_UP_REQUIRED'].includes(q.status);
    const isOverdueNow = waiting && q.createdAt < cutoff;
    const hoursElapsed = Math.max(0, Math.round((nowMs - q.createdAt.getTime()) / 3600000));
    return { ...q, isOverdue: isOverdueNow, hoursElapsed };
  });

  const [teachers, allSubjects] = await Promise.all([
    prisma.user.findMany({
      where: { role: 'TEACHER', isActive: true },
      select: { id: true, fullName: true, loginId: true },
      orderBy: { fullName: 'asc' },
    }),
    prisma.subject.findMany({
      where: { isActive: true },
      select: { id: true, code: true, name: true, nameBn: true, department: true },
      orderBy: { name: 'asc' },
    }),
  ]);
  const subjects = teacherSubjectIds
    ? allSubjects.filter((sub) => teacherSubjectIds!.includes(sub.id))
    : allSubjects;

  return NextResponse.json({ questions: enriched, teachers, subjects, overdueHours });
}

export async function POST(req: NextRequest) {
  const { user, error } = await requireRole(req, [
    ROLES.SUPER_ADMIN,
    ROLES.ADMIN,
    ROLES.COORDINATOR,
    ROLES.TEACHER,
    ROLES.STUDENT,
  ]);
  if (error || !user) return error;

  try {
    const body = await req.json();
    const { action } = body;

    // 1. Student submits a new learning problem / question (Section 9.2)
    if (!action || action === 'create') {
      if (user.role !== 'STUDENT' || !user.studentProfile) {
        return NextResponse.json({ error: 'Only students can submit learning questions.' }, { status: 403 });
      }
      const student = user.studentProfile;
      const subjectId = String(body.subjectId || '');
      const unclearPart = String(body.unclearPart || '').trim();
      const questionText = String(body.questionText || '').trim();
      const isDraft = body.isDraft === true;

      if (!subjectId || !unclearPart || !questionText) {
        return NextResponse.json({ error: 'Subject, unclear topic/part, and question description are required.' }, { status: 400 });
      }

      // Auto-resolve assigned teacher for student's batch & subject
      const assignment = await prisma.teacherAssignment.findFirst({
        where: { batchId: student.batchId, subjectId },
        include: { teacherUser: true },
      });

      const initialStatus = isDraft ? 'DRAFT' : assignment ? 'AWAITING_TEACHER' : 'SUBMITTED';

      const q = await prisma.studentQuestion.create({
        data: {
          studentId: student.id,
          batchId: student.batchId,
          level: student.level,
          subjectId,
          classSessionId: body.classSessionId || null,
          topicId: body.topicId || null,
          assignedTeacherId: assignment?.teacherUserId || null,
          unclearPart,
          questionText,
          reportedUnderstanding: body.reportedUnderstanding !== undefined ? Number(body.reportedUnderstanding) : null,
          status: initialStatus,
        },
      });

      await prisma.questionStatusHistory.create({
        data: {
          questionId: q.id,
          toStatus: initialStatus,
          changedById: user.id,
          note: isDraft ? 'Saved as draft' : 'Submitted to assigned teacher',
        },
      });

      if (!isDraft && assignment?.teacherUser) {
        await createInAppNotification({
          userId: assignment.teacherUser.id,
          type: 'QUESTION_REPLY',
          title: 'শিক্ষার্থীর নতুন শিক্ষণ প্রশ্ন জমা হয়েছে',
          body: `${user.fullName}: ${unclearPart}`,
          linkUrl: '/teacher',
        });
      }

      return NextResponse.json({ success: true, question: q }, { status: 201 });
    }

    // Load target question and verify ownership/permissions
    const questionId = String(body.questionId || '');
    const question = await prisma.studentQuestion.findUnique({
      where: { id: questionId },
      include: { student: { include: { user: true } }, assignedTeacher: true, subject: true },
    });
    if (!question) return NextResponse.json({ error: 'Question not found.' }, { status: 404 });

    if (user.role === 'STUDENT' && question.student.userId !== user.id) {
      return NextResponse.json({ error: 'You cannot access another student’s private question.' }, { status: 403 });
    }
    if (user.role === 'TEACHER') {
      let allowed = question.assignedTeacherId === user.id;
      if (!allowed && !question.assignedTeacherId) {
        const [hasAssign, hasSession] = await Promise.all([
          prisma.teacherAssignment.findFirst({ where: { teacherUserId: user.id, subjectId: question.subjectId }, select: { id: true } }),
          prisma.classSession.findFirst({ where: { teacherUserId: user.id, subjectId: question.subjectId }, select: { id: true } }),
        ]);
        allowed = Boolean(hasAssign || hasSession);
      }
      if (!allowed) {
        return NextResponse.json({ error: 'This question is not assigned to you.' }, { status: 403 });
      }
    }

    // 2. Teacher submits written response (Note: merely viewing NEVER marks as Answered - Section 9.3)
    if (action === 'teacher_reply') {
      if (user.role === 'STUDENT') {
        return NextResponse.json({ error: 'Students cannot submit teacher responses.' }, { status: 403 });
      }
      const responseText = String(body.responseText || '').trim();
      if (!responseText) return NextResponse.json({ error: 'Response text is required.' }, { status: 400 });

      const nextStatus = body.requestClarification ? 'FOLLOW_UP_REQUIRED' : 'ANSWERED';
      const now = new Date();

      const resp = await prisma.teacherResponse.create({
        data: {
          questionId: question.id,
          teacherUserId: user.id,
          responseText,
          attachedFileUrl: body.attachedFileUrl || null,
          attachedFileName: body.attachedFileName || null,
          responseStatus: body.requestClarification ? 'CLARIFICATION_REQUESTED' : 'ANSWERED',
        },
      });

      await prisma.studentQuestion.update({
        where: { id: question.id },
        data: {
          status: nextStatus,
          isOverdue: false,
          firstResponseAt: question.firstResponseAt || now,
          lastResponseAt: now,
        },
      });

      await prisma.questionStatusHistory.create({
        data: {
          questionId: question.id,
          fromStatus: question.status,
          toStatus: nextStatus,
          changedById: user.id,
          note: 'Teacher submitted written response',
        },
      });

      await createInAppNotification({
        userId: question.student.userId,
        type: 'QUESTION_REPLY',
        title: `শিক্ষক আপনার প্রশ্নের উত্তর দিয়েছেন (${question.subject.nameBn})`,
        body: responseText.slice(0, 140),
        linkUrl: '/student',
      });

      return NextResponse.json({ success: true, response: resp, status: nextStatus });
    }

    // 3. Student Follow-up / Mark Understood (Resolved) / Still Unclear (Reopened)
    if (action === 'student_followup') {
      const messageText = String(body.messageText || '').trim();
      if (!messageText) return NextResponse.json({ error: 'Follow-up message is required.' }, { status: 400 });

      const followup = await prisma.questionFollowup.create({
        data: { questionId: question.id, senderId: user.id, senderRole: user.role, messageText },
      });

      const nextStatus = user.role === 'STUDENT' ? 'FOLLOW_UP_REQUIRED' : question.status;
      await prisma.studentQuestion.update({
        where: { id: question.id },
        data: { status: nextStatus, studentConfirmed: false },
      });
      await prisma.questionStatusHistory.create({
        data: { questionId: question.id, fromStatus: question.status, toStatus: nextStatus, changedById: user.id, note: 'Follow-up submitted' },
      });

      return NextResponse.json({ success: true, followup, status: nextStatus });
    }

    if (action === 'mark_understood') {
      if (user.role !== 'STUDENT') return NextResponse.json({ error: 'Only the student confirms understanding.' }, { status: 403 });
      await prisma.studentQuestion.update({
        where: { id: question.id },
        data: { status: 'RESOLVED', studentConfirmed: true, resolvedAt: new Date(), isOverdue: false },
      });
      await prisma.questionStatusHistory.create({
        data: { questionId: question.id, fromStatus: question.status, toStatus: 'RESOLVED', changedById: user.id, note: 'Student confirmed problem understood' },
      });
      return NextResponse.json({ success: true, status: 'RESOLVED' });
    }

    if (action === 'mark_unclear') {
      await prisma.studentQuestion.update({
        where: { id: question.id },
        data: { status: 'REOPENED', studentConfirmed: false },
      });
      await prisma.questionStatusHistory.create({
        data: { questionId: question.id, fromStatus: question.status, toStatus: 'REOPENED', changedById: user.id, note: 'Marked still unclear / reopened' },
      });
      return NextResponse.json({ success: true, status: 'REOPENED' });
    }

    if (action === 'submit_draft') {
      if (user.role !== 'STUDENT') return NextResponse.json({ error: 'Only the student can submit a draft question.' }, { status: 403 });
      const nextStatus = question.assignedTeacherId ? 'AWAITING_TEACHER' : 'SUBMITTED';
      await prisma.studentQuestion.update({
        where: { id: question.id },
        data: { status: nextStatus },
      });
      await prisma.questionStatusHistory.create({
        data: { questionId: question.id, fromStatus: question.status, toStatus: nextStatus, changedById: user.id, note: 'Draft published to teacher' },
      });
      if (question.assignedTeacher) {
        await createInAppNotification({
          userId: question.assignedTeacher.id,
          type: 'QUESTION_REPLY',
          title: 'শিক্ষার্থীর নতুন শিক্ষণ প্রশ্ন জমা হয়েছে',
          body: `${user.fullName}: ${question.unclearPart}`,
          linkUrl: '/teacher',
        });
      }
      return NextResponse.json({ success: true, status: nextStatus });
    }

    // 4. Admin / Coordinator Intervention: Send Reminder, Reassign Teacher, Record Admin Follow-up (Section 9.7)
    if (action === 'admin_remind') {
      if (![ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.COORDINATOR].includes(user.role as any)) {
        return NextResponse.json({ error: 'Unauthorized for administrative intervention.' }, { status: 403 });
      }
      await prisma.studentQuestion.update({
        where: { id: question.id },
        data: { reminderSentAt: new Date(), adminFollowupNote: body.note || 'Reminder sent to responsible teacher.' },
      });
      if (question.assignedTeacher) {
        await createInAppNotification({
          userId: question.assignedTeacher.id,
          type: 'OVERDUE_ALERT',
          title: 'অমীমাংসিত শিক্ষার্থী প্রশ্নের তাগিদ',
          body: `${question.subject.nameBn}: "${question.unclearPart}" — অনুগ্রহ করে দ্রুত উত্তর দিন।`,
          linkUrl: '/teacher',
        });
        await logEmailDispatch({
          recipientEmail: question.assignedTeacher.email,
          recipientName: question.assignedTeacher.fullName,
          subject: `Reminder: Student Question Awaiting Response (${question.subject.name})`,
          bodyPreview: question.questionText,
          triggerType: 'OVERDUE_REMINDER',
        });
      }
      await logAudit({
        actorUserId: user.id,
        action: 'ADMIN_QUESTION_REMINDER',
        entityName: 'StudentQuestion',
        entityId: question.id,
        newValues: { teacherId: question.assignedTeacherId, note: body.note },
      });
      return NextResponse.json({ success: true });
    }

    if (action === 'admin_reassign') {
      if (![ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.COORDINATOR].includes(user.role as any)) {
        return NextResponse.json({ error: 'Unauthorized to reassign questions.' }, { status: 403 });
      }
      const newTeacherId = String(body.newTeacherId || '');
      if (!newTeacherId) return NextResponse.json({ error: 'newTeacherId is required.' }, { status: 400 });

      const oldTeacherId = question.assignedTeacherId;
      await prisma.studentQuestion.update({
        where: { id: question.id },
        data: { assignedTeacherId: newTeacherId, adminFollowupNote: body.note || 'Reassigned by Administrator' },
      });
      await prisma.questionStatusHistory.create({
        data: {
          questionId: question.id,
          fromStatus: question.status,
          toStatus: question.status,
          changedById: user.id,
          note: `Reassigned teacher (${oldTeacherId || 'none'} -> ${newTeacherId})`,
        },
      });
      await logAudit({
        actorUserId: user.id,
        action: 'ADMIN_REASSIGN_QUESTION',
        entityName: 'StudentQuestion',
        entityId: question.id,
        oldValues: { assignedTeacherId: oldTeacherId },
        newValues: { assignedTeacherId: newTeacherId, note: body.note },
      });
      return NextResponse.json({ success: true });
    }

    if (action === 'admin_followup') {
      if (![ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.COORDINATOR].includes(user.role as any)) {
        return NextResponse.json({ error: 'Unauthorized for administrative follow-up.' }, { status: 403 });
      }
      const nextStatus = body.markResolved ? 'RESOLVED' : question.status;
      const note = String(body.note || '').trim();
      await prisma.studentQuestion.update({
        where: { id: question.id },
        data: {
          adminFollowupNote: note || question.adminFollowupNote,
          status: nextStatus,
        },
      });
      await prisma.questionStatusHistory.create({
        data: {
          questionId: question.id,
          fromStatus: question.status,
          toStatus: nextStatus,
          changedById: user.id,
          note: note || (body.markResolved ? 'Resolved by Administrator' : 'Admin follow-up recorded'),
        },
      });
      await logAudit({
        actorUserId: user.id,
        action: body.markResolved ? 'ADMIN_RESOLVE_QUESTION' : 'ADMIN_FOLLOWUP_QUESTION',
        entityName: 'StudentQuestion',
        entityId: question.id,
        newValues: { status: nextStatus, note },
      });
      return NextResponse.json({ success: true, status: nextStatus });
    }

    return NextResponse.json({ error: 'Unknown question action.' }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Question operation failed.' }, { status: 400 });
  }
}
