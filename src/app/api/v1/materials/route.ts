import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireRole, ROLES } from '@/lib/auth';
import { logAudit } from '@/lib/audit';
import path from 'path';
import fs from 'fs/promises';

export async function GET(req: NextRequest) {
  const { user, error } = await requireRole(req, [
    ROLES.SUPER_ADMIN,
    ROLES.ADMIN,
    ROLES.COORDINATOR,
    ROLES.TEACHER,
    ROLES.STUDENT,
  ]);
  if (error || !user) return error;

  const downloadId = req.nextUrl.searchParams.get('download');
  if (downloadId) {
    const mat = await prisma.studyMaterial.findUnique({ where: { id: downloadId } });
    if (!mat) return NextResponse.json({ error: 'Study material not found.' }, { status: 404 });
    if (user.role === 'STUDENT' && user.studentProfile && mat.batchId && mat.batchId !== user.studentProfile.batchId) {
      return NextResponse.json({ error: 'You do not have permission to download this material.' }, { status: 403 });
    }

    try {
      const fileBuffer = await fs.readFile(mat.fileUrl);
      return new NextResponse(new Uint8Array(fileBuffer), {
        headers: {
          'Content-Type': mat.mimeType || 'application/octet-stream',
          'Content-Disposition': `attachment; filename="${mat.fileName}"`,
        },
      });
    } catch {
      // Fallback generated text/pdf placeholder if sample seeded material
      const content = `ASSDI SBMC Study Material\nTitle: ${mat.title}\nFile: ${mat.fileName}\nLevel: ${mat.level}\n`;
      return new NextResponse(content, {
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
          'Content-Disposition': `attachment; filename="${mat.fileName.replace(/\.[^.]+$/, '.txt')}"`,
        },
      });
    }
  }

  let teacherSubjectIds: string[] = [];
  let teacherBatchIds: string[] = [];
  if (user.role === ROLES.TEACHER) {
    const [tAssigns, tSessions] = await Promise.all([
      prisma.teacherAssignment.findMany({ where: { teacherUserId: user.id }, select: { subjectId: true, batchId: true } }),
      prisma.classSession.findMany({ where: { teacherUserId: user.id }, select: { subjectId: true, batchId: true } }),
    ]);
    teacherSubjectIds = Array.from(new Set([...tAssigns, ...tSessions].map((x) => x.subjectId)));
    teacherBatchIds = Array.from(new Set([...tAssigns, ...tSessions].map((x) => x.batchId)));
  }

  const [materials, subjects, batches] = await Promise.all([
    prisma.studyMaterial.findMany({
      where:
        user.role === 'STUDENT'
          ? user.studentProfile
            ? { isArchived: false, OR: [{ batchId: user.studentProfile.batchId }, { batchId: null }] }
            : { isArchived: false, batchId: null }
          : user.role === ROLES.TEACHER
          ? {
              OR: [
                { uploadedById: user.id },
                ...(teacherSubjectIds.length > 0 ? [{ subjectId: { in: teacherSubjectIds } }] : []),
              ],
            }
          : {},
      include: {
        subject: true,
        batch: true,
        uploadedBy: { select: { fullName: true } },
        versions: { orderBy: { versionNumber: 'desc' } },
      },
      orderBy: { uploadedAt: 'desc' },
    }),
    prisma.subject.findMany({
      where: {
        isActive: true,
        ...(user.role === ROLES.TEACHER && teacherSubjectIds.length > 0 ? { id: { in: teacherSubjectIds } } : {}),
      },
      orderBy: { name: 'asc' },
    }),
    prisma.batch.findMany({
      where: user.role === ROLES.TEACHER && teacherBatchIds.length > 0 ? { id: { in: teacherBatchIds } } : {},
      orderBy: { batchNumber: 'desc' },
    }),
  ]);

  return NextResponse.json({ materials, subjects, batches });
}

export async function POST(req: NextRequest) {
  const { user, error } = await requireRole(req, [ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.COORDINATOR, ROLES.TEACHER]);
  if (error || !user) return error;

  const contentType = req.headers.get('content-type') || '';

  if (contentType.includes('multipart/form-data')) {
    try {
      const fd = await req.formData();
      const file = fd.get('file') as File | null;
      const title = String(fd.get('title') || '').trim();
      const subjectId = String(fd.get('subjectId') || '');
      const batchId = fd.get('batchId') ? String(fd.get('batchId')) : null;
      const level = String(fd.get('level') || 'LEVEL_1');

      if (!file || !title || !subjectId) {
        return NextResponse.json({ error: 'File, title, and subject are required.' }, { status: 400 });
      }

      const buffer = Buffer.from(await file.arrayBuffer());
      const ext = path.extname(file.name).toLowerCase().replace('.', '').toUpperCase() || 'FILE';
      const dir = path.join(process.cwd(), 'uploads', 'materials');
      await fs.mkdir(dir, { recursive: true });
      const storedPath = path.join(dir, `${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`);
      await fs.writeFile(storedPath, buffer);

      const mat = await prisma.studyMaterial.create({
        data: {
          title,
          subjectId,
          batchId: batchId || null,
          level,
          fileType: ext,
          fileUrl: storedPath,
          fileName: file.name,
          mimeType: file.type || 'application/octet-stream',
          fileSize: buffer.length,
          uploadedById: user.id,
          versions: {
            create: {
              versionNumber: 1,
              fileUrl: storedPath,
              fileName: file.name,
              changeNote: 'Initial upload',
              uploadedById: user.id,
            },
          },
        },
        include: { subject: true, batch: true },
      });

      await logAudit({ actorUserId: user.id, action: 'UPLOAD_STUDY_MATERIAL', entityName: 'StudyMaterial', entityId: mat.id, newValues: { title, fileName: file.name } });
      return NextResponse.json({ success: true, material: mat }, { status: 201 });
    } catch (err: any) {
      return NextResponse.json({ error: err?.message || 'Material upload failed.' }, { status: 400 });
    }
  }

  try {
    const body = await req.json();
    if (body.action === 'archive') {
      const mat = await prisma.studyMaterial.update({
        where: { id: body.id },
        data: { isArchived: Boolean(body.isArchived) },
      });
      await logAudit({ actorUserId: user.id, action: 'ARCHIVE_STUDY_MATERIAL', entityName: 'StudyMaterial', entityId: mat.id, newValues: { isArchived: mat.isArchived } });
      return NextResponse.json({ success: true, material: mat });
    }
    return NextResponse.json({ error: 'Invalid material action.' }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Operation failed.' }, { status: 400 });
  }
}
