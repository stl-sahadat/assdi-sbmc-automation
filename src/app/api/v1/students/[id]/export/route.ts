import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireRole, ROLES } from '@/lib/auth';
import { ExportFormat, generateExportBuffer, generateStudentProfileCardImage } from '@/lib/export-engine';
import { buildZipArchive, ZipEntryInput } from '@/lib/zip-builder';
import { getMissingRequiredDocs } from '@/lib/student-documents';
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
} from '@/lib/group-labels';
import { logAudit } from '@/lib/audit';
import fs from 'fs/promises';
import path from 'path';

function sanitizeZipSegment(val: string): string {
  return String(val || 'item')
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
    .trim()
    .slice(0, 60) || 'item';
}

async function collectStudentMediaZipEntries(
  student: {
    studentIdNumber: string;
    user: { fullName: string };
    documents: Array<{ docType: string; fileUrl: string; fileName: string }>;
    speakingVideos: Array<{ title: string; filePath: string | null; fileName: string | null; videoUrl: string | null }>;
  },
  rootPrefix: string
): Promise<ZipEntryInput[]> {
  const entries: ZipEntryInput[] = [];
  const usedNames = new Set<string>();

  const pushUnique = (relPath: string, data: Buffer) => {
    let candidate = relPath;
    let i = 1;
    while (usedNames.has(candidate)) {
      const ext = path.extname(relPath);
      const base = relPath.slice(0, relPath.length - ext.length);
      candidate = `${base}_${i}${ext}`;
      i += 1;
    }
    usedNames.add(candidate);
    entries.push({ name: candidate, data });
  };

  for (const doc of student.documents || []) {
    try {
      const buf = await fs.readFile(doc.fileUrl);
      const docName = `${sanitizeZipSegment(doc.docType)}_${sanitizeZipSegment(doc.fileName)}`;
      pushUnique(`${rootPrefix}/documents/${docName}`, buf);
    } catch {
      // Skip missing file on disk while keeping export reliable
    }
  }

  const driveLinks: string[] = [];
  for (const vid of student.speakingVideos || []) {
    if (vid.filePath) {
      try {
        const buf = await fs.readFile(vid.filePath);
        const vidName = sanitizeZipSegment(vid.fileName || `${vid.title}.mp4`);
        pushUnique(`${rootPrefix}/videos/${vidName}`, buf);
      } catch {
        if (vid.videoUrl) driveLinks.push(`${vid.title}: ${vid.videoUrl}`);
      }
    } else if (vid.videoUrl) {
      driveLinks.push(`${vid.title}: ${vid.videoUrl}`);
    }
  }

  if (driveLinks.length > 0) {
    pushUnique(
      `${rootPrefix}/speaking_video_links.txt`,
      Buffer.from(`Student: ${student.user.fullName} (${student.studentIdNumber})\n\n${driveLinks.join('\n')}\n`, 'utf8')
    );
  }

  return entries;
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
  const sp = req.nextUrl.searchParams;
  const rawFormat = (sp.get('format') || 'pdf').toLowerCase();
  const format = rawFormat as ExportFormat | 'zip' | 'png' | 'jpg';
  const sectionsParam = sp.get('sections') || 'all';
  const sections =
    sectionsParam === 'all'
      ? ['personal', 'attendance', 'understanding', 'questions', 'results', 'residential', 'leave']
      : sectionsParam.split(',').filter(Boolean);

  // Batch-wise bulk export if id === 'bulk' (supports XLSX, CSV, PDF, DOCX, and ZIP with Photos & Videos)
  if (id === 'bulk') {
    if (user.role === 'STUDENT') {
      return NextResponse.json({ error: 'Students cannot export bulk batch records.' }, { status: 403 });
    }
    const filterParams = parseStudentFilterParams(sp);
    const batchId = filterParams.batchId;
    const where = buildStudentWhereClause(filterParams);

    const studentsRaw = await prisma.student.findMany({
      where,
      include: {
        user: true,
        batch: true,
        documents: { where: { isArchived: false } },
        speakingVideos: true,
        attendances: true,
        understandings: true,
        residentialAssigns: { where: { isActive: true }, include: { seat: { include: { room: true } } } },
      },
      orderBy: { studentIdNumber: 'asc' },
    });

    const students = studentsRaw.filter((st) => {
      const cyc = inferCycleLabel(st.batch.name, st.batch.cycleLabel);
      const attTotal = st.attendances.length;
      const attPres = st.attendances.filter((a) => a.status === 'PRESENT' || a.status === 'LATE').length;
      const attPct = attTotal > 0 ? Math.round((attPres / attTotal) * 1000) / 10 : 0;
      const undAvg =
        st.understandings.length > 0
          ? Math.round((st.understandings.reduce((s, u) => s + u.understandingPercentage, 0) / st.understandings.length) * 10) / 10
          : null;
      const missingDocs = getMissingRequiredDocs(
        st.documents || [],
        Boolean(st.photoUrl),
        Boolean(st.nidNumber?.trim() || st.birthCertNumber?.trim())
      );
      return matchesComputedStudentBands(
        {
          cycleLabel: cyc,
          attendanceRecordsCount: attTotal,
          attendancePercentage: attPct,
          avgUnderstandingPercentage: undAvg,
          hasMissingDocs: missingDocs.length > 0,
        },
        filterParams
      );
    });

    const columns = [
      'Student ID',
      'Full Name',
      'Batch',
      'Group',
      'English Level',
      'Dawah',
      'Phone',
      'Attendance %',
      'Avg Understanding %',
      'Room/Seat',
      'Missing Docs',
      'Docs Count',
      'Videos Count',
      'Status',
    ];
    const rows = students.map((st) => {
      const cyc = inferCycleLabel(st.batch.name, st.batch.cycleLabel);
      const attTotal = st.attendances.length;
      const attPres = st.attendances.filter((a) => a.status === 'PRESENT' || a.status === 'LATE').length;
      const attPct = attTotal > 0 ? `${Math.round((attPres / attTotal) * 100)}%` : 'N/A';
      const undAvg =
        st.understandings.length > 0
          ? `${Math.round(st.understandings.reduce((s, u) => s + u.understandingPercentage, 0) / st.understandings.length)}%`
          : 'N/A';
      const seat = st.residentialAssigns[0]
        ? `${st.residentialAssigns[0].seat.room.roomNumber}/${st.residentialAssigns[0].seat.seatNumber}`
        : 'Unassigned';
      const missingDocs = getMissingRequiredDocs(
        st.documents || [],
        Boolean(st.photoUrl),
        Boolean(st.nidNumber?.trim() || st.birthCertNumber?.trim())
      );
      return [
        st.studentIdNumber,
        st.user.fullName,
        st.batch.name,
        formatTrackLabel(st.trackGroup, cyc, false) || '-',
        formatEnglishLevelLabel(st.level, cyc, false),
        formatDawahLabel(st.educationBackground, cyc, false),
        st.user.phone || '',
        attPct,
        undAvg,
        seat,
        missingDocs.length > 0 ? missingDocs.map((m) => m.en).join(', ') : 'Complete',
        st.documents.length,
        st.speakingVideos.length,
        st.status,
      ];
    });

    if (format === 'zip') {
      const csvSummary = await generateExportBuffer({
        title: 'SBMC Batch Bulk Student Summary Export',
        subtitle: `Total Students: ${students.length}`,
        columns,
        rows,
        format: 'csv',
      });
      const xlsxSummary = await generateExportBuffer({
        title: 'SBMC Batch Bulk Student Summary Export',
        subtitle: `Total Students: ${students.length}`,
        columns,
        rows,
        format: 'xlsx',
      });

      const zipEntries: ZipEntryInput[] = [
        { name: '00_students_summary.csv', data: csvSummary.buffer },
        { name: '00_students_summary.xlsx', data: xlsxSummary.buffer },
      ];

      for (const st of students) {
        const folder = `students/${sanitizeZipSegment(st.studentIdNumber)}_${sanitizeZipSegment(st.user.fullName)}`;
        const mediaEntries = await collectStudentMediaZipEntries(st, folder);
        zipEntries.push(...mediaEntries);
      }

      const zipBuf = buildZipArchive(zipEntries);

      await prisma.exportLog.create({
        data: {
          userId: user.id,
          exportType: 'BATCH_BULK_MEDIA_ZIP',
          format: 'ZIP',
          targetRef: batchId || 'ALL_BATCHES',
          sections: `${sections.join(',')},photos,documents,videos`,
          status: 'SUCCESS',
        },
      });
      await logAudit({
        actorUserId: user.id,
        action: 'BULK_STUDENT_ZIP_EXPORT',
        entityName: 'Student',
        entityId: batchId || 'ALL',
        newValues: { studentsCount: students.length, entriesCount: zipEntries.length },
      });

      return new NextResponse(new Uint8Array(zipBuf), {
        headers: {
          'Content-Type': 'application/zip',
          'Content-Disposition': 'attachment; filename="sbmc_students_bulk_with_media.zip"',
          'Content-Length': String(zipBuf.length),
        },
      });
    }

    const exported = await generateExportBuffer({
      title: 'SBMC Batch-Wise Student Summary Export',
      subtitle: `Total Students: ${students.length} | Sections: ${sections.join(', ')}`,
      columns,
      rows,
      format: format as ExportFormat,
    });

    await prisma.exportLog.create({
      data: {
        userId: user.id,
        exportType: 'BATCH_BULK',
        format: format.toUpperCase(),
        targetRef: batchId || 'ALL_BATCHES',
        sections: sections.join(','),
        status: 'SUCCESS',
      },
    });
    await logAudit({ actorUserId: user.id, action: 'BULK_STUDENT_EXPORT', entityName: 'Student', entityId: batchId || 'ALL', newValues: { format } });

    return new NextResponse(new Uint8Array(exported.buffer), {
      headers: {
        'Content-Type': exported.mimeType,
        'Content-Disposition': `attachment; filename="sbmc_students_bulk.${exported.extension}"`,
      },
    });
  }

  // Individual Student Full / Selective Profile Export (PDF, DOCX, XLSX, CSV, and ZIP with Photos & Videos)
  const student = await prisma.student.findUnique({
    where: { id },
    include: {
      user: true,
      batch: true,
      admission: true,
      documents: { where: { isArchived: false } },
      speakingVideos: true,
      attendances: { include: { classSession: { include: { subject: true } } } },
      understandings: { include: { subject: true } },
      questions: { include: { subject: true, responses: true } },
      examResults: { where: { approvalStatus: 'PUBLISHED' }, include: { examination: { include: { subject: true } } } },
      residentialAssigns: { where: { isActive: true }, include: { seat: { include: { room: { include: { floor: { include: { building: true } } } } } } } },
      leaveApplications: true,
    },
  });

  if (!student) return NextResponse.json({ error: 'Student not found.' }, { status: 404 });
  if (user.role === 'STUDENT' && student.userId !== user.id) {
    return NextResponse.json({ error: 'You may only export your own student profile.' }, { status: 403 });
  }

  const cyc = inferCycleLabel(student.batch.name, student.batch.cycleLabel);
  const columns = ['Category', 'Field / Subject', 'Details / Value'];
  const rows: (string | number)[][] = [];

  if (sections.includes('personal')) {
    rows.push(['Personal', 'Student ID / Roll', student.studentIdNumber]);
    rows.push(['Personal', 'Full Name', student.user.fullName]);
    rows.push(['Personal', 'Father Name', student.fatherName || 'N/A']);
    rows.push(['Personal', 'Batch', student.batch.name]);
    rows.push(['Personal', 'Group', formatTrackLabel(student.trackGroup, cyc, false) || '-']);
    rows.push(['Personal', 'English Level', formatEnglishLevelLabel(student.level, cyc, false)]);
    rows.push(['Personal', 'Dawah', formatDawahLabel(student.educationBackground, cyc, false)]);
    rows.push(['Personal', 'Admission No', student.admission?.admissionNumber || 'N/A']);
    rows.push(['Personal', 'Contact Phone', student.user.phone || 'N/A']);
    rows.push(['Personal', 'Emergency Contact', `${student.emergencyContactName || 'N/A'} (${student.emergencyContactPhone || ''})`]);
    const missingDocs = getMissingRequiredDocs(
      student.documents || [],
      Boolean(student.photoUrl),
      Boolean(student.nidNumber?.trim() || student.birthCertNumber?.trim())
    );
    rows.push(['Personal', 'Uploaded Documents', `${student.documents.length} files`]);
    rows.push(['Personal', 'Missing Documents', missingDocs.length > 0 ? missingDocs.map((m) => m.en).join(', ') : 'None (Complete)']);
    rows.push(['Personal', 'Course Status', student.status]);
  }
  if (sections.includes('attendance')) {
    for (const att of student.attendances) {
      rows.push(['Attendance', att.classSession.subject.name, `${att.classSession.sessionDate.toISOString().slice(0, 10)} - ${att.status} (${att.method})`]);
    }
  }
  if (sections.includes('understanding')) {
    for (const u of student.understandings) {
      rows.push(['Subject Understanding (Self-Reported)', u.subject.name, `${u.understandingPercentage}% (${u.notes || 'No notes'})`]);
    }
  }
  if (sections.includes('questions')) {
    for (const q of student.questions) {
      rows.push(['Learning Question', `${q.subject.name} [${q.status}]`, `Q: ${q.questionText} | Teacher Reply: ${q.responses[0]?.responseText || 'Awaiting response'}`]);
    }
  }
  if (sections.includes('results')) {
    for (const r of student.examResults) {
      rows.push(['Published Exam Result', `${r.examination.name} (${r.examination.subject.name})`, `Marks: ${r.marksObtained}/${r.examination.totalMarks} | Grade: ${r.grade}`]);
    }
  }
  if (sections.includes('residential')) {
    const res = student.residentialAssigns[0];
    rows.push([
      'Residential',
      'Current Allocation',
      res ? `${res.seat.room.floor.building.name}, Room ${res.seat.room.roomNumber}, Seat ${res.seat.seatNumber}` : 'Unassigned',
    ]);
  }
  if (sections.includes('leave')) {
    for (const lv of student.leaveApplications) {
      rows.push(['Leave Application', `${lv.leaveType} [${lv.status}]`, `${lv.startDate.toISOString().slice(0, 10)} to ${lv.endDate.toISOString().slice(0, 10)} - ${lv.reason}`]);
    }
  }

  if (format === 'zip') {
    const pdfExport = await generateExportBuffer({
      title: `Central Student Profile: ${student.user.fullName} (${student.studentIdNumber})`,
      subtitle: `${student.batch.name} | Included Sections: ${sections.join(', ')}`,
      columns,
      rows,
      format: 'pdf',
    });
    const csvExport = await generateExportBuffer({
      title: `Central Student Profile: ${student.user.fullName} (${student.studentIdNumber})`,
      subtitle: `${student.batch.name} | Included Sections: ${sections.join(', ')}`,
      columns,
      rows,
      format: 'csv',
    });

    const folder = `${sanitizeZipSegment(student.studentIdNumber)}_${sanitizeZipSegment(student.user.fullName)}`;
    const zipEntries: ZipEntryInput[] = [
      { name: `${folder}/profile_summary.pdf`, data: pdfExport.buffer },
      { name: `${folder}/profile_summary.csv`, data: csvExport.buffer },
      ...(await collectStudentMediaZipEntries(student, folder)),
    ];
    const zipBuf = buildZipArchive(zipEntries);

    await prisma.exportLog.create({
      data: {
        userId: user.id,
        exportType: 'STUDENT_FULL_MEDIA_ZIP',
        format: 'ZIP',
        targetRef: student.studentIdNumber,
        sections: `${sections.join(',')},photos,documents,videos`,
        status: 'SUCCESS',
      },
    });

    return new NextResponse(new Uint8Array(zipBuf), {
      headers: {
        'Content-Type': 'application/zip',
        'Content-Disposition': `attachment; filename="${student.studentIdNumber}_full_package.zip"`,
        'Content-Length': String(zipBuf.length),
      },
    });
  }

  if (format === 'png' || format === 'jpg') {
    const attTotal = student.attendances.length;
    const attPres = student.attendances.filter((a) => a.status === 'PRESENT' || a.status === 'LATE').length;
    const attPct = attTotal > 0 ? Math.round((attPres / attTotal) * 100) : 100;
    const res = student.residentialAssigns[0];
    const seatLabel = res
      ? `${res.seat.room.floor.building.code} • R-${res.seat.room.roomNumber} • ${res.seat.seatNumber}`
      : 'Unassigned';

    const cardImg = await generateStudentProfileCardImage({
      studentIdNumber: student.studentIdNumber,
      registrationNo: student.registrationNo,
      fullName: student.user.fullName,
      fatherName: student.fatherName,
      phone: student.user.phone,
      email: student.user.email,
      dateOfBirth: student.dateOfBirth ? student.dateOfBirth.toISOString().slice(0, 10) : null,
      bloodGroup: student.bloodGroup,
      batchName: student.batch.name,
      level: student.level,
      trackLabel: formatTrackLabel(student.trackGroup, cyc, false) || 'Common',
      seatLabel,
      attendancePct: attPct,
      status: student.status,
    });

    await prisma.exportLog.create({
      data: {
        userId: user.id,
        exportType: 'STUDENT_PROFILE_CARD_IMAGE',
        format: cardImg.extension.toUpperCase(),
        targetRef: student.studentIdNumber,
        status: 'SUCCESS',
      },
    });

    return new NextResponse(new Uint8Array(cardImg.buffer), {
      headers: {
        'Content-Type': cardImg.mimeType,
        'Content-Disposition': `attachment; filename="${student.studentIdNumber}_card.${format === 'jpg' && cardImg.extension === 'png' ? 'png' : cardImg.extension}"`,
      },
    });
  }

  const exported = await generateExportBuffer({
    title: `Central Student Profile: ${student.user.fullName} (${student.studentIdNumber})`,
    subtitle: `${student.batch.name} | Included Sections: ${sections.join(', ')}`,
    columns,
    rows,
    format: format as ExportFormat,
  });

  await prisma.exportLog.create({
    data: {
      userId: user.id,
      exportType: sectionsParam === 'all' ? 'STUDENT_FULL' : 'STUDENT_SELECTIVE',
      format: format.toUpperCase(),
      targetRef: student.studentIdNumber,
      sections: sections.join(','),
      status: 'SUCCESS',
    },
  });

  return new NextResponse(new Uint8Array(exported.buffer), {
    headers: {
      'Content-Type': exported.mimeType,
      'Content-Disposition': `attachment; filename="${student.studentIdNumber}_profile.${exported.extension}"`,
    },
  });
}
