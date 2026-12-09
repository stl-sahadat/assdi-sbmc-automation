import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireRole, ROLES } from '@/lib/auth';
import { getSystemThreshold, logAudit } from '@/lib/audit';
import { inferCycleLabel, inferRollBatchNumber } from '@/lib/group-labels';

export async function GET(req: NextRequest) {
  const { user, error } = await requireRole(req, [
    ROLES.SUPER_ADMIN,
    ROLES.ADMIN,
    ROLES.COORDINATOR,
    ROLES.TEACHER,
    ROLES.STUDENT,
  ]);
  if (error || !user) return error;

  const [threshold, overdueHours] = await Promise.all([
    getSystemThreshold('LOW_UNDERSTANDING_THRESHOLD', 50),
    getSystemThreshold('QUESTION_OVERDUE_HOURS', 24),
  ]);
  const batchId = req.nextUrl.searchParams.get('batchId');
  const subjectId = req.nextUrl.searchParams.get('subjectId');

  const where: any = {};
  let teacherSubjectIdSet: Set<string> | null = null;
  if (user.role === 'STUDENT') {
    if (!user.studentProfile) {
      return NextResponse.json({
        records: [],
        subjects: [],
        batches: [],
        subjectSummary: [],
        lowThreshold: threshold,
        overdueHours,
        belowThresholdRecordsCount: 0,
        labelNote: 'Student-Reported Understanding (distinct from examination scores)',
      });
    }
    where.studentId = user.studentProfile.id;
  } else {
    if (batchId) where.batchId = batchId;
    if (subjectId) where.subjectId = subjectId;
    if (user.role === 'TEACHER') {
      const [tAssigns, tSessions] = await Promise.all([
        prisma.teacherAssignment.findMany({ where: { teacherUserId: user.id }, select: { subjectId: true } }),
        prisma.classSession.findMany({ where: { teacherUserId: user.id }, select: { subjectId: true } }),
      ]);
      const ids = Array.from(new Set([...tAssigns.map((a) => a.subjectId), ...tSessions.map((ss) => ss.subjectId)]));
      teacherSubjectIdSet = new Set(ids);
      where.subjectId = { in: ids };
    }
  }

  const [records, allSubjects, rawBatches] = await Promise.all([
    prisma.subjectUnderstandingRecord.findMany({
      where,
      include: {
        subject: true,
        batch: true,
        student: { include: { user: { select: { fullName: true, phone: true } }, batch: true } },
        history: { orderBy: { recordedAt: 'desc' }, take: 15 },
      },
      orderBy: { lastUpdatedAt: 'desc' },
    }),
    prisma.subject.findMany({
      where: { isActive: true },
      include: {
        teacherAssignments: {
          include: { teacherUser: { select: { id: true, fullName: true } } },
        },
      },
      orderBy: { name: 'asc' },
    }),
    user.role !== ROLES.STUDENT
      ? prisma.batch.findMany({
          include: {
            students: { where: { status: 'ACTIVE' }, select: { studentIdNumber: true } },
          },
          orderBy: { name: 'asc' },
        })
      : Promise.resolve([]),
  ]);

  const batches = rawBatches.map((b: any) => {
    const rollMap = new Map<string, number>();
    for (const st of b.students || []) {
      const rb = inferRollBatchNumber(st.studentIdNumber);
      if (rb) rollMap.set(rb, (rollMap.get(rb) || 0) + 1);
    }
    const { students: _omit, ...rest } = b;
    return {
      ...rest,
      cycleLabel: rest.cycleLabel || inferCycleLabel(rest.name),
      rollBatches: Array.from(rollMap.entries())
        .map(([batchNumber, count]) => ({ batchNumber, count }))
        .sort((a, c) => Number(a.batchNumber) - Number(c.batchNumber)),
    };
  });

  const subjects = teacherSubjectIdSet
    ? allSubjects.filter((sub) => teacherSubjectIdSet!.has(sub.id))
    : allSubjects;

  // Exclude missing feedback from averages and clearly report response count (Section 9.8)
  const subjectSummary = subjects.map((sub) => {
    const subRecs = records.filter((r) => r.subjectId === sub.id);
    const avg =
      subRecs.length > 0
        ? Math.round((subRecs.reduce((s, r) => s + r.understandingPercentage, 0) / subRecs.length) * 10) / 10
        : null;
    const belowThresholdCount = subRecs.filter((r) => r.understandingPercentage < threshold).length;
    return {
      subjectId: sub.id,
      subjectName: sub.name,
      subjectNameBn: sub.nameBn,
      responsesIncluded: subRecs.length,
      averagePercent: avg,
      belowThresholdCount,
    };
  });

  const belowThresholdRecordsCount = records.filter((r) => r.understandingPercentage < threshold).length;

  return NextResponse.json({
    records,
    subjects,
    batches,
    subjectSummary,
    lowThreshold: threshold,
    overdueHours,
    belowThresholdRecordsCount,
    labelNote: 'Student-Reported Understanding (distinct from examination scores)',
  });
}

export async function POST(req: NextRequest) {
  const { user, error } = await requireRole(req, [
    ROLES.SUPER_ADMIN,
    ROLES.ADMIN,
    ROLES.COORDINATOR,
    ROLES.STUDENT,
  ]);
  if (error || !user) return error;

  try {
    const body = await req.json();

    // Admin / Coordinator: Configure threshold settings (Low Understanding % & Overdue Hours)
    if (body.action === 'update_thresholds') {
      if (![ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.COORDINATOR].includes(user.role as any)) {
        return NextResponse.json({ error: 'শুধুমাত্র অ্যাডমিন বা কো-অর্ডিনেটর থ্রেশহোল্ড পরিবর্তন করতে পারবেন।' }, { status: 403 });
      }
      const nextLow = Math.min(95, Math.max(5, Number(body.lowThreshold ?? 50)));
      const nextHours = Math.min(168, Math.max(1, Number(body.overdueHours ?? 24)));

      await Promise.all([
        prisma.systemSetting.upsert({
          where: { key: 'LOW_UNDERSTANDING_THRESHOLD' },
          update: { value: String(Math.round(nextLow)) },
          create: {
            key: 'LOW_UNDERSTANDING_THRESHOLD',
            value: String(Math.round(nextLow)),
            description: 'Minimum understanding % before flagging alert',
          },
        }),
        prisma.systemSetting.upsert({
          where: { key: 'QUESTION_OVERDUE_HOURS' },
          update: { value: String(Math.round(nextHours)) },
          create: {
            key: 'QUESTION_OVERDUE_HOURS',
            value: String(Math.round(nextHours)),
            description: 'Hours before unanswered student question turns overdue',
          },
        }),
      ]);

      await logAudit({
        actorUserId: user.id,
        action: 'UPDATE_FEEDBACK_THRESHOLDS',
        entityName: 'SystemSetting',
        entityId: 'FEEDBACK_THRESHOLDS',
        newValues: { lowThreshold: Math.round(nextLow), overdueHours: Math.round(nextHours) },
      });

      return NextResponse.json({
        success: true,
        lowThreshold: Math.round(nextLow),
        overdueHours: Math.round(nextHours),
      });
    }

    if (user.role !== ROLES.STUDENT || !user.studentProfile) {
      return NextResponse.json({ error: 'Student profile required.' }, { status: 403 });
    }

    const subjectId = String(body.subjectId || '');
    const pct = Number(body.understandingPercentage);
    const notes = body.notes ? String(body.notes).trim() : null;
    const classSessionId = body.classSessionId ? String(body.classSessionId) : null;

    if (!subjectId || !Number.isFinite(pct) || pct < 0 || pct > 100) {
      return NextResponse.json({ error: 'Valid subjectId and percentage (0-100) are required.' }, { status: 400 });
    }

    const roundedPct = Math.round(pct);
    if (roundedPct < 100 && (!notes || notes.length < 2)) {
      return NextResponse.json(
        { error: '১০০%-এর কম দিলে কেন কম দিয়েছেন বা কোন অংশ বোঝেননি তা নিচে অবশ্যই লিখতে হবে।' },
        { status: 400 }
      );
    }

    const subject = await prisma.subject.findUnique({ where: { id: subjectId } });
    if (!subject) return NextResponse.json({ error: 'Subject not found.' }, { status: 404 });

    const student = user.studentProfile;
    const existing = await prisma.subjectUnderstandingRecord.findUnique({
      where: { studentId_subjectId: { studentId: student.id, subjectId } },
    });

    const prevPct = existing ? existing.understandingPercentage : 0;

    const record = await prisma.subjectUnderstandingRecord.upsert({
      where: { studentId_subjectId: { studentId: student.id, subjectId } },
      update: {
        previousPercentage: prevPct,
        understandingPercentage: roundedPct,
        notes: notes ?? existing?.notes ?? null,
      },
      create: {
        studentId: student.id,
        batchId: student.batchId,
        subjectId,
        level: student.level,
        previousPercentage: 0,
        understandingPercentage: roundedPct,
        notes,
      },
      include: { subject: true },
    });

    await prisma.subjectUnderstandingHistory.create({
      data: {
        recordId: record.id,
        classSessionId,
        previousPercent: prevPct,
        updatedPercent: roundedPct,
        notes,
      },
    });

    if (classSessionId) {
      await prisma.learningFeedback.upsert({
        where: { classSessionId_studentId: { classSessionId, studentId: student.id } },
        update: {
          understandingPercent: roundedPct,
          needsHelp: roundedPct < 100,
          comment: notes,
        },
        create: {
          classSessionId,
          studentId: student.id,
          batchId: student.batchId,
          subjectId,
          understandingPercent: roundedPct,
          needsHelp: roundedPct < 100,
          comment: notes,
        },
      });
    }

    await logAudit({
      actorUserId: user.id,
      action: 'UPDATE_SUBJECT_UNDERSTANDING',
      entityName: 'SubjectUnderstandingRecord',
      entityId: record.id,
      oldValues: { understandingPercentage: prevPct },
      newValues: { understandingPercentage: roundedPct, notes },
    });

    return NextResponse.json({ success: true, record }, { status: existing ? 200 : 201 });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Failed to update understanding percentage.' }, { status: 400 });
  }
}
