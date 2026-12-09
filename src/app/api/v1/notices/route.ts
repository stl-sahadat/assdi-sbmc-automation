import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireRole, ROLES } from '@/lib/auth';
import { createInAppNotification, logAudit, logEmailDispatch } from '@/lib/audit';
import { buildSessionStudentWhere, doesStudentMatchSession, inferRollBatchNumber } from '@/lib/group-labels';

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

  const now = new Date();
  const isStaffManager = [ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.COORDINATOR].includes(user.role as any);

  const notices = await prisma.notice.findMany({
    where: isStaffManager
      ? {}
      : {
          status: 'PUBLISHED',
          publishAt: { lte: now },
          OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
        },
    include: {
      createdBy: { select: { fullName: true } },
      acknowledgments: {
        include: { user: { select: { id: true, fullName: true, loginId: true, role: true } } },
      },
    },
    orderBy: [{ priority: 'asc' }, { publishAt: 'desc' }],
  });

  // Enforce Target Audience Filtering (Section 24.3)
  const filtered = notices.filter((n) => {
    if (isStaffManager) return true;
    if (user.role === 'TEACHER' && n.createdById === user.id) return true;
    if (n.targetAudience === 'ALL') return true;
    if (n.targetAudience === 'TEACHERS' && user.role === 'TEACHER') return true;
    if (n.targetAudience === 'SELECTED_TEACHERS' && user.role === 'TEACHER') {
      const ids = (n.targetTeacherIds || '').split(',').map((x) => x.trim()).filter(Boolean);
      return ids.includes(user.id);
    }
    if (n.targetAudience === 'RESIDENTIAL_STAFF' && user.role === 'RESIDENTIAL_STAFF') return true;
    if (n.targetAudience === 'ADMINS' && (user.role === 'ADMIN' || user.role === 'SUPER_ADMIN')) return true;
    if (user.role === 'STUDENT' && user.studentProfile) {
      if (n.targetAudience === 'BATCH' && n.targetBatchId === user.studentProfile.batchId) {
        if (n.targetLevel && n.targetLevel.startsWith('BATCH_')) {
          return inferRollBatchNumber(user.studentProfile.studentIdNumber) === n.targetLevel.slice(6);
        }
        if (n.targetLevel && ['CREATIVE_A', 'CREATIVE_B', 'BUSINESS'].includes(n.targetLevel)) {
          return user.studentProfile.trackGroup === n.targetLevel;
        }
        return true;
      }
      if (n.targetAudience === 'LEVEL' && n.targetLevel === user.studentProfile.level) return true;
      if (n.targetAudience === 'SELECTED_STUDENTS' && n.targetStudentIds?.includes(user.studentProfile.studentIdNumber)) return true;
    }
    return false;
  });

  const enriched = filtered.map((n) => ({
    ...n,
    acknowledgedByMe: n.acknowledgments.some((a) => a.userId === user.id),
    acknowledgmentCount: n.acknowledgments.length,
  }));

  let teacherAssignedBatches: any[] = [];
  let teacherStudents: any[] = [];
  let teacherSubjects: any[] = [];
  if (user.role === ROLES.TEACHER) {
    const [tAssigns, tSessions] = await Promise.all([
      prisma.teacherAssignment.findMany({ where: { teacherUserId: user.id }, select: { batchId: true, subjectId: true } }),
      prisma.classSession.findMany({ where: { teacherUserId: user.id }, select: { batchId: true, subjectId: true } }),
    ]);
    const assignedSubjectIds = Array.from(new Set([...tAssigns, ...tSessions].map((x) => x.subjectId).filter(Boolean)));
    const assignedIds = Array.from(new Set([...tAssigns, ...tSessions].map((x) => x.batchId)));
    const batchWhere = assignedIds.length > 0 ? { id: { in: assignedIds } } : {};
    const [rawBatches, rawStudents] = await Promise.all([
      prisma.batch.findMany({
        where: batchWhere,
        include: { students: { where: { status: 'ACTIVE' }, select: { studentIdNumber: true } } },
        orderBy: { name: 'asc' },
      }),
      prisma.student.findMany({
        where: { status: 'ACTIVE', ...(assignedIds.length > 0 ? { batchId: { in: assignedIds } } : {}) },
        select: { id: true, studentIdNumber: true, batchId: true, user: { select: { fullName: true } } },
        orderBy: { studentIdNumber: 'asc' },
      }),
    ]);
    teacherAssignedBatches = rawBatches.map((b) => {
      const rMap = new Map<string, number>();
      for (const st of b.students) {
        const m = String(st.studentIdNumber || '').replace(/[০-৯]/g, (c) => String('০১২৩৪৫৬৭৮৯'.indexOf(c))).match(/^(\d{2})/);
        if (m?.[1]) rMap.set(m[1], (rMap.get(m[1]) || 0) + 1);
      }
      const { students: _st, ...rest } = b;
      return {
        ...rest,
        rollBatches: Array.from(rMap.entries())
          .map(([batchNumber, count]) => ({ batchNumber, count }))
          .sort((a, c) => Number(a.batchNumber) - Number(c.batchNumber)),
      };
    });
    teacherStudents = rawStudents;
    teacherSubjects = await prisma.subject.findMany({
      where: { isActive: true, ...(assignedSubjectIds.length > 0 ? { id: { in: assignedSubjectIds } } : {}) },
      select: { id: true, name: true, nameBn: true, code: true },
      orderBy: { name: 'asc' },
    });
  }

  const [notifications, emailLogs, batches, students, teachers] = await Promise.all([
    prisma.notification.findMany({ where: { userId: user.id }, orderBy: { createdAt: 'desc' }, take: 30 }),
    isStaffManager ? prisma.emailLog.findMany({ orderBy: { sentAt: 'desc' }, take: 30 }) : Promise.resolve([]),
    isStaffManager
      ? prisma.batch.findMany({ select: { id: true, name: true }, orderBy: { name: 'asc' } })
      : Promise.resolve(teacherAssignedBatches),
    isStaffManager
      ? prisma.student.findMany({
          where: { status: 'ACTIVE' },
          select: { id: true, studentIdNumber: true, user: { select: { fullName: true } } },
          orderBy: { studentIdNumber: 'asc' },
          take: 300,
        })
      : Promise.resolve(teacherStudents),
    isStaffManager
      ? prisma.user.findMany({
          where: { role: 'TEACHER', isActive: true },
          select: { id: true, fullName: true, loginId: true },
          orderBy: { fullName: 'asc' },
        })
      : Promise.resolve([]),
  ]);

  let finalNotifications = notifications;
  if (user.role === ROLES.STUDENT && user.studentProfile) {
    const sid = user.studentProfile.id;
    const bid = user.studentProfile.batchId;
    const [completedSessions, myFeedbacks] = await Promise.all([
      prisma.classSession.findMany({
        where: { batchId: bid, approvalStatus: 'PUBLISHED', classStatus: 'COMPLETED' },
        include: { subject: { select: { name: true, nameBn: true } } },
        orderBy: { sessionDate: 'desc' },
        take: 10,
      }),
      prisma.learningFeedback.findMany({
        where: { studentId: sid },
        select: { classSessionId: true },
      }),
    ]);
    const submittedIds = new Set(myFeedbacks.map((f) => f.classSessionId));
    const pendingReminders = completedSessions
      .filter((s) => doesStudentMatchSession(user.studentProfile!, s) && !submittedIds.has(s.id))
      .map((s) => ({
        id: `pending-feedback-${s.id}`,
        userId: user.id,
        type: 'FEEDBACK_REMINDER',
        title: 'ক্লাস ফিডব্যাক বাকি আছে',
        body: `${s.subject?.nameBn || s.subject?.name || 'ক্লাস'} ক্লাসের ফিডব্যাক এখনো জমা দেওয়া হয়নি।`,
        linkUrl: '/student/classes',
        isRead: false,
        readAt: null,
        createdAt: s.sessionDate,
      }));
    if (pendingReminders.length > 0) {
      finalNotifications = [...pendingReminders, ...notifications];
    }
  }

  return NextResponse.json({
    notices: enriched,
    notifications: finalNotifications,
    unreadNotificationsCount: finalNotifications.filter((n) => !n.isRead).length,
    emailLogs,
    batches,
    students,
    teachers,
    subjects: teacherSubjects,
  });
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

    // Mark Notice as Acknowledged (Section 24.5)
    if (action === 'acknowledge') {
      const { noticeId } = body;
      const ack = await prisma.noticeAcknowledgment.upsert({
        where: { noticeId_userId: { noticeId, userId: user.id } },
        update: { acknowledgedAt: new Date() },
        create: { noticeId, userId: user.id },
      });
      return NextResponse.json({ success: true, acknowledgment: ack });
    }

    if (action === 'mark_notifications_read') {
      await prisma.notification.updateMany({
        where: { userId: user.id, isRead: false },
        data: { isRead: true, readAt: new Date() },
      });
      return NextResponse.json({ success: true });
    }

    if (action === 'mark_notification_read' && body.notificationId) {
      await prisma.notification.updateMany({
        where: { id: String(body.notificationId), userId: user.id },
        data: { isRead: true, readAt: new Date() },
      });
      return NextResponse.json({ success: true });
    }

    const isAdminNoticeManager = [ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.COORDINATOR].includes(user.role as any);

    // Teacher Quick Direct Class Notification (no official Notice archive spam)
    if (user.role === ROLES.TEACHER && action === 'send_class_notification') {
      const targetBatchId = String(body.targetBatchId || '').trim();
      const audience = String(body.audience || 'ALL').trim();
      const title = String(body.title || '').trim();
      const content = String(body.content || '').trim();
      if (!targetBatchId || !title || !content) {
        return NextResponse.json({ error: 'ব্যাচ, শিরোনাম ও বার্তা অবশ্যই দিতে হবে।' }, { status: 400 });
      }
      const [tAssigns, tSessions] = await Promise.all([
        prisma.teacherAssignment.findMany({ where: { teacherUserId: user.id }, select: { batchId: true } }),
        prisma.classSession.findMany({ where: { teacherUserId: user.id }, select: { batchId: true } }),
      ]);
      const allowedBatchIds = new Set([...tAssigns, ...tSessions].map((x) => x.batchId));
      if (!allowedBatchIds.has(targetBatchId)) {
        return NextResponse.json({ error: 'আপনি শুধুমাত্র নির্ধারিত ব্যাচেই নোটিফিকেশন পাঠাতে পারবেন।' }, { status: 403 });
      }
      const studentWhere = buildSessionStudentWhere(targetBatchId, audience);
      const targetStudents = await prisma.student.findMany({
        where: studentWhere,
        select: { userId: true },
      });
      for (const st of targetStudents) {
        await createInAppNotification({
          userId: st.userId,
          type: 'NOTICE',
          title: `${user.fullName}: ${title}`,
          body: content.slice(0, 160),
          linkUrl: '/student',
        });
      }
      await logAudit({
        actorUserId: user.id,
        action: 'TEACHER_SEND_NOTIFICATION',
        entityName: 'Notification',
        newValues: { targetBatchId, audience, title, recipients: targetStudents.length },
      });
      return NextResponse.json({ success: true, recipientsCount: targetStudents.length }, { status: 201 });
    }

    // Teacher Class-Related Notice (to Assigned Batch OR specific Roll/Student)
    if (user.role === ROLES.TEACHER) {
      if (action === 'delete_my_notice') {
        const noticeId = String(body.noticeId || '').trim();
        if (!noticeId) return NextResponse.json({ error: 'Notice ID is required.' }, { status: 400 });
        const existing = await prisma.notice.findUnique({ where: { id: noticeId }, select: { id: true, createdById: true } });
        if (!existing || existing.createdById !== user.id) {
          return NextResponse.json({ error: 'আপনি শুধুমাত্র নিজের পাঠানো নোটিশ ডিলিট করতে পারবেন।' }, { status: 403 });
        }
        await prisma.notice.delete({ where: { id: noticeId } });
        await logAudit({ actorUserId: user.id, action: 'TEACHER_DELETE_NOTICE', entityName: 'Notice', entityId: noticeId });
        return NextResponse.json({ success: true });
      }
      if (action && action !== 'create_class_notice') {
        return NextResponse.json({ error: 'Only Admin or Coordinator can manage system notices.' }, { status: 403 });
      }
      const targetBatchId = String(body.targetBatchId || '').trim();
      const targetStudentId = String(body.targetStudentId || '').trim();
      const audience = String(body.audience || 'ALL').trim();
      const title = String(body.title || '').trim();
      const content = String(body.content || '').trim();
      if ((!targetBatchId && !targetStudentId) || !title || !content) {
        return NextResponse.json({ error: 'ব্যাচ অথবা শিক্ষার্থী, নোটিশের শিরোনাম ও বিস্তারিত অবশ্যই দিতে হবে।' }, { status: 400 });
      }
      const [tAssigns, tSessions] = await Promise.all([
        prisma.teacherAssignment.findMany({ where: { teacherUserId: user.id }, select: { batchId: true } }),
        prisma.classSession.findMany({ where: { teacherUserId: user.id }, select: { batchId: true } }),
      ]);
      const allowedBatchIds = new Set([...tAssigns, ...tSessions].map((x) => x.batchId));

      if (targetStudentId) {
        const st = await prisma.student.findUnique({
          where: { id: targetStudentId },
          select: { id: true, userId: true, studentIdNumber: true, batchId: true },
        });
        if (!st || (allowedBatchIds.size > 0 && !allowedBatchIds.has(st.batchId))) {
          return NextResponse.json({ error: 'শিক্ষার্থী খুঁজে পাওয়া যায়নি বা আপনার ব্যাচে নন।' }, { status: 403 });
        }
        const personalNotice = await prisma.notice.create({
          data: {
            title,
            summary: String(body.subjectName || body.summary || '').trim() || null,
            content,
            label: 'CLASS NOTICE',
            priority: 'NORMAL',
            showInBanner: false,
            requireAck: Boolean(body.requireAck),
            keepInArchive: true,
            status: 'PUBLISHED',
            targetAudience: 'SELECTED_STUDENTS',
            targetBatchId: st.batchId,
            targetStudentIds: st.studentIdNumber,
            publishAt: new Date(),
            createdById: user.id,
          },
        });
        await createInAppNotification({
          userId: st.userId,
          type: 'NOTICE',
          title: `ব্যক্তিগত ক্লাস নোটিশ (${user.fullName}): ${title}`,
          body: content.slice(0, 140),
          linkUrl: '/student',
        });
        return NextResponse.json({ success: true, notice: personalNotice, recipientsCount: 1 }, { status: 201 });
      }

      if (!allowedBatchIds.has(targetBatchId)) {
        return NextResponse.json(
          { error: 'আপনি শুধুমাত্র আপনার অনুমোদিত/নির্ধারিত ব্যাচের শিক্ষার্থীদের কাছেই ক্লাস নোটিশ পাঠাতে পারবেন।' },
          { status: 403 }
        );
      }

      const classNotice = await prisma.notice.create({
        data: {
          title,
          summary: String(body.subjectName || body.summary || '').trim() || null,
          content,
          label: 'CLASS NOTICE',
          priority: 'NORMAL',
          showInBanner: false,
          requireAck: Boolean(body.requireAck),
          keepInArchive: true,
          status: 'PUBLISHED',
          targetAudience: 'BATCH',
          targetBatchId,
          targetLevel: audience && audience !== 'ALL' ? audience : null,
          publishAt: new Date(),
          createdById: user.id,
        },
      });

      const targetStudents = await prisma.student.findMany({
        where: buildSessionStudentWhere(targetBatchId, audience),
        select: { userId: true },
      });
      for (const r of targetStudents) {
        await createInAppNotification({
          userId: r.userId,
          type: 'NOTICE',
          title: `ক্লাস নোটিশ (${user.fullName}): ${title}`,
          body: content.slice(0, 140),
          linkUrl: '/student',
        });
      }

      await logAudit({
        actorUserId: user.id,
        action: 'TEACHER_PUBLISH_CLASS_NOTICE',
        entityName: 'Notice',
        entityId: classNotice.id,
        newValues: { targetBatchId, audience, title, recipients: targetStudents.length },
      });

      return NextResponse.json({ success: true, notice: classNotice, recipientsCount: targetStudents.length }, { status: 201 });
    }

    // Create / Update / Archive / Expire System Notice (Admin & Coordinator only)
    if (!isAdminNoticeManager) {
      return NextResponse.json({ error: 'Only Admin or Coordinator can publish notices.' }, { status: 403 });
    }

    if (action === 'expire') {
      const updated = await prisma.notice.update({
        where: { id: body.noticeId },
        data: { status: 'EXPIRED', showInBanner: false, expiresAt: new Date() },
      });
      await logAudit({ actorUserId: user.id, action: 'EXPIRE_NOTICE', entityName: 'Notice', entityId: updated.id });
      return NextResponse.json({ success: true, notice: updated });
    }

    if (action === 'archive') {
      const updated = await prisma.notice.update({
        where: { id: body.noticeId },
        data: { status: 'ARCHIVED', showInBanner: false, keepInArchive: true },
      });
      await logAudit({ actorUserId: user.id, action: 'ARCHIVE_NOTICE', entityName: 'Notice', entityId: updated.id });
      return NextResponse.json({ success: true, notice: updated });
    }

    if (action === 'update_notice') {
      const updated = await prisma.notice.update({
        where: { id: body.noticeId },
        data: {
          title: body.title,
          summary: body.summary || null,
          content: body.content,
          label: body.label || 'IMPORTANT NOTICE',
          priority: body.priority || 'NORMAL',
          showInBanner: Boolean(body.showInBanner),
          expiresAt: body.expiresAt ? new Date(body.expiresAt) : null,
        },
      });
      await logAudit({ actorUserId: user.id, action: 'UPDATE_NOTICE', entityName: 'Notice', entityId: updated.id, newValues: updated });
      return NextResponse.json({ success: true, notice: updated });
    }

    const notice = await prisma.notice.create({
      data: {
        title: body.title,
        summary: body.summary || null,
        content: body.content,
        label: body.label || 'IMPORTANT NOTICE',
        priority: body.priority || 'NORMAL',
        showInBanner: Boolean(body.showInBanner),
        requireAck: Boolean(body.requireAck),
        keepInArchive: body.keepInArchive !== false,
        status: body.status || 'PUBLISHED',
        targetAudience: body.targetAudience || 'ALL',
        targetBatchId: body.targetBatchId || null,
        targetLevel: body.targetLevel || null,
        targetStudentIds: body.targetStudentIds || null,
        targetTeacherIds: body.targetTeacherIds || null,
        publishAt: body.publishAt ? new Date(body.publishAt) : new Date(),
        expiresAt: body.expiresAt ? new Date(body.expiresAt) : null,
        createdById: user.id,
      },
    });

    // Separate In-App + Email Notification dispatch (Section 24.7 & 25)
    if (notice.status === 'PUBLISHED') {
      const recipients = await prisma.user.findMany({
        where: {
          isActive: true,
          ...(notice.targetAudience === 'TEACHERS' ? { role: 'TEACHER' } : {}),
          ...(notice.targetAudience === 'SELECTED_TEACHERS' && notice.targetTeacherIds
            ? {
                role: 'TEACHER',
                id: {
                  in: notice.targetTeacherIds
                    .split(',')
                    .map((x) => x.trim())
                    .filter(Boolean),
                },
              }
            : {}),
          ...(notice.targetAudience === 'RESIDENTIAL_STAFF' ? { role: 'RESIDENTIAL_STAFF' } : {}),
          ...(notice.targetAudience === 'ADMINS' ? { role: { in: ['ADMIN', 'SUPER_ADMIN'] } } : {}),
          ...(notice.targetAudience === 'BATCH' && notice.targetBatchId
            ? { role: 'STUDENT', studentProfile: { batchId: notice.targetBatchId } }
            : {}),
          ...(notice.targetAudience === 'LEVEL' && notice.targetLevel
            ? { role: 'STUDENT', studentProfile: { level: notice.targetLevel } }
            : {}),
          ...(notice.targetAudience === 'SELECTED_STUDENTS' && notice.targetStudentIds
            ? {
                role: 'STUDENT',
                studentProfile: {
                  studentIdNumber: {
                    in: notice.targetStudentIds
                      .split(',')
                      .map((x) => x.trim())
                      .filter(Boolean),
                  },
                },
              }
            : {}),
        },
        select: { id: true, email: true, fullName: true },
      });

      for (const r of recipients) {
        await createInAppNotification({
          userId: r.id,
          type: 'NOTICE',
          title: `${notice.label}: ${notice.title}`,
          body: notice.summary || notice.content.slice(0, 140),
          linkUrl: '/',
        });
        if (body.sendEmail) {
          await logEmailDispatch({
            recipientEmail: r.email,
            recipientName: r.fullName,
            subject: `[${notice.priority}] ${notice.title}`,
            bodyPreview: notice.content,
            triggerType: 'NOTICE',
          });
        }
      }
    }

    await logAudit({ actorUserId: user.id, action: 'PUBLISH_NOTICE', entityName: 'Notice', entityId: notice.id, newValues: notice });
    return NextResponse.json({ success: true, notice }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Notice operation failed.' }, { status: 400 });
  }
}
