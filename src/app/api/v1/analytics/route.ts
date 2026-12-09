import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireRole, ROLES } from '@/lib/auth';
import { getSystemThreshold } from '@/lib/audit';
import { parseDateRangeBounds } from '@/lib/date-range';
import { getDawahGroupKey, inferRollBatchNumber } from '@/lib/group-labels';
import { getMissingRequiredDocs } from '@/lib/student-documents';

export async function GET(req: NextRequest) {
  const { user, error } = await requireRole(req, [
    ROLES.SUPER_ADMIN,
    ROLES.ADMIN,
    ROLES.COORDINATOR,
  ]);
  if (error || !user) return error;

  const lowThreshold = await getSystemThreshold('LOW_UNDERSTANDING_THRESHOLD', 50);
  const sp = req.nextUrl.searchParams;
  const { prismaDateFilter } = parseDateRangeBounds(sp.get('from'), sp.get('to'));

  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const todayEnd = new Date(todayStart.getTime() + 86400000);

  const [
    students,
    teachersCount,
    sessions,
    attendances,
    understandings,
    subjects,
    questions,
    speakingVideos,
    seats,
    leaveApps,
    examsCount,
    publishedResultsCount,
  ] = await Promise.all([
    prisma.student.findMany({
      where: { status: 'ACTIVE' },
      include: {
        documents: { where: { isArchived: false }, select: { docType: true, isArchived: true } },
        understandings: { select: { understandingPercentage: true } },
        attendances: {
          where: prismaDateFilter ? { classSession: { sessionDate: prismaDateFilter } } : undefined,
          select: { status: true },
        },
      },
    }),
    prisma.teacherProfile.count({ where: { employmentStatus: 'ACTIVE' } }),
    prisma.classSession.findMany({
      where: prismaDateFilter ? { sessionDate: prismaDateFilter } : undefined,
      select: { id: true, sessionDate: true, classStatus: true, approvalStatus: true },
    }),
    prisma.attendanceRecord.findMany({
      where: prismaDateFilter ? { classSession: { sessionDate: prismaDateFilter } } : undefined,
      select: { status: true, studentId: true },
    }),
    prisma.subjectUnderstandingRecord.findMany({
      where: prismaDateFilter ? { lastUpdatedAt: prismaDateFilter } : undefined,
      select: { subjectId: true, understandingPercentage: true, studentId: true },
    }),
    prisma.subject.findMany({
      where: { isActive: true },
      select: { id: true, name: true, nameBn: true },
      orderBy: { name: 'asc' },
    }),
    prisma.studentQuestion.findMany({
      where: prismaDateFilter ? { createdAt: prismaDateFilter } : undefined,
      select: { id: true, status: true, isOverdue: true },
    }),
    prisma.speakingVideoSubmission.findMany({
      where: prismaDateFilter ? { submittedAt: prismaDateFilter } : undefined,
      select: { id: true, studentId: true, status: true },
    }),
    prisma.residentialSeat.findMany({
      select: { id: true, status: true },
    }),
    prisma.leaveApplication.findMany({
      where: prismaDateFilter ? { createdAt: prismaDateFilter } : undefined,
      select: { id: true, status: true },
    }),
    prisma.examination.count(),
    prisma.examResult.count({ where: { approvalStatus: 'PUBLISHED' } }),
  ]);

  // 1. Enrollment & Batch/Group Breakdown
  const totalStudents = students.length;
  const registeredCount = students.filter((s) => s.isRegistered).length;
  const unregisteredCount = Math.max(0, totalStudents - registeredCount);

  const rollBatchMap = new Map<string, number>();
  let creativeA = 0;
  let creativeB = 0;
  let business = 0;
  let level1 = 0;
  let level2 = 0;
  let dawahAlem = 0;
  let dawahGeneral = 0;
  let docsCompleteCount = 0;
  let docsMissingCount = 0;
  let lowAttendanceStudentsCount = 0;

  for (const st of students) {
    const rb = inferRollBatchNumber(st.studentIdNumber) || 'Other';
    rollBatchMap.set(rb, (rollBatchMap.get(rb) || 0) + 1);

    if (st.trackGroup === 'CREATIVE_A') creativeA += 1;
    else if (st.trackGroup === 'CREATIVE_B') creativeB += 1;
    else if (st.trackGroup === 'BUSINESS') business += 1;

    if (st.level === 'LEVEL_2') level2 += 1;
    else level1 += 1;

    if (getDawahGroupKey(st.educationBackground) === 'ALEM') dawahAlem += 1;
    else dawahGeneral += 1;

    const missing = getMissingRequiredDocs(
      st.documents || [],
      Boolean(st.photoUrl),
      Boolean(st.nidNumber?.trim() || st.birthCertNumber?.trim())
    );
    if (missing.length === 0) docsCompleteCount += 1;
    else docsMissingCount += 1;

    if (st.attendances.length > 0) {
      const pres = st.attendances.filter((a) => a.status === 'PRESENT' || a.status === 'LATE').length;
      if ((pres / st.attendances.length) * 100 < 75) lowAttendanceStudentsCount += 1;
    }
  }

  const rollBatches = Array.from(rollBatchMap.entries())
    .map(([batchNumber, count]) => ({ batchNumber, label: `SBMC ${batchNumber}`, count }))
    .sort((a, b) => a.batchNumber.localeCompare(b.batchNumber));

  // 2. Attendance Breakdown
  const totalAttRecords = attendances.length;
  const presentCount = attendances.filter((a) => a.status === 'PRESENT').length;
  const lateCount = attendances.filter((a) => a.status === 'LATE').length;
  const absentCount = attendances.filter((a) => a.status === 'ABSENT').length;
  const excusedCount = attendances.filter((a) => a.status === 'EXCUSED' || a.status === 'APPROVED_LEAVE').length;
  const overallAttendanceRate =
    totalAttRecords > 0 ? Math.round(((presentCount + lateCount) / totalAttRecords) * 1000) / 10 : 0;

  const todaySessions = sessions.filter((s) => s.sessionDate >= todayStart && s.sessionDate < todayEnd);
  const todayCompletedSessions = todaySessions.filter((s) => s.classStatus === 'COMPLETED').length;
  const todayRemainingSessions = Math.max(0, todaySessions.length - todayCompletedSessions);

  // 3. Subject Understanding Analytics
  const subjectChart = subjects
    .map((sub) => {
      const recs = understandings.filter((u) => u.subjectId === sub.id);
      if (recs.length === 0) return null;
      const avg = Math.round((recs.reduce((sum, r) => sum + r.understandingPercentage, 0) / recs.length) * 10) / 10;
      return {
        subjectId: sub.id,
        name: sub.nameBn || sub.name,
        understanding: avg,
        responsesCount: recs.length,
      };
    })
    .filter(Boolean);

  const overallUnderstandingAvg =
    understandings.length > 0
      ? Math.round((understandings.reduce((s, u) => s + u.understandingPercentage, 0) / understandings.length) * 10) / 10
      : 0;
  const lowUnderstandingStudentIds = new Set(
    understandings.filter((u) => u.understandingPercentage < lowThreshold).map((u) => u.studentId)
  );

  // 4. Questions & Support
  const totalQuestions = questions.length;
  const resolvedQuestions = questions.filter((q) => q.status === 'RESOLVED' || q.status === 'ANSWERED').length;
  const openQuestions = questions.filter((q) => q.status !== 'RESOLVED').length;
  const overdueQuestions = questions.filter((q) => q.status !== 'RESOLVED' && q.isOverdue).length;
  const questionResolutionRate =
    totalQuestions > 0 ? Math.round((resolvedQuestions / totalQuestions) * 1000) / 10 : 0;

  // 5. Speaking Videos
  const speakingSubmittedIds = new Set(speakingVideos.map((v) => v.studentId));
  const speakingEvaluatedCount = speakingVideos.filter((v) => v.status === 'EVALUATED').length;
  const speakingSubmissionRate =
    totalStudents > 0 ? Math.round((speakingSubmittedIds.size / totalStudents) * 1000) / 10 : 0;

  // 6. Residential Hostel & Leave
  const activeSeats = seats.filter((s) => s.status !== 'UNUSABLE');
  const occupiedSeats = activeSeats.filter((s) => s.status === 'ASSIGNED').length;
  const hostelOccupancyRate =
    activeSeats.length > 0 ? Math.round((occupiedSeats / activeSeats.length) * 1000) / 10 : 0;
  const pendingLeaves = leaveApps.filter((l) => l.status === 'PENDING').length;
  const approvedLeaves = leaveApps.filter((l) => l.status === 'APPROVED').length;

  return NextResponse.json({
    overview: {
      totalStudents,
      registeredCount,
      unregisteredCount,
      teachersCount,
      overallAttendanceRate,
      overallUnderstandingAvg,
      questionResolutionRate,
      speakingSubmissionRate,
      hostelOccupancyRate,
      docsCompletionRate: totalStudents > 0 ? Math.round((docsCompleteCount / totalStudents) * 1000) / 10 : 0,
    },
    attendance: {
      totalRecords: totalAttRecords,
      presentCount,
      lateCount,
      absentCount,
      excusedCount,
      todayTotalSessions: todaySessions.length,
      todayCompletedSessions,
      todayRemainingSessions,
      lowAttendanceStudentsCount,
    },
    groups: {
      rollBatches,
      tracks: [
        { key: 'CREATIVE_A', label: 'Creative A', count: creativeA },
        { key: 'CREATIVE_B', label: 'Creative B', count: creativeB },
        { key: 'BUSINESS', label: 'Business', count: business },
      ],
      englishLevels: [
        { key: 'LEVEL_1', label: 'English Level 1', count: level1 },
        { key: 'LEVEL_2', label: 'English Level 2', count: level2 },
      ],
      dawah: [
        { key: 'ALEM', label: 'Dawah (Alem)', count: dawahAlem },
        { key: 'GENERAL', label: 'Dawah (General)', count: dawahGeneral },
      ],
    },
    documents: {
      completeCount: docsCompleteCount,
      missingCount: docsMissingCount,
    },
    understanding: {
      averagePercent: overallUnderstandingAvg,
      responsesCount: understandings.length,
      lowUnderstandingStudentsCount: lowUnderstandingStudentIds.size,
      lowThreshold,
      subjectChart,
    },
    questions: {
      totalQuestions,
      openQuestions,
      overdueQuestions,
      resolvedQuestions,
      resolutionRate: questionResolutionRate,
    },
    speaking: {
      submittedStudents: speakingSubmittedIds.size,
      totalSubmissions: speakingVideos.length,
      evaluatedCount: speakingEvaluatedCount,
      submissionRate: speakingSubmissionRate,
    },
    residential: {
      totalSeats: activeSeats.length,
      occupiedSeats,
      availableSeats: Math.max(0, activeSeats.length - occupiedSeats),
      occupancyRate: hostelOccupancyRate,
    },
    leaveAndExams: {
      totalLeaves: leaveApps.length,
      pendingLeaves,
      approvedLeaves,
      examsCount,
      publishedResultsCount,
    },
  });
}
