import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { AUTH_COOKIE_NAME, hashPassword, ROLE_HOME_MAP, signToken } from '@/lib/auth';
import { logAudit } from '@/lib/audit';
import { normalizeIdentifier } from '@/lib/phone';

const VALID_BACKGROUNDS = ['GENERAL', 'ALIYA', 'QAWMI'] as const;

export async function GET() {
  try {
    const batches = await prisma.batch.findMany({
      where: { status: { in: ['ONGOING', 'PLANNED'] } },
      orderBy: { batchNumber: 'asc' },
      select: { id: true, code: true, name: true, level: true },
    });
    return NextResponse.json({ batches });
  } catch (err) {
    console.error('Register GET batches error:', err);
    return NextResponse.json({ batches: [] });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const fullName = String(body.fullName || '').trim();
    const { localBd, candidates } = normalizeIdentifier(body.phone);
    const password = String(body.password || '');
    const rawBg = String(body.educationBackground || 'GENERAL').toUpperCase();
    const educationBackground = (VALID_BACKGROUNDS as readonly string[]).includes(rawBg)
      ? rawBg
      : 'GENERAL';

    if (!fullName || fullName.length < 2) {
      return NextResponse.json({ error: 'পূর্ণ নাম লিখুন।' }, { status: 400 });
    }
    if (!localBd || localBd.length < 10) {
      return NextResponse.json({ error: 'সঠিক মোবাইল নাম্বার দিন।' }, { status: 400 });
    }
    if (password.length < 6) {
      return NextResponse.json(
        { error: 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।' },
        { status: 400 }
      );
    }

    const existing = await prisma.user.findFirst({
      where: {
        OR: [{ phone: { in: candidates } }, { loginId: { in: candidates } }],
      },
    });
    if (existing) {
      return NextResponse.json(
        { error: 'এই মোবাইল নাম্বারে ইতিমধ্যেই একটি অ্যাকাউন্ট রয়েছে।' },
        { status: 409 }
      );
    }

    // Resolve target batch or auto-create a default onboarding batch under SBMC if clean DB has none
    let batch = body.batchId
      ? await prisma.batch.findUnique({ where: { id: String(body.batchId) } })
      : await prisma.batch.findFirst({
          where: { status: { in: ['ONGOING', 'PLANNED'] } },
          orderBy: { batchNumber: 'asc' },
        });

    if (!batch) {
      let course = await prisma.course.findFirst({ where: { isActive: true } });
      if (!course) {
        course = await prisma.course.create({
          data: {
            code: 'SBMC',
            name: 'Small Business Management Course (SBMC)',
          },
        });
      }
      const existingByNum = await prisma.batch.findFirst({ orderBy: { batchNumber: 'desc' } });
      const nextNum = existingByNum ? existingByNum.batchNumber + 1 : 1;
      const now = new Date();
      const threeMonths = new Date(now.getTime() + 90 * 24 * 60 * 60 * 1000);
      batch = await prisma.batch.create({
        data: {
          courseId: course.id,
          batchNumber: nextNum,
          code: `SBMC-${nextNum}`,
          name: `SBMC ব্যাচ-${nextNum}`,
          level: 'LEVEL_1',
          startDate: now,
          expectedEndDate: threeMonths,
          status: 'ONGOING',
        },
      });
    }

    const countInBatch = await prisma.student.count({ where: { batchId: batch.id } });
    const seq = String(countInBatch + 1).padStart(3, '0');
    const batchTag = String(batch.batchNumber).padStart(3, '0');
    const year = new Date().getFullYear();
    const studentIdNumber = `STD-${year}-${batchTag}-${seq}`;
    const registrationNo = `REG-${year}-${batchTag}-${seq}`;
    const admissionNumber = `ADM-${year}-${batchTag}-${seq}`;
    const pwHash = await hashPassword(password);

    const created = await prisma.$transaction(async (tx) => {
      const newUser = await tx.user.create({
        data: {
          loginId: studentIdNumber,
          fullName,
          role: 'STUDENT',
          phone: localBd,
          passwordHash: pwHash,
          locale: 'bn',
          isActive: true,
        },
      });

      const student = await tx.student.create({
        data: {
          userId: newUser.id,
          studentIdNumber,
          registrationNo,
          batchId: batch.id,
          level: batch.level,
          educationBackground,
          isRegistered: true,
          status: 'ACTIVE',
        },
        include: { batch: true },
      });

      await tx.admission.create({
        data: {
          studentId: student.id,
          admissionNumber,
          batchId: batch.id,
          level: student.level,
          status: 'PENDING',
          missingDocsNote: 'অনলাইন সেল্ফ-রেজিস্ট্রেশন সম্পন্ন; ডকুমেন্ট যাচাই বাকি',
        },
      });

      return { newUser, student };
    });

    await logAudit({
      actorUserId: created.newUser.id,
      action: 'STUDENT_SELF_REGISTER',
      entityName: 'Student',
      entityId: created.student.id,
      newValues: { studentIdNumber, phone: localBd, batchCode: batch.code },
      ipAddress: req.headers.get('x-forwarded-for') || '127.0.0.1',
    });

    const token = await signToken({
      userId: created.newUser.id,
      loginId: created.newUser.loginId,
      role: 'STUDENT',
      fullName: created.newUser.fullName,
    });

    const response = NextResponse.json(
      {
        success: true,
        redirectPath: ROLE_HOME_MAP.STUDENT,
        studentIdNumber,
        phone: localBd,
      },
      { status: 201 }
    );

    response.cookies.set(AUTH_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 7,
    });

    return response;
  } catch (err) {
    console.error('Student register error:', err);
    return NextResponse.json(
      { error: 'রেজিস্ট্রেশন সম্পন্ন করা যায়নি। পুনরায় চেষ্টা করুন।' },
      { status: 500 }
    );
  }
}
