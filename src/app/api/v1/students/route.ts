import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { hashPassword, requireRole, ROLES } from '@/lib/auth';
import { logAudit } from '@/lib/audit';
import { ExportFormat, generateExportBuffer } from '@/lib/export-engine';
import { normalizeIdentifier } from '@/lib/phone';
import { formatMissingDocsSummary, getMissingRequiredDocs } from '@/lib/student-documents';
import {
  buildStudentWhereClause,
  matchesComputedStudentBands,
  parseStudentFilterParams,
} from '@/lib/student-filters';
import {
  formatDawahLabel,
  formatEnglishLevelLabel,
  formatTrackLabel,
  inferCycleLabel,
  inferRollBatchNumber,
} from '@/lib/group-labels';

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
  const filterParams = parseStudentFilterParams(sp);

  // Strict RBAC: Students see ONLY their own Central Profile
  const where: any = user.role === 'STUDENT' ? { userId: user.id } : buildStudentWhereClause(filterParams);

  const students = await prisma.student.findMany({
    where,
    include: {
      user: { select: { id: true, loginId: true, fullName: true, email: true, phone: true, isActive: true } },
      batch: true,
      admission: true,
      documents: { where: { isArchived: false } },
      understandings: { include: { subject: true } },
      questions: { select: { id: true, status: true, isOverdue: true } },
      attendances: { select: { status: true } },
      examResults: {
        where: user.role === 'STUDENT' ? { approvalStatus: 'PUBLISHED' } : {},
        include: { examination: true },
      },
      speakingVideos: { select: { id: true, title: true, status: true, totalScore: true } },
      leaveApplications: { select: { id: true, status: true } },
      clearances: true,
      residentialAssigns: {
        where: { isActive: true },
        include: { seat: { include: { room: { include: { floor: { include: { building: true } } } } } } },
      },
    },
    orderBy: { studentIdNumber: 'asc' },
  });

  const formattedAll = students.map((st) => {
    const totalAtt = st.attendances.length;
    const presentAtt = st.attendances.filter((a) => a.status === 'PRESENT' || a.status === 'LATE').length;
    const attendancePct = totalAtt > 0 ? Math.round((presentAtt / totalAtt) * 1000) / 10 : 0;
    const avgUnderstanding =
      st.understandings.length > 0
        ? Math.round((st.understandings.reduce((acc, u) => acc + u.understandingPercentage, 0) / st.understandings.length) * 10) / 10
        : null;
    const activeRes = st.residentialAssigns[0];
    const resolvedCycle = st.batch ? inferCycleLabel(st.batch.name, st.batch.cycleLabel) : '';
    const rollBatchNumber = inferRollBatchNumber(st.studentIdNumber);
    const hasIdNumber = Boolean(st.nidNumber?.trim() || st.birthCertNumber?.trim());
    const missingDocs = getMissingRequiredDocs(st.documents || [], Boolean(st.photoUrl), hasIdNumber);
    return {
      ...st,
      cycleLabel: resolvedCycle,
      rollBatchNumber,
      attendanceRecordsCount: totalAtt,
      attendancePercentage: attendancePct,
      avgUnderstandingPercentage: avgUnderstanding,
      openQuestionsCount: st.questions.filter((q) => q.status !== 'RESOLVED').length,
      missingDocs,
      hasMissingDocs: missingDocs.length > 0,
      missingDocsSummaryBn: formatMissingDocsSummary(st.documents || [], true, Boolean(st.photoUrl), hasIdNumber),
      seatLabel: activeRes
        ? `${activeRes.seat.room.floor.building.code} • R-${activeRes.seat.room.roomNumber} • ${activeRes.seat.seatNumber}`
        : null,
    };
  });

  const formatted = formattedAll.filter((st) => matchesComputedStudentBands(st, filterParams));

  const [totalCount, registeredCount] =
    user.role === 'STUDENT'
      ? [formatted.length, formatted.filter((s) => s.isRegistered).length]
      : await Promise.all([prisma.student.count(), prisma.student.count({ where: { isRegistered: true } })]);

  const exportFormat = sp.get('export') as ExportFormat | null;
  if (exportFormat && ['xlsx', 'csv', 'pdf', 'docx'].includes(exportFormat)) {
    const columns = [
      'Roll / ID',
      'Full Name',
      'Phone',
      'Batch',
      'Group',
      'English Level',
      'Dawah',
      'Room / Seat',
      'Attendance %',
      'Understanding %',
      'Missing Docs',
      'Registration',
    ];
    const rows = formatted.map((st) => [
      st.studentIdNumber,
      st.user?.fullName || '-',
      st.user?.phone || '-',
      st.batch?.name || st.batch?.code || '-',
      formatTrackLabel(st.trackGroup, st.cycleLabel, false) || '-',
      formatEnglishLevelLabel(st.level, st.cycleLabel, false),
      formatDawahLabel(st.educationBackground, st.cycleLabel, false),
      st.seatLabel || '-',
      `${st.attendancePercentage}%`,
      st.avgUnderstandingPercentage !== null ? `${st.avgUnderstandingPercentage}%` : '-',
      st.missingDocs.length > 0 ? st.missingDocs.map((m) => m.en).join(', ') : 'Complete',
      st.isRegistered ? 'Registered' : 'Unregistered',
    ]);
    const exported = await generateExportBuffer({
      title: filterParams.registeredParam === 'true' ? 'ASSDI SBMC Registered Students List' : 'ASSDI SBMC All Students List',
      columns,
      rows,
      format: exportFormat,
    });
    const filePrefix = filterParams.registeredParam === 'true' ? 'sbmc_registered_students' : 'sbmc_students';
    return new NextResponse(new Uint8Array(exported.buffer), {
      headers: {
        'Content-Type': exported.mimeType,
        'Content-Disposition': `attachment; filename="${filePrefix}.${exported.extension}"`,
      },
    });
  }

  return NextResponse.json({ students: formatted, totalCount, registeredCount });
}

export async function POST(req: NextRequest) {
  const { user, error } = await requireRole(req, [ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.COORDINATOR]);
  if (error || !user) return error;

  try {
    const body = await req.json();
    const fullName = String(body.fullName || '').trim();
    const batchId = String(body.batchId || '');

    if (!fullName || !batchId) {
      return NextResponse.json({ error: 'Full name and batch are required.' }, { status: 400 });
    }

    const batch = await prisma.batch.findUnique({ where: { id: batchId } });
    if (!batch) return NextResponse.json({ error: 'Selected batch not found.' }, { status: 404 });

    // Normalize roll / Student ID and check duplicates across Roll, Phone, Email & Name+Father
    const rawCustomRoll = String(body.studentIdNumber || '')
      .replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d)))
      .trim();
    if (rawCustomRoll) {
      const dupRoll = await prisma.student.findUnique({
        where: { studentIdNumber: rawCustomRoll },
        include: { user: { select: { fullName: true } } },
      });
      if (dupRoll) {
        return NextResponse.json(
          { error: `ডুপ্লিকেট রোল / Student ID পাওয়া গেছে: ${rawCustomRoll} (${dupRoll.user?.fullName || 'Existing'})` },
          { status: 409 }
        );
      }
    }

    const phoneInfo = normalizeIdentifier(body.phone);
    if (phoneInfo.localBd) {
      const dupPhoneUser = await prisma.user.findFirst({
        where: { phone: { in: phoneInfo.candidates } },
        include: { studentProfile: { select: { studentIdNumber: true } } },
      });
      if (dupPhoneUser) {
        return NextResponse.json(
          {
            error: `ডুপ্লিকেট মোবাইল নাম্বার পাওয়া গেছে: ${phoneInfo.localBd} (${dupPhoneUser.fullName}${
              dupPhoneUser.studentProfile ? ` — রোল: ${dupPhoneUser.studentProfile.studentIdNumber}` : ''
            })`,
          },
          { status: 409 }
        );
      }
    }

    const fatherClean = body.fatherName ? String(body.fatherName).trim() : null;
    if (fatherClean) {
      const sameBatchStudents = await prisma.student.findMany({
        where: { batchId: batch.id, fatherName: { not: null } },
        select: { studentIdNumber: true, fatherName: true, user: { select: { fullName: true } } },
      });
      const matchedNameFather = sameBatchStudents.find(
        (s) =>
          s.user?.fullName.trim().toLowerCase() === fullName.toLowerCase() &&
          (s.fatherName || '').trim().toLowerCase() === fatherClean.toLowerCase()
      );
      if (matchedNameFather) {
        return NextResponse.json(
          {
            error: `ডুপ্লিকেট শিক্ষার্থী শনাক্ত হয়েছে: "${matchedNameFather.user?.fullName}" (পিতা: ${matchedNameFather.fatherName}, রোল: ${matchedNameFather.studentIdNumber})`,
          },
          { status: 409 }
        );
      }
    }

    if (body.email) {
      const dupEmail = await prisma.user.findUnique({ where: { email: body.email } });
      if (dupEmail) {
        return NextResponse.json({ error: `Duplicate email detected: ${body.email}` }, { status: 409 });
      }
    }

    // Auto-generate guaranteed unique Student ID, Registration No, Admission No
    const batchTag = String(batch.batchNumber).padStart(3, '0');
    const year = new Date().getFullYear();
    let seqNum = (await prisma.student.count({ where: { batchId: batch.id } })) + 1;
    let autoId = `STD-${year}-${batchTag}-${String(seqNum).padStart(3, '0')}`;
    while (
      await prisma.student.findFirst({
        where: { OR: [{ studentIdNumber: autoId }, { registrationNo: `REG-${year}-${batchTag}-${String(seqNum).padStart(3, '0')}` }] },
        select: { id: true },
      })
    ) {
      seqNum += 1;
      autoId = `STD-${year}-${batchTag}-${String(seqNum).padStart(3, '0')}`;
    }
    const seq = String(seqNum).padStart(3, '0');
    const studentIdNumber = rawCustomRoll || autoId;
    const registrationNo = body.registrationNo || `REG-${year}-${batchTag}-${seq}`;
    const admissionNumber = `ADM-${year}-${batchTag}-${seq}`;

    const pwHash = await hashPassword(body.password || 'StudentPass2026!');

    const created = await prisma.$transaction(async (tx) => {
      const newUser = await tx.user.create({
        data: {
          loginId: studentIdNumber,
          fullName,
          role: 'STUDENT',
          email: body.email || null,
          phone: phoneInfo.localBd || null,
          passwordHash: pwHash,
          mustChangePassword: true,
        },
      });

      const student = await tx.student.create({
        data: {
          userId: newUser.id,
          studentIdNumber,
          registrationNo,
          fatherName: fatherClean,
          batchId: batch.id,
          trackGroup: body.trackGroup || 'COMMON',
          level: body.level || batch.level || 'LEVEL_1',
          educationBackground: body.educationBackground || 'GENERAL',
          dateOfBirth: body.dateOfBirth ? new Date(body.dateOfBirth) : null,
          bloodGroup: body.bloodGroup || null,
          address: body.address || null,
          emergencyContactName: body.emergencyContactName || null,
          emergencyContactPhone: body.emergencyContactPhone || null,
          isRegistered: Boolean(body.isRegistered),
          status: 'ACTIVE',
        },
        include: { user: true, batch: true },
      });

      const admission = await tx.admission.create({
        data: {
          studentId: student.id,
          admissionNumber,
          batchId: batch.id,
          level: student.level,
          status: 'COMPLETED',
          missingDocsNote: body.missingDocsNote || 'Missing: Student Photo, National ID (NID), Birth Certificate',
          createdById: user.id,
        },
      });

      return { student, admission };
    });

    await logAudit({
      actorUserId: user.id,
      action: 'CREATE_ADMISSION_STUDENT',
      entityName: 'Student',
      entityId: created.student.id,
      newValues: { studentIdNumber, fullName, batchId: batch.id },
    });

    return NextResponse.json({ success: true, ...created }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Failed to create admission record.' }, { status: 400 });
  }
}

export async function PATCH(req: NextRequest) {
  const { user, error } = await requireRole(req, [ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.COORDINATOR, ROLES.STUDENT]);
  if (error || !user) return error;

  try {
    const body = await req.json();

    if (user.role === ROLES.STUDENT) {
      if (body.action !== 'update_my_profile' || !user.studentProfile?.id) {
        return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
      }
      const sid = user.studentProfile.id;
      const phoneInfo = normalizeIdentifier(body.phone);
      const cleanPhone = body.phone !== undefined ? (phoneInfo.localBd || phoneInfo.raw || null) : undefined;
      const emailVal = body.email !== undefined ? String(body.email || '').trim().toLowerCase() || null : undefined;

      if (cleanPhone && phoneInfo.candidates.length > 0) {
        const dupPhone = await prisma.user.findFirst({
          where: { id: { not: user.id }, phone: { in: phoneInfo.candidates } },
          select: { id: true },
        });
        if (dupPhone) {
          return NextResponse.json({ error: 'এই মোবাইল নাম্বারটি ইতিমধ্যেই অন্য অ্যাকাউন্টে ব্যবহৃত হচ্ছে।' }, { status: 409 });
        }
      }
      if (emailVal) {
        const dupEmail = await prisma.user.findFirst({
          where: { id: { not: user.id }, email: emailVal },
          select: { id: true },
        });
        if (dupEmail) {
          return NextResponse.json({ error: 'এই ইমেইলটি ইতিমধ্যেই অন্য অ্যাকাউন্টে ব্যবহৃত হচ্ছে।' }, { status: 409 });
        }
      }

      const parsedDob =
        body.dateOfBirth !== undefined
          ? body.dateOfBirth
            ? new Date(String(body.dateOfBirth))
            : null
          : undefined;
      if (parsedDob instanceof Date && Number.isNaN(parsedDob.getTime())) {
        return NextResponse.json({ error: 'Invalid date of birth.' }, { status: 400 });
      }

      await prisma.$transaction(async (tx) => {
        await tx.user.update({
          where: { id: user.id },
          data: {
            ...(cleanPhone !== undefined ? { phone: cleanPhone } : {}),
            ...(emailVal !== undefined ? { email: emailVal } : {}),
          },
        });
        await tx.student.update({
          where: { id: sid },
          data: {
            ...(body.address !== undefined ? { address: String(body.address || '').trim() || null } : {}),
            ...(body.bloodGroup !== undefined ? { bloodGroup: String(body.bloodGroup || '').trim() || null } : {}),
            ...(body.emergencyContactName !== undefined ? { emergencyContactName: String(body.emergencyContactName || '').trim() || null } : {}),
            ...(body.emergencyContactPhone !== undefined ? { emergencyContactPhone: String(body.emergencyContactPhone || '').trim() || null } : {}),
            ...(body.nidNumber !== undefined ? { nidNumber: String(body.nidNumber || '').trim() || null } : {}),
            ...(body.birthCertNumber !== undefined ? { birthCertNumber: String(body.birthCertNumber || '').trim() || null } : {}),
            ...(body.fatherName !== undefined ? { fatherName: String(body.fatherName || '').trim() || null } : {}),
            ...(parsedDob !== undefined ? { dateOfBirth: parsedDob } : {}),
            ...(body.photoUrl ? { photoUrl: String(body.photoUrl) } : {}),
          },
        });
      });
      return NextResponse.json({ success: true });
    }

    const { id, action } = body;
    if (!id) return NextResponse.json({ error: 'Student id required.' }, { status: 400 });

    const existing = await prisma.student.findUnique({ where: { id }, include: { user: true } });
    if (!existing) return NextResponse.json({ error: 'Student not found.' }, { status: 404 });

    if (action === 'toggle_registration') {
      const nextReg = typeof body.isRegistered === 'boolean' ? body.isRegistered : !existing.isRegistered;
      const updated = await prisma.student.update({
        where: { id },
        data: { isRegistered: nextReg },
      });
      await logAudit({
        actorUserId: user.id,
        action: nextReg ? 'STUDENT_REGISTERED' : 'STUDENT_UNREGISTERED',
        entityName: 'Student',
        entityId: id,
        oldValues: { isRegistered: existing.isRegistered },
        newValues: { isRegistered: nextReg },
      });
      return NextResponse.json({ success: true, student: updated });
    }

    if (action === 'confirm_completion') {
      const updated = await prisma.student.update({
        where: { id },
        data: {
          status: 'COMPLETED',
          courseCompletedAt: new Date(),
          courseCompletionNote: body.note || 'Verified attendance, exams, and SBMC requirements.',
        },
      });
      await logAudit({
        actorUserId: user.id,
        action: 'CONFIRM_COURSE_COMPLETION',
        entityName: 'Student',
        entityId: id,
        oldValues: { status: existing.status },
        newValues: { status: 'COMPLETED', note: updated.courseCompletionNote },
      });
      return NextResponse.json({ success: true, student: updated });
    }

    let nextRoll: string | undefined = undefined;
    if (body.studentIdNumber !== undefined) {
      const cleanedRoll = String(body.studentIdNumber || '')
        .replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d)))
        .trim();
      if (cleanedRoll && cleanedRoll !== existing.studentIdNumber) {
        const dupRoll = await prisma.student.findUnique({ where: { studentIdNumber: cleanedRoll } });
        if (dupRoll) {
          return NextResponse.json({ error: `ডুপ্লিকেট রোল / Student ID: ${cleanedRoll}` }, { status: 409 });
        }
        nextRoll = cleanedRoll;
      }
    }

    let nextPhone: string | null | undefined = undefined;
    if (body.phone !== undefined) {
      const phoneInfo = normalizeIdentifier(body.phone);
      if (phoneInfo.localBd) {
        const dupPhone = await prisma.user.findFirst({
          where: { id: { not: existing.userId }, phone: { in: phoneInfo.candidates } },
          select: { fullName: true },
        });
        if (dupPhone) {
          return NextResponse.json(
            { error: `এই মোবাইল নাম্বারটি ইতিমধ্যেই "${dupPhone.fullName}"-এর জন্য ব্যবহৃত হচ্ছে।` },
            { status: 409 }
          );
        }
        nextPhone = phoneInfo.localBd;
      } else {
        nextPhone = null;
      }
    }

    const updated = await prisma.student.update({
      where: { id },
      data: {
        ...(nextRoll ? { studentIdNumber: nextRoll } : {}),
        ...(body.trackGroup ? { trackGroup: body.trackGroup } : {}),
        ...(body.level ? { level: body.level } : {}),
        ...(body.educationBackground ? { educationBackground: body.educationBackground } : {}),
        ...(body.status ? { status: body.status } : {}),
        ...(body.statusReason !== undefined ? { statusReason: body.statusReason } : {}),
        ...(body.dateOfBirth !== undefined
          ? { dateOfBirth: body.dateOfBirth ? new Date(body.dateOfBirth) : null }
          : {}),
        ...(body.bloodGroup !== undefined ? { bloodGroup: body.bloodGroup || null } : {}),
        ...(body.address !== undefined ? { address: body.address } : {}),
        ...(body.emergencyContactName !== undefined ? { emergencyContactName: body.emergencyContactName } : {}),
        ...(body.emergencyContactPhone !== undefined ? { emergencyContactPhone: body.emergencyContactPhone } : {}),
        ...(body.fatherName !== undefined ? { fatherName: body.fatherName } : {}),
        ...(body.nidNumber !== undefined ? { nidNumber: body.nidNumber ? String(body.nidNumber).trim() : null } : {}),
        ...(body.birthCertNumber !== undefined ? { birthCertNumber: body.birthCertNumber ? String(body.birthCertNumber).trim() : null } : {}),
      },
    });

    const cleanEmail = body.email !== undefined ? (String(body.email || '').trim() || null) : undefined;
    if (cleanEmail && cleanEmail !== existing.user.email) {
      const dupEmail = await prisma.user.findFirst({ where: { id: { not: existing.userId }, email: cleanEmail } });
      if (dupEmail) {
        return NextResponse.json({ error: `এই ইমেইলটি (${cleanEmail}) ইতিমধ্যেই অন্য অ্যাকাউন্টে ব্যবহৃত হচ্ছে।` }, { status: 409 });
      }
    }

    if (body.fullName || nextPhone !== undefined || cleanEmail !== undefined || nextRoll) {
      await prisma.user.update({
        where: { id: existing.userId },
        data: {
          ...(nextRoll ? { loginId: nextRoll } : {}),
          ...(body.fullName ? { fullName: body.fullName } : {}),
          ...(nextPhone !== undefined ? { phone: nextPhone } : {}),
          ...(cleanEmail !== undefined ? { email: cleanEmail } : {}),
        },
      });
    }

    await logAudit({
      actorUserId: user.id,
      action: 'UPDATE_STUDENT_PROFILE',
      entityName: 'Student',
      entityId: id,
      oldValues: existing,
      newValues: body,
    });

    return NextResponse.json({ success: true, student: updated });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Failed to update student.' }, { status: 400 });
  }
}
