import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireRole, ROLES } from '@/lib/auth';
import { createInAppNotification, logAudit, logEmailDispatch } from '@/lib/audit';
import { ExportFormat, generateExportBuffer } from '@/lib/export-engine';
import { doesStudentMatchSession } from '@/lib/group-labels';

function detectConflicts(sessions: any[]) {
  const conflicts: { type: string; message: string; sessionIds: string[] }[] = [];
  for (let i = 0; i < sessions.length; i++) {
    const s1 = sessions[i];
    if (!s1.teacherUserId || !s1.batchId || !s1.room) {
      conflicts.push({
        type: 'missing_info',
        message: `Missing teacher, batch, or room on session ${s1.subject?.name || s1.id}`,
        sessionIds: [s1.id],
      });
    }
    for (let j = i + 1; j < sessions.length; j++) {
      const s2 = sessions[j];
      const d1 = new Date(s1.sessionDate).toISOString().slice(0, 10);
      const d2 = new Date(s2.sessionDate).toISOString().slice(0, 10);
      if (d1 !== d2) continue;

      const overlaps = s1.startTime < s2.endTime && s2.startTime < s1.endTime;
      if (!overlaps) continue;

      if (s1.teacherUserId === s2.teacherUserId) {
        conflicts.push({
          type: 'teacher_conflict',
          message: `Teacher ${s1.teacherUser?.fullName || s1.teacherUserId} double-booked on ${d1} (${s1.startTime}-${s1.endTime} vs ${s2.startTime}-${s2.endTime})`,
          sessionIds: [s1.id, s2.id],
        });
      }
      if (s1.room && s2.room && s1.room.toLowerCase() === s2.room.toLowerCase()) {
        conflicts.push({
          type: 'room_conflict',
          message: `Room "${s1.room}" double-booked on ${d1} (${s1.startTime}-${s1.endTime})`,
          sessionIds: [s1.id, s2.id],
        });
      }
      if (s1.batchId === s2.batchId && (s1.audience === 'ALL' || s2.audience === 'ALL' || s1.audience === s2.audience)) {
        conflicts.push({
          type: 'batch_conflict',
          message: `Batch ${s1.batch?.code || s1.batchId} has overlapping classes on ${d1}`,
          sessionIds: [s1.id, s2.id],
        });
      }
    }
  }
  return conflicts;
}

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

  const batchId = req.nextUrl.searchParams.get('batchId');
  const where: any = {};
  if (batchId) where.batchId = batchId;

  // Strict Double Approval enforcement: Students NEVER see DRAFT or STEP1_APPROVED routines
  if (user.role === 'STUDENT') {
    where.approvalStatus = 'PUBLISHED';
    if (user.studentProfile?.batchId) {
      where.batchId = user.studentProfile.batchId;
    }
  } else if (user.role === 'TEACHER') {
    where.teacherUserId = user.id;
  }

  const [rawSessions, versions, batches, subjects, topics, teachers] = await Promise.all([
    prisma.classSession.findMany({
      where,
      include: {
        batch: true,
        subject: true,
        teacherUser: { select: { id: true, fullName: true, loginId: true } },
        topic: true,
      },
      orderBy: [{ sessionDate: 'asc' }, { startTime: 'asc' }],
    }),
    user.role === 'STUDENT'
      ? Promise.resolve([])
      : prisma.routineVersion.findMany({
          where: batchId ? { batchId } : {},
          orderBy: { createdAt: 'desc' },
          take: 25,
        }),
    prisma.batch.findMany({
      include: {
        students: { where: { status: 'ACTIVE' }, select: { studentIdNumber: true } },
      },
      orderBy: { batchNumber: 'desc' },
    }),
    prisma.subject.findMany({ where: { isActive: true }, orderBy: { name: 'asc' } }),
    prisma.topic.findMany({
      where: { isActive: true },
      select: { id: true, subjectId: true, title: true, titleBn: true },
      orderBy: { orderIndex: 'asc' },
    }),
    prisma.user.findMany({ where: { role: 'TEACHER', isActive: true }, select: { id: true, fullName: true, loginId: true } }),
  ]);

  const sessions =
    user.role === 'STUDENT' && user.studentProfile
      ? rawSessions.filter((s) => doesStudentMatchSession(user.studentProfile!, s))
      : rawSessions;

  const formattedBatches = batches.map((b) => {
    const prefixCounts = new Map<string, number>();
    for (const st of b.students) {
      const m = String(st.studentIdNumber || '').replace(/[০-৯]/g, (c) => String('০১২৩৪৫৬৭৮৯'.indexOf(c))).match(/^(\d{2})/);
      if (m?.[1]) prefixCounts.set(m[1], (prefixCounts.get(m[1]) || 0) + 1);
    }
    const { students: _st, ...rest } = b;
    return {
      ...rest,
      rollBatches: Array.from(prefixCounts.entries())
        .map(([batchNumber, count]) => ({ batchNumber, count }))
        .sort((a, c) => Number(a.batchNumber) - Number(c.batchNumber)),
    };
  });

  const conflicts = user.role === 'STUDENT' ? [] : detectConflicts(sessions.filter((s) => s.classStatus !== 'CANCELLED'));

  const exportFormat = req.nextUrl.searchParams.get('export') as ExportFormat | null;
  if (user.role !== 'STUDENT' && exportFormat && ['pdf', 'docx', 'xlsx', 'csv'].includes(exportFormat)) {
    const exported = await generateExportBuffer({
      title: 'SBMC Class Routine Schedule',
      columns: ['Date', 'Time', 'Batch', 'Subject', 'Teacher', 'Room', 'Status', 'Version'],
      rows: sessions.map((s) => [
        new Date(s.sessionDate).toISOString().slice(0, 10),
        `${s.startTime} - ${s.endTime}`,
        s.batch?.name || '-',
        s.subject?.name || '-',
        s.teacherUser?.fullName || '-',
        s.room || '-',
        s.approvalStatus,
        `v${s.versionNumber}`,
      ]),
      format: exportFormat,
    });
    return new NextResponse(new Uint8Array(exported.buffer), {
      headers: {
        'Content-Type': exported.mimeType,
        'Content-Disposition': `attachment; filename="sbmc_routine.${exported.extension}"`,
      },
    });
  }

  return NextResponse.json({ sessions, versions, conflicts, batches: formattedBatches, subjects, topics, teachers });
}

/** Ensure TeacherAssignment stays synced so Questions & Understanding modules auto-resolve the session's teacher. */
async function ensureTeacherAssignment(teacherUserId: string, batchId: string, subjectId: string) {
  if (!teacherUserId || !batchId || !subjectId) return;
  await prisma.teacherAssignment.upsert({
    where: { teacherUserId_batchId_subjectId: { teacherUserId, batchId, subjectId } },
    update: {},
    create: { teacherUserId, batchId, subjectId, isPrimary: true },
  });
}

export async function POST(req: NextRequest) {
  const { user, error } = await requireRole(req, [ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.COORDINATOR, ROLES.TEACHER]);
  if (error || !user) return error;

  try {
    const body = await req.json();
    const { action } = body;

    if (action === 'start_class') {
      const sessionId = String(body.sessionId || '').trim();
      const existing = await prisma.classSession.findUnique({ where: { id: sessionId } });
      if (!existing) return NextResponse.json({ error: 'Class session not found.' }, { status: 404 });
      if (user.role === ROLES.TEACHER && existing.teacherUserId !== user.id) {
        return NextResponse.json({ error: 'You can only start your own assigned class.' }, { status: 403 });
      }
      const now = new Date();
      const updated = await prisma.classSession.update({
        where: { id: sessionId },
        data: { actualStartedAt: now, actualEndedAt: null, actualDurationMinutes: null, classStatus: 'SCHEDULED' },
        include: { batch: true, subject: true, teacherUser: { select: { id: true, fullName: true } } },
      });
      await logAudit({ actorUserId: user.id, action: 'CLASS_STARTED', entityName: 'ClassSession', entityId: sessionId, newValues: { actualStartedAt: now } });
      return NextResponse.json({ success: true, session: updated });
    }

    if (action === 'finish_class') {
      const sessionId = String(body.sessionId || '').trim();
      const existing = await prisma.classSession.findUnique({
        where: { id: sessionId },
        include: { subject: true },
      });
      if (!existing) return NextResponse.json({ error: 'Class session not found.' }, { status: 404 });
      if (user.role === ROLES.TEACHER && existing.teacherUserId !== user.id) {
        return NextResponse.json({ error: 'You can only finish your own assigned class.' }, { status: 403 });
      }
      const endedAt = new Date();
      const startedAt = existing.actualStartedAt || existing.sessionDate || endedAt;
      const durationMins = Math.max(1, Math.round((endedAt.getTime() - startedAt.getTime()) / 60000));
      const updated = await prisma.classSession.update({
        where: { id: sessionId },
        data: {
          actualStartedAt: existing.actualStartedAt || startedAt,
          actualEndedAt: endedAt,
          actualDurationMinutes: durationMins,
          classStatus: 'COMPLETED',
        },
        include: { batch: true, subject: true, teacherUser: { select: { id: true, fullName: true } } },
      });
      const batchStudents = await prisma.student.findMany({
        where: { batchId: existing.batchId, status: 'ACTIVE' },
        select: { userId: true },
      });
      for (const st of batchStudents) {
        await createInAppNotification({
          userId: st.userId,
          type: 'SYSTEM',
          title: `ক্লাস সম্পন্ন হয়েছে (${existing.subject?.nameBn || existing.subject?.name})`,
          body: 'ক্লাস শেষে আপনার বোঝার হার (%) ও মতামত ফিডব্যাক প্রদান করুন।',
          linkUrl: '/student',
        });
      }
      await logAudit({
        actorUserId: user.id,
        action: 'CLASS_FINISHED',
        entityName: 'ClassSession',
        entityId: sessionId,
        newValues: { actualEndedAt: endedAt, actualDurationMinutes: durationMins },
      });
      return NextResponse.json({ success: true, session: updated });
    }

    if (user.role === ROLES.TEACHER) {
      return NextResponse.json({ error: 'Only Admin or Coordinator can modify routines.' }, { status: 403 });
    }

    // Create a new DRAFT class session (NEVER auto-published!)
    if (action === 'create_session') {
      const session = await prisma.classSession.create({
        data: {
          batchId: body.batchId,
          subjectId: body.subjectId,
          teacherUserId: body.teacherUserId,
          topicId: body.topicId || null,
          sessionDate: new Date(body.sessionDate),
          startTime: body.startTime,
          endTime: body.endTime,
          room: body.room || 'Room 101',
          classType: body.classType || 'LECTURE',
          audience: body.audience || 'ALL',
          instructions: body.instructions || null,
          approvalStatus: 'DRAFT', // Strictly DRAFT until Two-Step Approval
          createdById: user.id,
        },
        include: { batch: true, subject: true, teacherUser: true },
      });

      await ensureTeacherAssignment(session.teacherUserId, session.batchId, session.subjectId);

      await logAudit({
        actorUserId: user.id,
        action: 'CREATE_DRAFT_SESSION',
        entityName: 'ClassSession',
        entityId: session.id,
        newValues: session,
      });

      return NextResponse.json({ success: true, session }, { status: 201 });
    }

    // STEP 1 — Review & Conflict Audit (Does NOT publish)
    if (action === 'step1_review') {
      const { batchId } = body;
      if (!batchId) return NextResponse.json({ error: 'batchId is required for Step 1 review.' }, { status: 400 });

      const sessions = await prisma.classSession.findMany({
        where: { batchId, classStatus: { not: 'CANCELLED' } },
        include: { batch: true, subject: true, teacherUser: { select: { id: true, fullName: true } } },
        orderBy: [{ sessionDate: 'asc' }, { startTime: 'asc' }],
      });

      if (sessions.length === 0) {
        return NextResponse.json({ error: 'No class sessions found for this batch.' }, { status: 400 });
      }

      const conflicts = detectConflicts(sessions);
      const previousPublished = await prisma.routineVersion.findFirst({
        where: { batchId, status: 'PUBLISHED' },
        orderBy: { versionNumber: 'desc' },
      });

      const now = new Date();
      await prisma.classSession.updateMany({
        where: { batchId, classStatus: { not: 'CANCELLED' }, approvalStatus: { in: ['DRAFT', 'STEP1_APPROVED'] } },
        data: {
          approvalStatus: 'STEP1_APPROVED',
          step1ApprovedBy: user.id,
          step1ApprovedAt: now,
        },
      });

      await logAudit({
        actorUserId: user.id,
        action: 'ROUTINE_STEP1_REVIEW',
        entityName: 'Batch',
        entityId: batchId,
        newValues: { sessionCount: sessions.length, conflictsCount: conflicts.length },
      });

      return NextResponse.json({
        success: true,
        step: 1,
        approvalStatus: 'STEP1_APPROVED',
        reviewedCount: sessions.length,
        conflicts,
        previousVersion: previousPublished,
        proposedSessions: sessions,
      });
    }

    // STEP 2 — Separate Explicit Final Publication Confirmation
    if (action === 'step2_confirm_publish') {
      const { batchId, confirmPublication, changeSummary } = body;
      if (!batchId) return NextResponse.json({ error: 'batchId is required.' }, { status: 400 });
      if (confirmPublication !== true) {
        return NextResponse.json(
          { error: 'Mandatory Step 2 requires explicit confirmPublication: true.' },
          { status: 400 }
        );
      }

      const sessions = await prisma.classSession.findMany({
        where: { batchId, classStatus: { not: 'CANCELLED' } },
        include: { subject: true, teacherUser: { select: { id: true, fullName: true } } },
      });

      if (sessions.length === 0) {
        return NextResponse.json({ error: 'No sessions to publish.' }, { status: 400 });
      }

      // Enforce that ALL non-published sessions completed Step 1! Never allow skipping Step 1
      const unreviewed = sessions.filter((s) => s.approvalStatus === 'DRAFT');
      if (unreviewed.length > 0) {
        return NextResponse.json(
          {
            error: `Cannot publish: ${unreviewed.length} session(s) are still in DRAFT and have not passed Step 1 Review.`,
          },
          { status: 400 }
        );
      }

      const prevVer = await prisma.routineVersion.findFirst({
        where: { batchId },
        orderBy: { versionNumber: 'desc' },
      });
      const nextVer = (prevVer?.versionNumber || 0) + 1;
      const now = new Date();

      const snapshot = sessions.map((s) => ({
        id: s.id,
        date: s.sessionDate.toISOString().slice(0, 10),
        startTime: s.startTime,
        endTime: s.endTime,
        room: s.room,
        subject: s.subject.nameBn || s.subject.name,
        subjectId: s.subjectId,
        teacher: s.teacherUser.fullName,
        teacherUserId: s.teacherUserId,
        audience: s.audience,
        classType: s.classType,
        instructions: s.instructions || '',
      }));

      await prisma.$transaction(async (tx) => {
        await tx.classSession.updateMany({
          where: { batchId, classStatus: { not: 'CANCELLED' } },
          data: {
            approvalStatus: 'PUBLISHED',
            publishedBy: user.id,
            publishedAt: now,
            versionNumber: nextVer,
          },
        });

        await tx.routineVersion.create({
          data: {
            batchId,
            versionNumber: nextVer,
            status: 'PUBLISHED',
            changeSummary: changeSummary || `Routine Version ${nextVer} Final Publication`,
            previousSnapshot: prevVer?.proposedSnapshot || null,
            proposedSnapshot: JSON.stringify(snapshot),
            changedById: user.id,
            step1ApprovedBy: sessions[0]?.step1ApprovedBy || user.id,
            step1ApprovedAt: sessions[0]?.step1ApprovedAt || now,
            publishedBy: user.id,
            publishedAt: now,
          },
        });
      });

      // Notify enrolled students & assigned teachers ONLY after Step 2 final publication (Section 7.3)
      const [students, uniqueTeacherIds] = await Promise.all([
        prisma.student.findMany({
          where: { batchId, status: 'ACTIVE' },
          include: { user: { select: { id: true, email: true, fullName: true } } },
        }),
        Promise.resolve(Array.from(new Set(sessions.map((s) => s.teacherUserId)))),
      ]);
      for (const tId of uniqueTeacherIds) {
        await createInAppNotification({
          userId: tId,
          type: 'ROUTINE_PUBLISHED',
          title: 'নতুন ক্লাস রুটিন প্রকাশিত হয়েছে',
          body: `আপনার নির্ধারিত ব্যাচের ক্লাস রুটিন (সংস্করণ ${nextVer}) অনুমোদিত ও প্রকাশিত হয়েছে।`,
          linkUrl: '/teacher/classes',
        });
      }
      for (const st of students) {
        await createInAppNotification({
          userId: st.user.id,
          type: 'ROUTINE_PUBLISHED',
          title: 'ক্লাস রুটিন প্রকাশিত হয়েছে',
          body: `আপনার ব্যাচের ক্লাস রুটিন (সংস্করণ ${nextVer}) চূড়ান্ত অনুমোদনের পর প্রকাশিত হয়েছে।`,
          linkUrl: '/student',
        });
        await logEmailDispatch({
          recipientEmail: st.user.email,
          recipientName: st.user.fullName,
          subject: `SBMC Routine Published (v${nextVer})`,
          bodyPreview: `Your updated SBMC class routine v${nextVer} has been officially published.`,
          triggerType: 'ROUTINE_PUBLISHED',
        });
      }

      await logAudit({
        actorUserId: user.id,
        action: 'ROUTINE_STEP2_PUBLISHED',
        entityName: 'Batch',
        entityId: batchId,
        newValues: { versionNumber: nextVer, publishedSessions: sessions.length },
      });

      return NextResponse.json({
        success: true,
        step: 2,
        approvalStatus: 'PUBLISHED',
        versionNumber: nextVer,
        publishedCount: sessions.length,
      });
    }

    // Restore previous version -> restores actual session fields from snapshot JSON into DRAFT requiring full Double Approval again!
    if (action === 'restore_version') {
      const { versionId } = body;
      const ver = await prisma.routineVersion.findUnique({ where: { id: versionId } });
      if (!ver) return NextResponse.json({ error: 'Routine version not found.' }, { status: 404 });

      let parsedSnapshot: any[] = [];
      try {
        parsedSnapshot = JSON.parse(ver.proposedSnapshot || '[]') || [];
      } catch {
        parsedSnapshot = [];
      }

      let restoredCount = 0;
      await prisma.$transaction(async (tx) => {
        // First reset all non-cancelled sessions in batch to DRAFT
        await tx.classSession.updateMany({
          where: { batchId: ver.batchId, classStatus: { not: 'CANCELLED' } },
          data: { approvalStatus: 'DRAFT', step1ApprovedBy: null, step1ApprovedAt: null, publishedBy: null, publishedAt: null },
        });

        // Then apply actual snapshot dates, times, rooms & teachers where stored
        for (const item of parsedSnapshot) {
          if (!item?.id) continue;
          const exists = await tx.classSession.findUnique({ where: { id: item.id } });
          if (exists) {
            await tx.classSession.update({
              where: { id: item.id },
              data: {
                ...(item.date ? { sessionDate: new Date(item.date) } : {}),
                ...(item.startTime ? { startTime: item.startTime } : {}),
                ...(item.endTime ? { endTime: item.endTime } : {}),
                ...(item.room ? { room: item.room } : {}),
                ...(item.teacherUserId ? { teacherUserId: item.teacherUserId } : {}),
                ...(item.audience ? { audience: item.audience } : {}),
                ...(item.classType ? { classType: item.classType } : {}),
                ...(item.instructions !== undefined ? { instructions: item.instructions || null } : {}),
                classStatus: 'SCHEDULED',
                cancelReason: null,
                approvalStatus: 'DRAFT',
                step1ApprovedBy: null,
                step1ApprovedAt: null,
                publishedBy: null,
                publishedAt: null,
                versionNumber: exists.versionNumber + 1,
              },
            });
            restoredCount += 1;
          }
        }
      });

      await logAudit({
        actorUserId: user.id,
        action: 'ROUTINE_VERSION_RESTORE_INITIATED',
        entityName: 'RoutineVersion',
        entityId: ver.id,
        newValues: { restoredToDraftFromVersion: ver.versionNumber, restoredCount },
      });

      return NextResponse.json({
        success: true,
        restoredCount,
        message: `ভার্সন v${ver.versionNumber}-এর ${restoredCount}টি ক্লাস সেশন খসড়া (DRAFT) হিসেবে পুনরুদ্ধার করা হয়েছে। প্রকাশ করতে ধাপ ১ ও ২ সম্পন্ন করুন।`,
      });
    }

    return NextResponse.json({ error: 'Invalid routine action.' }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Routine operation failed.' }, { status: 400 });
  }
}

export async function PATCH(req: NextRequest) {
  const { user, error } = await requireRole(req, [ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.COORDINATOR]);
  if (error || !user) return error;

  try {
    const body = await req.json();
    const { id } = body;
    const existing = await prisma.classSession.findUnique({ where: { id } });
    if (!existing) return NextResponse.json({ error: 'Class session not found.' }, { status: 404 });

    // Any modification to a published routine MUST restart the full Double Approval process (Section 3.3 & 7.2)
    const updated = await prisma.classSession.update({
      where: { id },
      data: {
        ...(body.sessionDate ? { sessionDate: new Date(body.sessionDate) } : {}),
        ...(body.startTime ? { startTime: body.startTime } : {}),
        ...(body.endTime ? { endTime: body.endTime } : {}),
        ...(body.room ? { room: body.room } : {}),
        ...(body.teacherUserId ? { teacherUserId: body.teacherUserId } : {}),
        ...(body.subjectId ? { subjectId: body.subjectId } : {}),
        ...(body.topicId !== undefined ? { topicId: body.topicId || null } : {}),
        ...(body.audience ? { audience: body.audience } : {}),
        ...(body.classType ? { classType: body.classType } : {}),
        ...(body.instructions !== undefined ? { instructions: body.instructions || null } : {}),
        ...(body.classStatus ? { classStatus: body.classStatus } : {}),
        ...(body.cancelReason !== undefined ? { cancelReason: body.cancelReason || null } : {}),
        approvalStatus: 'DRAFT',
        step1ApprovedBy: null,
        step1ApprovedAt: null,
        publishedBy: null,
        publishedAt: null,
        versionNumber: existing.versionNumber + 1,
      },
    });

    await ensureTeacherAssignment(updated.teacherUserId, updated.batchId, updated.subjectId);

    await logAudit({
      actorUserId: user.id,
      action: 'UPDATE_SESSION_RESET_APPROVAL',
      entityName: 'ClassSession',
      entityId: id,
      oldValues: existing,
      newValues: updated,
    });

    return NextResponse.json({
      success: true,
      session: updated,
      message: 'Session updated and reset to DRAFT. Mandatory Two-Step Approval is required before publication.',
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Failed to update session.' }, { status: 400 });
  }
}
