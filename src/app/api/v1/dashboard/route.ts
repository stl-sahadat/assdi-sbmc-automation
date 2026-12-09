import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSessionUser, unauthorizedResponse } from '@/lib/auth';
import { getSystemThreshold } from '@/lib/audit';
import { parseDateRangeBounds } from '@/lib/date-range';
import { doesStudentMatchSession, inferCycleLabel, inferRollBatchNumber, getDawahGroupKey } from '@/lib/group-labels';

export async function GET(req: NextRequest) {
  const user = await getSessionUser(req);
  if (!user) return unauthorizedResponse();

  const lowThreshold = await getSystemThreshold('LOW_UNDERSTANDING_THRESHOLD', 50);
  const overdueHours = await getSystemThreshold('QUESTION_OVERDUE_HOURS', 24);
  const overdueCutoff = new Date(Date.now() - overdueHours * 3600000);

  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const todayEnd = new Date(todayStart.getTime() + 86400000);

  // Student personal dashboard
  if (user.role === 'STUDENT') {
    if (!user.studentProfile) {
      const [notices, unreadNotifs, subjects] = await Promise.all([
        prisma.notice.findMany({
          where: {
            status: 'PUBLISHED',
            OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
          },
          orderBy: { publishAt: 'desc' },
        }),
        prisma.notification.count({ where: { userId: user.id, isRead: false } }),
        prisma.subject.findMany({ where: { isActive: true }, orderBy: { name: 'asc' } }),
      ]);
      return NextResponse.json({
        role: 'STUDENT',
        student: {
          id: null,
          studentIdNumber: user.loginId,
          registrationNo: user.loginId,
          level: 'LEVEL_1',
          educationBackground: 'GENERAL',
          status: 'ACTIVE',
          batch: { name: 'SBMC পোর্টাল', code: 'SBMC' },
          residentialAssigns: [],
          user: { fullName: user.fullName, loginId: user.loginId, phone: user.phone },
        },
        subjects,
        todaySessions: [],
        upcomingSessions: [],
        subjectAttendance: [],
        understandings: [],
        questions: [],
        publishedResults: [],
        materials: [],
        speakingVideos: [],
        leaveApplications: [],
        notices,
        unreadNotifications: unreadNotifs,
      });
    }
    const sid = user.studentProfile.id;
    const bid = user.studentProfile.batchId;

    const [
      student,
      rawPublishedSessions,
      attendances,
      understandings,
      questions,
      results,
      materials,
      speakingVideos,
      leaveApps,
      catchUpClasses,
      studentDocs,
      notices,
      unreadNotifs,
      learningFeedbacks,
    ] = await Promise.all([
      prisma.student.findUnique({
        where: { id: sid },
        include: {
          user: { select: { fullName: true, loginId: true, email: true, phone: true } },
          batch: true,
          admission: true,
          residentialAssigns: {
            where: { isActive: true },
            include: { seat: { include: { room: { include: { floor: { include: { building: true } } } } } } },
          },
          clearances: true,
        },
      }),
      prisma.classSession.findMany({
        where: { batchId: bid, approvalStatus: 'PUBLISHED' },
        include: { batch: true, subject: true, teacherUser: { select: { fullName: true } }, topic: true },
        orderBy: [{ sessionDate: 'asc' }, { startTime: 'asc' }],
      }),
      prisma.attendanceRecord.findMany({
        where: { studentId: sid },
        include: { classSession: { include: { subject: true } } },
        orderBy: { markedAt: 'desc' },
      }),
      prisma.subjectUnderstandingRecord.findMany({
        where: { studentId: sid },
        include: { subject: true, history: { orderBy: { recordedAt: 'desc' }, take: 5 } },
      }),
      prisma.studentQuestion.findMany({
        where: { studentId: sid },
        include: {
          subject: true,
          assignedTeacher: { select: { fullName: true } },
          responses: { include: { teacherUser: { select: { fullName: true } } }, orderBy: { respondedAt: 'asc' } },
          followups: { orderBy: { createdAt: 'asc' } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      // Strictly PUBLISHED results only! (Section 3.3 & 12.3)
      prisma.examResult.findMany({
        where: { studentId: sid, approvalStatus: 'PUBLISHED' },
        include: { examination: { include: { subject: true } } },
      }),
      prisma.studyMaterial.findMany({
        where: { isArchived: false, OR: [{ batchId: bid }, { batchId: null }] },
        include: { subject: true, uploadedBy: { select: { fullName: true } } },
        orderBy: { uploadedAt: 'desc' },
      }),
      prisma.speakingVideoSubmission.findMany({
        where: { studentId: sid },
        include: { subject: true },
        orderBy: { submittedAt: 'desc' },
      }),
      prisma.leaveApplication.findMany({
        where: { studentId: sid },
        include: { catchUpClasses: true },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.catchUpClass.findMany({
        where: { studentId: sid },
        include: { missedSession: { include: { subject: true } } },
        orderBy: { scheduledDate: 'asc' },
      }),
      prisma.studentDocument.findMany({
        where: { studentId: sid, isArchived: false },
        select: { id: true, docType: true, title: true, fileName: true, version: true, uploadedAt: true },
        orderBy: { uploadedAt: 'desc' },
      }),
      prisma.notice.findMany({
        where: {
          status: 'PUBLISHED',
          OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
        },
        include: { acknowledgments: { where: { userId: user.id }, select: { id: true } } },
        orderBy: { publishAt: 'desc' },
      }),
      prisma.notification.count({ where: { userId: user.id, isRead: false } }),
      prisma.learningFeedback.findMany({
        where: { studentId: sid },
        orderBy: { submittedAt: 'desc' },
      }),
    ]);

    const submittedFeedbackSessionIds = new Set(learningFeedbacks.map((lf) => lf.classSessionId));

    const publishedSessions = student
      ? rawPublishedSessions.filter((s) => doesStudentMatchSession(student, s))
      : rawPublishedSessions;

    const hasPhotoDoc = Boolean(student?.photoUrl) || studentDocs.some((doc) => doc.docType === 'PHOTO');
    const hasIdentityDoc =
      Boolean(student?.nidNumber?.trim() || student?.birthCertNumber?.trim()) ||
      studentDocs.some((doc) => ['NID', 'BIRTH_CERT', 'NID_OR_BIRTH_CERT'].includes(doc.docType));
    const missingDocs: string[] = [];
    if (!hasPhotoDoc) missingDocs.push('PHOTO');
    if (!hasIdentityDoc) missingDocs.push('NID_OR_BIRTH_CERT');

    const [subjects, batchAssignments] = await Promise.all([
      prisma.subject.findMany({ where: { isActive: true }, orderBy: { name: 'asc' } }),
      prisma.assignment.findMany({
        where: { batchId: bid },
        include: {
          subject: { select: { id: true, name: true, nameBn: true } },
          submissions: { where: { studentId: sid } },
        },
        orderBy: { dueDate: 'asc' },
      }),
    ]);

    const assignmentCreatorIds = Array.from(new Set(batchAssignments.map((a) => a.createdById).filter(Boolean)));
    const assignmentCreators = assignmentCreatorIds.length
      ? await prisma.user.findMany({
          where: { id: { in: assignmentCreatorIds } },
          select: { id: true, fullName: true },
        })
      : [];
    const creatorMap = new Map(assignmentCreators.map((c) => [c.id, c]));
    const formattedAssignments = batchAssignments.map((a) => ({
      ...a,
      createdBy: creatorMap.get(a.createdById) || null,
      mySubmission: a.submissions[0] || null,
      submissions: undefined,
    }));

    // Auto-calculated read-only Learning Progress per subject (Post-Class Feedback + Assignments + Published Exams)
    const subjectLearningProgress = subjects.map((sub) => {
      const fbRec = understandings.find((u) => u.subjectId === sub.id);
      const feedbackPct = fbRec ? fbRec.understandingPercentage : null;

      const subAssigns = formattedAssignments.filter((a) => a.subjectId === sub.id);
      const submittedAssigns = subAssigns.filter((a) => Boolean(a.mySubmission));
      let assignmentPct: number | null = null;
      if (subAssigns.length > 0) {
        const sumPct = subAssigns.reduce((acc, a) => {
          const sub = a.mySubmission;
          if (!sub) return acc;
          if (sub.marksAwarded !== null && sub.marksAwarded !== undefined && a.maxMarks > 0) {
            return acc + Math.min(100, Math.round((sub.marksAwarded / a.maxMarks) * 100));
          }
          return acc + 80; // Submitted credit before grading
        }, 0);
        assignmentPct = Math.round((sumPct / subAssigns.length) * 10) / 10;
      }

      const subExamResults = results.filter((r) => r.examination?.subjectId === sub.id);
      const examPct =
        subExamResults.length > 0
          ? Math.round((subExamResults.reduce((acc, r) => acc + (r.percentage || 0), 0) / subExamResults.length) * 10) / 10
          : null;

      const signals = [feedbackPct, assignmentPct, examPct].filter((v): v is number => v !== null);
      const overallPct =
        signals.length > 0
          ? Math.round((signals.reduce((acc, v) => acc + v, 0) / signals.length) * 10) / 10
          : null;

      return {
        subjectId: sub.id,
        subjectName: sub.name,
        subjectNameBn: sub.nameBn,
        department: sub.department,
        feedbackPct,
        assignmentPct,
        assignmentsTotal: subAssigns.length,
        assignmentsSubmitted: submittedAssigns.length,
        examPct,
        examsCount: subExamResults.length,
        overallPct,
      };
    });

    const populatedLearning = subjectLearningProgress.filter((p) => p.overallPct !== null);
    const overallLearningPct =
      populatedLearning.length > 0
        ? Math.round((populatedLearning.reduce((acc, p) => acc + (p.overallPct || 0), 0) / populatedLearning.length) * 10) / 10
        : null;

    // Subject-wise attendance percentage: (Classes Attended / Classes Held) * 100 (exclude CANCELLED)
    const subjectAttendance = subjects.map((sub) => {
      const heldSessions = publishedSessions.filter(
        (s) => s.subjectId === sub.id && s.classStatus !== 'CANCELLED' && s.sessionDate <= todayEnd
      );
      const subAtt = attendances.filter((a) => a.classSession.subjectId === sub.id && a.classSession.classStatus !== 'CANCELLED');
      const attended = subAtt.filter((a) => a.status === 'PRESENT' || a.status === 'LATE').length;
      const held = heldSessions.length;
      const pct = held > 0 ? Math.round((attended / held) * 1000) / 10 : null;
      return {
        subjectId: sub.id,
        subjectName: sub.name,
        subjectNameBn: sub.nameBn,
        scheduled: publishedSessions.filter((s) => s.subjectId === sub.id).length,
        held,
        attended,
        missed: Math.max(0, held - attended),
        percentage: pct,
      };
    });

    return NextResponse.json({
      role: 'STUDENT',
      student,
      subjects,
      todaySessions: publishedSessions.filter((s) => s.sessionDate >= todayStart && s.sessionDate < todayEnd),
      upcomingSessions: publishedSessions.filter((s) => s.sessionDate >= todayStart),
      allPublishedSessions: publishedSessions,
      completedSessionsToday: publishedSessions.filter(
        (s) =>
          s.classStatus === 'COMPLETED' &&
          s.sessionDate >= todayStart &&
          s.sessionDate < todayEnd &&
          !submittedFeedbackSessionIds.has(s.id)
      ),
      learningFeedbacks,
      completedClassHistory: publishedSessions
        .filter((s) => s.classStatus === 'COMPLETED')
        .sort((a, b) => new Date(b.sessionDate).getTime() - new Date(a.sessionDate).getTime()),
      subjectAttendance,
      recentAttendances: attendances,
      understandings,
      assignments: formattedAssignments,
      subjectLearningProgress,
      overallLearningPct,
      questions,
      publishedResults: results,
      materials,
      speakingVideos,
      leaveApplications: leaveApps,
      catchUpClasses,
      missingDocs,
      documents: studentDocs,
      notices,
      unreadNotifications: unreadNotifs,
    });
  }

  // Staff / Admin / Coordinator / Teacher / Residential Dashboard
  const sp = req.nextUrl.searchParams;
  const cycleFilter = sp.get('cycle')?.trim() || '';
  const batchIdFilter = sp.get('batchId')?.trim() || '';
  const rollPrefixRaw = sp.get('rollPrefix')?.trim() || '';
  const rollPrefixFilter = rollPrefixRaw.replace(/[০-৯]/g, (ch) => String('০১২৩৪৫৬৭৮৯'.indexOf(ch)));
  const trackGroupFilter = sp.get('trackGroup')?.trim() || '';
  const levelFilter = sp.get('level')?.trim() || '';
  const dawahGroupFilter = sp.get('dawahGroup')?.trim() || '';
  const { prismaDateFilter } = parseDateRangeBounds(sp.get('from'), sp.get('to'));
  const sessionWindowFilter = prismaDateFilter || { gte: todayStart, lt: todayEnd };

  const allBatchesRaw = await prisma.batch.findMany({
    include: { _count: { select: { students: true, sessions: true } } },
    orderBy: { batchNumber: 'desc' },
  });

  const batches = allBatchesRaw.map((b) => ({
    ...b,
    cycleLabel: b.cycleLabel || inferCycleLabel(b.name),
  }));

  const availableCycles = Array.from(new Set(batches.map((b) => b.cycleLabel).filter(Boolean)));

  const matchedBatches = batches.filter((b) => {
    if (batchIdFilter && b.id !== batchIdFilter) return false;
    if (cycleFilter && b.cycleLabel !== cycleFilter) return false;
    return true;
  });
  const hasBatchScope = Boolean(batchIdFilter || cycleFilter);
  const scopedBatchIds = matchedBatches.map((b) => b.id);

  const studentWhere: any = { status: 'ACTIVE' };
  if (hasBatchScope) studentWhere.batchId = { in: scopedBatchIds };
  if (rollPrefixFilter) studentWhere.studentIdNumber = { startsWith: rollPrefixFilter };
  if (trackGroupFilter) studentWhere.trackGroup = trackGroupFilter;
  if (levelFilter) studentWhere.level = levelFilter;
  if (dawahGroupFilter === 'ALEM') studentWhere.educationBackground = { in: ['ALIYA', 'QAWMI'] };
  else if (dawahGroupFilter === 'GENERAL') studentWhere.educationBackground = 'GENERAL';

  const sessionBatchScope = hasBatchScope ? { batchId: { in: scopedBatchIds } } : {};

  let teacherScopeSubjectIds: string[] = [];
  if (user.role === 'TEACHER') {
    const [tAssigns, tSessions] = await Promise.all([
      prisma.teacherAssignment.findMany({ where: { teacherUserId: user.id }, select: { subjectId: true } }),
      prisma.classSession.findMany({ where: { teacherUserId: user.id }, select: { subjectId: true } }),
    ]);
    teacherScopeSubjectIds = Array.from(new Set([...tAssigns, ...tSessions].map((x) => x.subjectId)));
  }
  const teacherQuestionScope =
    user.role === 'TEACHER'
      ? teacherScopeSubjectIds.length > 0
        ? { OR: [{ assignedTeacherId: user.id }, { assignedTeacherId: null, subjectId: { in: teacherScopeSubjectIds } }] }
        : { assignedTeacherId: user.id }
      : {};

  const [
    totalStudents,
    totalTeachers,
    todaySessions,
    allSessionsCount,
    completedSessionsCount,
    pendingRoutineApprovals,
    pendingResultApprovals,
    openQuestions,
    overdueQuestions,
    answeredQuestions,
    allUnderstandings,
    speakingVideosPending,
    speakingVideosTotal,
    activeNotices,
    maintenancePending,
    pendingLeaves,
    rooms,
    seats,
    unreadNotifs,
    allActiveStudentsForBreakdown,
  ] = await Promise.all([
    prisma.student.count({ where: studentWhere }),
    prisma.teacherProfile.count(),
    prisma.classSession.findMany({
      where: {
        sessionDate: sessionWindowFilter,
        ...sessionBatchScope,
        ...(user.role === 'TEACHER' ? { teacherUserId: user.id } : {}),
      },
      include: { batch: true, subject: true, teacherUser: { select: { fullName: true } }, topic: true },
      orderBy: { startTime: 'asc' },
    }),
    prisma.classSession.count({
      where: {
        classStatus: { not: 'CANCELLED' },
        ...sessionBatchScope,
        ...(prismaDateFilter ? { sessionDate: prismaDateFilter } : {}),
        ...(user.role === 'TEACHER' ? { teacherUserId: user.id } : {}),
      },
    }),
    prisma.classSession.count({
      where: {
        classStatus: 'COMPLETED',
        ...sessionBatchScope,
        ...(prismaDateFilter ? { sessionDate: prismaDateFilter } : {}),
        ...(user.role === 'TEACHER' ? { teacherUserId: user.id } : {}),
      },
    }),
    prisma.classSession.count({
      where: {
        approvalStatus: { in: ['DRAFT', 'STEP1_APPROVED'] },
        ...sessionBatchScope,
        ...(prismaDateFilter ? { sessionDate: prismaDateFilter } : {}),
      },
    }),
    prisma.examResult.count({
      where: {
        approvalStatus: { in: ['DRAFT', 'APPROVED_FOR_PUBLICATION'] },
        student: studentWhere,
        ...(prismaDateFilter ? { createdAt: prismaDateFilter } : {}),
      },
    }),
    prisma.studentQuestion.count({
      where: {
        status: { in: ['SUBMITTED', 'AWAITING_TEACHER', 'FOLLOW_UP_REQUIRED', 'REOPENED'] },
        student: studentWhere,
        ...(prismaDateFilter ? { createdAt: prismaDateFilter } : {}),
        ...teacherQuestionScope,
      },
    }),
    prisma.studentQuestion.count({
      where: {
        status: { in: ['SUBMITTED', 'AWAITING_TEACHER', 'REOPENED'] },
        createdAt: prismaDateFilter || { lt: overdueCutoff },
        student: studentWhere,
        ...teacherQuestionScope,
      },
    }),
    prisma.studentQuestion.count({
      where: {
        status: { in: ['ANSWERED', 'RESOLVED'] },
        student: studentWhere,
        ...(prismaDateFilter ? { createdAt: prismaDateFilter } : {}),
        ...teacherQuestionScope,
      },
    }),
    prisma.subjectUnderstandingRecord.findMany({
      where: {
        student: studentWhere,
        ...(prismaDateFilter ? { lastUpdatedAt: prismaDateFilter } : {}),
      },
      include: { subject: true, student: { include: { user: { select: { fullName: true } }, batch: true } } },
    }),
    prisma.speakingVideoSubmission.count({
      where: {
        status: { in: ['SUBMITTED', 'UNDER_REVIEW'] },
        student: studentWhere,
        ...(prismaDateFilter ? { submittedAt: prismaDateFilter } : {}),
      },
    }),
    prisma.speakingVideoSubmission.count({
      where: {
        student: studentWhere,
        ...(prismaDateFilter ? { submittedAt: prismaDateFilter } : {}),
      },
    }),
    prisma.notice.findMany({
      where: { status: 'PUBLISHED', OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] },
      orderBy: { publishAt: 'desc' },
      take: 10,
    }),
    prisma.maintenanceRequest.count({ where: { status: { not: 'COMPLETED' } } }),
    prisma.leaveApplication.count({
      where: {
        status: 'PENDING',
        student: studentWhere,
        ...(prismaDateFilter ? { createdAt: prismaDateFilter } : {}),
      },
    }),
    prisma.residentialRoom.count(),
    prisma.residentialSeat.findMany(),
    prisma.notification.count({ where: { userId: user.id, isRead: false } }),
    prisma.student.findMany({
      where: {
        status: 'ACTIVE',
        ...(hasBatchScope ? { batchId: { in: scopedBatchIds } } : {}),
      },
      select: {
        batchId: true,
        studentIdNumber: true,
        trackGroup: true,
        level: true,
        educationBackground: true,
        batch: { select: { name: true, cycleLabel: true } },
      },
    }),
  ]);

  // Subject-wise understanding averages (exclude missing rather than treating as 0% - Section 9.8)
  const subjects = await prisma.subject.findMany({ where: { isActive: true } });
  const subjectUnderstandingSummary = subjects.map((sub) => {
    const records = allUnderstandings.filter((u) => u.subjectId === sub.id);
    const avg = records.length > 0 ? Math.round((records.reduce((sum, r) => sum + r.understandingPercentage, 0) / records.length) * 10) / 10 : null;
    const lowCount = records.filter((r) => r.understandingPercentage < lowThreshold).length;
    return {
      subjectId: sub.id,
      subjectName: sub.name,
      subjectNameBn: sub.nameBn,
      responsesCount: records.length,
      averagePercent: avg,
      lowCount,
    };
  });

  const [attTotal, attPresent, todayAttRecords, speakingVideosEvaluated, speakingVideoStudentRows] = await Promise.all([
    prisma.attendanceRecord.count({
      where: {
        student: studentWhere,
        ...(prismaDateFilter ? { classSession: { sessionDate: prismaDateFilter } } : {}),
      },
    }),
    prisma.attendanceRecord.count({
      where: {
        status: { in: ['PRESENT', 'LATE'] },
        student: studentWhere,
        ...(prismaDateFilter ? { classSession: { sessionDate: prismaDateFilter } } : {}),
      },
    }),
    prisma.attendanceRecord.findMany({
      where: {
        student: studentWhere,
        classSession: { sessionDate: sessionWindowFilter, classStatus: { not: 'CANCELLED' } },
      },
      select: { status: true, remarks: true },
    }),
    prisma.speakingVideoSubmission.count({
      where: {
        status: 'EVALUATED',
        student: studentWhere,
        ...(prismaDateFilter ? { submittedAt: prismaDateFilter } : {}),
      },
    }),
    prisma.speakingVideoSubmission.findMany({
      where: {
        student: studentWhere,
        ...(prismaDateFilter ? { submittedAt: prismaDateFilter } : {}),
      },
      select: { studentId: true },
      distinct: ['studentId'],
    }),
  ]);
  const overallAttendanceRate = attTotal > 0 ? Math.round((attPresent / attTotal) * 1000) / 10 : 0;

  const nonCancelledTodaySessions = todaySessions.filter((s) => s.classStatus !== 'CANCELLED');
  const todayCompletedSessions = nonCancelledTodaySessions.filter((s) => s.classStatus === 'COMPLETED').length;
  const todayRemainingSessions = nonCancelledTodaySessions.filter((s) => s.classStatus !== 'COMPLETED').length;

  const sickRegex = /(অসুস্থ|জ্বর|চিকিৎসা|ডাক্তার|sick|ill|fever|medical|hospital)/i;
  const todayAttendance = {
    present: todayAttRecords.filter((r) => r.status === 'PRESENT').length,
    late: todayAttRecords.filter((r) => r.status === 'LATE').length,
    absent: todayAttRecords.filter((r) => r.status === 'ABSENT').length,
    excused: todayAttRecords.filter((r) => r.status === 'EXCUSED').length,
    sick: todayAttRecords.filter((r) => r.status === 'EXCUSED' && sickRegex.test(r.remarks || '')).length,
  };

  const speakingSubmittedStudents = speakingVideoStudentRows.length;
  const speakingProgress = {
    totalStudents,
    submittedStudents: speakingSubmittedStudents,
    totalVideos: speakingVideosTotal,
    evaluatedCount: speakingVideosEvaluated,
    pendingReviewCount: speakingVideosPending,
    submissionPercent: totalStudents > 0 ? Math.round((speakingSubmittedStudents / totalStudents) * 100) : 0,
    evaluatedPercent: speakingVideosTotal > 0 ? Math.round((speakingVideosEvaluated / speakingVideosTotal) * 100) : 0,
  };

  // Breakdown counts per active batch cycle (e.g. "39-41", "42-44")
  const cycleBreakdownMap = new Map<
    string,
    {
      cycle: string;
      total: number;
      creativeA: number;
      creativeB: number;
      business: number;
      common: number;
      level1: number;
      level2: number;
      dawahAlem: number;
      dawahGeneral: number;
      rollBatchCounts: Record<string, number>;
    }
  >();

  for (const st of allActiveStudentsForBreakdown) {
    const cyc = st.batch?.cycleLabel || inferCycleLabel(st.batch?.name || '');
    const row = cycleBreakdownMap.get(cyc) || {
      cycle: cyc,
      total: 0,
      creativeA: 0,
      creativeB: 0,
      business: 0,
      common: 0,
      level1: 0,
      level2: 0,
      dawahAlem: 0,
      dawahGeneral: 0,
      rollBatchCounts: {},
    };
    row.total += 1;
    const rb = inferRollBatchNumber(st.studentIdNumber);
    if (rb) {
      row.rollBatchCounts[rb] = (row.rollBatchCounts[rb] || 0) + 1;
    }
    if (st.trackGroup === 'CREATIVE_A') row.creativeA += 1;
    else if (st.trackGroup === 'CREATIVE_B') row.creativeB += 1;
    else if (st.trackGroup === 'BUSINESS') row.business += 1;
    else row.common += 1;

    if (st.level === 'LEVEL_2') row.level2 += 1;
    else row.level1 += 1;

    if (getDawahGroupKey(st.educationBackground) === 'ALEM') row.dawahAlem += 1;
    else row.dawahGeneral += 1;

    cycleBreakdownMap.set(cyc, row);
  }

  const cycleBreakdowns = Array.from(cycleBreakdownMap.values()).map((row) => ({
    ...row,
    rollBatches: Object.entries(row.rollBatchCounts)
      .map(([batchNumber, count]) => ({ batchNumber, count }))
      .sort((a, b) => Number(a.batchNumber) - Number(b.batchNumber)),
  }));

  const rollPrefixesByBatch = new Map<string, Set<string>>();
  for (const st of allActiveStudentsForBreakdown) {
    const rb = inferRollBatchNumber(st.studentIdNumber);
    if (rb) {
      if (!rollPrefixesByBatch.has(st.batchId)) rollPrefixesByBatch.set(st.batchId, new Set());
      rollPrefixesByBatch.get(st.batchId)!.add(rb);
    }
  }
  const constituentBatchCount = (b: any) => Math.max(1, rollPrefixesByBatch.get(b.id)?.size || 0);

  const teacherExtra =
    user.role === 'TEACHER'
      ? await (async () => {
          const [teacherProfile, teacherRecentQuestions, teacherAllSessions, teacherNotifications, allSubjects] = await Promise.all([
            prisma.teacherProfile.findUnique({
              where: { userId: user.id },
              include: {
                user: {
                  select: {
                    id: true,
                    loginId: true,
                    fullName: true,
                    email: true,
                    phone: true,
                    teacherAssignments: { include: { batch: true, subject: true } },
                    teacherAttendances: { orderBy: { date: 'desc' }, take: 10 },
                    taughtSessions: {
                      where: { classStatus: { not: 'CANCELLED' } },
                      select: { id: true, classStatus: true, batchId: true },
                    },
                  },
                },
              },
            }),
            prisma.studentQuestion.findMany({
              where: teacherQuestionScope,
              select: { subjectId: true, status: true, unclearPart: true, subject: { select: { name: true, nameBn: true } } },
              orderBy: { createdAt: 'desc' },
              take: 100,
            }),
            prisma.classSession.findMany({
              where: {
                teacherUserId: user.id,
                classStatus: { not: 'CANCELLED' },
                ...(prismaDateFilter ? { sessionDate: prismaDateFilter } : {}),
              },
              include: { batch: true, subject: true, topic: true },
              orderBy: [{ sessionDate: 'asc' }, { startTime: 'asc' }],
            }),
            prisma.notification.findMany({
              where: { userId: user.id },
              orderBy: { createdAt: 'desc' },
              take: 10,
            }),
            prisma.subject.findMany({ where: { isActive: true }, orderBy: { name: 'asc' } }),
          ]);
          const assignedBatchIds = Array.from(
            new Set([
              ...(teacherProfile?.user?.teacherAssignments || []).map((a) => a.batchId),
              ...teacherAllSessions.map((s) => s.batchId),
            ])
          );
          const assignedStudentsCount =
            assignedBatchIds.length > 0
              ? await prisma.student.count({ where: { batchId: { in: assignedBatchIds }, status: 'ACTIVE' } })
              : await prisma.student.count({ where: { status: 'ACTIVE' } });
          const assignedSubjectIds = new Set(
            (teacherProfile?.user?.teacherAssignments || []).map((a) => a.subjectId)
          );
          const relevantRecords =
            assignedSubjectIds.size > 0
              ? allUnderstandings.filter((u) => assignedSubjectIds.has(u.subjectId))
              : allUnderstandings;
          const totalRec = relevantRecords.length;
          const buckets = {
            high: relevantRecords.filter((u) => u.understandingPercentage >= 81).length,
            good: relevantRecords.filter((u) => u.understandingPercentage >= 61 && u.understandingPercentage <= 80).length,
            medium: relevantRecords.filter((u) => u.understandingPercentage >= 41 && u.understandingPercentage <= 60).length,
            low: relevantRecords.filter((u) => u.understandingPercentage <= 40).length,
            total: totalRec,
          };
          const topicCounts = new Map<string, { topic: string; subject: string; count: number }>();
          for (const q of teacherRecentQuestions) {
            const k = `${q.unclearPart}::${q.subject.name}`;
            const cur = topicCounts.get(k) || { topic: q.unclearPart, subject: q.subject.nameBn || q.subject.name, count: 0 };
            cur.count += 1;
            topicCounts.set(k, cur);
          }
          const topConfusedTopics = Array.from(topicCounts.values())
            .sort((a, b) => b.count - a.count)
            .slice(0, 6);
          const teacherUnderstandingNotes = relevantRecords
            .filter((u) => Boolean(u.notes && u.notes.trim()))
            .sort((a, b) => b.lastUpdatedAt.getTime() - a.lastUpdatedAt.getTime())
            .slice(0, 15)
            .map((u) => ({
              id: u.id,
              studentName: u.student?.user?.fullName || '-',
              studentRoll: u.student?.studentIdNumber || '-',
              batchName: u.student?.batch?.name || '-',
              subjectName: u.subject?.nameBn || u.subject?.name || '-',
              percentage: u.understandingPercentage,
              notes: u.notes,
              updatedAt: u.lastUpdatedAt.toISOString(),
            }));
          const assignedBatchSet = new Set(assignedBatchIds);
          const batchScopedUnderstandings =
            assignedBatchSet.size > 0
              ? allUnderstandings.filter((u) => u.student?.batchId && assignedBatchSet.has(u.student.batchId))
              : allUnderstandings;
          const [teacherPendingLeavesCount, teacherAssignmentsCount] = await Promise.all([
            prisma.leaveApplication.count({
              where: {
                status: "PENDING",
                ...(assignedBatchIds.length > 0 ? { batchId: { in: assignedBatchIds } } : {}),
              },
            }),
            prisma.assignment.count({
              where: {
                OR: [
                  { createdById: user.id },
                  ...(assignedBatchIds.length > 0 && assignedSubjectIds.size > 0
                    ? [{ batchId: { in: assignedBatchIds }, subjectId: { in: Array.from(assignedSubjectIds) } }]
                    : []),
                ],
              },
            }),
          ]);
          const teacherSubjectSummaries = allSubjects.map((sub) => {
            const subUnderstandings = batchScopedUnderstandings.filter((u) => u.subjectId === sub.id);
            const avgPct =
              subUnderstandings.length > 0
                ? Math.round((subUnderstandings.reduce((acc, u) => acc + u.understandingPercentage, 0) / subUnderstandings.length) * 10) / 10
                : null;
            const subQuestions = teacherRecentQuestions.filter((q) => q.subjectId === sub.id);
            const subClasses = teacherAllSessions.filter((s) => s.subjectId === sub.id).length;
            return {
              subjectId: sub.id,
              name: sub.name,
              nameBn: sub.nameBn,
              avgUnderstandingPct: avgPct,
              understandingCount: subUnderstandings.length,
              questionsCount: subQuestions.length,
              classesCount: subClasses,
            };
          });
          const completedTeacherSessions = teacherAllSessions
            .filter((s) => s.classStatus === 'COMPLETED')
            .sort((a, b) => new Date(b.sessionDate).getTime() - new Date(a.sessionDate).getTime());
          return {
            teacherProfile,
            assignedStudentsCount,
            teacherSessions: teacherAllSessions,
            teacherCompletedCount: completedTeacherSessions.length,
            teacherCompletedHistory: completedTeacherSessions,
            teacherNotifications,
            teacherSubjectSummaries,
            understandingDistribution: buckets,
            topConfusedTopics,
            teacherUnderstandingNotes,
            teacherPendingLeavesCount,
            teacherAssignmentsCount,
            teacherBelowThresholdCount: relevantRecords.filter((u) => u.understandingPercentage < lowThreshold).length,
          };
        })()
      : null;

  return NextResponse.json({
    role: user.role,
    thresholds: { lowUnderstandingThreshold: lowThreshold, overdueHours },
    cycles: availableCycles,
    cycleBreakdowns,
    ...(teacherExtra || {}),
    kpis: {
      activeBatches: matchedBatches
        .filter((b) => b.status === 'ONGOING' || b.status === 'PLANNED')
        .reduce((sum, b) => sum + constituentBatchCount(b), 0),
      totalBatches: matchedBatches.reduce((sum, b) => sum + constituentBatchCount(b), 0),
      totalStudents,
      totalTeachers,
      totalSessions: allSessionsCount,
      completedSessions: completedSessionsCount,
      remainingSessions: Math.max(0, allSessionsCount - completedSessionsCount),
      todaySessionsTotal: nonCancelledTodaySessions.length,
      todayCompletedSessions,
      todayRemainingSessions,
      todayAttendance,
      overallAttendanceRate,
      pendingRoutineApprovals,
      pendingResultApprovals,
      openQuestions,
      overdueQuestions,
      answeredQuestions,
      speakingVideosPending,
      speakingVideosTotal,
      speakingVideosEvaluated,
      speakingProgress,
      maintenancePending,
      pendingLeaves,
      totalRooms: rooms,
      totalSeats: seats.length,
      occupiedSeats: seats.filter((s) => s.status === 'ASSIGNED').length,
    },
    batches,
    todaySessions,
    subjectUnderstandingSummary,
    notices: activeNotices,
    unreadNotifications: unreadNotifs,
  });
}
