import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { hashPassword, requireRole, ROLES } from '@/lib/auth';
import { logAudit } from '@/lib/audit';
import { normalizeIdentifier } from '@/lib/phone';
import { allocateBatchIdentifiers, ensureSbmcCourse, resolveBatchDates } from '@/lib/batch-helpers';
import { inferCycleLabel } from '@/lib/group-labels';
import { parseDocxBuffer, parseUploadedBatchFile, parseWorkbookBuffer, toEnDigits } from '@/lib/batch-sheet-parser';

const STAFF_WRITE = [ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.COORDINATOR];

export async function POST(req: NextRequest) {
  const { user, error } = await requireRole(req, STAFF_WRITE);
  if (error || !user) return error;

  const contentType = req.headers.get('content-type') || '';

  // 1. Parse uploaded Excel / CSV / DOCX / PDF file for live preview
  if (contentType.includes('multipart/form-data')) {
    try {
      const formData = await req.formData();
      const file = formData.get('file') as File | null;
      const batchOverride = String(formData.get('batchName') || '').trim();
      if (!file) {
        return NextResponse.json({ error: 'কোনো ফাইল নির্বাচন করা হয়নি।' }, { status: 400 });
      }
      const parsed = await parseUploadedBatchFile(file, batchOverride || undefined);
      return NextResponse.json({ success: true, ...parsed });
    } catch (err: any) {
      return NextResponse.json({ error: err?.message || 'ফাইল পড়া যায়নি।' }, { status: 400 });
    }
  }

  try {
    const body = await req.json();

    // 2. Fetch public Google Sheet OR Google Docs URL for live preview
    if (body.action === 'fetch_url') {
      const rawUrl = String(body.url || '').trim();
      const batchOverride = String(body.batchName || '').trim() || undefined;

      const sheetMatch = rawUrl.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/i);
      const docMatch = rawUrl.match(/\/document\/d\/([a-zA-Z0-9-_]+)/i);

      if (sheetMatch?.[1]) {
        const gidMatch = rawUrl.match(/[?&#]gid=(\d+)/);
        const exportUrl = `https://docs.google.com/spreadsheets/d/${sheetMatch[1]}/export?format=xlsx${gidMatch?.[1] ? `&gid=${gidMatch[1]}` : ''}`;
        const res = await fetch(exportUrl, { redirect: 'follow' });
        if (!res.ok) {
          return NextResponse.json(
            { error: 'গুগল শিটটি অ্যাক্সেস করা যায়নি। Share -> Anyone with the link (Viewer) চালু করুন।' },
            { status: 403 }
          );
        }
        const cType = String(res.headers.get('content-type') || '').toLowerCase();
        if (cType.includes('text/html')) {
          return NextResponse.json(
            { error: 'গুগল শিটটি প্রাইভেট অবস্থায় আছে! Share -> Anyone with the link (Viewer) চালু করে আবার চেষ্টা করুন।' },
            { status: 403 }
          );
        }
        const buf = Buffer.from(await res.arrayBuffer());
        const sheets = parseWorkbookBuffer(buf, `Google Sheet`, batchOverride);
        return NextResponse.json({
          success: true,
          fileName: `Google Sheet (${sheets.length} ট্যাব)`,
          sheets,
        });
      }

      if (docMatch?.[1]) {
        const exportUrl = `https://docs.google.com/document/d/${docMatch[1]}/export?format=docx`;
        const res = await fetch(exportUrl, { redirect: 'follow' });
        if (!res.ok) {
          return NextResponse.json(
            { error: 'গুগল ডক্সটি অ্যাক্সেস করা যায়নি। Share -> Anyone with the link (Viewer) চালু করুন।' },
            { status: 403 }
          );
        }
        const cType = String(res.headers.get('content-type') || '').toLowerCase();
        if (cType.includes('text/html')) {
          return NextResponse.json(
            { error: 'গুগল ডক্সটি প্রাইভেট অবস্থায় আছে! Share -> Anyone with the link (Viewer) চালু করে আবার চেষ্টা করুন।' },
            { status: 403 }
          );
        }
        const buf = Buffer.from(await res.arrayBuffer());
        const sheets = parseDocxBuffer(buf, 'Google Doc.docx', batchOverride);
        return NextResponse.json({
          success: true,
          fileName: 'Google Docs',
          sheets,
        });
      }

      return NextResponse.json(
        { error: 'সঠিক Google Sheet বা Google Docs URL দিন (docs.google.com/spreadsheets/d/... বা document/d/...)।' },
        { status: 400 }
      );
    }

    // 3. Commit batch creation + bulk student import into database
    if (body.action === 'commit_import') {
      const rawStudents = Array.isArray(body.students) ? body.students : [];
      const skipDuplicates = body.skipDuplicates !== false;
      const allowedTracks = ['COMMON', 'CREATIVE_A', 'CREATIVE_B', 'BUSINESS'];
      const requestedTrackRaw = String(body.trackGroup || '').trim().toUpperCase();
      const defaultTrackGroup = allowedTracks.includes(requestedTrackRaw) ? requestedTrackRaw : undefined;
      if (rawStudents.length === 0) {
        return NextResponse.json({ error: 'ইমপোর্ট করার জন্য কোনো শিক্ষার্থীর তথ্য পাওয়া যায়নি।' }, { status: 400 });
      }

      const { startDate, expectedEndDate } = resolveBatchDates(body.startDate, body.expectedEndDate);
      const course = await ensureSbmcCourse();

      const existingStudents = await prisma.student.findMany({
        select: { studentIdNumber: true },
      });
      const existingRolls = new Set(
        existingStudents.map((s) => toEnDigits(s.studentIdNumber).replace(/[#,\s]/g, '').trim().toLowerCase())
      );

      const existingUsers = await prisma.user.findMany({ select: { loginId: true, email: true } });
      const existingLogins = new Set(existingUsers.map((u) => u.loginId.toLowerCase()));
      const existingEmails = new Set(
        existingUsers.map((u) => (u.email || '').trim().toLowerCase()).filter(Boolean)
      );

      const existingBatches = await prisma.batch.findMany();
      const batchCache = new Map<string, typeof existingBatches[number]>();
      for (const b of existingBatches) {
        batchCache.set(b.name.trim().toLowerCase(), b);
      }

      const pwHash = await hashPassword('StudentPass2026!');

      let importedCount = 0;
      let skippedCount = 0;
      let createdBatchesCount = 0;
      const seenRollsInUpload = new Set<string>();
      const batchStudentCounts = new Map<string, number>();

      for (const row of rawStudents) {
        const cleanRoll = toEnDigits(row.rollNo || '').replace(/[#,\s]/g, '').trim();
        const fullName = String(row.fullName || '').trim();
        const batchName = String(row.batchName || '').trim() || 'SBMC Batch';
        if (!cleanRoll || !fullName) continue;

        const rollKey = cleanRoll.toLowerCase();
        if (seenRollsInUpload.has(rollKey)) continue;
        seenRollsInUpload.add(rollKey);

        if (skipDuplicates && (existingRolls.has(rollKey) || existingLogins.has(rollKey))) {
          skippedCount += 1;
          continue;
        }

        // Ensure target batch exists
        let targetBatch = batchCache.get(batchName.toLowerCase());
        if (!targetBatch) {
          const { batchNumber, code } = await allocateBatchIdentifiers(batchName);
          targetBatch = await prisma.batch.create({
            data: {
              courseId: course.id,
              batchNumber,
              code,
              name: batchName,
              cycleLabel: inferCycleLabel(batchName, body.cycleLabel),
              level: 'LEVEL_1',
              campus: 'Kazi Bari Campus, North Badda, Dhaka',
              capacity: 200,
              startDate,
              expectedEndDate,
              status: 'ONGOING',
            },
          });
          batchCache.set(batchName.toLowerCase(), targetBatch);
          createdBatchesCount += 1;
        }

        const rawPhone = String(row.phone || '').trim();
        const { localBd, raw: rawPhoneNorm } = normalizeIdentifier(rawPhone);
        const canonicalPhone = localBd || rawPhoneNorm || null;
        const fatherName = String(row.fatherName || '').trim() || null;
        const rawEmail = String(row.email || '').trim().toLowerCase();
        const canonicalEmail =
          rawEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail) && !existingEmails.has(rawEmail)
            ? rawEmail
            : null;
        if (canonicalEmail) existingEmails.add(canonicalEmail);

        const parsedDob = row.dateOfBirth ? new Date(String(row.dateOfBirth)) : null;
        const safeDob = parsedDob && !Number.isNaN(parsedDob.getTime()) ? parsedDob : null;
        const bloodGroup = String(row.bloodGroup || '').trim() || null;
        const address = String(row.address || '').trim() || null;
        const nidNumber = String(row.nidNumber || '').trim() || null;
        const birthCertNumber = String(row.birthCertNumber || '').trim() || null;
        const emergencyContactName = String(row.emergencyContactName || '').trim() || null;
        const emergencyContactPhone = String(row.emergencyContactPhone || '').trim() || null;

        const rowTrackRaw = String(row.trackGroup || '').trim().toUpperCase();
        const resolvedTrackGroup = allowedTracks.includes(rowTrackRaw) ? rowTrackRaw : defaultTrackGroup;
        const rowLevelRaw = String(row.level || '').trim().toUpperCase();
        const resolvedLevel = ['LEVEL_1', 'LEVEL_2'].includes(rowLevelRaw) ? rowLevelRaw : targetBatch.level;
        const rowEduRaw = String(row.educationBackground || '').trim().toUpperCase();
        const resolvedEducation = ['GENERAL', 'ALIYA', 'QAWMI'].includes(rowEduRaw) ? rowEduRaw : 'GENERAL';

        let loginId = cleanRoll;
        let suffix = 2;
        while (existingLogins.has(loginId.toLowerCase())) {
          loginId = `${cleanRoll}-${suffix}`;
          suffix += 1;
        }
        existingLogins.add(loginId.toLowerCase());
        existingRolls.add(rollKey);

        const batchTag = String(targetBatch.batchNumber).padStart(3, '0');
        const year = new Date().getFullYear();
        const currentBatchCount =
          batchStudentCounts.get(targetBatch.id) ??
          (await prisma.student.count({ where: { batchId: targetBatch.id } }));
        const nextSeq = currentBatchCount + 1;
        batchStudentCounts.set(targetBatch.id, nextSeq);

        const regNo = `REG-${year}-${batchTag}-${String(nextSeq).padStart(3, '0')}-${cleanRoll}`.slice(0, 48);
        const admNo = `ADM-${year}-${batchTag}-${String(nextSeq).padStart(3, '0')}-${cleanRoll}`.slice(0, 48);

        await prisma.$transaction(async (tx) => {
          const newUser = await tx.user.create({
            data: {
              loginId,
              fullName,
              role: 'STUDENT',
              email: canonicalEmail,
              phone: canonicalPhone,
              passwordHash: pwHash,
              locale: 'bn',
              mustChangePassword: true,
            },
          });

          const createdStudent = await tx.student.create({
            data: {
              userId: newUser.id,
              studentIdNumber: cleanRoll,
              registrationNo: regNo,
              fatherName,
              batchId: targetBatch.id,
              level: resolvedLevel,
              ...(resolvedTrackGroup ? { trackGroup: resolvedTrackGroup } : {}),
              educationBackground: resolvedEducation,
              dateOfBirth: safeDob,
              bloodGroup,
              address,
              nidNumber,
              birthCertNumber,
              emergencyContactName,
              emergencyContactPhone,
              isRegistered: false,
              status: 'ACTIVE',
            },
          });

          await tx.admission.create({
            data: {
              studentId: createdStudent.id,
              admissionNumber: admNo,
              batchId: targetBatch.id,
              level: targetBatch.level,
              status: 'COMPLETED',
              createdById: user.id,
            },
          });
        });

        importedCount += 1;
      }

      if (importedCount === 0 && skippedCount > 0) {
        return NextResponse.json(
          {
            error: `এই ফাইলের সকল শিক্ষার্থী (${skippedCount} জন) ইতিমধ্যেই ডেটাবেজে রয়েছে।`,
            importedCount: 0,
            skippedCount,
          },
          { status: 409 }
        );
      }

      await prisma.importJob.create({
        data: {
          createdById: user.id,
          filename: String(body.fileName || 'Batch Sheet Import'),
          targetModule: 'STUDENTS',
          mode: 'CONVERT_AND_IMPORT',
          status: 'COMPLETED',
          totalRows: rawStudents.length,
          insertedCount: importedCount,
          duplicateCount: skippedCount,
        },
      });

      await logAudit({
        actorUserId: user.id,
        action: 'IMPORT_BATCH_STUDENTS',
        entityName: 'Batch',
        entityId: 'BULK_IMPORT',
        newValues: { importedCount, skippedCount, createdBatchesCount },
      });

      return NextResponse.json({
        success: true,
        importedCount,
        skippedCount,
        createdBatchesCount,
        message:
          skippedCount > 0
            ? `${importedCount} জন নতুন শিক্ষার্থী ইমপোর্ট হয়েছে (${skippedCount} জন আগে থেকেই থাকায় স্কিপ হয়েছে)।`
            : `${createdBatchesCount > 0 ? `${createdBatchesCount}টি নতুন ব্যাচসহ ` : ''}মোট ${importedCount} জন শিক্ষার্থী সফলভাবে সংরক্ষিত হয়েছে।`,
      });
    }

    return NextResponse.json({ error: 'Unsupported import action.' }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'ইমপোর্ট প্রক্রিয়ায় সমস্যা হয়েছে।' }, { status: 400 });
  }
}
