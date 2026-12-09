import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireRole, ROLES } from '@/lib/auth';
import { createInAppNotification, logAudit } from '@/lib/audit';
import { doesStudentMatchSession, formatSessionAudienceLabel, inferRollBatchNumber } from '@/lib/group-labels';
import { ExportFormat, generateExportBuffer } from '@/lib/export-engine';

export async function GET(req: NextRequest) {
  const { user, error } = await requireRole(req, [
    ROLES.SUPER_ADMIN,
    ROLES.ADMIN,
    ROLES.COORDINATOR,
    ROLES.TEACHER,
    ROLES.STUDENT,
  ]);
  if (error || !user) return error;

  const batchId = req.nextUrl.searchParams.get('batchId');

  if (user.role === ROLES.STUDENT) {
    const sid = user.studentProfile?.id;
    const sBatchId = user.studentProfile?.batchId;
    if (!sid || !sBatchId) return NextResponse.json({ assignments: [] });

    const assignments = await prisma.assignment.findMany({
      where: { batchId: sBatchId },
      include: {
        subject: { select: { id: true, name: true, nameBn: true } },
        batch: { select: { id: true, name: true } },
        submissions: { where: { studentId: sid } },
      },
      orderBy: { dueDate: 'asc' },
    });

    const creatorIds = Array.from(new Set(assignments.map((a) => a.createdById).filter(Boolean)));
    const creators = creatorIds.length
      ? await prisma.user.findMany({
          where: { id: { in: creatorIds } },
          select: { id: true, fullName: true, role: true },
        })
      : [];
    const creatorMap = new Map(creators.map((c) => [c.id, c]));

    const explicitGroupTokens = ['BATCH_', 'CREATIVE_', 'BUSINESS', 'ALEM', 'GENERAL'];
    const filteredForStudent = assignments.filter((a) => {
      const lv = String(a.level || 'ALL');
      if (explicitGroupTokens.some((tok) => lv.startsWith(tok))) {
        return doesStudentMatchSession(user.studentProfile!, { batchId: a.batchId, audience: lv });
      }
      return true;
    });

    return NextResponse.json({
      assignments: filteredForStudent.map((a) => ({
        ...a,
        createdBy: creatorMap.get(a.createdById) || null,
        mySubmission: a.submissions[0] || null,
        submissions: undefined,
      })),
    });
  }

  let teacherBatchIds: string[] = [];
  let teacherSubjectIds: string[] = [];
  if (user.role === ROLES.TEACHER) {
    const [tAssigns, tSessions] = await Promise.all([
      prisma.teacherAssignment.findMany({ where: { teacherUserId: user.id }, select: { batchId: true, subjectId: true } }),
      prisma.classSession.findMany({ where: { teacherUserId: user.id }, select: { batchId: true, subjectId: true } }),
    ]);
    teacherBatchIds = Array.from(new Set([...tAssigns, ...tSessions].map((x) => x.batchId)));
    teacherSubjectIds = Array.from(new Set([...tAssigns, ...tSessions].map((x) => x.subjectId)));
  }

  const assignmentWhere: any = batchId ? { batchId } : {};
  if (user.role === ROLES.TEACHER) {
    assignmentWhere.OR = [
      { createdById: user.id },
      ...(teacherBatchIds.length > 0 && teacherSubjectIds.length > 0
        ? [{ batchId: { in: teacherBatchIds }, subjectId: { in: teacherSubjectIds } }]
        : []),
    ];
  }

  const [assignmentsRaw, batches, subjects, activeStudents, teacherAssignments] = await Promise.all([
    prisma.assignment.findMany({
      where: assignmentWhere,
      include: {
        batch: { select: { id: true, name: true, cycleLabel: true } },
        subject: { select: { id: true, name: true, nameBn: true, department: true } },
        submissions: {
          include: {
            student: {
              select: {
                id: true,
                studentIdNumber: true,
                batchId: true,
                trackGroup: true,
                level: true,
                educationBackground: true,
                user: { select: { fullName: true, phone: true } },
                batch: { select: { name: true } },
              },
            },
          },
          orderBy: { student: { studentIdNumber: 'asc' } },
        },
      },
      orderBy: { dueDate: 'desc' },
    }),
    prisma.batch.findMany({
      where: user.role === ROLES.TEACHER && teacherBatchIds.length > 0 ? { id: { in: teacherBatchIds } } : {},
      orderBy: { batchNumber: 'desc' },
    }),
    prisma.subject.findMany({
      where: {
        isActive: true,
        ...(user.role === ROLES.TEACHER && teacherSubjectIds.length > 0 ? { id: { in: teacherSubjectIds } } : {}),
      },
      orderBy: { name: 'asc' },
    }),
    prisma.student.findMany({
      where: {
        status: 'ACTIVE',
        ...(user.role === ROLES.TEACHER && teacherBatchIds.length > 0 ? { batchId: { in: teacherBatchIds } } : {}),
      },
      select: {
        id: true,
        studentIdNumber: true,
        batchId: true,
        trackGroup: true,
        level: true,
        educationBackground: true,
        user: { select: { fullName: true, phone: true } },
        batch: { select: { name: true } },
      },
      orderBy: { studentIdNumber: 'asc' },
    }),
    prisma.teacherAssignment.findMany({
      include: { teacherUser: { select: { id: true, fullName: true } } },
    }),
  ]);

  const creatorIds = Array.from(new Set(assignmentsRaw.map((a) => a.createdById).filter(Boolean)));
  const creators = creatorIds.length
    ? await prisma.user.findMany({
        where: { id: { in: creatorIds } },
        select: { id: true, fullName: true, role: true },
      })
    : [];
  const creatorMap = new Map(creators.map((c) => [c.id, c]));

  const teacherMap = new Map<string, string[]>();
  for (const ta of teacherAssignments) {
    const key = `${ta.batchId}:${ta.subjectId}`;
    const name = ta.teacherUser?.fullName?.trim();
    if (!name) continue;
    const list = teacherMap.get(key) || [];
    if (!list.includes(name)) list.push(name);
    teacherMap.set(key, list);
  }

  const explicitGroupTokens = ['BATCH_', 'CREATIVE_', 'BUSINESS', 'ALEM', 'GENERAL'];
  const assignments = assignmentsRaw.map((a) => {
    const submittedIds = new Set((a.submissions || []).map((sub) => sub.studentId));
    const lv = String(a.level || 'ALL');
    const targetStudents = activeStudents.filter((st) => {
      if (st.batchId !== a.batchId) return false;
      if (explicitGroupTokens.some((tok) => lv.startsWith(tok))) {
        return doesStudentMatchSession(st, { batchId: a.batchId, audience: lv });
      }
      return true;
    });
    const notSubmittedStudents = targetStudents
      .filter((st) => !submittedIds.has(st.id))
      .map((st) => ({
        id: st.id,
        studentIdNumber: st.studentIdNumber,
        fullName: st.user?.fullName || '',
        phone: st.user?.phone || null,
        trackGroup: st.trackGroup,
        level: st.level,
        educationBackground: st.educationBackground,
        batchId: st.batchId,
        batchName: st.batch?.name || '',
      }));
    const createdBy = creatorMap.get(a.createdById) || null;
    const assignedTeachers = teacherMap.get(`${a.batchId}:${a.subjectId}`) || [];
    const teacherName =
      assignedTeachers.length > 0
        ? assignedTeachers.join(', ')
        : createdBy?.fullName || '—';
    return {
      ...a,
      createdBy,
      teacherNames: assignedTeachers,
      teacherName,
      targetCount: targetStudents.length,
      notSubmittedStudents,
    };
  });

  const teacherMappings = teacherAssignments
    .map((ta) => ({
      batchId: ta.batchId,
      subjectId: ta.subjectId,
      teacherUserId: ta.teacherUserId,
      teacherName: ta.teacherUser?.fullName?.trim() || '',
    }))
    .filter((m) => m.teacherName.length > 0);

  const exportFmt = req.nextUrl.searchParams.get('export') as ExportFormat | null;
  if (exportFmt && ['pdf', 'docx', 'xlsx', 'csv'].includes(exportFmt)) {
    const exportAssignmentId = req.nextUrl.searchParams.get('assignmentId');
    const rollPrefixParam = req.nextUrl.searchParams.get('rollPrefix') || '';
    const trackFilterParam = req.nextUrl.searchParams.get('trackGroup') || '';
    const rosterTabParam = req.nextUrl.searchParams.get('rosterTab') || 'all';
    const searchParam = (req.nextUrl.searchParams.get('search') || '').trim().toLowerCase();

    if (exportAssignmentId) {
      const target = assignments.find((a) => a.id === exportAssignmentId);
      if (!target) {
        return NextResponse.json({ error: 'Assignment not found for export.' }, { status: 404 });
      }
      const subs = (target.submissions || []).filter((sub: any) =>
        rollPrefixParam ? inferRollBatchNumber(sub.student?.studentIdNumber) === rollPrefixParam : true
      );
      const pending = (target.notSubmittedStudents || []).filter((st: any) =>
        rollPrefixParam ? inferRollBatchNumber(st.studentIdNumber) === rollPrefixParam : true
      );

      const subRows = subs.map((sub: any) => ({
        roll: sub.student?.studentIdNumber || '-',
        fullName: sub.student?.user?.fullName || '-',
        phone: sub.student?.user?.phone || '-',
        batch: inferRollBatchNumber(sub.student?.studentIdNumber)
          ? `SBMC ${inferRollBatchNumber(sub.student?.studentIdNumber)}`
          : target.batch?.name || '-',
        status: 'Submitted',
        driveUrl: sub.fileUrl || sub.submissionText || '-',
      }));
      const penRows = pending.map((st: any) => ({
        roll: st.studentIdNumber || '-',
        fullName: st.fullName || '-',
        phone: st.phone || '-',
        batch: inferRollBatchNumber(st.studentIdNumber)
          ? `SBMC ${inferRollBatchNumber(st.studentIdNumber)}`
          : st.batchName || target.batch?.name || '-',
        status: 'Not Submitted',
        driveUrl: '-',
      }));

      let combined =
        rosterTabParam === 'submitted'
          ? subRows
          : rosterTabParam === 'not_submitted'
            ? penRows
            : [...subRows, ...penRows];

      if (searchParam) {
        combined = combined.filter(
          (r) =>
            String(r.roll).toLowerCase().includes(searchParam) ||
            String(r.fullName).toLowerCase().includes(searchParam)
        );
      }
      combined.sort((a, b) => String(a.roll).localeCompare(String(b.roll), undefined, { numeric: true }));

      const { buffer, mimeType, extension } = await generateExportBuffer({
        title: `Assignment Roster — ${target.title}`,
        subtitle: `Subject: ${target.subject?.name || '-'} | Teacher: ${target.teacherName || '-'} | Due: ${new Date(target.dueDate).toLocaleDateString('en-GB', { timeZone: 'Asia/Dhaka' })}`,
        columns: ['SL', 'Roll No', 'Student Name', 'Phone', 'Batch', 'Status', 'Drive Link'],
        rows: combined.map((r, idx) => [idx + 1, r.roll, r.fullName, r.phone, r.batch, r.status, r.driveUrl]),
        format: exportFmt,
      });

      return new NextResponse(new Uint8Array(buffer), {
        status: 200,
        headers: {
          'Content-Type': mimeType,
          'Content-Disposition': `attachment; filename="assignment_roster.${extension}"`,
        },
      });
    }

    const filteredForExport = assignments.filter((a) => {
      if (trackFilterParam) {
        const lv = String(a.level || '').toUpperCase();
        const dept = String(a.subject?.department || '').toUpperCase();
        if (lv !== trackFilterParam && !dept.includes(trackFilterParam.replace('_', ' '))) {
          return false;
        }
      }
      return true;
    });

    const { buffer, mimeType, extension } = await generateExportBuffer({
      title: 'ASSDI SBMC — Assignments Overview',
      subtitle: `Total Assignments: ${filteredForExport.length}`,
      columns: ['Assignment Title', 'Subject', 'Teacher Name', 'Batch / Group', 'Due Date', 'Submitted', 'Pending'],
      rows: filteredForExport.map((a) => {
        const subs = (a.submissions || []).filter((sub: any) =>
          rollPrefixParam ? inferRollBatchNumber(sub.student?.studentIdNumber) === rollPrefixParam : true
        );
        const pending = (a.notSubmittedStudents || []).filter((st: any) =>
          rollPrefixParam ? inferRollBatchNumber(st.studentIdNumber) === rollPrefixParam : true
        );
        return [
          a.title,
          a.subject?.name || '-',
          a.teacherName || '-',
          formatSessionAudienceLabel(a.level, a.batch, false),
          new Date(a.dueDate).toLocaleDateString('en-GB', { timeZone: 'Asia/Dhaka' }),
          subs.length,
          pending.length,
        ];
      }),
      format: exportFmt,
    });

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        'Content-Type': mimeType,
        'Content-Disposition': `attachment; filename="assignments_overview.${extension}"`,
      },
    });
  }

  return NextResponse.json({ assignments, batches, subjects, teacherMappings });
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

    if (action === 'submit_assignment') {
      if (user.role !== ROLES.STUDENT || !user.studentProfile?.id) {
        return NextResponse.json({ error: 'Only students can submit assignments.' }, { status: 403 });
      }
      const assignmentId = String(body.assignmentId || '').trim();
      const assignment = await prisma.assignment.findUnique({ where: { id: assignmentId } });
      if (!assignment || assignment.batchId !== user.studentProfile.batchId) {
        return NextResponse.json({ error: 'Assignment not found for your batch.' }, { status: 404 });
      }
      if (assignment.dueDate && new Date() > new Date(assignment.dueDate)) {
        return NextResponse.json(
          { error: 'অ্যাসাইনমেন্ট জমা দেওয়ার নির্ধারিত সময় শেষ হয়ে গেছে।' },
          { status: 400 }
        );
      }

      const submission = await prisma.assignmentSubmission.upsert({
        where: {
          assignmentId_studentId: { assignmentId, studentId: user.studentProfile.id },
        },
        update: {
          submissionText: body.submissionText || null,
          fileUrl: body.fileUrl || null,
          fileName: body.fileName || null,
          status: 'SUBMITTED',
          submittedAt: new Date(),
        },
        create: {
          assignmentId,
          studentId: user.studentProfile.id,
          submissionText: body.submissionText || null,
          fileUrl: body.fileUrl || null,
          fileName: body.fileName || null,
          status: 'SUBMITTED',
        },
      });
      await logAudit({
        actorUserId: user.id,
        action: 'SUBMIT_ASSIGNMENT',
        entityName: 'AssignmentSubmission',
        entityId: submission.id,
      });
      return NextResponse.json({ success: true, submission }, { status: 201 });
    }

    if (user.role === ROLES.STUDENT) {
      return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
    }

    if (action === 'create_assignment') {
      const title = String(body.title || '').trim();
      const description = String(body.description || '').trim();
      const batchId = String(body.batchId || '').trim();
      const subjectId = String(body.subjectId || '').trim();
      if (!title || !batchId || !subjectId) {
        return NextResponse.json({ error: 'Title, batch & subject required.' }, { status: 400 });
      }
      if (user.role === ROLES.TEACHER) {
        const [tAssigns, tSessions] = await Promise.all([
          prisma.teacherAssignment.findMany({ where: { teacherUserId: user.id }, select: { batchId: true } }),
          prisma.classSession.findMany({ where: { teacherUserId: user.id }, select: { batchId: true } }),
        ]);
        const myBatches = new Set([...tAssigns, ...tSessions].map((x) => x.batchId));
        if (myBatches.size > 0 && !myBatches.has(batchId)) {
          return NextResponse.json({ error: 'আপনি শুধুমাত্র আপনার নির্ধারিত ব্যাচেই অ্যাসাইনমেন্ট তৈরি করতে পারবেন।' }, { status: 403 });
        }
      }
      const assignment = await prisma.assignment.create({
        data: {
          title,
          description: description || title,
          batchId,
          subjectId,
          level: body.level || 'LEVEL_1',
          dueDate: new Date(body.dueDate || Date.now() + 7 * 86400000),
          maxMarks: Number(body.maxMarks || 100),
          createdById: user.id,
        },
      });

      const rawBatchStudents = await prisma.student.findMany({
        where: { batchId, status: 'ACTIVE' },
        include: { user: { select: { id: true } } },
      });
      const explicitGroupTokens = ['BATCH_', 'CREATIVE_', 'BUSINESS', 'ALEM', 'GENERAL'];
      const targetLevel = String(assignment.level || 'ALL');
      const batchStudents = explicitGroupTokens.some((tok) => targetLevel.startsWith(tok))
        ? rawBatchStudents.filter((st) => doesStudentMatchSession(st, { batchId: assignment.batchId, audience: targetLevel }))
        : rawBatchStudents;
      for (const s of batchStudents) {
        await createInAppNotification({
          userId: s.user.id,
          type: 'SYSTEM',
          title: `নতুন অ্যাসাইনমেন্ট: ${title}`,
          body: `জমা দেওয়ার শেষ তারিখ: ${assignment.dueDate.toISOString().slice(0, 10)}`,
          linkUrl: '/student/assignments',
        });
      }

      await logAudit({
        actorUserId: user.id,
        action: 'CREATE_ASSIGNMENT',
        entityName: 'Assignment',
        entityId: assignment.id,
        newValues: { title, batchId, subjectId },
      });
      return NextResponse.json({ success: true, assignment }, { status: 201 });
    }

    if (action === 'update_assignment') {
      const assignmentId = String(body.assignmentId || '').trim();
      const existing = await prisma.assignment.findUnique({ where: { id: assignmentId } });
      if (!existing) return NextResponse.json({ error: 'Assignment not found.' }, { status: 404 });
      if (user.role === ROLES.TEACHER && existing.createdById !== user.id) {
        return NextResponse.json({ error: 'আপনি শুধুমাত্র নিজের তৈরি অ্যাসাইনমেন্ট এডিট করতে পারবেন।' }, { status: 403 });
      }
      const updated = await prisma.assignment.update({
        where: { id: assignmentId },
        data: {
          title: body.title ? String(body.title).trim() : existing.title,
          description: body.description !== undefined ? String(body.description).trim() || existing.title : existing.description,
          dueDate: body.dueDate ? new Date(body.dueDate) : existing.dueDate,
          maxMarks: body.maxMarks ? Number(body.maxMarks) : existing.maxMarks,
          level: body.level ? String(body.level) : existing.level,
        },
      });
      await logAudit({
        actorUserId: user.id,
        action: 'UPDATE_ASSIGNMENT',
        entityName: 'Assignment',
        entityId: assignmentId,
      });
      return NextResponse.json({ success: true, assignment: updated });
    }

    if (action === 'delete_assignment') {
      const assignmentId = String(body.assignmentId || '').trim();
      const existing = await prisma.assignment.findUnique({ where: { id: assignmentId } });
      if (!existing) return NextResponse.json({ error: 'Assignment not found.' }, { status: 404 });
      if (user.role === ROLES.TEACHER && existing.createdById !== user.id) {
        return NextResponse.json({ error: 'আপনি শুধুমাত্র নিজের তৈরি অ্যাসাইনমেন্ট মুছতে পারবেন।' }, { status: 403 });
      }
      await prisma.assignment.delete({ where: { id: assignmentId } });
      await logAudit({
        actorUserId: user.id,
        action: 'DELETE_ASSIGNMENT',
        entityName: 'Assignment',
        entityId: assignmentId,
      });
      return NextResponse.json({ success: true });
    }

    if (action === 'notify_not_submitted') {
      const assignmentId = String(body.assignmentId || '').trim();
      const assignment = await prisma.assignment.findUnique({
        where: { id: assignmentId },
        include: { submissions: { select: { studentId: true } } },
      });
      if (!assignment) return NextResponse.json({ error: 'Assignment not found.' }, { status: 404 });
      const submittedIds = new Set(assignment.submissions.map((x) => x.studentId));
      const rawBatchStudents = await prisma.student.findMany({
        where: { batchId: assignment.batchId, status: 'ACTIVE' },
        select: {
          id: true,
          batchId: true,
          studentIdNumber: true,
          trackGroup: true,
          level: true,
          educationBackground: true,
          user: { select: { id: true } },
        },
      });
      const explicitGroupTokens = ['BATCH_', 'CREATIVE_', 'BUSINESS', 'ALEM', 'GENERAL'];
      const lv = String(assignment.level || 'ALL');
      const targetStudents = explicitGroupTokens.some((tok) => lv.startsWith(tok))
        ? rawBatchStudents.filter((st) => doesStudentMatchSession(st, { batchId: assignment.batchId, audience: lv }))
        : rawBatchStudents;
      const pending = targetStudents.filter((st) => !submittedIds.has(st.id));
      for (const st of pending) {
        await createInAppNotification({
          userId: st.user.id,
          type: 'SYSTEM',
          title: `রিমাইন্ডার: ${assignment.title}`,
          body: `আপনি এখনো অ্যাসাইনমেন্টটি জমা দেননি। শেষ তারিখ: ${assignment.dueDate.toISOString().slice(0, 10)}`,
          linkUrl: '/student/assignments',
        });
      }
      await logAudit({
        actorUserId: user.id,
        action: 'NOTIFY_PENDING_ASSIGNMENT',
        entityName: 'Assignment',
        entityId: assignmentId,
        newValues: { notifiedCount: pending.length },
      });
      return NextResponse.json({ success: true, notifiedCount: pending.length });
    }

    if (action === 'grade_submission') {
      const submissionId = String(body.submissionId || '').trim();
      const marksAwarded = Number(body.marksAwarded ?? 0);
      const updated = await prisma.assignmentSubmission.update({
        where: { id: submissionId },
        data: {
          marksAwarded,
          teacherRemarks: body.teacherRemarks || null,
          status: body.status === 'REVISION_REQUESTED' ? 'REVISION_REQUESTED' : 'GRADED',
          gradedAt: new Date(),
          gradedById: user.id,
        },
        include: { student: { include: { user: { select: { id: true } } } }, assignment: true },
      });
      await createInAppNotification({
        userId: updated.student.user.id,
        type: 'SYSTEM',
        title: `অ্যাসাইনমেন্ট মূল্যায়িত: ${updated.assignment.title}`,
        body: `প্রাপ্ত নম্বর: ${marksAwarded}/${updated.assignment.maxMarks}`,
        linkUrl: '/student/assignments',
      });
      await logAudit({
        actorUserId: user.id,
        action: 'GRADE_ASSIGNMENT',
        entityName: 'AssignmentSubmission',
        entityId: submissionId,
        newValues: { marksAwarded },
      });
      return NextResponse.json({ success: true, submission: updated });
    }

    return NextResponse.json({ error: 'Invalid assignment action.' }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Assignment operation failed.' }, { status: 400 });
  }
}
