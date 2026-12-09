import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireRole, ROLES } from '@/lib/auth';
import { inferCycleLabel } from '@/lib/group-labels';
import { getMissingRequiredDocs } from '@/lib/student-documents';

export interface HistoryTimelineEvent {
  id: string;
  category: 'ATTENDANCE' | 'UNDERSTANDING' | 'QUESTION' | 'COMPLAINT' | 'LEAVE' | 'EXAM';
  date: string;
  title: string;
  detail: string;
  meta?: string;
  badge: string;
  tone: 'emerald' | 'rose' | 'amber' | 'blue' | 'slate';
}

function parseDateBounds(fromParam: string | null, toParam: string | null) {
  let fromDate: Date | null = null;
  let toDate: Date | null = null;

  if (fromParam) {
    const parsed = new Date(fromParam);
    if (!isNaN(parsed.getTime())) {
      parsed.setHours(0, 0, 0, 0);
      fromDate = parsed;
    }
  }
  if (toParam) {
    const parsed = new Date(toParam);
    if (!isNaN(parsed.getTime())) {
      parsed.setHours(23, 59, 59, 999);
      toDate = parsed;
    }
  }

  return { fromDate, toDate };
}

function isWithinRange(dateInput: Date | string, fromDate: Date | null, toDate: Date | null): boolean {
  const dt = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (isNaN(dt.getTime())) return false;
  if (fromDate && dt < fromDate) return false;
  if (toDate && dt > toDate) return false;
  return true;
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireRole(req, [
    ROLES.SUPER_ADMIN,
    ROLES.ADMIN,
    ROLES.COORDINATOR,
    ROLES.TEACHER,
    ROLES.RESIDENTIAL_STAFF,
    ROLES.STUDENT,
  ]);
  if (error || !user) return error;

  const { id } = await params;
  const fromParam = req.nextUrl.searchParams.get('from');
  const toParam = req.nextUrl.searchParams.get('to');
  const { fromDate, toDate } = parseDateBounds(fromParam, toParam);

  const student = await prisma.student.findUnique({
    where: { id },
    include: {
      user: { select: { id: true, loginId: true, fullName: true, phone: true, email: true, isActive: true } },
      batch: { select: { id: true, name: true, code: true, cycleLabel: true, startDate: true, expectedEndDate: true, status: true } },
      admission: { select: { admissionNumber: true, admissionDate: true, status: true } },
      residentialAssigns: {
        where: { isActive: true },
        include: { seat: { include: { room: { include: { floor: { include: { building: true } } } } } } },
      },
      documents: {
        where: { isArchived: false },
        orderBy: { uploadedAt: 'desc' },
      },
      speakingVideos: {
        include: { subject: { select: { name: true, nameBn: true } } },
        orderBy: { submittedAt: 'desc' },
      },
      understandings: {
        include: { subject: { select: { id: true, name: true, nameBn: true, code: true } } },
        orderBy: { understandingPercentage: 'asc' },
      },
    },
  });

  if (!student) {
    return NextResponse.json({ error: 'Student not found.' }, { status: 404 });
  }
  if (user.role === 'STUDENT' && student.userId !== user.id) {
    return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
  }

  const [attendancesRaw, feedbacksRaw, questionsRaw, complaintsRaw, leavesRaw, examResultsRaw, batchTransfers, publishedRoutine, batchAssignments, mySubmissions, auditLogs] = await Promise.all([
    prisma.attendanceRecord.findMany({
      where: { studentId: id },
      include: {
        classSession: {
          include: {
            subject: { select: { name: true, nameBn: true } },
            teacherUser: { select: { id: true, fullName: true } },
            topic: { select: { title: true, titleBn: true } },
          },
        },
      },
      orderBy: { markedAt: 'desc' },
    }),
    prisma.learningFeedback.findMany({
      where: { studentId: id },
      include: {
        subject: { select: { name: true, nameBn: true } },
        topic: { select: { title: true, titleBn: true } },
        classSession: { select: { sessionDate: true, teacherUser: { select: { fullName: true } } } },
      },
      orderBy: { submittedAt: 'desc' },
    }),
    prisma.studentQuestion.findMany({
      where: { studentId: id },
      include: {
        subject: { select: { name: true, nameBn: true } },
        topic: { select: { title: true, titleBn: true } },
        assignedTeacher: { select: { id: true, fullName: true } },
        responses: {
          include: { teacherUser: { select: { fullName: true } } },
          orderBy: { respondedAt: 'desc' },
        },
      },
      orderBy: { createdAt: 'desc' },
    }),
    user.role === ROLES.TEACHER
      ? Promise.resolve([])
      : prisma.incidentComplaint.findMany({
          where: {
            OR: [{ studentId: id }, { reportedById: student.userId }],
          },
          orderBy: { reportedAt: 'desc' },
        }),
    prisma.leaveApplication.findMany({
      where: { studentId: id },
      include: { catchUpClasses: true },
      orderBy: { startDate: 'desc' },
    }),
    prisma.examResult.findMany({
      where: {
        studentId: id,
        ...(user.role === 'STUDENT' ? { approvalStatus: 'PUBLISHED' } : {}),
      },
      include: {
        examination: {
          include: { subject: { select: { name: true, nameBn: true } } },
        },
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.batchTransferHistory.findMany({
      where: { studentId: id },
      include: {
        fromBatch: { select: { name: true, code: true } },
        toBatch: { select: { name: true, code: true } },
      },
      orderBy: { transferredAt: 'desc' },
      take: 15,
    }),
    prisma.classSession.findMany({
      where: { batchId: student.batchId, approvalStatus: 'PUBLISHED', classStatus: { not: 'CANCELLED' } },
      include: {
        subject: { select: { name: true, nameBn: true } },
        teacherUser: { select: { fullName: true } },
      },
      orderBy: { sessionDate: 'asc' },
      take: 12,
    }),
    prisma.assignment.findMany({
      where: { batchId: student.batchId },
      include: { subject: { select: { name: true, nameBn: true } } },
      orderBy: { dueDate: 'desc' },
      take: 20,
    }),
    prisma.assignmentSubmission.findMany({
      where: { studentId: id },
    }),
    prisma.auditLog.findMany({
      where: { entityId: id },
      include: { actorUser: { select: { fullName: true, role: true } } },
      orderBy: { createdAt: 'desc' },
      take: 20,
    }),
  ]);

  // Resolve teacher/staff names for IncidentComplaint responsibleId/reportedById
  const userIdsToResolve = Array.from(
    new Set(
      complaintsRaw
        .flatMap((c) => [c.responsibleId, c.reportedById])
        .filter((uid): uid is string => Boolean(uid))
    )
  );
  const resolvedUsers = userIdsToResolve.length
    ? await prisma.user.findMany({
        where: { id: { in: userIdsToResolve } },
        select: { id: true, fullName: true, role: true },
      })
    : [];
  const userMap = new Map(resolvedUsers.map((u) => [u.id, u]));

  // Date range filtering
  const attendances = attendancesRaw.filter((a) =>
    isWithinRange(a.classSession?.sessionDate || a.markedAt, fromDate, toDate)
  );
  const feedbacks = feedbacksRaw.filter((f) =>
    isWithinRange(f.classSession?.sessionDate || f.submittedAt, fromDate, toDate)
  );
  const questions = questionsRaw.filter((q) => isWithinRange(q.createdAt, fromDate, toDate));
  const complaints = complaintsRaw.filter((c) => isWithinRange(c.reportedAt, fromDate, toDate));
  const leaves = leavesRaw.filter((l) => isWithinRange(l.startDate, fromDate, toDate));
  const examResults = examResultsRaw.filter((r) =>
    isWithinRange(r.examination?.examDate || r.createdAt, fromDate, toDate)
  );

  // Compute detailed attendance metrics
  const totalClasses = attendances.length;
  const presentClasses = attendances.filter((a) => a.status === 'PRESENT' || a.status === 'LATE').length;
  const excusedClasses = attendances.filter((a) => a.status === 'EXCUSED').length;
  const absentRecords = attendances.filter((a) => a.status === 'ABSENT');
  const absentClasses = absentRecords.length;
  const absentDaysSet = new Set(
    absentRecords.map((a) => new Date(a.classSession?.sessionDate || a.markedAt).toISOString().slice(0, 10))
  );
  const absentDaysCount = absentDaysSet.size;
  const attendancePercentage =
    totalClasses > 0 ? Math.round((presentClasses / totalClasses) * 1000) / 10 : 0;

  // Understanding & "Did Not Understand" calculations
  const notUnderstoodFeedbacks = feedbacks.filter((f) => f.needsHelp || f.understandingPercent < 60);
  const avgUnderstandingPercentage =
    feedbacks.length > 0
      ? Math.round((feedbacks.reduce((sum, f) => sum + f.understandingPercent, 0) / feedbacks.length) * 10) / 10
      : student.understandings.length > 0
      ? Math.round(
          (student.understandings.reduce((sum, u) => sum + u.understandingPercentage, 0) /
            student.understandings.length) *
            10
        ) / 10
      : null;

  const formattedComplaints = complaints.map((c) => {
    const targetUser = c.responsibleId ? userMap.get(c.responsibleId) : null;
    const reporterUser = c.reportedById ? userMap.get(c.reportedById) : null;
    return {
      id: c.id,
      title: c.title,
      category: c.category,
      description: c.description,
      status: c.status,
      isVerified: c.isVerified,
      reportedAt: c.reportedAt.toISOString(),
      resolvedAt: c.resolvedAt ? c.resolvedAt.toISOString() : null,
      targetPersonName: targetUser?.fullName || null,
      targetPersonRole: targetUser?.role || null,
      reporterName: reporterUser?.fullName || null,
      reportedByStudent: c.reportedById === student.userId,
      resolution: c.resolution,
    };
  });

  // Build unified chronological history timeline
  const timeline: HistoryTimelineEvent[] = [];

  for (const a of attendances) {
    const dt = (a.classSession?.sessionDate || a.markedAt).toISOString();
    const subj = a.classSession?.subject?.nameBn || a.classSession?.subject?.name || 'ক্লাস';
    const teacher = a.classSession?.teacherUser?.fullName || '';
    const topic = a.classSession?.topic?.titleBn || a.classSession?.topic?.title || '';
    const statusLabel =
      a.status === 'PRESENT'
        ? 'উপস্থিত'
        : a.status === 'LATE'
        ? 'বিলম্বে উপস্থিত'
        : a.status === 'EXCUSED'
        ? 'ছুটিজনিত অনুপস্থিত'
        : 'অনুপস্থিত';

    timeline.push({
      id: `att-${a.id}`,
      category: 'ATTENDANCE',
      date: dt,
      title: `${subj} ক্লাসে ${statusLabel}`,
      detail: [topic, teacher ? `শিক্ষক: ${teacher}` : '', a.remarks || ''].filter(Boolean).join(' • ') || 'নিয়মিত ক্লাস সেশন',
      badge: statusLabel,
      tone: a.status === 'PRESENT' ? 'emerald' : a.status === 'ABSENT' ? 'rose' : 'amber',
    });
  }

  for (const f of feedbacks) {
    const dt = (f.classSession?.sessionDate || f.submittedAt).toISOString();
    const subj = f.subject?.nameBn || f.subject?.name || 'বিষয়';
    const topic = f.topic?.titleBn || f.topic?.title || '';
    const teacher = f.classSession?.teacherUser?.fullName || '';
    const low = f.needsHelp || f.understandingPercent < 60;
    timeline.push({
      id: `fb-${f.id}`,
      category: 'UNDERSTANDING',
      date: dt,
      title: low ? `${subj} — বুঝতে অসুবিধা (${f.understandingPercent}%)` : `${subj} — পাঠ বোঝার হার (${f.understandingPercent}%)`,
      detail: [topic, teacher ? `শিক্ষক: ${teacher}` : '', f.comment || ''].filter(Boolean).join(' • ') || 'শিক্ষার্থীর ফিডব্যাক',
      badge: low ? 'বুঝিনি / সহায়তা প্রয়োজন' : `${f.understandingPercent}% বুঝেছে`,
      tone: low ? 'rose' : 'emerald',
    });
  }

  for (const q of questions) {
    const subj = q.subject?.nameBn || q.subject?.name || 'বিষয়';
    const topic = q.topic?.titleBn || q.topic?.title || '';
    const teacher = q.assignedTeacher?.fullName || q.responses?.[0]?.teacherUser?.fullName || '';
    timeline.push({
      id: `q-${q.id}`,
      category: 'QUESTION',
      date: q.createdAt.toISOString(),
      title: `${subj} বিষয়ে প্রশ্ন: ${q.unclearPart}`,
      detail: [q.questionText, topic ? `টপিক: ${topic}` : '', teacher ? `শিক্ষক: ${teacher}` : ''].filter(Boolean).join(' • '),
      meta: q.responses?.[0]?.responseText || undefined,
      badge: q.status === 'RESOLVED' || q.status === 'ANSWERED' ? 'উত্তর দেওয়া হয়েছে' : 'প্রশ্ন অপেক্ষমাণ',
      tone: q.status === 'RESOLVED' || q.status === 'ANSWERED' ? 'emerald' : 'blue',
    });
  }

  for (const c of formattedComplaints) {
    timeline.push({
      id: `cmp-${c.id}`,
      category: 'COMPLAINT',
      date: c.reportedAt,
      title: c.title,
      detail: [c.targetPersonName ? `সংশ্লিষ্ট: ${c.targetPersonName}` : '', c.description].filter(Boolean).join(' • '),
      meta: c.resolution || undefined,
      badge: c.reportedByStudent ? 'শিক্ষার্থীর রিপোর্ট' : 'অভিযোগ / রেকর্ড',
      tone: c.status === 'RESOLVED' ? 'slate' : 'rose',
    });
  }

  for (const l of leaves) {
    const startStr = l.startDate.toISOString().slice(0, 10);
    const endStr = l.endDate.toISOString().slice(0, 10);
    timeline.push({
      id: `lv-${l.id}`,
      category: 'LEAVE',
      date: l.startDate.toISOString(),
      title: `ছুটির আবেদন (${startStr} থেকে ${endStr})`,
      detail: [l.reason, l.catchUpClasses.length > 0 ? `ক্যাচ-আপ ক্লাস: ${l.catchUpClasses.length}টি` : ''].filter(Boolean).join(' • '),
      badge: l.status === 'APPROVED' ? 'অনুমোদিত' : l.status === 'REJECTED' ? 'প্রত্যাখ্যাত' : 'অপেক্ষমাণ',
      tone: l.status === 'APPROVED' ? 'blue' : l.status === 'REJECTED' ? 'rose' : 'amber',
    });
  }

  for (const ex of examResults) {
    const dt = (ex.examination?.examDate || ex.createdAt).toISOString();
    const examName = ex.examination?.name || ex.examination?.subject?.nameBn || ex.examination?.subject?.name || 'পরীক্ষা';
    timeline.push({
      id: `ex-${ex.id}`,
      category: 'EXAM',
      date: dt,
      title: `${examName} — ${ex.attendanceStatus === 'ABSENT' ? 'অনুপস্থিত' : `${ex.marksObtained ?? 0} নম্বর`}`,
      detail: [ex.grade ? `গ্রেড: ${ex.grade}` : '', ex.examinerRemarks || ''].filter(Boolean).join(' • ') || 'মূল্যায়ন রেকর্ড',
      badge: ex.attendanceStatus === 'ABSENT' ? 'অনুপস্থিত' : ex.isPassed ? 'উত্তীর্ণ' : 'মূল্যায়িত',
      tone: ex.attendanceStatus === 'ABSENT' ? 'rose' : 'emerald',
    });
  }

  timeline.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  const activeSeat = student.residentialAssigns[0];
  const seatLabel = activeSeat
    ? `${activeSeat.seat.room.floor.building.code} • R-${activeSeat.seat.room.roomNumber} • ${activeSeat.seat.seatNumber}`
    : null;

  return NextResponse.json({
    student: {
      id: student.id,
      studentIdNumber: student.studentIdNumber,
      registrationNo: student.registrationNo,
      fullName: student.user.fullName,
      phone: student.user.phone,
      email: student.user.email,
      fatherName: student.fatherName,
      dateOfBirth: student.dateOfBirth ? student.dateOfBirth.toISOString().slice(0, 10) : null,
      bloodGroup: student.bloodGroup,
      address: student.address,
      photoUrl: student.photoUrl,
      emergencyContactName: student.emergencyContactName,
      emergencyContactPhone: student.emergencyContactPhone,
      nidNumber: student.nidNumber,
      birthCertNumber: student.birthCertNumber,
      isRegistered: student.isRegistered,
      status: student.status,
      courseCompletedAt: student.courseCompletedAt ? student.courseCompletedAt.toISOString().slice(0, 10) : null,
      courseCompletionNote: student.courseCompletionNote,
      admissionNumber: student.admission?.admissionNumber || null,
      admissionDate: student.admission?.admissionDate ? student.admission.admissionDate.toISOString().slice(0, 10) : null,
      batchStartDate: student.batch.startDate.toISOString().slice(0, 10),
      batchExpectedEndDate: student.batch.expectedEndDate.toISOString().slice(0, 10),
      trackGroup: student.trackGroup,
      level: student.level,
      educationBackground: student.educationBackground,
      cycleLabel: inferCycleLabel(student.batch.name, student.batch.cycleLabel),
      batchName: student.batch.name,
      batchCode: student.batch.code,
      seatLabel,
      missingDocs: getMissingRequiredDocs(
        student.documents || [],
        Boolean(student.photoUrl),
        Boolean(student.nidNumber?.trim() || student.birthCertNumber?.trim())
      ),
    },
    documents: (student.documents || []).map((doc) => ({
      id: doc.id,
      docType: doc.docType,
      title: doc.title,
      fileName: doc.fileName,
      mimeType: doc.mimeType,
      fileSize: doc.fileSize,
      version: doc.version,
      uploadedAt: doc.uploadedAt.toISOString(),
    })),
    speakingVideos: (student.speakingVideos || []).map((v) => ({
      id: v.id,
      title: v.title,
      subjectName: v.subject?.nameBn || v.subject?.name || 'SBMC',
      videoUrl: v.videoUrl,
      hasLocalFile: Boolean(v.filePath),
      fileName: v.fileName,
      status: v.status,
      submittedAt: v.submittedAt.toISOString(),
    })),
    metrics: {
      totalClasses,
      presentClasses,
      absentClasses,
      excusedClasses,
      absentDaysCount,
      attendancePercentage,
      avgUnderstandingPercentage,
      notUnderstoodCount: notUnderstoodFeedbacks.length,
      questionsCount: questions.length,
      openQuestionsCount: questions.filter((q) => q.status !== 'RESOLVED').length,
      complaintsCount: user.role === 'TEACHER' ? 0 : formattedComplaints.length,
      teacherReportsCount: user.role === 'TEACHER' ? 0 : formattedComplaints.filter((c) => c.targetPersonRole === 'TEACHER' || c.reportedByStudent).length,
      leavesCount: leaves.length,
      examsCount: examResults.length,
    },
    subjectUnderstandings: student.understandings.map((u) => ({
      id: u.id,
      subjectName: u.subject.nameBn || u.subject.name,
      percentage: u.understandingPercentage,
      notes: u.notes,
    })),
    notUnderstoodTopics: notUnderstoodFeedbacks.map((f) => ({
      id: f.id,
      subjectName: f.subject.nameBn || f.subject.name,
      topicTitle: f.topic?.titleBn || f.topic?.title || null,
      teacherName: f.classSession?.teacherUser?.fullName || null,
      understandingPercent: f.understandingPercent,
      comment: f.comment,
      date: (f.classSession?.sessionDate || f.submittedAt).toISOString(),
    })),
    questions: questions.map((q) => ({
      id: q.id,
      subjectName: q.subject.nameBn || q.subject.name,
      topicTitle: q.topic?.titleBn || q.topic?.title || null,
      teacherName: q.assignedTeacher?.fullName || q.responses?.[0]?.teacherUser?.fullName || null,
      unclearPart: q.unclearPart,
      questionText: q.questionText,
      reportedUnderstanding: q.reportedUnderstanding,
      status: q.status,
      createdAt: q.createdAt.toISOString(),
      latestResponse: q.responses?.[0]?.responseText || null,
    })),
    complaints: user.role === 'TEACHER' ? [] : formattedComplaints,
    examResults: examResults.map((r) => ({
      id: r.id,
      examName: r.examination?.name,
      subjectName: r.examination?.subject?.nameBn || r.examination?.subject?.name,
      totalMarks: r.examination?.totalMarks || 100,
      writtenMarks: r.writtenMarks,
      practicalMarks: r.practicalMarks,
      vivaMarks: r.vivaMarks,
      marksObtained: r.marksObtained,
      percentage: r.percentage,
      grade: r.grade,
      isPassed: r.isPassed,
      approvalStatus: r.approvalStatus,
    })),
    publishedRoutine: publishedRoutine.map((s) => ({
      id: s.id,
      subjectName: s.subject.nameBn || s.subject.name,
      teacherName: s.teacherUser?.fullName || '-',
      sessionDate: s.sessionDate.toISOString().slice(0, 10),
      startTime: s.startTime,
      endTime: s.endTime,
      room: s.room,
    })),
    assignments: batchAssignments.map((a) => {
      const sub = mySubmissions.find((s) => s.assignmentId === a.id);
      return {
        id: a.id,
        title: a.title,
        subjectName: a.subject.nameBn || a.subject.name,
        dueDate: a.dueDate.toISOString().slice(0, 10),
        maxMarks: a.maxMarks,
        status: sub ? sub.status : 'PENDING',
        marksAwarded: sub?.marksAwarded ?? null,
      };
    }),
    batchTransfers: batchTransfers.map((bt) => ({
      id: bt.id,
      fromBatch: bt.fromBatch?.name,
      toBatch: bt.toBatch?.name,
      fromLevel: bt.fromLevel,
      toLevel: bt.toLevel,
      reason: bt.reason,
      transferredAt: bt.transferredAt.toISOString().slice(0, 10),
    })),
    recentAuditLogs: auditLogs.map((al) => ({
      id: al.id,
      action: al.action,
      actorName: al.actorUser?.fullName || 'Admin',
      createdAt: al.createdAt.toISOString().slice(0, 16).replace('T', ' '),
    })),
    timeline,
  });
}
