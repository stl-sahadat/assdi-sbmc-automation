import { NextRequest, NextResponse } from 'next/server';
import * as XLSX from 'xlsx';
import { prisma } from '@/lib/prisma';
import { requireRole, ROLES } from '@/lib/auth';
import { logAudit } from '@/lib/audit';
import { toEnDigits } from '@/lib/batch-sheet-parser';
import {
  normalizeEducationInput,
  normalizeLevelInput,
  normalizeTrackInput,
} from '@/lib/group-labels';

const STAFF_WRITE = [ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.COORDINATOR];

export async function POST(req: NextRequest) {
  const { user, error } = await requireRole(req, STAFF_WRITE);
  if (error || !user) return error;

  const contentType = req.headers.get('content-type') || '';

  // 1. Parse uploaded Excel/CSV sheet to preview Group / English Level / Dawah updates by Roll No
  if (contentType.includes('multipart/form-data')) {
    try {
      const formData = await req.formData();
      const file = formData.get('file') as File | null;
      if (!file) return NextResponse.json({ error: 'কোনো ফাইল পাওয়া যায়নি।' }, { status: 400 });

      const buf = Buffer.from(await file.arrayBuffer());
      const wb = XLSX.read(buf, { type: 'buffer', raw: true });
      const updates: Array<{
        rollNo: string;
        trackGroup?: string | null;
        level?: string | null;
        educationBackground?: string | null;
      }> = [];

      for (const sName of wb.SheetNames) {
        const ws = wb.Sheets[sName];
        const rawRows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '', raw: false });
        if (rawRows.length < 2) continue;

        let headerIdx = 0;
        for (let i = 0; i < Math.min(rawRows.length, 6); i++) {
          const r = rawRows[i];
          if (Array.isArray(r) && r.some((c) => /roll|রোল|id|আইডি/i.test(String(c || '')))) {
            headerIdx = i;
            break;
          }
        }

        const headers = (rawRows[headerIdx] || []).map((h) => String(h || '').trim().toLowerCase());
        const rollCol = headers.findIndex((h) => /roll|রোল|student_id|আইডি/i.test(h));
        const groupCol = headers.findIndex((h) => /group|track|গ্রুপ|বিভাগ|department|trade/i.test(h));
        const levelCol = headers.findIndex((h) => /level|লেভেল|english/i.test(h));
        const eduCol = headers.findIndex((h) => /education|dawah|দাওয়াহ|মাধ্যম|madrasa|মাদ্রাসা|background/i.test(h));

        if (rollCol === -1) continue;

        for (let i = headerIdx + 1; i < rawRows.length; i++) {
          const r = rawRows[i];
          if (!Array.isArray(r)) continue;
          const rollNo = toEnDigits(r[rollCol] || '').replace(/[#,\s]/g, '').trim();
          if (!rollNo) continue;

          const trackGroup = groupCol !== -1 ? normalizeTrackInput(r[groupCol]) : null;
          const level = levelCol !== -1 ? normalizeLevelInput(r[levelCol]) : null;
          const educationBackground = eduCol !== -1 ? normalizeEducationInput(r[eduCol]) : null;

          if (trackGroup || level || educationBackground) {
            updates.push({ rollNo, trackGroup, level, educationBackground });
          }
        }
      }

      return NextResponse.json({ success: true, fileName: file.name, updates });
    } catch (err: any) {
      return NextResponse.json({ error: err?.message || 'শিট পড়া যায়নি।' }, { status: 400 });
    }
  }

  try {
    const body = await req.json();

    // 2. Bulk update via selected checkboxes in Student List
    if (body.action === 'bulk_assign') {
      const studentIds = Array.isArray(body.studentIds) ? body.studentIds.filter(Boolean) : [];
      if (studentIds.length === 0) {
        return NextResponse.json({ error: 'কমপক্ষে একজন শিক্ষার্থী নির্বাচন করুন।' }, { status: 400 });
      }

      const data: Record<string, string> = {};
      if (body.trackGroup && ['COMMON', 'CREATIVE_A', 'CREATIVE_B', 'BUSINESS'].includes(body.trackGroup)) {
        data.trackGroup = body.trackGroup;
      }
      if (body.level && ['LEVEL_1', 'LEVEL_2'].includes(body.level)) {
        data.level = body.level;
      }
      if (body.educationBackground && ['GENERAL', 'ALIYA', 'QAWMI'].includes(body.educationBackground)) {
        data.educationBackground = body.educationBackground;
      }

      if (Object.keys(data).length === 0) {
        return NextResponse.json({ error: 'কমপক্ষে একটি গ্রুপ, ইংরেজি লেভেল বা দাওয়াহ বিভাগ নির্বাচন করুন।' }, { status: 400 });
      }

      const updated = await prisma.student.updateMany({
        where: { id: { in: studentIds } },
        data,
      });

      await logAudit({
        actorUserId: user.id,
        action: 'BULK_ASSIGN_GROUPS',
        entityName: 'Student',
        entityId: `${studentIds.length}_STUDENTS`,
        newValues: data,
      });

      return NextResponse.json({
        success: true,
        updatedCount: updated.count,
        message: `${updated.count} জন শিক্ষার্থীর বিভাগ/লেভেল সফলভাবে হালনাগাদ হয়েছে।`,
      });
    }

    // 3. Apply Roll-matched updates from uploaded Excel/CSV sheet
    if (body.action === 'sheet_update') {
      const rows = Array.isArray(body.updates) ? body.updates : [];
      if (rows.length === 0) {
        return NextResponse.json({ error: 'আপডেট করার মতো কোনো ডেটা পাওয়া যায়নি।' }, { status: 400 });
      }

      const allStudents = await prisma.student.findMany({
        select: { id: true, studentIdNumber: true },
      });
      const rollMap = new Map(
        allStudents.map((s) => [toEnDigits(s.studentIdNumber).replace(/[#,\s]/g, '').trim().toLowerCase(), s.id])
      );

      let updatedCount = 0;
      let notFoundCount = 0;

      await prisma.$transaction(async (tx) => {
        for (const row of rows) {
          const rollKey = toEnDigits(row.rollNo || '').replace(/[#,\s]/g, '').trim().toLowerCase();
          const stId = rollMap.get(rollKey);
          if (!stId) {
            notFoundCount += 1;
            continue;
          }
          const data: Record<string, string> = {};
          if (row.trackGroup) data.trackGroup = row.trackGroup;
          if (row.level) data.level = row.level;
          if (row.educationBackground) data.educationBackground = row.educationBackground;
          if (Object.keys(data).length === 0) continue;

          await tx.student.update({ where: { id: stId }, data });
          updatedCount += 1;
        }
      });

      await logAudit({
        actorUserId: user.id,
        action: 'SHEET_ASSIGN_GROUPS',
        entityName: 'Student',
        newValues: { updatedCount, notFoundCount },
      });

      return NextResponse.json({
        success: true,
        updatedCount,
        notFoundCount,
        message: `${updatedCount} জন শিক্ষার্থীর গ্রুপ ও লেভেল শিট থেকে আপডেট হয়েছে${
          notFoundCount > 0 ? ` (${notFoundCount}টি রোল খুঁজে পাওয়া যায়নি)` : ''
        }।`,
      });
    }

    return NextResponse.json({ error: 'Invalid group assignment action.' }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'হালনাগাদ করা যায়নি।' }, { status: 400 });
  }
}
