import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireRole, ROLES } from '@/lib/auth';
import { createInAppNotification, logAudit } from '@/lib/audit';
import { ExportFormat, generateExportBuffer } from '@/lib/export-engine';

const ADMIN_COMPLAINT_ROLES = [ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.COORDINATOR];

// Strictly excludes ROLES.TEACHER so teachers can NEVER read student reports against teachers!
export async function GET(req: NextRequest) {
  const { user, error } = await requireRole(req, [
    ...ADMIN_COMPLAINT_ROLES,
    ROLES.RESIDENTIAL_STAFF,
    ROLES.STUDENT,
  ]);
  if (error || !user) return error;

  const isStaffAdmin = user.role !== ROLES.STUDENT;
  const where: any = isStaffAdmin ? {} : { reportedById: user.id };

  const category = req.nextUrl.searchParams.get('category');
  if (category && category !== 'ALL') {
    where.category = category;
  }

  const [complaints, teachers] = await Promise.all([
    prisma.incidentComplaint.findMany({
      where,
      include: {
        student: {
          include: {
            user: { select: { fullName: true, phone: true } },
            batch: true,
          },
        },
      },
      orderBy: { reportedAt: 'desc' },
    }),
    isStaffAdmin
      ? Promise.resolve([])
      : prisma.user.findMany({
          where: { role: ROLES.TEACHER, isActive: true },
          select: { id: true, fullName: true },
          orderBy: { fullName: 'asc' },
        }),
  ]);

  // Export support for Admin/Staff
  const exportFormat = req.nextUrl.searchParams.get('export') as ExportFormat | null;
  if (isStaffAdmin && exportFormat && ['pdf', 'docx', 'xlsx', 'csv'].includes(exportFormat)) {
    const exported = await generateExportBuffer({
      title: 'SBMC Confidential Reports & Complaints Log',
      columns: ['Date', 'Student ID', 'Student Name', 'Category', 'Title', 'Status', 'Verified', 'Resolution / Next Steps'],
      rows: complaints.map((c) => [
        new Date(c.reportedAt).toISOString().slice(0, 10),
        c.student?.studentIdNumber || '-',
        c.student?.user?.fullName || '-',
        c.category,
        c.title,
        c.status,
        c.isVerified ? 'Verified' : 'Unverified',
        c.resolution || c.nextSteps || '-',
      ]),
      format: exportFormat,
    });
    return new NextResponse(new Uint8Array(exported.buffer), {
      headers: {
        'Content-Type': exported.mimeType,
        'Content-Disposition': `attachment; filename="sbmc_confidential_reports.${exported.extension}"`,
      },
    });
  }

  const summary = {
    total: complaints.length,
    pending: complaints.filter((c) => c.status === 'PENDING').length,
    underReview: complaints.filter((c) => c.status === 'UNDER_REVIEW').length,
    resolved: complaints.filter((c) => c.status === 'RESOLVED').length,
    teacherReports: complaints.filter((c) => c.category === 'TEACHER_COMPLAINT').length,
  };

  return NextResponse.json({ complaints, teachers, summary });
}

export async function POST(req: NextRequest) {
  const { user, error } = await requireRole(req, [
    ...ADMIN_COMPLAINT_ROLES,
    ROLES.RESIDENTIAL_STAFF,
    ROLES.STUDENT,
  ]);
  if (error || !user) return error;

  try {
    const body = await req.json();
    const { action } = body;

    // 1. Submit new confidential complaint/report (Teacher reports NEVER sent to teachers!)
    if (!action || action === 'submit_complaint') {
      const title = String(body.title || '').trim();
      const description = String(body.description || '').trim();
      const category = String(body.category || 'TEACHER_COMPLAINT').trim();
      const targetTeacherName = String(body.targetTeacherName || '').trim();

      if (!title || !description) {
        return NextResponse.json(
          { error: 'রিপোর্টের শিরোনাম ও বিস্তারিত বিবরণ অবশ্যই দিতে হবে।' },
          { status: 400 }
        );
      }

      const fullDesc = targetTeacherName
        ? `সংশ্লিষ্ট শিক্ষক: ${targetTeacherName}\n\n${description}`
        : description;

      const studentId =
        user.role === ROLES.STUDENT ? user.studentProfile?.id || null : body.studentId || null;

      const created = await prisma.incidentComplaint.create({
        data: {
          studentId,
          title,
          category,
          description: fullDesc,
          isVerified: false,
          status: 'PENDING',
          reportedById: user.id,
        },
      });

      // Notify ONLY Admins / Coordinators (explicitly NOT Teachers)
      const admins = await prisma.user.findMany({
        where: { role: { in: [ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.COORDINATOR] }, isActive: true },
        select: { id: true },
      });
      await Promise.all(
        admins.map((adm) =>
          createInAppNotification({
            userId: adm.id,
            type: 'SYSTEM',
            title: 'শিক্ষার্থীর গোপন অভিযোগ / রিপোর্ট এসেছে',
            body: `${title} — শুধুমাত্র অ্যাডমিন প্যানেলে দৃশ্যমান।`,
            linkUrl: '/admin/feedback/questions',
          })
        )
      );

      await logAudit({
        actorUserId: user.id,
        action: 'CREATE_CONFIDENTIAL_REPORT',
        entityName: 'IncidentComplaint',
        entityId: created.id,
        newValues: { category, title },
      });

      return NextResponse.json({ success: true, complaint: created }, { status: 201 });
    }

    // 2. Admin reviews/updates confidential report
    if (action === 'review_complaint') {
      if (!ADMIN_COMPLAINT_ROLES.includes(user.role as any)) {
        return NextResponse.json({ error: 'শুধুমাত্র অ্যাডমিন এই রিপোর্ট পর্যালোচনা করতে পারবেন।' }, { status: 403 });
      }
      const id = String(body.id || '').trim();
      if (!id) return NextResponse.json({ error: 'Report ID required.' }, { status: 400 });

      const status = String(body.status || 'UNDER_REVIEW');
      const isVerified = typeof body.isVerified === 'boolean' ? body.isVerified : undefined;
      const nextSteps = body.nextSteps !== undefined ? String(body.nextSteps || '').trim() || null : undefined;
      const resolution = body.resolution !== undefined ? String(body.resolution || '').trim() || null : undefined;

      const updated = await prisma.incidentComplaint.update({
        where: { id },
        data: {
          status,
          ...(isVerified !== undefined ? { isVerified } : {}),
          ...(nextSteps !== undefined ? { nextSteps } : {}),
          ...(resolution !== undefined ? { resolution } : {}),
          responsibleId: user.id,
          resolvedAt: status === 'RESOLVED' ? new Date() : null,
        },
      });

      await logAudit({
        actorUserId: user.id,
        action: 'REVIEW_CONFIDENTIAL_REPORT',
        entityName: 'IncidentComplaint',
        entityId: id,
        newValues: { status, isVerified, nextSteps, resolution },
      });

      return NextResponse.json({ success: true, complaint: updated });
    }

    return NextResponse.json({ error: 'Unknown action.' }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Complaint operation failed.' }, { status: 400 });
  }
}
