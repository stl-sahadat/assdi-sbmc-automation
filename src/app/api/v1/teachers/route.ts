import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { hashPassword, requireRole, ROLES } from '@/lib/auth';
import { createInAppNotification, logAudit } from '@/lib/audit';
import { normalizeIdentifier } from '@/lib/phone';
import { ExportFormat, generateExportBuffer } from '@/lib/export-engine';
import * as XLSX from 'xlsx';
import path from 'path';

const ALLOWED_STAFF = [ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.COORDINATOR];

interface ParsedTeacherInput {
  fullName: string;
  phone: string;
  academicYear?: string;
  password?: string;
  designation?: string;
  department?: string;
  photoUrl?: string;
}

function pickField(row: Record<string, unknown>, keys: string[]): string {
  for (const k of Object.keys(row)) {
    const cleanKey = k.toLowerCase().replace(/[\s_-]+/g, '');
    if (keys.some((target) => cleanKey.includes(target))) {
      const val = String(row[k] ?? '').trim();
      if (val) return val;
    }
  }
  return '';
}

function mapRawRowsToTeachers(rows: Record<string, unknown>[]): ParsedTeacherInput[] {
  const mapped: ParsedTeacherInput[] = [];
  for (const r of rows) {
    const fullName =
      pickField(r, ['fullname', 'name', 'teachername', 'শিক্ষকেরনাম', 'নাম', 'শিক্ষক']) ||
      String(Object.values(r)[0] || '').trim();
    const rawPhone =
      pickField(r, ['phone', 'mobile', 'contact', 'ফোন', 'নাম্বার', 'মোবাইল']) ||
      String(Object.values(r)[1] || '').trim();
    const { localBd, raw } = normalizeIdentifier(rawPhone);
    const phone = localBd || raw;
    const academicYear = pickField(r, ['year', 'academicyear', 'joiningyear', 'ইয়ার', 'সাল', 'বর্ষ']) || String(new Date().getFullYear());
    const password = pickField(r, ['password', 'pass', 'পাসওয়ার্ড']) || 'TeacherPass2026!';
    const designation = pickField(r, ['designation', 'title', 'post', 'পদবী', 'পদবি']) || 'Instructor';
    const department = pickField(r, ['department', 'dept', 'subject', 'বিভাগ', 'বিষয়']) || 'Business Operations';

    if (fullName && fullName.length >= 2) {
      mapped.push({ fullName, phone, academicYear, password, designation, department });
    }
  }
  return mapped;
}

async function parseUploadedTeacherFile(file: File): Promise<{
  sheets: Array<{ name: string; teachers: ParsedTeacherInput[] }>;
}> {
  const buffer = Buffer.from(await file.arrayBuffer());
  const ext = path.extname(file.name).toLowerCase().replace('.', '');

  if (ext === 'xlsx' || ext === 'xls' || ext === 'csv') {
    const wb = XLSX.read(buffer, { type: 'buffer', raw: true });
    const sheets = wb.SheetNames.map((name) => {
      const ws = wb.Sheets[name];
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '', raw: false });
      return { name, teachers: mapRawRowsToTeachers(rows) };
    });
    return { sheets };
  }

  if (ext === 'pdf') {
    const pdfParse = (await import('pdf-parse')).default;
    const parsed = await pdfParse(buffer);
    const lines = (parsed.text || '')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 2);

    const teachers: ParsedTeacherInput[] = [];
    const defaultYear = String(new Date().getFullYear());
    for (const line of lines) {
      const phoneMatch = line.match(/(?:\+?88)?0?1[3-9]\d[\d\s-]{7,10}/);
      if (!phoneMatch) continue;
      const rawPhone = phoneMatch[0].trim();
      const yearMatch = line.match(/\b(20\d{2}|২ ০\d{2})\b/);
      const namePart = line
        .replace(phoneMatch[0], ' ')
        .replace(/\b20\d{2}\b/g, ' ')
        .replace(/[|,;\t]+/g, ' ')
        .replace(/^\d+[.)\s-]*/, '')
        .trim();
      if (namePart.length >= 2) {
        teachers.push({
          fullName: namePart,
          phone: rawPhone,
          academicYear: yearMatch?.[1] || defaultYear,
          password: 'TeacherPass2026!',
          designation: 'Instructor',
          department: 'Business Operations',
        });
      }
    }
    return { sheets: [{ name: file.name, teachers }] };
  }

  throw new Error(`অসমর্থিত ফাইল ফরম্যাট: .${ext} (শুধু .xlsx, .xls, .csv, বা .pdf দিন)`);
}

async function createSingleTeacherRecord(input: ParsedTeacherInput) {
  const fullName = String(input.fullName || '').trim();
  const { raw, localBd, candidates } = normalizeIdentifier(input.phone);
  const yearClean = String(input.academicYear || new Date().getFullYear())
    .replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d)))
    .trim();

  if (!fullName || !raw) {
    throw new Error('শিক্ষকের নাম এবং ফোন নাম্বার আবশ্যক।');
  }

  const dup = await prisma.user.findFirst({
    where: {
      OR: [
        { phone: { in: candidates } },
        { loginId: { in: candidates } },
      ],
    },
  });
  if (dup) {
    throw new Error(`এই ফোন নাম্বার (${localBd || raw}) ইতিমধ্যেই নিবন্ধিত রয়েছে।`);
  }

  const existingCount = await prisma.teacherProfile.count();
  let seq = existingCount + 1;
  let teacherCode = `TCH-${yearClean || new Date().getFullYear()}-${String(seq).padStart(3, '0')}`;
  while (
    (await prisma.teacherProfile.findUnique({ where: { teacherCode } })) ||
    (await prisma.user.findUnique({ where: { loginId: teacherCode } }))
  ) {
    seq += 1;
    teacherCode = `TCH-${yearClean || new Date().getFullYear()}-${String(seq).padStart(3, '0')}`;
  }

  const pwHash = await hashPassword(String(input.password || '').trim() || 'TeacherPass2026!');
  const canonicalPhone = localBd || raw;

  return prisma.$transaction(async (tx) => {
    const u = await tx.user.create({
      data: {
        loginId: teacherCode,
        fullName,
        role: 'TEACHER',
        phone: canonicalPhone,
        passwordHash: pwHash,
        locale: 'bn',
      },
    });
    const profile = await tx.teacherProfile.create({
      data: {
        userId: u.id,
        teacherCode,
        academicYear: yearClean || String(new Date().getFullYear()),
        designation: String(input.designation || '').trim() || 'Instructor',
        department: String(input.department || '').trim() || 'Business Operations',
        photoUrl: input.photoUrl ? String(input.photoUrl) : null,
      },
    });
    return { user: u, profile };
  });
}

export async function GET(req: NextRequest) {
  const { user, error } = await requireRole(req, [...ALLOWED_STAFF, ROLES.TEACHER]);
  if (error || !user) return error;

  const format = req.nextUrl.searchParams.get('export') as ExportFormat | null;
  const search = req.nextUrl.searchParams.get('search')?.trim() || '';

  const isTeacherUser = user.role === ROLES.TEACHER;
  const teachers = await prisma.teacherProfile.findMany({
    where: isTeacherUser
      ? { userId: user.id }
      : search
      ? {
          OR: [
            { teacherCode: { contains: search } },
            { academicYear: { contains: search } },
            { designation: { contains: search } },
            { department: { contains: search } },
            { user: { fullName: { contains: search } } },
            { user: { phone: { contains: search } } },
          ],
        }
      : {},
    include: {
      user: {
        select: {
          id: true,
          loginId: true,
          fullName: true,
          email: true,
          phone: true,
          isActive: true,
          teacherAssignments: { include: { batch: true, subject: true } },
          taughtSessions: {
            include: { batch: { select: { name: true, code: true } }, subject: { select: { name: true, nameBn: true } } },
            orderBy: { sessionDate: 'desc' },
          },
          assignedQuestions: { select: { id: true, status: true, isOverdue: true } },
          teacherAttendances: { orderBy: { date: 'desc' }, take: 15 },
          teacherLeaves: { orderBy: { createdAt: 'desc' }, take: 10 },
        },
      },
    },
    orderBy: { createdAt: 'desc' },
  });

  if (format && ['xlsx', 'csv', 'pdf', 'docx'].includes(format)) {
    const columns = ['Code', 'Full Name', 'Phone', 'Year', 'Designation', 'Department', 'Subjects', 'Status'];
    const rows = teachers.map((t) => [
      t.teacherCode,
      t.user.fullName,
      t.user.phone || '-',
      t.academicYear || '-',
      t.designation,
      t.department,
      Array.from(new Set(t.user.teacherAssignments.map((a) => a.subject.name))).join('; ') || '-',
      t.employmentStatus,
    ]);

    const exported = await generateExportBuffer({
      title: 'ASSDI SBMC Teacher Directory',
      columns,
      rows,
      format,
    });

    await prisma.exportLog.create({
      data: { userId: user.id, exportType: 'TEACHER_DIRECTORY', format: format.toUpperCase(), status: 'SUCCESS' },
    });

    return new NextResponse(new Uint8Array(exported.buffer), {
      headers: {
        'Content-Type': exported.mimeType,
        'Content-Disposition': `attachment; filename="sbmc_teachers.${exported.extension}"`,
      },
    });
  }

  return NextResponse.json({
    teachers,
    batches: await prisma.batch.findMany({ orderBy: { name: 'asc' } }),
    subjects: await prisma.subject.findMany({ where: { isActive: true }, orderBy: { name: 'asc' } }),
    teacherLeaves: await prisma.teacherLeave.findMany({
      where: user.role === ROLES.TEACHER ? { teacherUserId: user.id } : {},
      include: { teacherUser: { select: { id: true, fullName: true } } },
      orderBy: { createdAt: 'desc' },
      take: 40,
    }),
    recentAttendances: await prisma.teacherAttendance.findMany({
      where: isTeacherUser ? { teacherUserId: user.id } : {},
      include: { teacherUser: { select: { id: true, fullName: true } } },
      orderBy: { date: 'desc' },
      take: 40,
    }),
    scheduleConflicts: (() => {
      const conflicts: Array<{ teacherId: string; teacherName: string; message: string }> = [];
      for (const t of teachers) {
        const sess = (t.user.taughtSessions || []).filter((s: any) => s.classStatus !== 'CANCELLED');
        for (let i = 0; i < sess.length; i++) {
          for (let j = i + 1; j < sess.length; j++) {
            const d1 = new Date(sess[i].sessionDate).toISOString().slice(0, 10);
            const d2 = new Date(sess[j].sessionDate).toISOString().slice(0, 10);
            const overlaps = sess[i].startTime < sess[j].endTime && sess[i].endTime > sess[j].startTime;
            if (d1 === d2 && overlaps) {
              conflicts.push({
                teacherId: t.user.id,
                teacherName: t.user.fullName,
                message: `${t.user.fullName}: ${d1} (${sess[i].startTime}-${sess[i].endTime} বনাম ${sess[j].startTime}-${sess[j].endTime}) সময়ের সংঘর্ষ রয়েছে`,
              });
            }
          }
        }
      }
      return conflicts;
    })(),
  });
}

export async function POST(req: NextRequest) {
  const { user, error } = await requireRole(req, [...ALLOWED_STAFF, ROLES.TEACHER]);
  if (error || !user) return error;

  const contentType = req.headers.get('content-type') || '';
  const isStaffAdmin = (ALLOWED_STAFF as readonly string[]).includes(user.role);

  // Multipart Excel / CSV / PDF parser for Teacher Import preview
  if (contentType.includes('multipart/form-data')) {
    if (!isStaffAdmin) {
      return NextResponse.json({ error: 'Only Admin or Coordinator can import teachers.' }, { status: 403 });
    }
    try {
      const formData = await req.formData();
      const file = formData.get('file') as File | null;
      if (!file) return NextResponse.json({ error: 'কোনো ফাইল পাওয়া যায়নি।' }, { status: 400 });
      const parsed = await parseUploadedTeacherFile(file);
      return NextResponse.json({ success: true, fileName: file.name, sheets: parsed.sheets });
    } catch (err: any) {
      return NextResponse.json({ error: err?.message || 'ফাইল পার্স করতে সমস্যা হয়েছে।' }, { status: 400 });
    }
  }

  try {
    const body = await req.json();

    if (
      !isStaffAdmin &&
      body.action !== 'request_teacher_leave' &&
      body.action !== 'upload_teacher_photo' &&
      body.action !== 'update_my_profile'
    ) {
      return NextResponse.json({ error: 'Only Admin or Coordinator can perform this teacher management action.' }, { status: 403 });
    }

    if (body.action === 'update_my_profile') {
      const targetUserId = isStaffAdmin && body.teacherUserId ? String(body.teacherUserId).trim() : user.id;
      const phoneInput = String(body.phone || '').trim();
      const emailInput = String(body.email || '').trim();
      const addressInput = String(body.address || '').trim();
      const bioInput = String(body.bio || '').trim();

      const { localBd, raw } = normalizeIdentifier(phoneInput);
      const cleanPhone = localBd || raw || null;

      await prisma.$transaction(async (tx) => {
        await tx.user.update({
          where: { id: targetUserId },
          data: {
            ...(phoneInput ? { phone: cleanPhone } : {}),
            ...(body.email !== undefined ? { email: emailInput || null } : {}),
          },
        });
        await tx.teacherProfile.update({
          where: { userId: targetUserId },
          data: {
            ...(body.address !== undefined ? { address: addressInput || null } : {}),
            ...(body.bio !== undefined ? { bio: bioInput || null } : {}),
          },
        });
      });

      const refreshed = await prisma.teacherProfile.findUnique({
        where: { userId: targetUserId },
        include: {
          user: { select: { id: true, fullName: true, phone: true, email: true, loginId: true } },
        },
      });
      return NextResponse.json({ success: true, profile: refreshed });
    }

    if (body.action === 'upload_teacher_photo') {
      const targetUserId = isStaffAdmin ? String(body.teacherUserId || user.id).trim() : user.id;
      const photoUrl = String(body.photoUrl || '').trim();
      if (!photoUrl) return NextResponse.json({ error: 'Photo data or URL required.' }, { status: 400 });
      const updated = await prisma.teacherProfile.update({
        where: { userId: targetUserId },
        data: { photoUrl },
      });
      return NextResponse.json({ success: true, profile: updated });
    }

    if (body.action === 'fetch_google_sheet') {
      const rawUrl = String(body.url || '').trim();
      const idMatch = rawUrl.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
      if (!idMatch?.[1]) {
        return NextResponse.json({ error: 'সঠিক Google Sheet URL দিন।' }, { status: 400 });
      }
      const gidMatch = rawUrl.match(/[?&#]gid=(\d+)/);
      const exportUrl = `https://docs.google.com/spreadsheets/d/${idMatch[1]}/export?format=xlsx${gidMatch?.[1] ? `&gid=${gidMatch[1]}` : ''}`;
      const sheetRes = await fetch(exportUrl, { redirect: 'follow' });
      if (!sheetRes.ok) {
        return NextResponse.json(
          { error: 'গুগল শিটটি পাবলিক নয় বা পড়া যায়নি (Anyone with the link চালু করুন অথবা .xlsx আপলোড করুন)।' },
          { status: 403 }
        );
      }
      const buf = Buffer.from(await sheetRes.arrayBuffer());
      const wb = XLSX.read(buf, { type: 'buffer' });
      const sheets = wb.SheetNames.map((name) => {
        const ws = wb.Sheets[name];
        const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' });
        return { name, teachers: mapRawRowsToTeachers(rows) };
      });
      return NextResponse.json({ success: true, fileName: `Google Sheet (${wb.SheetNames.length})`, sheets });
    }

    if (body.action === 'record_attendance') {
      const date = new Date(body.date || new Date());
      date.setHours(0, 0, 0, 0);
      const att = await prisma.teacherAttendance.upsert({
        where: { teacherUserId_date: { teacherUserId: body.teacherUserId, date } },
        update: { status: body.status, remarks: body.remarks || null, checkInTime: body.checkInTime || null },
        create: {
          teacherUserId: body.teacherUserId,
          date,
          status: body.status || 'PRESENT',
          checkInTime: body.checkInTime || null,
          remarks: body.remarks || null,
          recordedById: user.id,
        },
      });
      await logAudit({ actorUserId: user.id, action: 'TEACHER_ATTENDANCE', entityName: 'TeacherAttendance', entityId: att.id, newValues: att });
      return NextResponse.json({ success: true, attendance: att });
    }

    if (body.action === 'create_teacher') {
      const created = await createSingleTeacherRecord({
        fullName: body.fullName,
        phone: body.phone,
        academicYear: body.academicYear,
        password: body.password,
        designation: body.designation,
        department: body.department,
        photoUrl: body.photoUrl,
      });
      await logAudit({
        actorUserId: user.id,
        action: 'CREATE_TEACHER',
        entityName: 'TeacherProfile',
        entityId: created.profile.id,
        newValues: created.profile,
      });
      return NextResponse.json({ success: true, teacher: created }, { status: 201 });
    }

    if (body.action === 'bulk_create_teachers') {
      const list: ParsedTeacherInput[] = Array.isArray(body.teachers) ? body.teachers : [];
      if (list.length === 0) {
        return NextResponse.json({ error: 'ইমপোর্ট করার জন্য কোনো শিক্ষক পাওয়া যায়নি।' }, { status: 400 });
      }
      let createdCount = 0;
      const skipped: Array<{ fullName: string; reason: string }> = [];

      for (const item of list) {
        try {
          await createSingleTeacherRecord(item);
          createdCount += 1;
        } catch (err: any) {
          skipped.push({ fullName: item.fullName || 'Unknown', reason: err?.message || 'Error' });
        }
      }

      await logAudit({
        actorUserId: user.id,
        action: 'BULK_IMPORT_TEACHERS',
        entityName: 'TeacherProfile',
        newValues: { createdCount, skippedCount: skipped.length },
      });

      return NextResponse.json({ success: true, createdCount, skipped }, { status: 201 });
    }

    if (body.action === 'assign_subject') {
      const assignment = await prisma.teacherAssignment.create({
        data: {
          teacherUserId: body.teacherUserId,
          batchId: body.batchId,
          subjectId: body.subjectId,
          isPrimary: body.isPrimary !== false,
        },
      });
      await logAudit({ actorUserId: user.id, action: 'ASSIGN_TEACHER', entityName: 'TeacherAssignment', entityId: assignment.id, newValues: assignment });
      return NextResponse.json({ success: true, assignment }, { status: 201 });
    }

    if (body.action === 'unassign_subject') {
      const assignmentId = String(body.assignmentId || '').trim();
      if (!assignmentId) return NextResponse.json({ error: 'Assignment ID required.' }, { status: 400 });
      await prisma.teacherAssignment.delete({ where: { id: assignmentId } });
      await logAudit({ actorUserId: user.id, action: 'UNASSIGN_TEACHER_SUBJECT', entityName: 'TeacherAssignment', entityId: assignmentId });
      return NextResponse.json({ success: true });
    }

    if (body.action === 'request_teacher_leave') {
      const teacherUserId = isStaffAdmin ? String(body.teacherUserId || '').trim() : user.id;
      const reason = String(body.reason || '').trim();
      if (!teacherUserId || !body.startDate || !body.endDate || !reason) {
        return NextResponse.json({ error: 'শিক্ষক, তারিখ ও ছুটির কারণ অবশ্যই দিতে হবে।' }, { status: 400 });
      }
      const lv = await prisma.teacherLeave.create({
        data: {
          teacherUserId,
          startDate: new Date(body.startDate),
          endDate: new Date(body.endDate),
          reason,
          status: 'PENDING',
          substituteUserId: body.substituteUserId || null,
        },
      });
      await logAudit({ actorUserId: user.id, action: 'REQUEST_TEACHER_LEAVE', entityName: 'TeacherLeave', entityId: lv.id, newValues: lv });
      return NextResponse.json({ success: true, leave: lv }, { status: 201 });
    }

    if (body.action === 'review_teacher_leave') {
      const leaveId = String(body.id || '').trim();
      const status = body.status === 'APPROVED' ? 'APPROVED' : 'REJECTED';
      const substituteUserId = String(body.substituteUserId || '').trim() || null;

      const lv = await prisma.teacherLeave.update({
        where: { id: leaveId },
        data: {
          status,
          substituteUserId,
          approvedById: user.id,
          reviewedAt: new Date(),
        },
      });

      let affectedSessionsCount = 0;
      if (status === 'APPROVED' && substituteUserId && body.applyToRoutines !== false) {
        const startDay = new Date(lv.startDate);
        startDay.setHours(0, 0, 0, 0);
        const endDay = new Date(lv.endDate);
        endDay.setHours(23, 59, 59, 999);

        // Per Double Approval Rule (PDF Card 7): reassigning substitute teacher resets routine sessions to DRAFT!
        const updatedSessions = await prisma.classSession.updateMany({
          where: {
            teacherUserId: lv.teacherUserId,
            sessionDate: { gte: startDay, lte: endDay },
            classStatus: { not: 'CANCELLED' },
          },
          data: {
            teacherUserId: substituteUserId,
            approvalStatus: 'DRAFT',
            step1ApprovedBy: null,
            step1ApprovedAt: null,
            publishedBy: null,
            publishedAt: null,
          },
        });
        affectedSessionsCount = updatedSessions.count;

        await createInAppNotification({
          userId: substituteUserId,
          type: 'SYSTEM',
          title: 'বিকল্প শিক্ষক হিসেবে দায়িত্ব প্রদান',
          body: `${new Date(lv.startDate).toISOString().slice(0, 10)} → ${new Date(lv.endDate).toISOString().slice(0, 10)} তারিখে বিকল্প ক্লাসের দায়িত্ব দেওয়া হয়েছে (${affectedSessionsCount}টি ক্লাস ২-ধাপ রুটিন অনুমোদনের জন্য DRAFT হয়েছে)।`,
          linkUrl: '/teacher',
        });
      }

      await logAudit({
        actorUserId: user.id,
        action: `TEACHER_LEAVE_${status}`,
        entityName: 'TeacherLeave',
        entityId: leaveId,
        newValues: { status, substituteUserId, affectedSessionsCount },
      });

      return NextResponse.json({ success: true, leave: lv, affectedSessionsCount });
    }

    return NextResponse.json({ error: 'Unknown action.' }, { status: 400 });
  } catch (err: any) {
    const msg = err?.message || 'Teacher operation failed.';
    const status = msg.includes('ইতিমধ্যেই') ? 409 : 400;
    return NextResponse.json({ error: msg }, { status });
  }
}

export async function DELETE(req: NextRequest) {
  const { user, error } = await requireRole(req, ALLOWED_STAFF);
  if (error || !user) return error;

  const profileId = req.nextUrl.searchParams.get('id');
  if (!profileId) {
    return NextResponse.json({ error: 'Teacher ID is required.' }, { status: 400 });
  }

  const profile = await prisma.teacherProfile.findUnique({ where: { id: profileId } });
  if (!profile) {
    return NextResponse.json({ error: 'Teacher not found.' }, { status: 404 });
  }

  await prisma.user.delete({ where: { id: profile.userId } });
  await logAudit({
    actorUserId: user.id,
    action: 'DELETE_TEACHER',
    entityName: 'TeacherProfile',
    entityId: profileId,
  });
  return NextResponse.json({ success: true });
}
