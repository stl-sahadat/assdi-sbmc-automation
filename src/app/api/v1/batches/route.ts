import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireRole, ROLES } from '@/lib/auth';
import { logAudit } from '@/lib/audit';
import { allocateBatchIdentifiers, ensureSbmcCourse, resolveBatchDates } from '@/lib/batch-helpers';
import { inferCycleLabel, inferRollBatchNumber, getDawahGroupKey } from '@/lib/group-labels';
import { ExportFormat, generateCompletionCertificatePdf, generateExportBuffer } from '@/lib/export-engine';

const STAFF_WRITE = [ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.COORDINATOR];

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

  const sp = req.nextUrl.searchParams;
  const certStudentId = sp.get('certificateForStudent');
  if (certStudentId) {
    if (user.role === ROLES.STUDENT && user.studentProfile?.id !== certStudentId) {
      return NextResponse.json({ error: 'Students may only download their own certificate.' }, { status: 403 });
    }
    const st = await prisma.student.findUnique({
      where: { id: certStudentId },
      include: {
        user: { select: { fullName: true } },
        batch: { include: { course: true } },
        attendances: { select: { status: true } },
        examResults: { where: { approvalStatus: 'PUBLISHED' }, select: { isPassed: true } },
      },
    });
    if (!st) return NextResponse.json({ error: 'Student not found.' }, { status: 404 });
    if (st.status !== 'COMPLETED') {
      return NextResponse.json({ error: 'কোর্স সমাপ্তি অনুমোদনের আগে সার্টিফিকেট ডাউনলোড করা যাবে না।' }, { status: 400 });
    }
    const totalAtt = st.attendances.length;
    const presentAtt = st.attendances.filter((a) => a.status === 'PRESENT' || a.status === 'LATE').length;
    const attendancePct = totalAtt > 0 ? Math.round((presentAtt / totalAtt) * 100) : 100;
    const passedExams = st.examResults.filter((r) => r.isPassed).length;
    const pdfBuf = await generateCompletionCertificatePdf({
      studentName: st.user?.fullName || st.studentIdNumber,
      studentIdNumber: st.studentIdNumber,
      batchName: st.batch?.name || 'SBMC',
      courseTitle: st.batch?.course?.name || 'Skill & Business Management Course (SBMC)',
      level: st.level,
      attendancePct,
      passedExams,
      completedDate: (st.courseCompletedAt || st.updatedAt).toISOString().slice(0, 10),
    });
    await prisma.exportLog.create({
      data: { userId: user.id, exportType: 'COMPLETION_CERTIFICATE_PDF', format: 'PDF', status: 'SUCCESS' },
    });
    return new NextResponse(new Uint8Array(pdfBuf), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="SBMC_Certificate_${st.studentIdNumber}.pdf"`,
      },
    });
  }

  if (user.role === ROLES.STUDENT) {
    return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
  }

  const [batches, activeStudentsCount, totalStudentsCount] = await Promise.all([
    prisma.batch.findMany({
      include: {
        course: true,
        _count: { select: { students: true, sessions: true, examinations: true } },
        students: {
          select: { status: true, studentIdNumber: true, trackGroup: true, level: true, educationBackground: true },
        },
      },
      orderBy: { batchNumber: 'desc' },
    }),
    prisma.student.count({ where: { status: 'ACTIVE' } }),
    prisma.student.count(),
  ]);

  const enriched = batches
    .map((b) => {
      const activeInBatch = b.students.filter((s) => s.status === 'ACTIVE').length;
      const inactiveInBatch = b.students.length - activeInBatch;
      const rollBatchMap = new Map<string, number>();
      const divisionCounts = {
        common: 0,
        creativeA: 0,
        creativeB: 0,
        business: 0,
        level1: 0,
        level2: 0,
        dawahAlem: 0,
        dawahGeneral: 0,
      };
      for (const st of b.students) {
        const rb = inferRollBatchNumber(st.studentIdNumber);
        if (rb) {
          rollBatchMap.set(rb, (rollBatchMap.get(rb) || 0) + 1);
        }
        if (st.trackGroup === 'CREATIVE_A') divisionCounts.creativeA += 1;
        else if (st.trackGroup === 'CREATIVE_B') divisionCounts.creativeB += 1;
        else if (st.trackGroup === 'BUSINESS') divisionCounts.business += 1;
        else divisionCounts.common += 1;

        if (st.level === 'LEVEL_2') divisionCounts.level2 += 1;
        else divisionCounts.level1 += 1;

        if (getDawahGroupKey(st.educationBackground) === 'ALEM') divisionCounts.dawahAlem += 1;
        else divisionCounts.dawahGeneral += 1;
      }
      const rollBatches = Array.from(rollBatchMap.entries())
        .map(([batchNumber, count]) => ({ batchNumber, count }))
        .sort((a, b) => Number(a.batchNumber) - Number(b.batchNumber));

      const warnings: string[] = [];
      if (b.expectedEndDate <= b.startDate) {
        warnings.push('ব্যাচ সমাপ্তির তারিখ শুরুর তারিখের পর হতে হবে।');
      }
      const { students: _omit, ...rest } = b;
      return {
        ...rest,
        cycleLabel: rest.cycleLabel || inferCycleLabel(rest.name),
        activeStudentsCount: activeInBatch,
        inactiveStudentsCount: inactiveInBatch,
        rollBatches,
        constituentCount: Math.max(1, rollBatches.length),
        divisionCounts,
        warnings,
      };
    })
    .sort((a, b) => String(a.name).localeCompare(String(b.name), undefined, { numeric: true }));

  const totalBatchesCount = enriched.reduce((sum, b) => sum + b.constituentCount, 0);
  const activeBatchesCount = enriched
    .filter((b) => b.status === 'ONGOING' || b.status === 'PLANNED')
    .reduce((sum, b) => sum + b.constituentCount, 0);
  const completedBatchesCount = enriched
    .filter((b) => b.status === 'COMPLETED')
    .reduce((sum, b) => sum + b.constituentCount, 0);

  const transferHistory = await prisma.batchTransferHistory.findMany({
    include: {
      student: { include: { user: { select: { fullName: true } } } },
      fromBatch: { select: { id: true, name: true, code: true } },
      toBatch: { select: { id: true, name: true, code: true } },
    },
    orderBy: { transferredAt: 'desc' },
    take: 80,
  });

  const includeCompletion = sp.get('include') === 'completion';
  const exportFormat = sp.get('export') as ExportFormat | null;

  let completionStudents: any[] = [];
  if (includeCompletion || exportFormat === 'pdf' || exportFormat === 'xlsx' || exportFormat === 'csv' || exportFormat === 'docx') {
    const sts = await prisma.student.findMany({
      include: {
        user: { select: { fullName: true, phone: true } },
        batch: { select: { id: true, name: true, code: true } },
        attendances: { select: { status: true } },
        examResults: { where: { approvalStatus: 'PUBLISHED' }, select: { isPassed: true, percentage: true } },
        speakingVideos: { select: { id: true } },
        catchUpClasses: { select: { status: true } },
        clearances: { select: { officerConfirmed: true } },
      },
      orderBy: { studentIdNumber: 'asc' },
    });
    completionStudents = sts.map((s) => {
      const totalAtt = s.attendances.length;
      const presentAtt = s.attendances.filter((a) => a.status === 'PRESENT' || a.status === 'LATE').length;
      const attPct = totalAtt > 0 ? Math.round((presentAtt / totalAtt) * 100) : 100;
      const pendingCatchUps = s.catchUpClasses.filter((c) => c.status !== 'COMPLETED').length;
      const publishedExams = s.examResults.length;
      const passedExams = s.examResults.filter((r) => r.isPassed).length;
      return {
        id: s.id,
        studentIdNumber: s.studentIdNumber,
        fullName: s.user?.fullName || '',
        phone: s.user?.phone || '',
        batchId: s.batchId,
        batchName: s.batch?.name || '',
        level: s.level,
        status: s.status,
        courseCompletedAt: s.courseCompletedAt,
        courseCompletionNote: s.courseCompletionNote,
        attPct,
        totalAtt,
        publishedExams,
        passedExams,
        videosCount: s.speakingVideos.length,
        pendingCatchUps,
        clearanceConfirmed: s.clearances.some((c) => c.officerConfirmed),
      };
    });

    if (exportFormat && ['pdf', 'docx', 'xlsx', 'csv'].includes(exportFormat)) {
      const exported = await generateExportBuffer({
        title: 'SBMC Course Completion & Verification Summary',
        columns: ['Roll', 'Student Name', 'Batch', 'Level', 'Attendance %', 'Exams Passed', 'Pending Catch-ups', 'Status'],
        rows: completionStudents.map((c) => [
          c.studentIdNumber,
          c.fullName,
          c.batchName,
          c.level,
          `${c.attPct}%`,
          `${c.passedExams}/${c.publishedExams}`,
          c.pendingCatchUps,
          c.status,
        ]),
        format: exportFormat,
      });
      return new NextResponse(new Uint8Array(exported.buffer), {
        headers: {
          'Content-Type': exported.mimeType,
          'Content-Disposition': `attachment; filename="sbmc_course_completion.${exported.extension}"`,
        },
      });
    }
  }

  return NextResponse.json({
    batches: enriched,
    transferHistory,
    ...(includeCompletion ? { completionStudents } : {}),
    summary: {
      totalBatches: totalBatchesCount,
      activeBatches: activeBatchesCount,
      completedBatches: completedBatchesCount,
      totalStudents: totalStudentsCount,
      activeStudents: activeStudentsCount,
    },
  });
}

export async function POST(req: NextRequest) {
  const { user, error } = await requireRole(req, STAFF_WRITE);
  if (error || !user) return error;

  try {
    const body = await req.json();

    if (body.action === 'update_completion_status') {
      const studentId = String(body.studentId || '').trim();
      const nextStatus = ['COMPLETED', 'ACTIVE', 'SUSPENDED'].includes(body.status)
        ? body.status
        : 'COMPLETED';
      const note = String(body.note || '').trim() || null;
      if (!studentId) return NextResponse.json({ error: 'Student ID required.' }, { status: 400 });

      const updated = await prisma.student.update({
        where: { id: studentId },
        data: {
          status: nextStatus,
          courseCompletedAt: nextStatus === 'COMPLETED' ? new Date() : null,
          courseCompletionNote: note,
        },
      });
      await logAudit({
        actorUserId: user.id,
        action: `COURSE_COMPLETION_${nextStatus}`,
        entityName: 'Student',
        entityId: studentId,
        newValues: { status: nextStatus, note },
      });
      return NextResponse.json({ success: true, student: updated });
    }

    if (body.action === 'transfer') {
      const { studentId, toBatchId, toLevel, reason } = body;
      const student = await prisma.student.findUnique({ where: { id: studentId } });
      const targetBatch = await prisma.batch.findUnique({ where: { id: toBatchId } });
      if (!student || !targetBatch) {
        return NextResponse.json({ error: 'শিক্ষার্থী বা টার্গেট ব্যাচ পাওয়া যায়নি।' }, { status: 404 });
      }
      const nextLevel = toLevel || targetBatch.level;

      const [, transfer] = await prisma.$transaction([
        prisma.student.update({
          where: { id: student.id },
          data: { batchId: targetBatch.id, level: nextLevel },
        }),
        prisma.batchTransferHistory.create({
          data: {
            studentId: student.id,
            fromBatchId: student.batchId,
            toBatchId: targetBatch.id,
            fromLevel: student.level,
            toLevel: nextLevel,
            reason: reason || 'Administrative batch transfer',
            transferredBy: user.fullName,
          },
        }),
      ]);

      await logAudit({
        actorUserId: user.id,
        action: 'BATCH_TRANSFER',
        entityName: 'Student',
        entityId: student.id,
        oldValues: { batchId: student.batchId, level: student.level },
        newValues: { batchId: targetBatch.id, level: nextLevel, reason },
      });

      return NextResponse.json({ success: true, transfer });
    }

    const cleanName = String(body.name || '').trim();
    if (!cleanName) {
      return NextResponse.json({ error: 'ব্যাচের নাম অবশ্যই দিতে হবে।' }, { status: 400 });
    }

    const existingBatches = await prisma.batch.findMany({ select: { id: true, name: true } });
    const dup = existingBatches.find((b) => b.name.trim().toLowerCase() === cleanName.toLowerCase());
    if (dup) {
      return NextResponse.json({ error: `"${cleanName}" নামে ইতিমধ্যেই একটি ব্যাচ রয়েছে।` }, { status: 409 });
    }

    const { startDate, expectedEndDate } = resolveBatchDates(body.startDate, body.expectedEndDate);
    const course = await ensureSbmcCourse();
    const { batchNumber, code } = await allocateBatchIdentifiers(cleanName);

    const batch = await prisma.batch.create({
      data: {
        courseId: course.id,
        batchNumber,
        code,
        name: cleanName,
        cycleLabel: inferCycleLabel(cleanName, body.cycleLabel),
        level: 'LEVEL_1',
        campus: body.campus || 'Kazi Bari Campus, North Badda, Dhaka',
        capacity: Number(body.capacity || 200),
        startDate,
        expectedEndDate,
        status: body.status || 'ONGOING',
      },
    });

    await logAudit({
      actorUserId: user.id,
      action: 'CREATE_BATCH',
      entityName: 'Batch',
      entityId: batch.id,
      newValues: batch,
    });

    return NextResponse.json({ success: true, batch }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'ব্যাচ তৈরি করা যায়নি।' }, { status: 400 });
  }
}

export async function PATCH(req: NextRequest) {
  const { user, error } = await requireRole(req, STAFF_WRITE);
  if (error || !user) return error;

  try {
    const body = await req.json();
    const { id, action, status, name, startDate, expectedEndDate } = body;
    if (!id) return NextResponse.json({ error: 'ব্যাচের আইডি প্রয়োজন।' }, { status: 400 });

    const existing = await prisma.batch.findUnique({ where: { id } });
    if (!existing) return NextResponse.json({ error: 'ব্যাচ পাওয়া যায়নি।' }, { status: 404 });

    if (action === 'toggle_active') {
      const nextActive = typeof body.isActive === 'boolean' ? body.isActive : existing.status !== 'ONGOING';
      const nextStatus = nextActive ? 'ONGOING' : 'COMPLETED';
      const studentStatus = nextActive ? 'ACTIVE' : 'COMPLETED';

      const [updated, studentUpdate] = await prisma.$transaction([
        prisma.batch.update({
          where: { id },
          data: { status: nextStatus },
        }),
        prisma.student.updateMany({
          where: { batchId: id },
          data: { status: studentStatus },
        }),
      ]);

      await logAudit({
        actorUserId: user.id,
        action: 'TOGGLE_BATCH_STATUS',
        entityName: 'Batch',
        entityId: id,
        oldValues: { status: existing.status },
        newValues: { status: nextStatus, updatedStudents: studentUpdate.count },
      });

      return NextResponse.json({ success: true, batch: updated, updatedStudents: studentUpdate.count });
    }

    const nextName = name !== undefined ? String(name).trim() : existing.name;
    if (!nextName) {
      return NextResponse.json({ error: 'ব্যাচের নাম খালি রাখা যাবে না।' }, { status: 400 });
    }
    if (nextName.toLowerCase() !== existing.name.trim().toLowerCase()) {
      const allBatches = await prisma.batch.findMany({ select: { id: true, name: true } });
      const collision = allBatches.find(
        (b) => b.id !== id && b.name.trim().toLowerCase() === nextName.toLowerCase()
      );
      if (collision) {
        return NextResponse.json({ error: `"${nextName}" নামে ইতিমধ্যেই আরেকটি ব্যাচ রয়েছে।` }, { status: 409 });
      }
    }

    const nextStart = startDate ? new Date(startDate) : existing.startDate;
    const nextEnd = expectedEndDate ? new Date(expectedEndDate) : existing.expectedEndDate;
    if (isNaN(nextStart.getTime()) || isNaN(nextEnd.getTime())) {
      return NextResponse.json({ error: 'সঠিক শুরুর এবং সমাপ্তির তারিখ দিন।' }, { status: 400 });
    }
    if (nextEnd <= nextStart) {
      return NextResponse.json({ error: 'ব্যাচ সমাপ্তির তারিখ অবশ্যই শুরুর তারিখের পর হতে হবে।' }, { status: 400 });
    }

    const updated = await prisma.batch.update({
      where: { id },
      data: {
        name: nextName,
        cycleLabel: body.cycleLabel !== undefined ? inferCycleLabel(nextName, body.cycleLabel) : inferCycleLabel(nextName, existing.cycleLabel),
        startDate: nextStart,
        expectedEndDate: nextEnd,
        ...(status ? { status } : {}),
      },
    });

    await logAudit({
      actorUserId: user.id,
      action: 'UPDATE_BATCH',
      entityName: 'Batch',
      entityId: id,
      oldValues: existing,
      newValues: updated,
    });

    return NextResponse.json({ success: true, batch: updated });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'ব্যাচ আপডেট করা যায়নি।' }, { status: 400 });
  }
}

export async function DELETE(req: NextRequest) {
  const { user, error } = await requireRole(req, STAFF_WRITE);
  if (error || !user) return error;

  try {
    const id = req.nextUrl.searchParams.get('id') || '';
    if (!id) return NextResponse.json({ error: 'ব্যাচের আইডি প্রয়োজন।' }, { status: 400 });

    const existing = await prisma.batch.findUnique({ where: { id } });
    if (!existing) return NextResponse.json({ error: 'ব্যাচ পাওয়া যায়নি।' }, { status: 404 });

    const students = await prisma.student.findMany({
      where: { batchId: id },
      select: { id: true, userId: true },
    });
    const studentIds = students.map((s) => s.id);
    const userIds = students.map((s) => s.userId);

    await prisma.$transaction(async (tx) => {
      await tx.studyMaterial.updateMany({ where: { batchId: id }, data: { batchId: null } });
      if (studentIds.length > 0) {
        await tx.incidentComplaint.updateMany({
          where: { studentId: { in: studentIds } },
          data: { studentId: null },
        });
      }
      await tx.batchTransferHistory.deleteMany({
        where: { OR: [{ fromBatchId: id }, { toBatchId: id }] },
      });
      await tx.admission.deleteMany({ where: { batchId: id } });
      if (userIds.length > 0) {
        await tx.user.deleteMany({ where: { id: { in: userIds }, role: 'STUDENT' } });
      }
      await tx.batch.delete({ where: { id } });
    });

    await logAudit({
      actorUserId: user.id,
      action: 'DELETE_BATCH',
      entityName: 'Batch',
      entityId: id,
      oldValues: { name: existing.name, deletedStudents: students.length },
    });

    return NextResponse.json({
      success: true,
      deletedStudents: students.length,
      message: `"${existing.name}" ব্যাচ সফলভাবে মুছে ফেলা হয়েছে।`,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'ব্যাচ মুছে ফেলা যায়নি।' }, { status: 400 });
  }
}
