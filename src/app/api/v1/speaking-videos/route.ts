import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireRole, ROLES } from '@/lib/auth';
import { logAudit } from '@/lib/audit';
import { inferCycleLabel, inferRollBatchNumber } from '@/lib/group-labels';
import { ensureDefaultSbmcSubject } from '@/lib/batch-helpers';
import path from 'path';
import fs from 'fs/promises';

export async function GET(req: NextRequest) {
  const { user, error } = await requireRole(req, [
    ROLES.SUPER_ADMIN,
    ROLES.ADMIN,
    ROLES.COORDINATOR,
    ROLES.TEACHER,
    ROLES.STUDENT,
  ]);
  if (error || !user) return error;

  const downloadId = req.nextUrl.searchParams.get('download');
  if (downloadId) {
    const sub = await prisma.speakingVideoSubmission.findUnique({ where: { id: downloadId } });
    if (!sub) return NextResponse.json({ error: 'Speaking video submission not found.' }, { status: 404 });
    if (user.role === 'STUDENT' && user.studentProfile?.id !== sub.studentId) {
      return NextResponse.json({ error: 'You may only download your own video submission.' }, { status: 403 });
    }
    if (!sub.filePath) {
      return NextResponse.json({ error: 'No uploaded video file attached (external link submission).' }, { status: 404 });
    }

    try {
      // Stream original uploaded file preserving 100% original video quality (Section 11)
      const fileBuf = await fs.readFile(sub.filePath);
      return new NextResponse(new Uint8Array(fileBuf), {
        headers: {
          'Content-Type': sub.mimeType || 'video/mp4',
          'Content-Disposition': `attachment; filename="${sub.fileName || 'speaking_video.mp4'}"`,
          'Content-Length': String(fileBuf.length),
        },
      });
    } catch {
      return NextResponse.json({ error: 'Stored video file could not be read.' }, { status: 404 });
    }
  }

  const sp = req.nextUrl.searchParams;
  const search = sp.get('search')?.trim() || '';
  const batchId = sp.get('batchId')?.trim() || '';
  const rollPrefixRaw = sp.get('rollPrefix')?.trim() || '';
  const rollPrefix = rollPrefixRaw.replace(/[০-৯]/g, (ch) => String('০১২৩৪৫৬৭৮৯'.indexOf(ch)));
  const trackGroup = sp.get('trackGroup')?.trim() || '';
  const level = sp.get('level')?.trim() || '';
  const dawahGroup = sp.get('dawahGroup')?.trim() || '';
  const statusFilter = sp.get('status')?.trim() || '';

  const studentWhere: any = { status: 'ACTIVE' };
  if (batchId) studentWhere.batchId = batchId;
  if (rollPrefix) studentWhere.AND = [...(studentWhere.AND || []), { studentIdNumber: { startsWith: rollPrefix } }];
  if (trackGroup) studentWhere.trackGroup = trackGroup;
  if (level) studentWhere.level = level;
  if (dawahGroup === 'ALEM') studentWhere.educationBackground = { in: ['ALIYA', 'QAWMI'] };
  else if (dawahGroup === 'GENERAL') studentWhere.educationBackground = 'GENERAL';
  if (search) {
    studentWhere.AND = [
      ...(studentWhere.AND || []),
      {
        OR: [
          { studentIdNumber: { contains: search } },
          { user: { fullName: { contains: search } } },
          { user: { phone: { contains: search } } },
        ],
      },
    ];
  }

  if (user.role === 'STUDENT' && !user.studentProfile) {
    return NextResponse.json({ videos: [] });
  }

  const videoWhere: any =
    user.role === 'STUDENT' && user.studentProfile
      ? { studentId: user.studentProfile.id }
      : {
          student: studentWhere,
          ...(statusFilter ? { status: statusFilter } : {}),
        };

  const videos = await prisma.speakingVideoSubmission.findMany({
    where: videoWhere,
    include: {
      student: { include: { user: { select: { fullName: true, phone: true } }, batch: true } },
      subject: true,
      evaluatedBy: { select: { fullName: true } },
    },
    orderBy: { submittedAt: 'desc' },
  });

  if (user.role === 'STUDENT') {
    return NextResponse.json({ videos });
  }

  const [allActiveStudents, allBatches, subjects] = await Promise.all([
    prisma.student.findMany({
      where: studentWhere,
      include: {
        user: { select: { fullName: true, phone: true } },
        batch: { select: { id: true, name: true, cycleLabel: true } },
      },
      orderBy: { studentIdNumber: 'asc' },
    }),
    prisma.batch.findMany({
      where: { status: { in: ['ONGOING', 'PLANNED'] } },
      select: { id: true, name: true, cycleLabel: true },
      orderBy: { batchNumber: 'desc' },
    }),
    prisma.subject.findMany({
      where: { isActive: true },
      select: { id: true, name: true, nameBn: true },
      orderBy: { name: 'asc' },
    }),
  ]);

  const allMatchingVideos = statusFilter
    ? await prisma.speakingVideoSubmission.findMany({
        where: { student: studentWhere },
        select: { studentId: true, status: true },
      })
    : videos.map((v) => ({ studentId: v.studentId, status: v.status }));

  const submittedStudentIds = new Set(allMatchingVideos.map((v) => v.studentId));
  const evaluatedStudentIds = new Set(
    allMatchingVideos.filter((v) => v.status === 'EVALUATED').map((v) => v.studentId)
  );

  const notSubmittedStudents = allActiveStudents
    .filter((st) => !submittedStudentIds.has(st.id))
    .map((st) => ({
      id: st.id,
      studentIdNumber: st.studentIdNumber,
      fullName: st.user?.fullName || '-',
      phone: st.user?.phone || null,
      batchName: st.batch?.name || '-',
      rollBatch: inferRollBatchNumber(st.studentIdNumber),
      trackGroup: st.trackGroup,
      level: st.level,
      educationBackground: st.educationBackground,
    }));

  // Group Speaking Video Progress by Batch Cycle & Trade Groups ONLY:
  // Creative A (39-41), Creative B (39-41), Business (39-41) — NO English Level 1/2 and NO individual batch cards here.
  const targetCycles = Array.from(
    new Map(
      (batchId ? allBatches.filter((b) => b.id === batchId) : allBatches).map((b) => {
        const cyc = inferCycleLabel(b.name, b.cycleLabel);
        return [cyc, { batchId: b.id, cycle: cyc }];
      })
    ).values()
  );

  const groupProgress = targetCycles.flatMap(({ batchId: cBatchId, cycle }) =>
    [
      { track: 'CREATIVE_A', label: `Creative A (${cycle})` },
      { track: 'CREATIVE_B', label: `Creative B (${cycle})` },
      { track: 'BUSINESS', label: `Business (${cycle})` },
    ].map(({ track, label }) => {
      const members = allActiveStudents.filter(
        (st) =>
          (st.batch?.cycleLabel || inferCycleLabel(st.batch?.name || '')) === cycle &&
          st.trackGroup === track
      );
      const total = members.length;
      const submitted = members.filter((m) => submittedStudentIds.has(m.id)).length;
      const evaluated = members.filter((m) => evaluatedStudentIds.has(m.id)).length;
      return {
        key: `TRACK:${track}:${cBatchId}`,
        batchId: cBatchId,
        trackGroup: track,
        cycle,
        label,
        totalStudents: total,
        submittedStudents: submitted,
        evaluatedStudents: evaluated,
        pendingStudents: Math.max(0, total - submitted),
        submissionPercent: total > 0 ? Math.round((submitted / total) * 100) : 0,
        evaluationPercent: submitted > 0 ? Math.round((evaluated / submitted) * 100) : 0,
      };
    })
  );

  const totalStudents = allActiveStudents.length;
  const submittedStudentsCount = allActiveStudents.filter((s) => submittedStudentIds.has(s.id)).length;
  const evaluatedCount = allMatchingVideos.filter((v) => v.status === 'EVALUATED').length;
  const pendingCount = allMatchingVideos.filter((v) => v.status !== 'EVALUATED').length;

  return NextResponse.json({
    videos,
    notSubmittedStudents,
    groupProgress,
    subjects,
    summary: {
      totalStudents,
      submittedStudents: submittedStudentsCount,
      notSubmittedCount: Math.max(0, totalStudents - submittedStudentsCount),
      totalSubmissions: allMatchingVideos.length,
      evaluatedCount,
      pendingCount,
      submissionPercent: totalStudents > 0 ? Math.round((submittedStudentsCount / totalStudents) * 100) : 0,
      evaluatedPercent: allMatchingVideos.length > 0 ? Math.round((evaluatedCount / allMatchingVideos.length) * 100) : 0,
    },
  });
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

  const contentType = req.headers.get('content-type') || '';

  // Student submits original video file (or URL)
  if (contentType.includes('multipart/form-data')) {
    if (user.role !== 'STUDENT' || !user.studentProfile) {
      return NextResponse.json({ error: 'Only active students can submit speaking videos.' }, { status: 403 });
    }

    try {
      const fd = await req.formData();
      const file = fd.get('file') as File | null;
      const title = String(fd.get('title') || '').trim();
      const subjectId = String(fd.get('subjectId') || '');
      const topic = String(fd.get('topic') || '');
      const videoUrl = String(fd.get('videoUrl') || '');
      const studentNotes = String(fd.get('studentNotes') || '');

      if (!title || !subjectId || (!file && !videoUrl)) {
        return NextResponse.json({ error: 'Title, subject, and either a video file or video URL are required.' }, { status: 400 });
      }

      let filePath: string | null = null;
      let fileName: string | null = null;
      let mimeType: string | null = null;
      let fileSizeBytes = 0;

      if (file && file.size > 0) {
        const buffer = Buffer.from(await file.arrayBuffer());
        const dir = path.join(process.cwd(), 'uploads', 'videos');
        await fs.mkdir(dir, { recursive: true });
        fileName = file.name;
        mimeType = file.type || 'video/mp4';
        fileSizeBytes = buffer.length;
        filePath = path.join(dir, `${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`);
        await fs.writeFile(filePath, buffer);
      }

      const submission = await prisma.speakingVideoSubmission.create({
        data: {
          studentId: user.studentProfile.id,
          batchId: user.studentProfile.batchId,
          subjectId,
          level: user.studentProfile.level,
          title,
          topic,
          videoUrl: videoUrl || null,
          filePath,
          fileName,
          mimeType,
          fileSizeBytes,
          studentNotes,
          status: 'SUBMITTED',
        },
        include: { subject: true },
      });

      await logAudit({ actorUserId: user.id, action: 'SUBMIT_SPEAKING_VIDEO', entityName: 'SpeakingVideoSubmission', entityId: submission.id, newValues: { title, fileName } });
      return NextResponse.json({ success: true, submission }, { status: 201 });
    } catch (err: any) {
      return NextResponse.json({ error: err?.message || 'Speaking video upload failed.' }, { status: 400 });
    }
  }

  // JSON actions: submit Google Drive link OR Teacher/Admin evaluates Speaking Video
  try {
    const body = await req.json();

    if (body.action === 'submit_drive_link') {
      const title = String(body.title || '').trim();
      const driveUrl = String(body.videoUrl || '').trim();
      const topic = String(body.topic || '').trim();
      const studentNotes = String(body.studentNotes || '').trim();
      let subjectId = String(body.subjectId || '').trim();

      if (!title || !driveUrl) {
        return NextResponse.json({ error: 'শিরোনাম এবং গুগল ড্রাইভ লিংক অবশ্যই দিতে হবে।' }, { status: 400 });
      }
      if (!/^https?:\/\//i.test(driveUrl)) {
        return NextResponse.json({ error: 'সঠিক গুগল ড্রাইভ URL (https://...) প্রদান করুন।' }, { status: 400 });
      }

      if (!subjectId) {
        const defaultSub = await ensureDefaultSbmcSubject();
        subjectId = defaultSub.id;
      }

      let targetStudent: { id: string; batchId: string; level: string } | null = null;
      if (user.role === 'STUDENT') {
        targetStudent = user.studentProfile || null;
      } else if (body.studentId) {
        targetStudent = await prisma.student.findUnique({
          where: { id: String(body.studentId) },
          select: { id: true, batchId: true, level: true },
        });
      } else if (body.rollNo) {
        const cleanRoll = String(body.rollNo)
          .replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d)))
          .trim();
        targetStudent = await prisma.student.findFirst({
          where: { studentIdNumber: cleanRoll },
          select: { id: true, batchId: true, level: true },
        });
      }

      if (!targetStudent) {
        return NextResponse.json({ error: 'প্রদত্ত রোলের শিক্ষার্থী পাওয়া যায়নি।' }, { status: 404 });
      }

      const submission = await prisma.speakingVideoSubmission.create({
        data: {
          studentId: targetStudent.id,
          batchId: targetStudent.batchId,
          subjectId,
          level: targetStudent.level,
          title,
          topic: topic || null,
          videoUrl: driveUrl,
          studentNotes: studentNotes || null,
          status: 'SUBMITTED',
        },
        include: { subject: true },
      });

      await logAudit({
        actorUserId: user.id,
        action: 'SUBMIT_DRIVE_LINK',
        entityName: 'SpeakingVideoSubmission',
        entityId: submission.id,
        newValues: { title, videoUrl: driveUrl, studentId: targetStudent.id },
      });

      return NextResponse.json({ success: true, submission }, { status: 201 });
    }

    if (body.action === 'evaluate') {
      if (user.role === 'STUDENT') {
        return NextResponse.json({ error: 'Students cannot evaluate speaking videos.' }, { status: 403 });
      }
      const b = Number(body.scoreBodyLanguage || 0);
      const p = Number(body.scorePronunciation || 0);
      const v = Number(body.scoreVocabulary || 0);
      const d = Number(body.scoreDelivery || 0);
      const total = Math.min(100, Math.max(0, b + p + v + d));
      const grade = total >= 80 ? 'A+' : total >= 70 ? 'A' : total >= 60 ? 'A-' : total >= 50 ? 'B' : total >= 40 ? 'C' : 'F';
      const status = body.requestRevision ? 'REVISION_REQUESTED' : 'EVALUATED';

      const existing = await prisma.speakingVideoSubmission.findUnique({ where: { id: body.id } });
      if (!existing) return NextResponse.json({ error: 'Submission not found.' }, { status: 404 });

      const updated = await prisma.speakingVideoSubmission.update({
        where: { id: body.id },
        data: {
          scoreBodyLanguage: b,
          scorePronunciation: p,
          scoreVocabulary: v,
          scoreDelivery: d,
          totalScore: total,
          grade,
          status,
          teacherFeedback: body.teacherFeedback || '',
          revisionReason: body.revisionReason || '',
          revisionCount: body.requestRevision ? existing.revisionCount + 1 : existing.revisionCount,
          evaluatedById: user.id,
          evaluatedAt: new Date(),
        },
      });

      await logAudit({ actorUserId: user.id, action: 'EVALUATE_SPEAKING_VIDEO', entityName: 'SpeakingVideoSubmission', entityId: updated.id, newValues: { totalScore: total, status } });
      return NextResponse.json({ success: true, submission: updated });
    }

    return NextResponse.json({ error: 'Invalid speaking video action.' }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Speaking video evaluation failed.' }, { status: 400 });
  }
}
