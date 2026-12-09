import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireRole, ROLES } from '@/lib/auth';
import { createInAppNotification, logAudit, logEmailDispatch } from '@/lib/audit';
import { ExportFormat, generateExportBuffer } from '@/lib/export-engine';
import * as XLSX from 'xlsx';

function normalizeRollDigits(val: unknown): string {
  return String(val ?? '')
    .replace(/[০-৯]/g, (ch) => String('০১২৩৪৫৬৭৮৯'.indexOf(ch)))
    .trim();
}

function parseOptionalNumber(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  const normalized = normalizeRollDigits(val);
  if (!normalized) return null;
  const num = Number(normalized);
  return Number.isFinite(num) ? num : null;
}

function computeGrade(marks: number, totalMarks: number, passMarks: number) {
  const pct = totalMarks > 0 ? Math.round((marks / totalMarks) * 1000) / 10 : 0;
  const isPassed = marks >= passMarks;
  let grade = 'F';
  if (pct >= 80) grade = 'A+';
  else if (pct >= 70) grade = 'A';
  else if (pct >= 60) grade = 'A-';
  else if (pct >= 50) grade = 'B';
  else if (isPassed) grade = 'C';
  return { pct, grade, isPassed };
}

function resolveSplitMarks(
  item: {
    writtenMarks?: unknown;
    practicalMarks?: unknown;
    vivaMarks?: unknown;
    marksObtained?: unknown;
  },
  totalMarks: number
) {
  const w = parseOptionalNumber(item.writtenMarks);
  const p = parseOptionalNumber(item.practicalMarks);
  const v = parseOptionalNumber(item.vivaMarks);
  const hasSplit = w !== null || p !== null || v !== null;

  let marksObtained = hasSplit ? (w ?? 0) + (p ?? 0) + (v ?? 0) : parseOptionalNumber(item.marksObtained);
  if (marksObtained !== null) {
    marksObtained = Math.round(marksObtained * 100) / 100;
  }

  for (const val of [w, p, v, marksObtained]) {
    if (val !== null && (val < 0 || val > totalMarks)) {
      throw new Error(`Invalid marks value (${val}). Allowed range is 0 to ${totalMarks}.`);
    }
  }

  return {
    writtenMarks: w,
    practicalMarks: p,
    vivaMarks: v,
    marksObtained,
  };
}

function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function scoreObjectiveQuestion(question: {
  id: string;
  questionType: string;
  correctAnswerJson: string | null;
  points: number;
}, answer: unknown): number | null {
  if (!question.correctAnswerJson || question.points <= 0) return null;
  const key = safeJsonParse<any>(question.correctAnswerJson, null);
  if (key === null || key === undefined || key === '') return null;

  const t = question.questionType;
  if (t === 'MCQ' || t === 'DROPDOWN' || t === 'LINEAR_SCALE' || t === 'SHORT_ANSWER') {
    if (answer === undefined || answer === null || String(answer).trim() === '') return 0;
    return String(answer).trim().toLowerCase() === String(key).trim().toLowerCase()
      ? question.points
      : 0;
  }

  if (t === 'CHECKBOX') {
    const ansArr = Array.isArray(answer) ? [...answer].map(String).sort() : [];
    const keyArr = Array.isArray(key) ? [...key].map(String).sort() : [];
    if (keyArr.length === 0) return null;
    return JSON.stringify(ansArr) === JSON.stringify(keyArr) ? question.points : 0;
  }

  if (t === 'MC_GRID') {
    if (typeof key !== 'object' || key === null || typeof answer !== 'object' || answer === null) {
      return 0;
    }
    const rowKeys = Object.keys(key);
    if (rowKeys.length === 0) return null;
    const matched = rowKeys.filter((rk) => String((answer as any)[rk] ?? '') === String(key[rk])).length;
    return Math.round(((matched / rowKeys.length) * question.points) * 100) / 100;
  }

  if (t === 'CHECKBOX_GRID') {
    if (typeof key !== 'object' || key === null || typeof answer !== 'object' || answer === null) {
      return 0;
    }
    const rowKeys = Object.keys(key);
    if (rowKeys.length === 0) return null;
    const matched = rowKeys.filter((rk) => {
      const a = Array.isArray((answer as any)[rk]) ? [...(answer as any)[rk]].map(String).sort() : [];
      const k = Array.isArray(key[rk]) ? [...key[rk]].map(String).sort() : [];
      return JSON.stringify(a) === JSON.stringify(k);
    }).length;
    return Math.round(((matched / rowKeys.length) * question.points) * 100) / 100;
  }

  return null;
}

async function upsertDraftResult(params: {
  examinationId: string;
  studentId: string;
  writtenMarks: number | null;
  practicalMarks: number | null;
  vivaMarks: number | null;
  marksObtained: number | null;
  attendanceStatus: string;
  examinerRemarks: string | null;
  totalMarks: number;
  passMarks: number;
  actorUserId: string;
  changeReason: string;
}) {
  const computed =
    params.marksObtained !== null
      ? computeGrade(params.marksObtained, params.totalMarks, params.passMarks)
      : { pct: null, grade: null, isPassed: false };

  return prisma.$transaction(async (tx) => {
    const existing = await tx.examResult.findUnique({
      where: {
        examinationId_studentId: {
          examinationId: params.examinationId,
          studentId: params.studentId,
        },
      },
    });

    if (!existing) {
      return tx.examResult.create({
        data: {
          examinationId: params.examinationId,
          studentId: params.studentId,
          attendanceStatus: params.attendanceStatus,
          writtenMarks: params.writtenMarks,
          practicalMarks: params.practicalMarks,
          vivaMarks: params.vivaMarks,
          marksObtained: params.marksObtained,
          percentage: computed.pct,
          grade: computed.grade,
          isPassed: computed.isPassed,
          examinerRemarks: params.examinerRemarks,
          approvalStatus: 'DRAFT',
        },
      });
    }

    if (
      existing.approvalStatus === 'PUBLISHED' ||
      existing.approvalStatus === 'APPROVED_FOR_PUBLICATION'
    ) {
      await tx.examResultVersion.create({
        data: {
          examResultId: existing.id,
          versionNumber: existing.versionNumber,
          previousMarks: existing.marksObtained,
          newMarks: params.marksObtained,
          previousGrade: existing.grade,
          newGrade: computed.grade,
          changeReason: params.changeReason,
          changedById: params.actorUserId,
        },
      });
    }

    return tx.examResult.update({
      where: { id: existing.id },
      data: {
        attendanceStatus: params.attendanceStatus,
        writtenMarks: params.writtenMarks,
        practicalMarks: params.practicalMarks,
        vivaMarks: params.vivaMarks,
        marksObtained: params.marksObtained,
        percentage: computed.pct,
        grade: computed.grade,
        isPassed: computed.isPassed,
        examinerRemarks: params.examinerRemarks ?? existing.examinerRemarks,
        approvalStatus: 'DRAFT',
        versionNumber: existing.versionNumber + 1,
        step1ApprovedBy: null,
        step1ApprovedAt: null,
        publishedBy: null,
        publishedAt: null,
      },
    });
  });
}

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

  // Strict Double Approval + Question Approval enforcement for Students
  if (user.role === 'STUDENT') {
    const sid = user.studentProfile?.id;
    const sBatchId = user.studentProfile?.batchId;
    if (!sid || !sBatchId) {
      return NextResponse.json({ examinations: [], results: [], onlineExams: [] });
    }

    const [results, approvedExams] = await Promise.all([
      prisma.examResult.findMany({
        where: { studentId: sid, approvalStatus: 'PUBLISHED' },
        include: { examination: { include: { subject: true, batch: true } } },
        orderBy: { publishedAt: 'desc' },
      }),
      prisma.examination.findMany({
        where: {
          batchId: sBatchId,
          hasOnlineForm: true,
          questionPaperStatus: { in: ['APPROVED_PUBLISHED', 'COMPLETED'] },
        },
        include: {
          subject: true,
          batch: true,
          questions: {
            orderBy: { orderIndex: 'asc' },
            select: {
              id: true,
              orderIndex: true,
              sectionTitle: true,
              sectionDescription: true,
              questionType: true,
              prompt: true,
              description: true,
              optionsJson: true,
              points: true,
              isRequired: true,
              // NEVER send correctAnswerJson to students
            },
          },
          attempts: {
            where: { studentId: sid },
            select: {
              id: true,
              submittedAt: true,
              gradingStatus: true,
              answersJson: true,
            },
          },
        },
        orderBy: { examDate: 'desc' },
      }),
    ]);

    const myRoll = user.studentProfile?.studentIdNumber || '';
    const visibleOnlineExams = approvedExams.filter((ex) => {
      if (!ex.targetStudentIds || !ex.targetStudentIds.trim()) return true;
      const rolls = ex.targetStudentIds.split(',').map((x) => x.trim()).filter(Boolean);
      return rolls.length === 0 || rolls.includes(myRoll);
    });

    return NextResponse.json({
      examinations: [],
      results,
      onlineExams: visibleOnlineExams.map((ex) => ({
        ...ex,
        myAttempt: ex.attempts[0] || null,
        attempts: undefined,
      })),
    });
  }

  let teacherSubjectIds: string[] = [];
  let teacherBatchIds: string[] = [];
  if (user.role === 'TEACHER') {
    const [assignments, sessions] = await Promise.all([
      prisma.teacherAssignment.findMany({
        where: { teacherUserId: user.id },
        select: { batchId: true, subjectId: true },
      }),
      prisma.classSession.findMany({
        where: { teacherUserId: user.id },
        select: { batchId: true, subjectId: true },
      }),
    ]);
    teacherBatchIds = Array.from(new Set([...assignments, ...sessions].map((x) => x.batchId)));
    teacherSubjectIds = Array.from(new Set([...assignments, ...sessions].map((x) => x.subjectId)));
  }

  const examinations = await prisma.examination.findMany({
    where: batchId ? { batchId } : {},
    include: {
      batch: true,
      subject: true,
      questions: { orderBy: { orderIndex: 'asc' } },
      attempts: {
        include: {
          student: {
            select: {
              id: true,
              studentIdNumber: true,
              user: { select: { fullName: true } },
            },
          },
        },
        orderBy: { submittedAt: 'desc' },
      },
      results: {
        include: {
          student: { include: { user: { select: { fullName: true } } } },
          versions: { orderBy: { changedAt: 'desc' }, take: 5 },
        },
        orderBy: { student: { studentIdNumber: 'asc' } },
      },
    },
    orderBy: { examDate: 'desc' },
  });

  const [batches, subjects, students] = await Promise.all([
    prisma.batch.findMany({ orderBy: { batchNumber: 'desc' } }),
    prisma.subject.findMany({
      where: {
        isActive: true,
        ...(user.role === 'TEACHER' && teacherSubjectIds.length > 0 ? { id: { in: teacherSubjectIds } } : {}),
      },
      orderBy: { name: 'asc' },
    }),
    prisma.student.findMany({
      where: { status: { in: ['ACTIVE', 'COMPLETED', 'SUSPENDED'] } },
      select: {
        id: true,
        studentIdNumber: true,
        batchId: true,
        level: true,
        user: { select: { fullName: true } },
      },
      orderBy: { studentIdNumber: 'asc' },
    }),
  ]);

  const exportFormat = req.nextUrl.searchParams.get('export') as ExportFormat | null;
  const examIdParam = req.nextUrl.searchParams.get('examId');
  if (exportFormat && ['pdf', 'docx', 'xlsx', 'csv'].includes(exportFormat)) {
    const targetExams = examIdParam
      ? examinations.filter((e) => e.id === examIdParam)
      : examinations;
    const rows: (string | number)[][] = [];
    for (const ex of targetExams) {
      for (const r of ex.results) {
        rows.push([
          ex.name,
          ex.batch?.name || '-',
          ex.subject?.name || '-',
          r.student?.studentIdNumber || '-',
          r.student?.user?.fullName || '-',
          r.writtenMarks !== null && r.writtenMarks !== undefined ? r.writtenMarks : '-',
          r.practicalMarks !== null && r.practicalMarks !== undefined ? r.practicalMarks : '-',
          r.vivaMarks !== null && r.vivaMarks !== undefined ? r.vivaMarks : '-',
          r.marksObtained !== null ? `${r.marksObtained}/${ex.totalMarks}` : '-',
          r.percentage !== null ? `${r.percentage}%` : '-',
          r.grade || '-',
          r.approvalStatus,
        ]);
      }
    }
    const exported = await generateExportBuffer({
      title: 'SBMC Examinations & Results Report',
      columns: [
        'Exam',
        'Batch',
        'Subject',
        'Roll',
        'Student Name',
        'Written',
        'Practical',
        'Viva',
        'Total',
        'Percentage',
        'Grade',
        'Status',
      ],
      rows,
      format: exportFormat,
    });
    return new NextResponse(new Uint8Array(exported.buffer), {
      headers: {
        'Content-Type': exported.mimeType,
        'Content-Disposition': `attachment; filename="sbmc_exam_results.${exported.extension}"`,
      },
    });
  }

  const enrichedExams = examinations.map((ex) => ({
    ...ex,
    isAssignedToTeacher:
      user.role === 'TEACHER'
        ? teacherBatchIds.includes(ex.batchId) ||
          teacherSubjectIds.includes(ex.subjectId) ||
          ex.createdById === user.id ||
          ex.questionSubmittedBy === user.id
        : true,
  }));

  return NextResponse.json({
    examinations: enrichedExams,
    batches,
    subjects,
    students,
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

  // Excel/CSV Draft Marks Import (Teacher/Admin/Coordinator only)
  if (req.headers.get('content-type')?.includes('multipart/form-data')) {
    if (user.role === 'STUDENT') {
      return NextResponse.json({ error: 'Students cannot import exam marks.' }, { status: 403 });
    }
    try {
      const fd = await req.formData();
      const examinationId = String(fd.get('examinationId') || '').trim();
      const changeReason = String(fd.get('changeReason') || 'Excel/CSV bulk import (DRAFT)').trim();
      const file = fd.get('file') as File | null;
      if (!examinationId || !file) {
        return NextResponse.json({ error: 'পরীক্ষা ও Excel/CSV ফাইল দিন।' }, { status: 400 });
      }
      const exam = await prisma.examination.findUnique({ where: { id: examinationId } });
      if (!exam) return NextResponse.json({ error: 'Examination not found.' }, { status: 404 });
      if (user.role === 'TEACHER' && (exam.questionPaperStatus === 'APPROVED_READY' || exam.questionPaperStatus === 'APPROVED_PUBLISHED')) {
        return NextResponse.json({ error: 'অনুমোদিত প্রশ্নপত্র শিক্ষক সরাসরি পরিবর্তন করতে পারবেন না।' }, { status: 400 });
      }

      const buf = Buffer.from(await file.arrayBuffer());
      const wb = XLSX.read(buf, { type: 'buffer' });
      const firstSheet = wb.SheetNames[0];
      if (!firstSheet) {
        return NextResponse.json({ error: 'Excel/CSV ফাইলে কোনো শিট পাওয়া যায়নি।' }, { status: 400 });
      }
      const rows = XLSX.utils.sheet_to_json<Record<string, any>>(wb.Sheets[firstSheet], { defval: '' });
      if (rows.length === 0) {
        return NextResponse.json({ error: 'ফাইলে কোনো ডাটা সারি পাওয়া যায়নি।' }, { status: 400 });
      }

      const batchStudents = await prisma.student.findMany({
        where: { batchId: exam.batchId },
        select: { id: true, studentIdNumber: true },
      });
      const rollMap = new Map(batchStudents.map((s) => [normalizeRollDigits(s.studentIdNumber), s.id]));

      const matchedEntries: Array<{
        studentId: string;
        writtenMarks: number | null;
        practicalMarks: number | null;
        vivaMarks: number | null;
        marksObtained: number | null;
        attendanceStatus: string;
        remarks: string | null;
      }> = [];
      const skipped: Array<{ row: number; reason: string }> = [];
      const seenStudentIds = new Set<string>();

      rows.forEach((raw, idx) => {
        const keys = Object.keys(raw);
        const getVal = (candidates: string[]) => {
          const hit = keys.find((k) => candidates.some((c) => k.toLowerCase().includes(c)));
          return hit ? raw[hit] : undefined;
        };
        const roll = normalizeRollDigits(getVal(['roll', 'student_id', 'studentid', 'রোল', 'id']));
        const rawWritten = getVal(['written', 'লিখিত']);
        const rawPractical = getVal(['practical', 'ব্যবহারিক', 'প্র্যাকটিক্যাল']);
        const rawViva = getVal(['viva', 'মৌখিক', 'ভাইভা']);
        const rawTotal = getVal(['total', 'mark', 'score', 'নম্বর', 'প্রাপ্ত', 'মোট']);
        const rawAtt = String(getVal(['attendance', 'status', 'হাজিরা']) ?? 'PRESENT').toUpperCase();
        const remarks = String(getVal(['remark', 'note', 'মন্তব্য']) ?? '').trim() || null;

        if (!roll) {
          skipped.push({ row: idx + 2, reason: 'রোল নম্বর নেই' });
          return;
        }
        const studentId = rollMap.get(roll);
        if (!studentId) {
          skipped.push({ row: idx + 2, reason: `রোল ${roll} এই ব্যাচে পাওয়া যায়নি` });
          return;
        }
        if (seenStudentIds.has(studentId)) {
          skipped.push({ row: idx + 2, reason: `ডুপ্লিকেট রোল ${roll}` });
          return;
        }
        seenStudentIds.add(studentId);

        const attStatus = ['ABSENT', 'EXCUSED'].includes(rawAtt) ? rawAtt : 'PRESENT';
        try {
          const resolved = resolveSplitMarks(
            {
              writtenMarks: rawWritten,
              practicalMarks: rawPractical,
              vivaMarks: rawViva,
              marksObtained: rawTotal,
            },
            exam.totalMarks
          );
          matchedEntries.push({
            studentId,
            ...resolved,
            attendanceStatus: attStatus,
            remarks,
          });
        } catch (e: any) {
          skipped.push({ row: idx + 2, reason: `রোল ${roll}: ${e?.message || 'অবৈধ নম্বর'}` });
        }
      });

      for (const item of matchedEntries) {
        await upsertDraftResult({
          examinationId,
          studentId: item.studentId,
          writtenMarks: item.writtenMarks,
          practicalMarks: item.practicalMarks,
          vivaMarks: item.vivaMarks,
          marksObtained: item.marksObtained,
          attendanceStatus: item.attendanceStatus,
          examinerRemarks: item.remarks,
          totalMarks: exam.totalMarks,
          passMarks: exam.passMarks,
          actorUserId: user.id,
          changeReason,
        });
      }

      await logAudit({
        actorUserId: user.id,
        action: 'IMPORT_EXAM_MARKS_DRAFT',
        entityName: 'Examination',
        entityId: examinationId,
        newValues: { fileName: file.name, importedCount: matchedEntries.length, skippedCount: skipped.length },
      });

      return NextResponse.json({
        success: true,
        importedCount: matchedEntries.length,
        skippedCount: skipped.length,
        skipped: skipped.slice(0, 20),
        approvalStatus: 'DRAFT',
        message: `${matchedEntries.length} জন শিক্ষার্থীর ফলাফল DRAFT হিসেবে ইমপোর্ট হয়েছে (অটো-প্রকাশ হয়নি)।`,
      });
    } catch (err: any) {
      return NextResponse.json({ error: err?.message || 'Excel/CSV import failed.' }, { status: 400 });
    }
  }

  try {
    const body = await req.json();
    const { action } = body;

    // Student Action: Submit Google Form Online Exam Attempt
    if (action === 'submit_exam_attempt') {
      if (user.role !== 'STUDENT' || !user.studentProfile?.id) {
        return NextResponse.json({ error: 'Only registered students can submit online exams.' }, { status: 403 });
      }
      const { examinationId, answers } = body;
      const studentId = user.studentProfile.id;

      const exam = await prisma.examination.findUnique({
        where: { id: examinationId },
        include: { questions: { orderBy: { orderIndex: 'asc' } }, subject: true },
      });
      if (!exam || !exam.hasOnlineForm || exam.questionPaperStatus !== 'APPROVED_PUBLISHED') {
        return NextResponse.json({ error: 'এই অনলাইন পরীক্ষাটি এখনো প্রকাশিত বা অনুমোদিত নয়।' }, { status: 403 });
      }
      if (exam.batchId !== user.studentProfile.batchId) {
        return NextResponse.json({ error: 'এই পরীক্ষা আপনার ব্যাচের জন্য নির্ধারিত নয়।' }, { status: 403 });
      }
      if (exam.targetStudentIds && exam.targetStudentIds.trim()) {
        const rolls = exam.targetStudentIds.split(',').map((x) => x.trim()).filter(Boolean);
        const myRoll = user.studentProfile.studentIdNumber || '';
        if (rolls.length > 0 && !rolls.includes(myRoll)) {
          return NextResponse.json({ error: 'এই পরীক্ষা আপনার জন্য নির্ধারিত নয়।' }, { status: 403 });
        }
      }

      const existingAttempt = await prisma.examAttempt.findUnique({
        where: { examinationId_studentId: { examinationId, studentId } },
      });
      if (existingAttempt) {
        return NextResponse.json({ error: 'আপনি ইতিমধ্যে এই পরীক্ষার উত্তর জমা দিয়েছেন।' }, { status: 400 });
      }

      const answerMap: Record<string, any> = answers && typeof answers === 'object' ? answers : {};
      const missingRequired = exam.questions.filter((q) => {
        if (q.questionType === 'SECTION_HEADER' || !q.isRequired) return false;
        const val = answerMap[q.id];
        if (val === undefined || val === null || val === '') return true;
        if (Array.isArray(val) && val.length === 0) return true;
        if (typeof val === 'object' && !Array.isArray(val) && Object.keys(val).length === 0) return true;
        return false;
      });
      if (missingRequired.length > 0) {
        return NextResponse.json(
          { error: `বাধ্যতামূলক ${missingRequired.length}টি প্রশ্নের উত্তর দেওয়া হয়নি।` },
          { status: 400 }
        );
      }

      let autoScore = 0;
      const questionScores: Record<string, number> = {};
      for (const q of exam.questions) {
        const sc = scoreObjectiveQuestion(q, answerMap[q.id]);
        if (sc !== null) {
          questionScores[q.id] = sc;
          autoScore += sc;
        }
      }
      autoScore = Math.round(autoScore * 100) / 100;

      const attempt = await prisma.examAttempt.create({
        data: {
          examinationId,
          studentId,
          answersJson: JSON.stringify(answerMap),
          questionScoresJson: JSON.stringify(questionScores),
          autoScore,
          manualScore: 0,
          totalAttemptScore: autoScore,
          gradingStatus: 'SUBMITTED',
        },
      });

      // Automatically record student's online score into DRAFT ExamResult (never auto-publishes!)
      const existingResult = await prisma.examResult.findUnique({
        where: { examinationId_studentId: { examinationId, studentId } },
      });
      const writtenMarks = Math.min(autoScore, exam.writtenMaxMarks || exam.totalMarks);
      const practicalMarks = existingResult?.practicalMarks ?? 0;
      const vivaMarks = existingResult?.vivaMarks ?? 0;
      const totalObtained = Math.min(exam.totalMarks, Math.round((writtenMarks + practicalMarks + vivaMarks) * 100) / 100);

      await upsertDraftResult({
        examinationId,
        studentId,
        writtenMarks,
        practicalMarks,
        vivaMarks,
        marksObtained: totalObtained,
        attendanceStatus: 'PRESENT',
        examinerRemarks: 'Online Google-Form exam submitted (DRAFT)',
        totalMarks: exam.totalMarks,
        passMarks: exam.passMarks,
        actorUserId: user.id,
        changeReason: 'Student submitted online exam paper (DRAFT)',
      });

      await logAudit({
        actorUserId: user.id,
        action: 'SUBMIT_ONLINE_EXAM',
        entityName: 'Examination',
        entityId: examinationId,
        newValues: { attemptId: attempt.id, autoScore },
      });

      return NextResponse.json(
        {
          success: true,
          attemptId: attempt.id,
          approvalStatus: 'DRAFT',
          message: 'আপনার পরীক্ষার উত্তর সফলভাবে জমা হয়েছে। শিক্ষক ও অ্যাডমিনের অনুমোদনের পর অফিসিয়াল ফলাফল প্রকাশিত হবে।',
        },
        { status: 201 }
      );
    }

    // All remaining POST actions require Admin/Coordinator/Teacher
    if (user.role === 'STUDENT') {
      return NextResponse.json({ error: 'Forbidden for student role.' }, { status: 403 });
    }

    if (action === 'create_exam') {
      const writtenMax = Number(body.writtenMaxMarks ?? 60);
      const practicalMax = Number(body.practicalMaxMarks ?? 25);
      const vivaMax = Number(body.vivaMaxMarks ?? 15);
      const computedTotal =
        body.totalMarks !== undefined && body.totalMarks !== ''
          ? Number(body.totalMarks)
          : writtenMax + practicalMax + vivaMax;
      const hasOnlineForm = Boolean(body.hasOnlineForm);

      const exam = await prisma.examination.create({
        data: {
          name: String(body.name || '').trim(),
          batchId: body.batchId,
          level: body.level || 'LEVEL_1',
          subjectId: body.subjectId,
          examType: body.examType || 'MIDTERM',
          examDate: new Date(body.examDate || Date.now()),
          startTime: body.startTime || '10:00',
          endTime: body.endTime || '11:30',
          room: body.room || 'Hall A',
          syllabus: body.syllabus || '',
          assessmentMethod: body.assessmentMethod || 'Written, Practical & Viva',
          totalMarks: computedTotal,
          passMarks: Number(body.passMarks || Math.ceil(computedTotal * 0.5)),
          writtenMaxMarks: writtenMax,
          practicalMaxMarks: practicalMax,
          vivaMaxMarks: vivaMax,
          hasOnlineForm,
          formTitle: body.formTitle || body.name || null,
          formDescription: body.formDescription || null,
          durationMinutes: Number(body.durationMinutes || 60),
          shuffleQuestions: Boolean(body.shuffleQuestions),
          targetStudentIds: body.targetStudentIds ? String(body.targetStudentIds).trim() : null,
          questionPaperStatus: hasOnlineForm ? 'DRAFT' : 'NONE',
          createdById: user.id,
        },
      });
      await logAudit({ actorUserId: user.id, action: 'CREATE_EXAMINATION', entityName: 'Examination', entityId: exam.id, newValues: exam });
      return NextResponse.json({ success: true, examination: exam }, { status: 201 });
    }

    if (action === 'update_exam') {
      const examId = String(body.examinationId || body.id || '').trim();
      const existing = await prisma.examination.findUnique({ where: { id: examId } });
      if (!existing) return NextResponse.json({ error: 'Examination not found.' }, { status: 404 });
      if (
        user.role === 'TEACHER' &&
        (existing.createdById !== user.id && existing.questionSubmittedBy !== user.id)
      ) {
        return NextResponse.json({ error: 'You can only edit exams you created.' }, { status: 403 });
      }
      if (user.role === 'TEACHER' && existing.questionPaperStatus === 'COMPLETED') {
        return NextResponse.json({ error: 'সম্পন্ন হওয়া পরীক্ষা আর পরিবর্তন করা যাবে না।' }, { status: 400 });
      }
      const updated = await prisma.examination.update({
        where: { id: examId },
        data: {
          ...(body.name ? { name: String(body.name).trim() } : {}),
          ...(body.batchId ? { batchId: String(body.batchId) } : {}),
          ...(body.subjectId ? { subjectId: String(body.subjectId) } : {}),
          ...(body.examDate ? { examDate: new Date(body.examDate) } : {}),
          ...(body.startTime !== undefined ? { startTime: String(body.startTime || '10:00').trim() } : {}),
          ...(body.endTime !== undefined ? { endTime: String(body.endTime || '11:30').trim() } : {}),
          ...(body.syllabus !== undefined ? { syllabus: String(body.syllabus || '').trim() } : {}),
          ...(body.formDescription !== undefined ? { formDescription: body.formDescription ? String(body.formDescription).trim() : null } : {}),
          ...(body.durationMinutes !== undefined ? { durationMinutes: Number(body.durationMinutes) } : {}),
          ...(body.targetStudentIds !== undefined
            ? { targetStudentIds: body.targetStudentIds ? String(body.targetStudentIds).trim() : null }
            : {}),
        },
      });
      await logAudit({ actorUserId: user.id, action: 'UPDATE_EXAMINATION', entityName: 'Examination', entityId: examId, newValues: updated });
      return NextResponse.json({ success: true, examination: updated });
    }

    if (action === 'complete_exam') {
      const examId = String(body.examinationId || body.id || '').trim();
      const existing = await prisma.examination.findUnique({ where: { id: examId } });
      if (!existing) return NextResponse.json({ error: 'Examination not found.' }, { status: 404 });
      const updated = await prisma.examination.update({
        where: { id: examId },
        data: { questionPaperStatus: 'COMPLETED' },
      });
      await logAudit({ actorUserId: user.id, action: 'COMPLETE_EXAMINATION', entityName: 'Examination', entityId: examId });
      return NextResponse.json({ success: true, examination: updated });
    }

    if (action === 'delete_exam') {
      const examId = String(body.examinationId || body.id || '').trim();
      const existing = await prisma.examination.findUnique({ where: { id: examId } });
      if (!existing) return NextResponse.json({ error: 'Examination not found.' }, { status: 404 });
      if (
        user.role === 'TEACHER' &&
        existing.createdById !== user.id &&
        existing.questionSubmittedBy !== user.id
      ) {
        return NextResponse.json({ error: 'You can only delete exams you created.' }, { status: 403 });
      }
      if (user.role === 'TEACHER' && (existing.questionPaperStatus === 'APPROVED_READY' || existing.questionPaperStatus === 'APPROVED_PUBLISHED')) {
        return NextResponse.json({ error: 'অ্যাডমিন অনুমোদিত পরীক্ষা শিক্ষক আর মুছে ফেলতে পারবেন না।' }, { status: 400 });
      }
      await prisma.examination.delete({ where: { id: examId } });
      await logAudit({ actorUserId: user.id, action: 'DELETE_EXAMINATION', entityName: 'Examination', entityId: examId });
      return NextResponse.json({ success: true });
    }

    // Save or Submit Google-Form Style Question Paper (Teacher or Admin/Coordinator)
    if (action === 'save_question_paper') {
      const {
        examinationId,
        formTitle,
        formDescription,
        durationMinutes,
        shuffleQuestions,
        questions,
        submitForApproval,
      } = body;

      const exam = await prisma.examination.findUnique({ where: { id: examinationId } });
      if (!exam) return NextResponse.json({ error: 'Examination not found.' }, { status: 404 });
      if (user.role === 'TEACHER' && (exam.questionPaperStatus === 'APPROVED_READY' || exam.questionPaperStatus === 'APPROVED_PUBLISHED')) {
        return NextResponse.json({ error: 'অনুমোদিত প্রশ্নপত্র শিক্ষক সরাসরি পরিবর্তন করতে পারবেন না।' }, { status: 400 });
      }

      const cleanQuestions = Array.isArray(questions) ? questions : [];
      const realQuestionCount = cleanQuestions.filter((q: any) => q.questionType !== 'SECTION_HEADER').length;
      if (submitForApproval && realQuestionCount === 0) {
        return NextResponse.json(
          { error: 'অ্যাডমিনের অনুমোদনের জন্য পাঠাতে অন্তত ১টি প্রশ্ন যোগ করুন।' },
          { status: 400 }
        );
      }

      const nextStatus = submitForApproval ? 'PENDING_ADMIN_APPROVAL' : 'DRAFT';
      const now = new Date();

      await prisma.$transaction(async (tx) => {
        await tx.examQuestion.deleteMany({ where: { examinationId } });
        for (let i = 0; i < cleanQuestions.length; i++) {
          const q = cleanQuestions[i];
          await tx.examQuestion.create({
            data: {
              examinationId,
              orderIndex: i,
              sectionTitle: q.sectionTitle || null,
              sectionDescription: q.sectionDescription || null,
              questionType: q.questionType || 'MCQ',
              prompt: String(q.prompt || '').trim() || `Question ${i + 1}`,
              description: q.description || null,
              optionsJson: q.options !== undefined ? JSON.stringify(q.options) : (q.optionsJson ?? null),
              correctAnswerJson:
                q.correctAnswer !== undefined
                  ? JSON.stringify(q.correctAnswer)
                  : (q.correctAnswerJson ?? null),
              points: Number(q.points ?? 1),
              isRequired: q.isRequired !== false,
            },
          });
        }

        await tx.examination.update({
          where: { id: examinationId },
          data: {
            hasOnlineForm: true,
            formTitle: formTitle || exam.name,
            formDescription: formDescription || null,
            durationMinutes: Number(durationMinutes || exam.durationMinutes || 60),
            shuffleQuestions: Boolean(shuffleQuestions),
            questionPaperStatus: nextStatus,
            questionSubmittedBy: submitForApproval ? user.id : exam.questionSubmittedBy,
            questionSubmittedAt: submitForApproval ? now : exam.questionSubmittedAt,
            questionApprovedBy: null,
            questionApprovedAt: null,
            questionReviewNote: null,
          },
        });
      });

      if (submitForApproval) {
        const admins = await prisma.user.findMany({
          where: { role: { in: [ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.COORDINATOR] }, isActive: true },
          select: { id: true },
        });
        for (const a of admins) {
          await createInAppNotification({
            userId: a.id,
            type: 'EXAM_PAPER_APPROVAL',
            title: `নতুন প্রশ্নপত্র অনুমোদনের অপেক্ষায়: ${formTitle || exam.name}`,
            body: `${user.fullName} একটি গুগল-ফর্ম প্রশ্নপত্র (${realQuestionCount}টি প্রশ্ন) অনুমোদনের জন্য পাঠিয়েছেন।`,
            linkUrl: '/admin/examinations',
          });
        }
      }

      await logAudit({
        actorUserId: user.id,
        action: submitForApproval ? 'SUBMIT_QUESTION_PAPER' : 'SAVE_QUESTION_PAPER_DRAFT',
        entityName: 'Examination',
        entityId: examinationId,
        newValues: { questionCount: realQuestionCount, status: nextStatus },
      });

      return NextResponse.json({
        success: true,
        questionPaperStatus: nextStatus,
        questionCount: realQuestionCount,
      });
    }

    // Admin Question Paper Approval / Rejection -> Moves to APPROVED_READY for Teacher to release to students!
    if (action === 'review_question_paper') {
      if (![ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.COORDINATOR].includes(user.role as any)) {
        return NextResponse.json({ error: 'Only Admin or Coordinator can approve question papers.' }, { status: 403 });
      }
      const { examinationId, decision, reviewNote } = body;
      const exam = await prisma.examination.findUnique({
        where: { id: examinationId },
        include: { questions: true, subject: true },
      });
      if (!exam) return NextResponse.json({ error: 'Examination not found.' }, { status: 404 });

      const realQuestions = exam.questions.filter((q) => q.questionType !== 'SECTION_HEADER');
      if (decision === 'APPROVE' && realQuestions.length === 0) {
        return NextResponse.json({ error: 'প্রশ্নপত্র খালি — অনুমোদন করা যাবে না।' }, { status: 400 });
      }

      const nextStatus = decision === 'APPROVE' ? 'APPROVED_READY' : 'REJECTED';
      const now = new Date();
      await prisma.examination.update({
        where: { id: examinationId },
        data: {
          questionPaperStatus: nextStatus,
          questionApprovedBy: decision === 'APPROVE' ? user.id : null,
          questionApprovedAt: decision === 'APPROVE' ? now : null,
          questionReviewNote: reviewNote || null,
        },
      });

      const notifyTeacherId = exam.questionSubmittedBy || exam.createdById;
      if (notifyTeacherId) {
        await createInAppNotification({
          userId: notifyTeacherId,
          type: 'EXAM_PAPER_REVIEWED',
          title:
            decision === 'APPROVE'
              ? `প্রশ্নপত্র অনুমোদিত হয়েছে: ${exam.name}`
              : `প্রশ্নপত্র সংশোধনের জন্য ফেরত পাঠানো হয়েছে: ${exam.name}`,
          body:
            reviewNote ||
            (decision === 'APPROVE'
              ? 'অ্যাডমিন প্রশ্নপত্র অনুমোদন করেছেন। আপনি চাইলে এখন আপনার নির্ধারিত ক্লাসের শিক্ষার্থীদের কাছে পাঠাতে পারবেন।'
              : 'অনুগ্রহ করে সংশোধন করে পুনরায় পাঠান।'),
          linkUrl: '/teacher/examinations',
        });
      }

      await logAudit({
        actorUserId: user.id,
        action: decision === 'APPROVE' ? 'APPROVE_QUESTION_PAPER' : 'REJECT_QUESTION_PAPER',
        entityName: 'Examination',
        entityId: examinationId,
        newValues: { decision, reviewNote, status: nextStatus },
      });

      return NextResponse.json({ success: true, questionPaperStatus: nextStatus });
    }

    // Teacher (or Admin) releases an Admin-approved question paper to assigned class students -> APPROVED_PUBLISHED
    if (action === 'release_to_students') {
      const { examinationId, targetStudentIds } = body;
      const exam = await prisma.examination.findUnique({
        where: { id: examinationId },
        include: { subject: true, questions: true },
      });
      if (!exam) return NextResponse.json({ error: 'Examination not found.' }, { status: 404 });

      const isAdminRole = [ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.COORDINATOR].includes(user.role as any);
      if (user.role === 'TEACHER') {
        const [assignments, sessions] = await Promise.all([
          prisma.teacherAssignment.findMany({ where: { teacherUserId: user.id }, select: { batchId: true, subjectId: true } }),
          prisma.classSession.findMany({ where: { teacherUserId: user.id }, select: { batchId: true, subjectId: true } }),
        ]);
        const myBatches = new Set([...assignments, ...sessions].map((x) => x.batchId));
        const mySubjects = new Set([...assignments, ...sessions].map((x) => x.subjectId));
        const ownsExam =
          exam.createdById === user.id ||
          exam.questionSubmittedBy === user.id ||
          myBatches.has(exam.batchId) ||
          mySubjects.has(exam.subjectId);
        if (!ownsExam) {
          return NextResponse.json({ error: 'আপনি শুধুমাত্র আপনার নির্ধারিত ক্লাস বা নিজের তৈরি পরীক্ষাই প্রকাশ করতে পারবেন।' }, { status: 403 });
        }
      } else if (!isAdminRole) {
        return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
      }

      if (exam.questionPaperStatus !== 'APPROVED_READY' && !(isAdminRole && exam.questionPaperStatus === 'APPROVED_PUBLISHED')) {
        return NextResponse.json(
          { error: 'অ্যাডমিন অনুমোদনের পরেই কেবল শিক্ষার্থীদের কাছে পরীক্ষা পাঠানো যাবে।' },
          { status: 400 }
        );
      }

      const resolvedTargetIds =
        targetStudentIds !== undefined
          ? String(targetStudentIds || '').trim() || null
          : exam.targetStudentIds;

      await prisma.examination.update({
        where: { id: examinationId },
        data: {
          questionPaperStatus: 'APPROVED_PUBLISHED',
          targetStudentIds: resolvedTargetIds,
        },
      });

      const rollFilter = resolvedTargetIds
        ? resolvedTargetIds.split(',').map((x) => x.trim()).filter(Boolean)
        : [];
      const batchStudents = await prisma.student.findMany({
        where: {
          batchId: exam.batchId,
          status: 'ACTIVE',
          ...(rollFilter.length > 0 ? { studentIdNumber: { in: rollFilter } } : {}),
        },
        include: { user: { select: { id: true } } },
      });
      for (const s of batchStudents) {
        await createInAppNotification({
          userId: s.user.id,
          type: 'ONLINE_EXAM_OPEN',
          title: `নতুন অনলাইন পরীক্ষা শুরু হয়েছে: ${exam.name}`,
          body: `বিষয়: ${exam.subject.name} | সময়: ${exam.durationMinutes} মিনিট`,
          linkUrl: '/student/examinations',
        });
      }

      await logAudit({
        actorUserId: user.id,
        action: 'RELEASE_EXAM_TO_STUDENTS',
        entityName: 'Examination',
        entityId: examinationId,
        newValues: { notifiedCount: batchStudents.length, targetStudentIds: resolvedTargetIds },
      });

      return NextResponse.json({
        success: true,
        questionPaperStatus: 'APPROVED_PUBLISHED',
        notifiedCount: batchStudents.length,
      });
    }

    // Teacher/Admin Grade Online Student Attempt -> Syncs to ExamResult as DRAFT!
    if (action === 'grade_attempt') {
      const { attemptId, questionScores, teacherFeedback, practicalMarks, vivaMarks } = body;
      const attempt = await prisma.examAttempt.findUnique({
        where: { id: attemptId },
        include: { examination: true },
      });
      if (!attempt) return NextResponse.json({ error: 'Submission not found.' }, { status: 404 });

      const scoreMap: Record<string, number> =
        questionScores && typeof questionScores === 'object' ? questionScores : {};
      const totalFormScore = Math.round(
        Object.values(scoreMap).reduce((sum, v) => sum + (Number(v) || 0), 0) * 100
      ) / 100;
      const manualScore = Math.max(0, Math.round((totalFormScore - attempt.autoScore) * 100) / 100);

      await prisma.examAttempt.update({
        where: { id: attemptId },
        data: {
          questionScoresJson: JSON.stringify(scoreMap),
          manualScore,
          totalAttemptScore: totalFormScore,
          gradingStatus: 'TEACHER_GRADED',
          gradedById: user.id,
          gradedAt: new Date(),
          teacherFeedback: teacherFeedback || null,
        },
      });

      const resolved = resolveSplitMarks(
        {
          writtenMarks: totalFormScore,
          practicalMarks: practicalMarks ?? 0,
          vivaMarks: vivaMarks ?? 0,
        },
        attempt.examination.totalMarks
      );

      await upsertDraftResult({
        examinationId: attempt.examinationId,
        studentId: attempt.studentId,
        ...resolved,
        attendanceStatus: 'PRESENT',
        examinerRemarks: teacherFeedback || 'Graded from online exam submission (DRAFT)',
        totalMarks: attempt.examination.totalMarks,
        passMarks: attempt.examination.passMarks,
        actorUserId: user.id,
        changeReason: 'Teacher graded online exam submission (DRAFT)',
      });

      return NextResponse.json({
        success: true,
        totalFormScore,
        approvalStatus: 'DRAFT',
      });
    }

    // Enter or update marks (Teacher or Admin) -> Written + Practical + Viva -> Strictly DRAFT!
    if (action === 'enter_marks') {
      const { examinationId, entries, changeReason } = body;
      const exam = await prisma.examination.findUnique({ where: { id: examinationId } });
      if (!exam) return NextResponse.json({ error: 'Examination not found.' }, { status: 404 });

      let count = 0;
      for (const item of entries || []) {
        const resolved = resolveSplitMarks(item, exam.totalMarks);
        await upsertDraftResult({
          examinationId,
          studentId: item.studentId,
          writtenMarks: resolved.writtenMarks,
          practicalMarks: resolved.practicalMarks,
          vivaMarks: resolved.vivaMarks,
          marksObtained: resolved.marksObtained,
          attendanceStatus: item.attendanceStatus || 'PRESENT',
          examinerRemarks: item.examinerRemarks || null,
          totalMarks: exam.totalMarks,
          passMarks: exam.passMarks,
          actorUserId: user.id,
          changeReason: changeReason || 'Marks updated; full two-step approval restarted.',
        });
        count++;
      }

      await logAudit({
        actorUserId: user.id,
        action: 'EXAM_MARKS_ENTRY',
        entityName: 'Examination',
        entityId: examinationId,
        newValues: { entriesUpdated: count },
      });

      return NextResponse.json({ success: true, updatedCount: count, approvalStatus: 'DRAFT' });
    }

    // STEP 1 — Review & First Approval (Super Admin / Admin / Coordinator only)
    if (action === 'step1_review') {
      if (![ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.COORDINATOR].includes(user.role as any)) {
        return NextResponse.json({ error: 'Only Admin or Coordinator can perform Step 1 approval.' }, { status: 403 });
      }
      const { examinationId } = body;
      const exam = await prisma.examination.findUnique({
        where: { id: examinationId },
        include: { results: { include: { student: { include: { user: { select: { fullName: true } } } } } } },
      });
      if (!exam) return NextResponse.json({ error: 'Examination not found.' }, { status: 404 });
      if (exam.results.length === 0) {
        return NextResponse.json({ error: 'No marks entered for this examination.' }, { status: 400 });
      }

      const missingMarks = exam.results.filter((r) => r.marksObtained === null && r.attendanceStatus === 'PRESENT');
      const modifiedWithVersions = await prisma.examResultVersion.count({
        where: { examResult: { examinationId } },
      });
      const now = new Date();

      await prisma.examResult.updateMany({
        where: { examinationId, approvalStatus: { in: ['DRAFT', 'UNDER_REVIEW', 'APPROVED_FOR_PUBLICATION'] } },
        data: {
          approvalStatus: 'APPROVED_FOR_PUBLICATION',
          step1ApprovedBy: user.id,
          step1ApprovedAt: now,
        },
      });

      await logAudit({
        actorUserId: user.id,
        action: 'RESULT_STEP1_APPROVED',
        entityName: 'Examination',
        entityId: examinationId,
        newValues: { totalResults: exam.results.length, missingMarksCount: missingMarks.length },
      });

      return NextResponse.json({
        success: true,
        step: 1,
        approvalStatus: 'APPROVED_FOR_PUBLICATION',
        totalResults: exam.results.length,
        missingMarksCount: missingMarks.length,
        missingStudents: missingMarks.map((m) => ({
          roll: m.student?.studentIdNumber,
          name: m.student?.user?.fullName,
        })),
        revisionCount: modifiedWithVersions,
        passedCount: exam.results.filter((r) => r.isPassed).length,
        failedCount: exam.results.filter((r) => !r.isPassed).length,
      });
    }

    // STEP 2 — Separate Final Publication Confirmation
    if (action === 'step2_confirm_publish') {
      if (![ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.COORDINATOR].includes(user.role as any)) {
        return NextResponse.json({ error: 'Only Admin or Coordinator can perform Final Publication.' }, { status: 403 });
      }
      const { examinationId, confirmPublication } = body;
      if (confirmPublication !== true) {
        return NextResponse.json(
          { error: 'Mandatory Step 2 requires explicit confirmPublication: true.' },
          { status: 400 }
        );
      }

      const exam = await prisma.examination.findUnique({
        where: { id: examinationId },
        include: {
          subject: true,
          results: { include: { student: { include: { user: { select: { id: true, email: true, fullName: true } } } } } },
        },
      });
      if (!exam) return NextResponse.json({ error: 'Examination not found.' }, { status: 404 });

      const notReady = exam.results.filter(
        (r) => r.approvalStatus !== 'APPROVED_FOR_PUBLICATION' && r.approvalStatus !== 'PUBLISHED'
      );
      if (notReady.length > 0) {
        return NextResponse.json(
          {
            error: `Step 1 Review is incomplete: ${notReady.length} result(s) have not been approved in Step 1. Direct publication is forbidden.`,
          },
          { status: 400 }
        );
      }

      const now = new Date();
      await prisma.examResult.updateMany({
        where: { examinationId, approvalStatus: 'APPROVED_FOR_PUBLICATION' },
        data: {
          approvalStatus: 'PUBLISHED',
          publishedBy: user.id,
          publishedAt: now,
        },
      });

      for (const r of exam.results) {
        await createInAppNotification({
          userId: r.student.user.id,
          type: 'RESULT_PUBLISHED',
          title: `${exam.name} এর ফলাফল প্রকাশিত হয়েছে`,
          body: `বিষয়: ${exam.subject.name} | প্রাপ্ত নম্বর: ${r.marksObtained ?? '-'}/${exam.totalMarks} | গ্রেড: ${r.grade ?? '-'}`,
          linkUrl: '/student',
        });
        await logEmailDispatch({
          recipientEmail: r.student.user.email,
          recipientName: r.student.user.fullName,
          subject: `SBMC Result Published: ${exam.name}`,
          bodyPreview: `Your official result for ${exam.subject.name} has been published.`,
          triggerType: 'RESULT_PUBLISHED',
        });
      }

      await logAudit({
        actorUserId: user.id,
        action: 'RESULT_STEP2_PUBLISHED',
        entityName: 'Examination',
        entityId: examinationId,
        newValues: { publishedCount: exam.results.length },
      });

      return NextResponse.json({
        success: true,
        step: 2,
        approvalStatus: 'PUBLISHED',
        publishedCount: exam.results.length,
      });
    }

    // Teacher Direct Result Publication for their own / assigned exam
    if (action === 'teacher_publish_results') {
      const { examinationId } = body;
      const exam = await prisma.examination.findUnique({
        where: { id: examinationId },
        include: {
          subject: true,
          results: { include: { student: { include: { user: { select: { id: true, email: true, fullName: true } } } } } },
        },
      });
      if (!exam) return NextResponse.json({ error: 'Examination not found.' }, { status: 404 });
      if (exam.results.length === 0) {
        return NextResponse.json({ error: 'প্রকাশ করার আগে অন্তত ১ জন শিক্ষার্থীর নম্বর সংরক্ষণ করুন।' }, { status: 400 });
      }

      if (user.role === 'TEACHER') {
        const [assignments, sessions] = await Promise.all([
          prisma.teacherAssignment.findMany({ where: { teacherUserId: user.id }, select: { batchId: true, subjectId: true } }),
          prisma.classSession.findMany({ where: { teacherUserId: user.id }, select: { batchId: true, subjectId: true } }),
        ]);
        const myBatches = new Set([...assignments, ...sessions].map((x) => x.batchId));
        const mySubjects = new Set([...assignments, ...sessions].map((x) => x.subjectId));
        const ownsExam =
          exam.createdById === user.id ||
          exam.questionSubmittedBy === user.id ||
          myBatches.has(exam.batchId) ||
          mySubjects.has(exam.subjectId);
        if (!ownsExam) {
          return NextResponse.json({ error: 'আপনি শুধুমাত্র আপনার নিজস্ব বা নির্ধারিত বিষয়ের ফলাফল প্রকাশ করতে পারবেন।' }, { status: 403 });
        }
      } else if (![ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.COORDINATOR].includes(user.role as any)) {
        return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
      }

      const now = new Date();
      await prisma.examResult.updateMany({
        where: { examinationId, approvalStatus: { not: 'PUBLISHED' } },
        data: {
          approvalStatus: 'PUBLISHED',
          step1ApprovedBy: user.id,
          step1ApprovedAt: now,
          publishedBy: user.id,
          publishedAt: now,
        },
      });

      for (const r of exam.results) {
        await createInAppNotification({
          userId: r.student.user.id,
          type: 'RESULT_PUBLISHED',
          title: `${exam.name} এর ফলাফল প্রকাশিত হয়েছে`,
          body: `বিষয়: ${exam.subject.name} | প্রাপ্ত নম্বর: ${r.marksObtained ?? '-'}/${exam.totalMarks} | গ্রেড: ${r.grade ?? '-'}`,
          linkUrl: '/student/examinations',
        });
      }

      await logAudit({
        actorUserId: user.id,
        action: 'TEACHER_PUBLISH_EXAM_RESULTS',
        entityName: 'Examination',
        entityId: examinationId,
        newValues: { publishedCount: exam.results.length },
      });

      return NextResponse.json({
        success: true,
        approvalStatus: 'PUBLISHED',
        publishedCount: exam.results.length,
      });
    }

    return NextResponse.json({ error: 'Invalid examination action.' }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Examination request failed.' }, { status: 400 });
  }
}
