import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireRole, ROLES } from '@/lib/auth';
import { generateUniqueQrToken, verifyRotatingQrToken } from '@/lib/qr-crypto';
import { logAudit } from '@/lib/audit';
import { ExportFormat, generateExportBuffer } from '@/lib/export-engine';
import {
  buildSessionStudentWhere,
  doesStudentMatchSession,
  formatSessionAudienceLabel,
  inferRollBatchNumber,
} from '@/lib/group-labels';

export async function GET(req: NextRequest) {
  const { user, error } = await requireRole(req, [
    ROLES.SUPER_ADMIN,
    ROLES.ADMIN,
    ROLES.COORDINATOR,
    ROLES.TEACHER,
    ROLES.STUDENT,
  ]);
  if (error || !user) return error;

  const view = req.nextUrl.searchParams.get('view');
  if (view === 'daily') {
    if (user.role === 'STUDENT') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    const sp = req.nextUrl.searchParams;
    const allDates = sp.get('allDates') === '1' || sp.get('date') === 'ALL';
    const rawDate = !allDates && sp.get('date') ? sp.get('date')! : new Date().toISOString().slice(0, 10);
    const dayStart = new Date(`${rawDate}T00:00:00`);
    const validStart = isNaN(dayStart.getTime()) ? new Date(new Date().setHours(0, 0, 0, 0)) : dayStart;
    const dayEnd = new Date(validStart.getTime() + 86400000);

    const batchId = sp.get('batchId')?.trim() || '';
    const rollPrefixRaw = sp.get('rollPrefix')?.trim() || '';
    const rollPrefix = rollPrefixRaw.replace(/[০-৯]/g, (ch) => String('০১২৩৪৫৬৭৮৯'.indexOf(ch)));
    const trackGroup = sp.get('trackGroup')?.trim() || '';
    const level = sp.get('level')?.trim() || '';
    const dawahGroup = sp.get('dawahGroup')?.trim() || '';
    const statusFilter = sp.get('status')?.trim() || '';
    const filterSessionId = sp.get('sessionId')?.trim() || '';
    const search = sp.get('search')?.trim() || '';

    const studentWhere: any = { status: { in: ['ACTIVE', 'COMPLETED'] } };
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

    const [sessions, students, approvedLeaves] = await Promise.all([
      prisma.classSession.findMany({
        where: {
          ...(allDates ? {} : { sessionDate: { gte: validStart, lt: dayEnd } }),
          approvalStatus: 'PUBLISHED',
          classStatus: { not: 'CANCELLED' },
          ...(batchId ? { batchId } : {}),
        },
        include: {
          batch: { select: { id: true, name: true, code: true } },
          subject: { select: { id: true, name: true, nameBn: true } },
          topic: { select: { id: true, title: true, titleBn: true } },
          teacherUser: { select: { id: true, fullName: true } },
          attendances: true,
        },
        orderBy: [{ sessionDate: 'desc' }, { startTime: 'asc' }],
      }),
      prisma.student.findMany({
        where: studentWhere,
        include: {
          user: { select: { fullName: true, phone: true } },
          batch: { select: { id: true, name: true } },
        },
        orderBy: { studentIdNumber: 'asc' },
      }),
      prisma.leaveApplication.findMany({
        where: {
          status: 'APPROVED',
          startDate: { lt: dayEnd },
          endDate: { gte: validStart },
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const leaveByStudent = new Map<string, (typeof approvedLeaves)[number]>();
    for (const lv of approvedLeaves) {
      if (!leaveByStudent.has(lv.studentId)) leaveByStudent.set(lv.studentId, lv);
    }

    const activeSessionIds = filterSessionId
      ? [filterSessionId]
      : sessions.map((s) => s.id);
    const activeSessionsMap = new Map(sessions.map((s) => [s.id, s]));
    const selectedSessObj = filterSessionId ? activeSessionsMap.get(filterSessionId) || null : null;
    const targetStudents = selectedSessObj
      ? students.filter((st) => doesStudentMatchSession(st, selectedSessObj))
      : students;
    const sickRegex = /(অসুস্থ|জ্বর|চিকিৎসা|ডাক্তার|sick|ill|fever|medical|hospital)/i;

    const allDetails = targetStudents.map((st) => {
      const relevantRecs = activeSessionIds
        .map((sid) => {
          const sess = activeSessionsMap.get(sid);
          return sess?.attendances.find((a) => a.studentId === st.id) || null;
        })
        .filter((r): r is NonNullable<typeof r> => Boolean(r));

      const leave = leaveByStudent.get(st.id) || null;
      const latestRec = relevantRecs[relevantRecs.length - 1] || null;
      const remarksCombined = [latestRec?.remarks, leave?.reason].filter(Boolean).join(' • ');
      const isSick = sickRegex.test(remarksCombined);

      let derivedStatus: string = 'NOT_MARKED';
      if (relevantRecs.length > 0) {
        if (relevantRecs.some((r) => r.status === 'PRESENT')) derivedStatus = 'PRESENT';
        else if (relevantRecs.some((r) => r.status === 'LATE')) derivedStatus = 'LATE';
        else if (relevantRecs.some((r) => r.status === 'EXCUSED')) derivedStatus = 'EXCUSED';
        else derivedStatus = 'ABSENT';
      } else if (leave) {
        derivedStatus = 'EXCUSED';
      }

      return {
        id: st.id,
        studentIdNumber: st.studentIdNumber,
        fullName: st.user?.fullName || '-',
        phone: st.user?.phone || null,
        batchId: st.batchId,
        batchName: st.batch?.name || '-',
        rollBatch: inferRollBatchNumber(st.studentIdNumber),
        trackGroup: st.trackGroup,
        level: st.level,
        educationBackground: st.educationBackground,
        attendanceStatus: derivedStatus,
        isSick,
        isOnLeave: Boolean(leave) || derivedStatus === 'EXCUSED',
        leaveType: leave?.leaveType || null,
        reasonText: remarksCombined || null,
        method: latestRec?.method || null,
        markedAt: latestRec?.markedAt || null,
        sessionsAttendedToday: relevantRecs.filter((r) => r.status === 'PRESENT' || r.status === 'LATE').length,
        sessionsMarkedToday: relevantRecs.length,
      };
    });

    const counts = {
      total: allDetails.length,
      present: allDetails.filter((d) => d.attendanceStatus === 'PRESENT').length,
      late: allDetails.filter((d) => d.attendanceStatus === 'LATE').length,
      absent: allDetails.filter((d) => d.attendanceStatus === 'ABSENT').length,
      excused: allDetails.filter((d) => d.attendanceStatus === 'EXCUSED').length,
      sick: allDetails.filter((d) => d.isSick).length,
      onLeave: allDetails.filter((d) => d.isOnLeave && !d.isSick).length,
      notMarked: allDetails.filter((d) => d.attendanceStatus === 'NOT_MARKED').length,
    };

    const filteredDetails = allDetails.filter((row) => {
      if (!statusFilter) return true;
      if (statusFilter === 'SICK') return row.isSick;
      if (statusFilter === 'LEAVE') return row.isOnLeave && !row.isSick;
      return row.attendanceStatus === statusFilter;
    });

    const exportFormat = sp.get('export') as ExportFormat | null;
    if (exportFormat && ['xlsx', 'csv', 'pdf', 'docx'].includes(exportFormat)) {
      if (selectedSessObj) {
        const startFmt = selectedSessObj.actualStartedAt
          ? new Date(selectedSessObj.actualStartedAt).toLocaleTimeString('en-GB', {
              hour: '2-digit',
              minute: '2-digit',
              hour12: false,
              timeZone: 'Asia/Dhaka',
            })
          : null;
        const endFmt = selectedSessObj.actualEndedAt
          ? new Date(selectedSessObj.actualEndedAt).toLocaleTimeString('en-GB', {
              hour: '2-digit',
              minute: '2-digit',
              hour12: false,
              timeZone: 'Asia/Dhaka',
            })
          : null;
        const durationMin =
          selectedSessObj.actualDurationMinutes ??
          (selectedSessObj.actualStartedAt && selectedSessObj.actualEndedAt
            ? Math.max(
                1,
                Math.round(
                  (new Date(selectedSessObj.actualEndedAt).getTime() -
                    new Date(selectedSessObj.actualStartedAt).getTime()) /
                    60000
                )
              )
            : null);
        const dateFmt = new Date(selectedSessObj.sessionDate).toLocaleDateString('en-GB', {
          timeZone: 'Asia/Dhaka',
        });
        const audLabel = formatSessionAudienceLabel(
          selectedSessObj.audience || 'ALL',
          { name: selectedSessObj.batch?.name || '', code: selectedSessObj.batch?.code || '' },
          false
        );
        const classSubtitle = [
          `Group: ${audLabel}`,
          `Teacher: ${selectedSessObj.teacherUser?.fullName || '-'}`,
          `Date: ${dateFmt}`,
          `Lab: ${selectedSessObj.room || 'TBD'}`,
          startFmt ? `Class Time: ${startFmt} - ${endFmt || 'Live'}${durationMin != null ? ` (${durationMin} min)` : ''}` : null,
        ]
          .filter(Boolean)
          .join(' | ');

        const columns = ['Roll', 'Student Name', 'Phone', 'Batch', 'Attendance Status', 'Sick / Leave Reason / Remarks'];
        const rows = filteredDetails.map((r) => [
          r.studentIdNumber,
          r.fullName,
          r.phone || '-',
          r.rollBatch ? `SBMC ${r.rollBatch}` : r.batchName,
          r.isSick ? 'Sick Leave' : r.attendanceStatus,
          r.reasonText || '-',
        ]);
        const exported = await generateExportBuffer({
          title: `${selectedSessObj.subject?.nameBn || selectedSessObj.subject?.name || 'Class'} - Attendance Sheet`,
          subtitle: classSubtitle,
          columns,
          rows,
          format: exportFormat,
        });
        return new NextResponse(new Uint8Array(exported.buffer), {
          headers: {
            'Content-Type': exported.mimeType,
            'Content-Disposition': `attachment; filename="sbmc_class_attendance_${validStart.toISOString().slice(0, 10)}.${exported.extension}"`,
          },
        });
      }

      const tab = sp.get('tab') || 'today';
      const todayKey = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' });
      const targetDateKey = sp.get('date') || todayKey;
      const endDateKey = sp.get('endDate')?.trim() || '';
      const toDhakaKey = (dt: Date) => new Date(dt).toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' });

      const scopedExportSessions = sessions.filter((s) => {
        if (trackGroup && s.audience !== 'ALL' && s.audience !== trackGroup) return false;
        if (
          rollPrefix &&
          s.audience !== 'ALL' &&
          s.audience !== `BATCH_${rollPrefix}` &&
          !['CREATIVE_A', 'CREATIVE_B', 'BUSINESS'].includes(s.audience || '')
        ) {
          return false;
        }
        const sKey = toDhakaKey(s.sessionDate);
        if (tab === 'today') return sKey === todayKey;
        if (tab === 'upcoming') return sKey >= todayKey && s.classStatus !== 'COMPLETED';
        if (tab === 'completed') return s.classStatus === 'COMPLETED';
        if (tab === 'date') {
          if (endDateKey) return sKey >= targetDateKey && sKey <= endDateKey;
          return sKey === targetDateKey;
        }
        return true;
      });

      const columns = ['Lab Number', 'Teacher Name', 'Class Topic', 'Batch / Group', 'Date'];
      const rows = scopedExportSessions.map((s) => {
        const subjectLabel = s.subject?.name || s.subject?.nameBn || '-';
        const topicLabel = s.topic?.title || s.topic?.titleBn || '';
        const classTopic = topicLabel ? `${subjectLabel} — ${topicLabel}` : subjectLabel;
        return [
          s.room || 'TBD',
          s.teacherUser?.fullName || '-',
          classTopic,
          formatSessionAudienceLabel(
            s.audience || 'ALL',
            { name: s.batch?.name || '', code: s.batch?.code || '' },
            false
          ),
          new Date(s.sessionDate).toLocaleDateString('en-GB', { timeZone: 'Asia/Dhaka' }),
        ];
      });
      const dateRangeSubtitle =
        tab === 'date'
          ? `Date: ${targetDateKey}${endDateKey ? ` to ${endDateKey}` : ''}`
          : `Filter: ${tab.toUpperCase()}`;
      const exported = await generateExportBuffer({
        title: `ASSDI SBMC — Class Schedule & Summary`,
        subtitle: dateRangeSubtitle,
        columns,
        rows,
        format: exportFormat,
      });
      return new NextResponse(new Uint8Array(exported.buffer), {
        headers: {
          'Content-Type': exported.mimeType,
          'Content-Disposition': `attachment; filename="sbmc_classes_${tab}_${todayKey}.${exported.extension}"`,
        },
      });
    }

    const sessionSummaries = sessions.map((s) => ({
      id: s.id,
      subjectName: s.subject?.nameBn || s.subject?.name || '-',
      subjectNameEn: s.subject?.name || '-',
      topicTitle: s.topic?.titleBn || s.topic?.title || null,
      topicTitleEn: s.topic?.title || null,
      batchId: s.batchId,
      batchName: s.batch?.name || '-',
      batchCode: s.batch?.code || '-',
      audience: s.audience || 'ALL',
      teacherName: s.teacherUser?.fullName || '-',
      sessionDate: s.sessionDate,
      room: s.room,
      startTime: s.startTime,
      endTime: s.endTime,
      classStatus: s.classStatus,
      approvalStatus: s.approvalStatus,
      actualStartedAt: s.actualStartedAt,
      actualEndedAt: s.actualEndedAt,
      actualDurationMinutes: s.actualDurationMinutes,
      presentCount: s.attendances.filter((a) => a.status === 'PRESENT').length,
      lateCount: s.attendances.filter((a) => a.status === 'LATE').length,
      absentCount: s.attendances.filter((a) => a.status === 'ABSENT').length,
      excusedCount: s.attendances.filter((a) => a.status === 'EXCUSED').length,
    }));

    const blockedStudents = await prisma.student.findMany({
      where: { status: 'ACTIVE', attendanceBlocked: true },
      include: { user: { select: { fullName: true, phone: true } }, batch: { select: { name: true } } },
      orderBy: { attendanceBlockedAt: 'desc' },
    });

    return NextResponse.json({
      date: validStart.toISOString().slice(0, 10),
      blockedStudents,
      sessions: sessionSummaries,
      counts,
      students: filteredDetails,
    });
  }

  const sessionId = req.nextUrl.searchParams.get('sessionId');
  const qrForSession = req.nextUrl.searchParams.get('qrForSession');

  // Generate unique single-use-per-window QR token stored in QrChallenge (never repeats!)
  if (qrForSession) {
    if (user.role === 'STUDENT') {
      return NextResponse.json({ error: 'Students cannot generate attendance QR codes.' }, { status: 403 });
    }
    const session = await prisma.classSession.findUnique({
      where: { id: qrForSession },
      include: { batch: true, subject: true },
    });
    if (!session) return NextResponse.json({ error: 'Class session not found.' }, { status: 404 });
    if (user.role === 'TEACHER' && session.teacherUserId !== user.id) {
      return NextResponse.json({ error: 'You can only generate QR for your own class session.' }, { status: 403 });
    }
    const durationSeconds = Math.min(
      3600,
      Math.max(10, Number(req.nextUrl.searchParams.get('durationSeconds') || 45))
    );
    const qr = generateUniqueQrToken(session.id, durationSeconds);
    await prisma.qrChallenge.create({
      data: {
        classSessionId: session.id,
        token: qr.token,
        expiresAt: qr.expiresAt,
        createdById: user.id,
      },
    });
    return NextResponse.json({
      session,
      token: qr.token,
      expiresAt: qr.expiresAt.toISOString(),
      expiresInSeconds: qr.expiresInSeconds,
      durationSeconds: qr.durationSeconds,
    });
  }

  if (sessionId) {
    if (user.role === 'STUDENT') {
      return NextResponse.json({ error: 'Students cannot view class-wide attendance rosters.' }, { status: 403 });
    }
    const session = await prisma.classSession.findUnique({
      where: { id: sessionId },
      include: { batch: true, subject: true, topic: true, teacherUser: { select: { id: true, fullName: true } } },
    });
    if (!session) return NextResponse.json({ error: 'Session not found.' }, { status: 404 });

    const [students, prevAbsentGroups] = await Promise.all([
      prisma.student.findMany({
        where: buildSessionStudentWhere(session.batchId, session.audience),
        include: {
          user: { select: { fullName: true, phone: true } },
          batch: { select: { id: true, name: true, code: true, cycleLabel: true } },
          attendances: {
            where: { classSessionId: sessionId },
            include: { corrections: { orderBy: { correctedAt: 'desc' } } },
          },
        },
        orderBy: { studentIdNumber: 'asc' },
      }),
      prisma.attendanceRecord.groupBy({
        by: ['studentId'],
        where: {
          status: 'ABSENT',
          classSessionId: { not: sessionId },
        },
        _count: { _all: true },
      }),
    ]);

    const prevAbsentMap = new Map<string, number>(
      prevAbsentGroups.map((g) => [g.studentId, g._count._all])
    );

    const enrichedRoster = students.map((st) => ({
      ...st,
      previousAbsentCount: prevAbsentMap.get(st.id) || 0,
    }));

    return NextResponse.json({ session, roster: enrichedRoster });
  }

  if (user.role === 'STUDENT' && !user.studentProfile) {
    return NextResponse.json({ records: [] });
  }

  // Default: return sessions + overall attendance records scoped by role
  const records = await prisma.attendanceRecord.findMany({
    where:
      user.role === 'STUDENT' && user.studentProfile
        ? { studentId: user.studentProfile.id }
        : user.role === 'TEACHER'
          ? { classSession: { teacherUserId: user.id } }
          : {},
    include: {
      classSession: { include: { subject: true, batch: true } },
      student: { include: { user: { select: { fullName: true } } } },
      corrections: { orderBy: { correctedAt: 'desc' } },
    },
    orderBy: { markedAt: 'desc' },
    take: 200,
  });

  return NextResponse.json({ records });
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

    // Student QR Scan Check-in
    if (body.action === 'qr_scan') {
      if (user.role !== 'STUDENT' || !user.studentProfile) {
        return NextResponse.json({ error: 'Only active students can scan QR attendance.' }, { status: 403 });
      }
      const freshStudent = await prisma.student.findUnique({
        where: { id: user.studentProfile.id },
        select: { attendanceBlocked: true, attendanceBlockReason: true },
      });
      if (freshStudent?.attendanceBlocked) {
        const reason = freshStudent.attendanceBlockReason || 'অতিরিক্ত অনুপস্থিতি';
        return NextResponse.json(
          {
            error: `আপনার হাজিরা শিক্ষকের মাধ্যমে সাময়িকভাবে ব্লক করা হয়েছে (${reason})। আনব্লক করতে শিক্ষক অথবা অ্যাডমিনের সাথে যোগাযোগ করুন।`,
          },
          { status: 403 }
        );
      }
      const rawQrToken = String(body.qrToken || '').trim();
      const verification = verifyRotatingQrToken(rawQrToken);
      if (!verification.valid || !verification.sessionId) {
        return NextResponse.json({ error: verification.reason || 'Invalid QR token.' }, { status: 400 });
      }

      if (verification.isUniqueV1) {
        const challenge = await prisma.qrChallenge.findUnique({ where: { token: rawQrToken } });
        if (!challenge || challenge.expiresAt <= new Date()) {
          return NextResponse.json(
            { error: 'এই কিউআর কোডটি মেয়াদোত্তীর্ণ বা অকার্যকর। প্রজেক্টরের নতুন কিউআর স্ক্যান করুন।' },
            { status: 400 }
          );
        }
      }

      const session = await prisma.classSession.findUnique({ where: { id: verification.sessionId } });
      if (!session || session.approvalStatus !== 'PUBLISHED' || session.classStatus === 'CANCELLED') {
        return NextResponse.json({ error: 'Session is not active for attendance.' }, { status: 400 });
      }
      if (!doesStudentMatchSession(user.studentProfile, session)) {
        return NextResponse.json({ error: 'আপনি এই ক্লাস সেশনের নির্ধারিত ব্যাচ বা গ্রুপে নন।' }, { status: 403 });
      }

      const record = await prisma.attendanceRecord.upsert({
        where: { classSessionId_studentId: { classSessionId: session.id, studentId: user.studentProfile.id } },
        update: {
          status: 'PRESENT',
          method: 'QR',
          markedById: user.id,
        },
        create: {
          classSessionId: session.id,
          studentId: user.studentProfile.id,
          status: 'PRESENT',
          method: 'QR',
          markedById: user.id,
        },
      });

      return NextResponse.json({ success: true, record });
    }

    // Teacher/Admin scans a Student's Personal ID QR (SBMC:ID:<roll> or Roll)
    if (body.action === 'mark_by_student_qr') {
      if (user.role === 'STUDENT') {
        return NextResponse.json({ error: 'Only teachers or admins can scan student ID QR.' }, { status: 403 });
      }
      const classSessionId = String(body.classSessionId || '').trim();
      const rawToken = String(body.studentQrToken || '').trim();
      if (!classSessionId || !rawToken) {
        return NextResponse.json({ error: 'Session and Student QR/Roll are required.' }, { status: 400 });
      }
      const extracted = rawToken.startsWith('SBMC:ID:') ? rawToken.slice('SBMC:ID:'.length).trim() : rawToken;
      const roll = extracted.replace(/[০-৯]/g, (ch) => String('০১২৩৪৫৬৭৮৯'.indexOf(ch))).trim();
      const session = await prisma.classSession.findUnique({ where: { id: classSessionId } });
      if (!session || session.classStatus === 'CANCELLED') {
        return NextResponse.json({ error: 'Active class session not found.' }, { status: 404 });
      }
      const student = await prisma.student.findFirst({
        where: { studentIdNumber: roll, status: 'ACTIVE' },
        include: { user: { select: { fullName: true } } },
      });
      if (!student) {
        return NextResponse.json({ error: `রোল "${roll}" পাওয়া যায়নি।` }, { status: 404 });
      }
      if (!doesStudentMatchSession(student, session)) {
        return NextResponse.json({ error: 'এই শিক্ষার্থী নির্বাচিত ক্লাস সেশনের ব্যাচ বা গ্রুপে নন।' }, { status: 403 });
      }
      if (student.attendanceBlocked) {
        return NextResponse.json(
          {
            error: `${student.user?.fullName || roll}-এর হাজিরা বর্তমানে ব্লক করা আছে (${student.attendanceBlockReason || 'অনুপস্থিতি'})। হাজিরা নিতে প্রথমে আনব্লক করুন।`,
          },
          { status: 403 }
        );
      }
      const record = await prisma.attendanceRecord.upsert({
        where: { classSessionId_studentId: { classSessionId: session.id, studentId: student.id } },
        update: { status: 'PRESENT', method: 'QR', markedById: user.id },
        create: {
          classSessionId: session.id,
          studentId: student.id,
          status: 'PRESENT',
          method: 'QR',
          markedById: user.id,
        },
      });
      return NextResponse.json({
        success: true,
        studentName: student.user?.fullName || roll,
        studentIdNumber: student.studentIdNumber,
        record,
      });
    }

    // Teacher / Admin / Coordinator: Block or Unblock a student's attendance
    if (body.action === 'block_student' || body.action === 'unblock_student') {
      if (user.role === 'STUDENT') {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
      const studentId = String(body.studentId || '').trim();
      const reason = String(body.reason || '').trim();
      if (!studentId) {
        return NextResponse.json({ error: 'Student ID is required.' }, { status: 400 });
      }
      const isBlocking = body.action === 'block_student';
      const updated = await prisma.student.update({
        where: { id: studentId },
        data: {
          attendanceBlocked: isBlocking,
          attendanceBlockReason: isBlocking ? reason || 'পরপর ক্লাসে অনুপস্থিতির কারণে হাজিরা ব্লক' : null,
          attendanceBlockedAt: isBlocking ? new Date() : null,
          attendanceBlockedById: isBlocking ? user.id : null,
        },
        include: { user: { select: { fullName: true } } },
      });
      await logAudit({
        actorUserId: user.id,
        action: isBlocking ? 'ATTENDANCE_BLOCKED' : 'ATTENDANCE_UNBLOCKED',
        entityName: 'Student',
        entityId: studentId,
        newValues: {
          attendanceBlocked: isBlocking,
          attendanceBlockReason: updated.attendanceBlockReason,
          actorName: user.fullName,
        },
      });
      return NextResponse.json({
        success: true,
        student: updated,
      });
    }

    // Teacher/Admin Manual Attendance + Correction History (Section 8)
    if (body.action === 'mark_manual') {
      if (user.role === 'STUDENT') {
        return NextResponse.json({ error: 'Students cannot manually mark attendance.' }, { status: 403 });
      }
      const { classSessionId, entries, correctionReason } = body;
      const session = await prisma.classSession.findUnique({ where: { id: classSessionId } });
      if (!session) return NextResponse.json({ error: 'Session not found.' }, { status: 404 });

      let savedCount = 0;
      await prisma.$transaction(async (tx) => {
        for (const item of entries || []) {
          const existing = await tx.attendanceRecord.findUnique({
            where: { classSessionId_studentId: { classSessionId, studentId: item.studentId } },
          });
          if (!existing) {
            await tx.attendanceRecord.create({
              data: {
                classSessionId,
                studentId: item.studentId,
                status: item.status,
                method: 'MANUAL',
                markedById: user.id,
                remarks: item.remarks || null,
              },
            });
          } else if (existing.status !== item.status) {
            await tx.attendanceCorrectionLog.create({
              data: {
                attendanceRecordId: existing.id,
                previousStatus: existing.status,
                newStatus: item.status,
                reason: correctionReason || item.remarks || 'Staff attendance correction',
                correctedById: user.id,
              },
            });
            await tx.attendanceRecord.update({
              where: { id: existing.id },
              data: { status: item.status, remarks: item.remarks ?? existing.remarks },
            });
          }
          savedCount++;
        }
      });

      await logAudit({
        actorUserId: user.id,
        action: 'MARK_ATTENDANCE_MANUAL',
        entityName: 'ClassSession',
        entityId: classSessionId,
        newValues: { savedCount },
      });

      return NextResponse.json({ success: true, savedCount });
    }

    return NextResponse.json({ error: 'Invalid attendance action.' }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Attendance operation failed.' }, { status: 400 });
  }
}
