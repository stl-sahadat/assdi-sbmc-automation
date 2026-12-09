import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { hashPassword, requireRole, ROLES } from '@/lib/auth';
import { logAudit } from '@/lib/audit';
import * as XLSX from 'xlsx';
import path from 'path';
import fs from 'fs/promises';

function detectTargetModule(headers: string[], rawText: string): string {
  const joined = (headers.join(' ') + ' ' + rawText).toLowerCase();
  if (
    joined.includes('written') ||
    joined.includes('practical') ||
    joined.includes('viva') ||
    joined.includes('marks') ||
    joined.includes('exam') ||
    joined.includes('grade')
  ) {
    return 'RESULTS';
  }
  if (
    joined.includes('routine') ||
    joined.includes('start_time') ||
    joined.includes('starttime') ||
    joined.includes('sessiondate') ||
    joined.includes('subject')
  ) {
    return 'ROUTINES';
  }
  if (joined.includes('present') || joined.includes('absent') || joined.includes('attendance')) return 'ATTENDANCE';
  if (joined.includes('seat') || joined.includes('building') || joined.includes('hostel')) return 'RESIDENTIAL';
  return 'STUDENTS';
}

function parseTextRows(text: string): Record<string, string>[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  const rows: Record<string, string>[] = [];
  for (const line of lines) {
    const cols = line.split(/\t|\||,| {2,}/).map((c) => c.trim()).filter(Boolean);
    if (cols.length >= 2) {
      rows.push({
        col_1: cols[0] || '',
        col_2: cols[1] || '',
        col_3: cols[2] || '',
        col_4: cols[3] || '',
        col_5: cols[4] || '',
        rawLine: line,
      });
    } else {
      rows.push({ extracted_text: line });
    }
  }
  return rows;
}

async function runImageOcr(buffer: Buffer): Promise<{ text: string; confidence: number }> {
  try {
    const tesseract = await import('tesseract.js');
    const result = await Promise.race([
      tesseract.recognize(buffer, 'eng'),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('OCR timeout')), 15000)
      ),
    ]);
    return {
      text: result?.data?.text || '',
      confidence: Math.round(result?.data?.confidence || 0),
    };
  } catch {
    return { text: '', confidence: 0 };
  }
}

function normalizeNum(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  const s = String(val)
    .replace(/[০-৯]/g, (c) => String('০১২৩৪৫৬৭৮৯'.indexOf(c)))
    .trim();
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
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

export async function GET(req: NextRequest) {
  const { user, error } = await requireRole(req, [ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.COORDINATOR]);
  if (error || !user) return error;

  const downloadJobId = req.nextUrl.searchParams.get('downloadConverted');
  if (downloadJobId) {
    const upload = await prisma.fileUpload.findUnique({ where: { id: downloadJobId } });
    if (!upload || !upload.extractedJson) {
      return NextResponse.json({ error: 'Extracted data not found.' }, { status: 404 });
    }
    const parsed = JSON.parse(upload.extractedJson);
    const rows: Record<string, any>[] = parsed.rows || [];
    const ws = XLSX.utils.json_to_sheet(rows.length > 0 ? rows : [{ message: 'No tabular rows extracted' }]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Converted_Data');
    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;

    return new NextResponse(new Uint8Array(buf), {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="converted_${upload.originalName.replace(/\.[^.]+$/, '')}.xlsx"`,
      },
    });
  }

  const [uploads, jobs] = await Promise.all([
    prisma.fileUpload.findMany({ orderBy: { uploadedAt: 'desc' }, take: 20 }),
    prisma.importJob.findMany({
      include: { logs: { take: 20 }, createdBy: { select: { fullName: true } } },
      orderBy: { createdAt: 'desc' },
      take: 20,
    }),
  ]);

  return NextResponse.json({ uploads, jobs });
}

export async function POST(req: NextRequest) {
  const { user, error } = await requireRole(req, [ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.COORDINATOR]);
  if (error || !user) return error;

  const contentType = req.headers.get('content-type') || '';

  // Multipart File Upload & OCR / PDF-to-Excel Extraction
  if (contentType.includes('multipart/form-data')) {
    try {
      const formData = await req.formData();
      const file = formData.get('file') as File | null;
      if (!file) return NextResponse.json({ error: 'No file provided.' }, { status: 400 });

      const buffer = Buffer.from(await file.arrayBuffer());
      const ext = path.extname(file.name).toLowerCase().replace('.', '');
      const allowed = ['xlsx', 'xls', 'csv', 'pdf', 'docx', 'pptx', 'jpg', 'jpeg', 'png'];
      if (!allowed.includes(ext)) {
        return NextResponse.json({ error: `Unsupported file type: .${ext}` }, { status: 400 });
      }

      const safeName = `${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
      const uploadDir = path.join(process.cwd(), 'uploads', 'documents');
      await fs.mkdir(uploadDir, { recursive: true });
      const storedPath = path.join(uploadDir, safeName);
      await fs.writeFile(storedPath, buffer);

      let headers: string[] = [];
      let rows: Record<string, any>[] = [];
      let rawText = '';
      const uncertainFlags: string[] = [];

      if (ext === 'xlsx' || ext === 'xls' || ext === 'csv') {
        const wb = XLSX.read(buffer, { type: 'buffer' });
        const sheetName = wb.SheetNames[0];
        const ws = wb.Sheets[sheetName];
        rows = XLSX.utils.sheet_to_json<Record<string, any>>(ws, { defval: '' });
        headers = rows.length > 0 ? Object.keys(rows[0]) : [];
      } else if (ext === 'pdf') {
        try {
          const pdfParse = (await import('pdf-parse')).default;
          const parsed = await pdfParse(buffer);
          rawText = parsed.text || '';
          rows = parseTextRows(rawText);
          headers = rows.length > 0 ? Object.keys(rows[0]) : [];
          if (rawText.trim().length < 20) {
            uncertainFlags.push('Scanned/image PDF detected (minimal text layer). Export pages as PNG/JPG for Tesseract OCR.');
          }
        } catch {
          uncertainFlags.push('PDF parser fallback: verify rows manually before import.');
        }
      } else if (ext === 'jpg' || ext === 'jpeg' || ext === 'png') {
        const ocr = await runImageOcr(buffer);
        rawText = ocr.text;
        rows = rawText.trim()
          ? parseTextRows(rawText)
          : [{ filename: file.name, type: 'IMAGE_OCR', status: 'No readable text extracted' }];
        headers = rows.length > 0 ? Object.keys(rows[0]) : [];
        if (ocr.confidence > 0) {
          uncertainFlags.push(`Tesseract OCR extracted ${rows.length} line(s) (Confidence: ${ocr.confidence}%). Review column mapping before import.`);
        } else {
          uncertainFlags.push('Image uploaded — offline OCR returned low/empty text. Check image clarity.');
        }
      } else {
        rawText = `Uploaded ${ext.toUpperCase()} document (${file.name}, ${buffer.length} bytes).`;
        rows = [{ filename: file.name, type: ext.toUpperCase(), sizeBytes: buffer.length, status: 'Ready' }];
        headers = ['filename', 'type', 'sizeBytes', 'status'];
        uncertainFlags.push(`${ext.toUpperCase()} document — verify extracted metadata before import.`);
      }

      const detectedModule = detectTargetModule(headers, rawText);

      const suggestedMapping: Record<string, string> = {};
      for (const h of headers) {
        const lh = h.toLowerCase();
        if (lh.includes('name') && !lh.includes('subject')) suggestedMapping[h] = 'fullName';
        else if (lh.includes('roll') || lh.includes('studentid') || lh.includes('student_id') || lh === 'id') suggestedMapping[h] = 'studentIdNumber';
        else if (lh.includes('phone') || lh.includes('mobile')) suggestedMapping[h] = 'phone';
        else if (lh.includes('email')) suggestedMapping[h] = 'email';
        else if (lh.includes('bg') || lh.includes('background')) suggestedMapping[h] = 'educationBackground';
        else if (lh.includes('written')) suggestedMapping[h] = 'writtenMarks';
        else if (lh.includes('practical')) suggestedMapping[h] = 'practicalMarks';
        else if (lh.includes('viva')) suggestedMapping[h] = 'vivaMarks';
        else if (lh.includes('mark') || lh.includes('score') || lh.includes('total')) suggestedMapping[h] = 'marksObtained';
        else if (lh.includes('subject')) suggestedMapping[h] = 'subjectName';
        else if (lh.includes('date')) suggestedMapping[h] = 'sessionDate';
        else if (lh.includes('start')) suggestedMapping[h] = 'startTime';
        else if (lh.includes('end')) suggestedMapping[h] = 'endTime';
        else if (lh.includes('room')) suggestedMapping[h] = 'room';
        else if (lh.includes('topic')) suggestedMapping[h] = 'topic';
      }

      const uploadRecord = await prisma.fileUpload.create({
        data: {
          originalName: file.name,
          storedPath,
          fileType: ext.toUpperCase(),
          mimeType: file.type || 'application/octet-stream',
          fileSize: buffer.length,
          detectedModule,
          extractedJson: JSON.stringify({ headers, rows: rows.slice(0, 200), uncertainFlags, suggestedMapping }),
          uploadedById: user.id,
        },
      });

      await logAudit({
        actorUserId: user.id,
        action: 'SMART_FILE_UPLOAD',
        entityName: 'FileUpload',
        entityId: uploadRecord.id,
        newValues: { originalName: file.name, detectedModule, rowCount: rows.length },
      });

      return NextResponse.json({
        success: true,
        upload: uploadRecord,
        analysis: {
          fileType: ext.toUpperCase(),
          detectedModule,
          headers,
          totalRows: rows.length,
          previewRows: rows.slice(0, 25),
          suggestedMapping,
          uncertainFlags,
        },
      });
    } catch (err: any) {
      return NextResponse.json({ error: err?.message || 'File upload/extraction failed.' }, { status: 400 });
    }
  }

  // JSON Actions: Convert Only vs Convert & Import (STUDENTS / RESULTS / ROUTINES) OR Rollback
  try {
    const body = await req.json();
    const { action } = body;

    if (action === 'convert_only') {
      const upload = await prisma.fileUpload.findUnique({ where: { id: body.fileUploadId } });
      if (!upload) return NextResponse.json({ error: 'Upload record not found.' }, { status: 404 });

      const job = await prisma.importJob.create({
        data: {
          fileUploadId: upload.id,
          filename: upload.originalName,
          targetModule: upload.detectedModule || 'STUDENTS',
          mode: 'CONVERT_ONLY',
          status: 'COMPLETED',
          totalRows: JSON.parse(upload.extractedJson || '{}').rows?.length || 0,
          createdById: user.id,
        },
      });
      return NextResponse.json({
        success: true,
        mode: 'CONVERT_ONLY',
        downloadUrl: `/api/v1/file-automation?downloadConverted=${upload.id}`,
        job,
        message: 'File converted for download only. Zero database records modified.',
      });
    }

    if (action === 'convert_and_import') {
      const { fileUploadId, targetModule, batchId, examinationId, mapping } = body;
      const upload = await prisma.fileUpload.findUnique({ where: { id: fileUploadId } });
      if (!upload || !upload.extractedJson) return NextResponse.json({ error: 'Upload record not found.' }, { status: 404 });

      const moduleName = String(targetModule || upload.detectedModule || 'STUDENTS').toUpperCase();
      const parsed = JSON.parse(upload.extractedJson);
      const rows: Record<string, any>[] = parsed.rows || [];
      const colMap: Record<string, string> = mapping || parsed.suggestedMapping || {};

      let insertedCount = 0;
      const updatedCount = 0;
      let duplicateCount = 0;
      let errorCount = 0;
      const logs: { rowNumber: number; level: string; identifier?: string; message: string }[] = [];
      const rollbackPayload: {
        createdStudentIds?: string[];
        createdResultIds?: string[];
        createdSessionIds?: string[];
      } = {};

      const extractMapped = (raw: Record<string, any>) => {
        const mapped: Record<string, string> = {};
        for (const [srcCol, destField] of Object.entries(colMap)) {
          if (destField && raw[srcCol] !== undefined) mapped[destField] = String(raw[srcCol]).trim();
        }
        return mapped;
      };

      // MODULE 1: RESULTS IMPORT (STRICTLY DRAFT!)
      if (moduleName === 'RESULTS') {
        const exam = examinationId
          ? await prisma.examination.findUnique({ where: { id: examinationId } })
          : await prisma.examination.findFirst({ orderBy: { createdAt: 'desc' } });
        if (!exam) {
          return NextResponse.json({ error: 'ফলাফল ইমপোর্ট করতে অনুগ্রহ করে পরীক্ষা (Examination) নির্বাচন করুন।' }, { status: 400 });
        }
        const batchStudents = await prisma.student.findMany({
          where: { batchId: exam.batchId },
          select: { id: true, studentIdNumber: true },
        });
        const rollMap = new Map(batchStudents.map((s) => [s.studentIdNumber.trim(), s.id]));
        const createdResultIds: string[] = [];

        for (let idx = 0; idx < rows.length; idx++) {
          const raw = rows[idx];
          const mapped = extractMapped(raw);
          const roll = mapped.studentIdNumber || String(raw.roll || raw.Roll || raw.studentIdNumber || raw.col_1 || '').trim();
          const w = normalizeNum(mapped.writtenMarks ?? raw.written ?? raw.Written);
          const p = normalizeNum(mapped.practicalMarks ?? raw.practical ?? raw.Practical);
          const v = normalizeNum(mapped.vivaMarks ?? raw.viva ?? raw.Viva);
          const totalInput = normalizeNum(mapped.marksObtained ?? raw.marks ?? raw.Marks ?? raw.col_2);
          const finalMarks = (w !== null || p !== null || v !== null) ? (w ?? 0) + (p ?? 0) + (v ?? 0) : totalInput;

          if (!roll || finalMarks === null || finalMarks < 0 || finalMarks > exam.totalMarks) {
            errorCount++;
            logs.push({ rowNumber: idx + 1, level: 'ERROR', identifier: roll || undefined, message: 'Invalid roll or marks out of range' });
            continue;
          }
          const sid = rollMap.get(roll);
          if (!sid) {
            errorCount++;
            logs.push({ rowNumber: idx + 1, level: 'ERROR', identifier: roll, message: `Roll ${roll} not found in exam batch` });
            continue;
          }
          const existing = await prisma.examResult.findUnique({
            where: { examinationId_studentId: { examinationId: exam.id, studentId: sid } },
          });
          if (existing) {
            duplicateCount++;
            logs.push({ rowNumber: idx + 1, level: 'DUPLICATE', identifier: roll, message: `Existing result for ${roll} skipped to protect published/reviewed data` });
            continue;
          }
          const computed = computeGrade(finalMarks, exam.totalMarks, exam.passMarks);
          const created = await prisma.examResult.create({
            data: {
              examinationId: exam.id,
              studentId: sid,
              attendanceStatus: 'PRESENT',
              writtenMarks: w,
              practicalMarks: p,
              vivaMarks: v,
              marksObtained: finalMarks,
              percentage: computed.pct,
              grade: computed.grade,
              isPassed: computed.isPassed,
              approvalStatus: 'DRAFT', // Mandatory rule: never auto-publish
              examinerRemarks: 'Imported via Smart File Automation (DRAFT)',
            },
          });
          createdResultIds.push(created.id);
          insertedCount++;
          logs.push({ rowNumber: idx + 1, level: 'INFO', identifier: roll, message: `Imported DRAFT marks (${finalMarks}) for ${roll}` });
        }
        rollbackPayload.createdResultIds = createdResultIds;
      } else if (moduleName === 'ROUTINES') {
        // MODULE 2: ROUTINES IMPORT (STRICTLY DRAFT!)
        const targetBatch = batchId
          ? await prisma.batch.findUnique({ where: { id: batchId } })
          : await prisma.batch.findFirst({ orderBy: { batchNumber: 'desc' } });
        if (!targetBatch) return NextResponse.json({ error: 'Target batch not found.' }, { status: 400 });

        const subjects = await prisma.subject.findMany({ where: { isActive: true } });
        const fallbackTeacher = await prisma.user.findFirst({ where: { role: 'TEACHER', isActive: true } });
        if (!subjects[0] || !fallbackTeacher) {
          return NextResponse.json({ error: 'Active subject and teacher required for routine import.' }, { status: 400 });
        }
        const createdSessionIds: string[] = [];

        for (let idx = 0; idx < rows.length; idx++) {
          const raw = rows[idx];
          const mapped = extractMapped(raw);
          const subjQuery = String(mapped.subjectName || raw.subject || raw.col_1 || '').toLowerCase();
          const matchedSubj =
            subjects.find((s) => s.name.toLowerCase().includes(subjQuery) || s.nameBn.toLowerCase().includes(subjQuery)) ||
            subjects[0];
          const dateStr = mapped.sessionDate || String(raw.date || raw.col_2 || '');
          const parsedDate = dateStr && !Number.isNaN(Date.parse(dateStr)) ? new Date(dateStr) : new Date();
          const startTime = mapped.startTime || String(raw.startTime || raw.col_3 || '10:00');
          const endTime = mapped.endTime || String(raw.endTime || raw.col_4 || '11:30');
          const room = mapped.room || String(raw.room || 'Room 101');
          const topic = mapped.topic || String(raw.topic || matchedSubj.name);

          const sess = await prisma.classSession.create({
            data: {
              batchId: targetBatch.id,
              subjectId: matchedSubj.id,
              teacherUserId: fallbackTeacher.id,
              sessionDate: parsedDate,
              startTime,
              endTime,
              room,
              instructions: topic,
              approvalStatus: 'DRAFT', // Mandatory rule: never auto-publish
              createdById: user.id,
            },
          });
          createdSessionIds.push(sess.id);
          insertedCount++;
          logs.push({ rowNumber: idx + 1, level: 'INFO', identifier: matchedSubj.code, message: `Imported DRAFT session (${matchedSubj.name})` });
        }
        rollbackPayload.createdSessionIds = createdSessionIds;
      } else {
        // MODULE 3: STUDENTS IMPORT (Default)
        const targetBatch = batchId
          ? await prisma.batch.findUnique({ where: { id: batchId } })
          : await prisma.batch.findFirst({ orderBy: { batchNumber: 'desc' } });

        if (!targetBatch) {
          return NextResponse.json({ error: 'Target SBMC batch not found for import.' }, { status: 400 });
        }

        const defaultPw = await hashPassword('StudentPass2026!');
        const createdStudentIds: string[] = [];

        for (let idx = 0; idx < rows.length; idx++) {
          const raw = rows[idx];
          const mapped = extractMapped(raw);
          const fullName = mapped.fullName || String(raw.fullName || raw.name || raw.Name || raw.col_1 || '').trim();
          const sidNum = mapped.studentIdNumber || String(raw.studentIdNumber || raw.student_id || raw.ID || raw.col_2 || '').trim();
          const phone = mapped.phone || String(raw.phone || raw.Phone || raw.col_3 || '').trim();

          if (!fullName) {
            errorCount++;
            logs.push({ rowNumber: idx + 1, level: 'ERROR', message: 'Missing required fullName' });
            continue;
          }

          if (sidNum) {
            const existing = await prisma.student.findUnique({ where: { studentIdNumber: sidNum } });
            if (existing) {
              duplicateCount++;
              logs.push({ rowNumber: idx + 1, level: 'DUPLICATE', identifier: sidNum, message: `Duplicate Student ID ${sidNum} skipped (not silently overwritten)` });
              continue;
            }
          }

          const seq = String((await prisma.student.count()) + 1).padStart(3, '0');
          const finalId = sidNum || `STD-2026-IMP-${seq}`;
          const regNo = `REG-2026-IMP-${seq}-${Date.now().toString().slice(-3)}`;

          const u = await prisma.user.create({
            data: { loginId: finalId, fullName, role: 'STUDENT', phone: phone || null, passwordHash: defaultPw },
          });
          const st = await prisma.student.create({
            data: {
              userId: u.id,
              studentIdNumber: finalId,
              registrationNo: regNo,
              batchId: targetBatch.id,
              level: targetBatch.level,
              educationBackground: (mapped.educationBackground || 'GENERAL').toUpperCase(),
              status: 'ACTIVE',
            },
          });
          createdStudentIds.push(st.id);
          insertedCount++;
          logs.push({ rowNumber: idx + 1, level: 'INFO', identifier: finalId, message: `Imported ${fullName}` });
        }
        rollbackPayload.createdStudentIds = createdStudentIds;
      }

      const job = await prisma.importJob.create({
        data: {
          fileUploadId: upload.id,
          filename: upload.originalName,
          targetModule: moduleName,
          mode: 'CONVERT_AND_IMPORT',
          status: 'COMPLETED',
          totalRows: rows.length,
          insertedCount,
          updatedCount,
          duplicateCount,
          errorCount,
          mappingJson: JSON.stringify(colMap),
          rollbackJson: JSON.stringify(rollbackPayload),
          createdById: user.id,
          logs: { create: logs.slice(0, 100) },
        },
        include: { logs: true },
      });

      await logAudit({
        actorUserId: user.id,
        action: 'IMPORT_DATA_EXECUTED',
        entityName: 'ImportJob',
        entityId: job.id,
        newValues: { moduleName, insertedCount, duplicateCount, errorCount },
      });

      return NextResponse.json({ success: true, job });
    }

    if (action === 'rollback_import') {
      const job = await prisma.importJob.findUnique({ where: { id: body.importJobId } });
      if (!job || !job.rollbackJson || job.status === 'ROLLED_BACK') {
        return NextResponse.json({ error: 'Import job cannot be rolled back.' }, { status: 400 });
      }
      const { createdStudentIds, createdResultIds, createdSessionIds } = JSON.parse(job.rollbackJson);
      if (Array.isArray(createdStudentIds) && createdStudentIds.length > 0) {
        const students = await prisma.student.findMany({ where: { id: { in: createdStudentIds } }, select: { userId: true } });
        await prisma.student.deleteMany({ where: { id: { in: createdStudentIds } } });
        await prisma.user.deleteMany({ where: { id: { in: students.map((s) => s.userId) } } });
      }
      if (Array.isArray(createdResultIds) && createdResultIds.length > 0) {
        await prisma.examResult.deleteMany({ where: { id: { in: createdResultIds } } });
      }
      if (Array.isArray(createdSessionIds) && createdSessionIds.length > 0) {
        await prisma.classSession.deleteMany({ where: { id: { in: createdSessionIds } } });
      }
      await prisma.importJob.update({ where: { id: job.id }, data: { status: 'ROLLED_BACK' } });
      await logAudit({ actorUserId: user.id, action: 'ROLLBACK_IMPORT', entityName: 'ImportJob', entityId: job.id });
      return NextResponse.json({ success: true, message: 'Import rolled back safely.' });
    }

    return NextResponse.json({ error: 'Invalid file automation action.' }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'File automation error.' }, { status: 400 });
  }
}
