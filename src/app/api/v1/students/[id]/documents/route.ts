import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireRole, ROLES } from '@/lib/auth';
import { logAudit } from '@/lib/audit';
import { formatMissingDocsSummary, REQUIRED_DOC_KEYS, STUDENT_DOC_TYPES } from '@/lib/student-documents';
import path from 'path';
import fs from 'fs/promises';

const STAFF_WRITE = [ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.COORDINATOR];
const READ_ROLES = [...STAFF_WRITE, ROLES.TEACHER, ROLES.RESIDENTIAL_STAFF, ROLES.STUDENT];

async function syncAdmissionMissingNote(studentId: string) {
  const activeDocs = await prisma.studentDocument.findMany({
    where: { studentId, isArchived: false },
    select: { docType: true, isArchived: true },
  });
  const missingNote = formatMissingDocsSummary(activeDocs, false);
  await prisma.admission.updateMany({
    where: { studentId },
    data: { missingDocsNote: missingNote },
  });
  return activeDocs;
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireRole(req, READ_ROLES);
  if (error || !user) return error;

  const { id } = await params;
  const student = await prisma.student.findUnique({ where: { id } });
  if (!student) return NextResponse.json({ error: 'Student not found.' }, { status: 404 });
  if (user.role === 'STUDENT' && student.userId !== user.id) {
    return NextResponse.json({ error: 'You may only access your own documents.' }, { status: 403 });
  }

  const docId = req.nextUrl.searchParams.get('docId');
  const inline = req.nextUrl.searchParams.get('inline') === '1';

  if (docId) {
    const doc = await prisma.studentDocument.findFirst({
      where: { id: docId, studentId: id, isArchived: false },
    });
    if (!doc) return NextResponse.json({ error: 'Document not found.' }, { status: 404 });

    try {
      const buf = await fs.readFile(doc.fileUrl);
      const disposition = inline ? 'inline' : 'attachment';
      return new NextResponse(new Uint8Array(buf), {
        headers: {
          'Content-Type': doc.mimeType || 'application/octet-stream',
          'Content-Disposition': `${disposition}; filename="${encodeURIComponent(doc.fileName)}"`,
          'Content-Length': String(buf.length),
        },
      });
    } catch {
      return NextResponse.json({ error: 'Stored document file is unavailable on disk.' }, { status: 404 });
    }
  }

  const documents = await prisma.studentDocument.findMany({
    where: { studentId: id, isArchived: false },
    orderBy: { uploadedAt: 'desc' },
  });

  return NextResponse.json({ documents });
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireRole(req, [...STAFF_WRITE, ROLES.STUDENT]);
  if (error || !user) return error;

  const { id } = await params;
  const student = await prisma.student.findUnique({ where: { id } });
  if (!student) return NextResponse.json({ error: 'Student not found.' }, { status: 404 });
  if (user.role === ROLES.STUDENT && student.userId !== user.id) {
    return NextResponse.json({ error: 'আপনি শুধুমাত্র নিজের ডকুমেন্ট ও ছবি আপলোড করতে পারবেন।' }, { status: 403 });
  }

  try {
    const fd = await req.formData();
    const file = fd.get('file') as File | null;
    const rawDocType = String(fd.get('docType') || 'OTHER').toUpperCase();
    const validType = STUDENT_DOC_TYPES.some((d) => d.key === rawDocType) ? rawDocType : 'OTHER';
    const customTitle = String(fd.get('title') || '').trim();
    const nidNumber = String(fd.get('nidNumber') || '').trim();
    const birthCertNumber = String(fd.get('birthCertNumber') || '').trim();

    if (nidNumber || birthCertNumber) {
      await prisma.student.update({
        where: { id },
        data: {
          ...(nidNumber ? { nidNumber } : {}),
          ...(birthCertNumber ? { birthCertNumber } : {}),
        },
      });
    }

    if (!file || file.size === 0) {
      if (nidNumber || birthCertNumber) {
        return NextResponse.json({ success: true, numbersUpdated: true });
      }
      return NextResponse.json({ error: 'অনুগ্রহ করে একটি ফাইল বা ছবি নির্বাচন করুন।' }, { status: 400 });
    }

    const bytes = Buffer.from(await file.arrayBuffer());
    const uploadDir = path.join(process.cwd(), 'uploads', 'students', id);
    await fs.mkdir(uploadDir, { recursive: true });
    const safeFileName = `${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    const savedPath = path.join(uploadDir, safeFileName);
    await fs.writeFile(savedPath, bytes);

    const existingSameType = await prisma.studentDocument.count({
      where: { studentId: id, docType: validType },
    });

    const docMeta = STUDENT_DOC_TYPES.find((d) => d.key === validType);
    const created = await prisma.studentDocument.create({
      data: {
        studentId: id,
        docType: validType,
        title: customTitle || docMeta?.bn || file.name,
        fileUrl: savedPath,
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        fileSize: file.size,
        version: existingSameType + 1,
        isRequired: REQUIRED_DOC_KEYS.includes(validType as any),
        uploadedById: user.id,
      },
    });

    if (validType === 'PHOTO') {
      await prisma.student.update({
        where: { id },
        data: { photoUrl: `/api/v1/students/${id}/documents?docId=${created.id}&inline=1` },
      });
    }

    await syncAdmissionMissingNote(id);

    await logAudit({
      actorUserId: user.id,
      action: 'UPLOAD_STUDENT_DOCUMENT',
      entityName: 'StudentDocument',
      entityId: created.id,
      newValues: { studentId: id, docType: validType, fileName: file.name, fileSize: file.size },
    });

    return NextResponse.json({ success: true, document: created }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'ডকুমেন্ট আপলোড করা যায়নি।' }, { status: 400 });
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireRole(req, STAFF_WRITE);
  if (error || !user) return error;

  const { id } = await params;
  const docId = req.nextUrl.searchParams.get('docId');
  if (!docId) return NextResponse.json({ error: 'docId is required.' }, { status: 400 });

  const doc = await prisma.studentDocument.findFirst({ where: { id: docId, studentId: id, isArchived: false } });
  if (!doc) return NextResponse.json({ error: 'Document not found.' }, { status: 404 });

  await prisma.studentDocument.update({
    where: { id: docId },
    data: { isArchived: true },
  });

  if (doc.docType === 'PHOTO') {
    const nextPhoto = await prisma.studentDocument.findFirst({
      where: { studentId: id, docType: 'PHOTO', isArchived: false },
      orderBy: { uploadedAt: 'desc' },
    });
    await prisma.student.update({
      where: { id },
      data: {
        photoUrl: nextPhoto ? `/api/v1/students/${id}/documents?docId=${nextPhoto.id}&inline=1` : null,
      },
    });
  }

  await syncAdmissionMissingNote(id);

  await logAudit({
    actorUserId: user.id,
    action: 'ARCHIVE_STUDENT_DOCUMENT',
    entityName: 'StudentDocument',
    entityId: docId,
    oldValues: { docType: doc.docType, fileName: doc.fileName },
  });

  return NextResponse.json({ success: true });
}
