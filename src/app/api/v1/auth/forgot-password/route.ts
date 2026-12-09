import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { createInAppNotification, logAudit } from '@/lib/audit';
import { normalizeIdentifier } from '@/lib/phone';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { raw, localBd, candidates } = normalizeIdentifier(body.phone ?? body.loginId);
    const reason = String(body.reason || '').trim().slice(0, 240);

    if (!raw || localBd.length < 6) {
      return NextResponse.json(
        { error: 'সঠিক মোবাইল নাম্বার অথবা ইউজার আইডি লিখুন।' },
        { status: 400 }
      );
    }

    const user = await prisma.user.findFirst({
      where: {
        OR: [{ phone: { in: candidates } }, { loginId: { in: candidates } }],
      },
      select: { id: true, fullName: true, loginId: true, role: true, phone: true },
    });

    if (user) {
      const coordinators = await prisma.user.findMany({
        where: {
          role: { in: ['COORDINATOR', 'ADMIN', 'SUPER_ADMIN'] },
          isActive: true,
        },
        select: { id: true },
      });

      await Promise.all([
        logAudit({
          actorUserId: user.id,
          action: 'PASSWORD_RESET_REQUESTED',
          entityName: 'User',
          entityId: user.id,
          newValues: { phone: user.phone || raw, reason: reason || null },
          ipAddress: req.headers.get('x-forwarded-for') || '127.0.0.1',
        }),
        ...coordinators.map((coord) =>
          createInAppNotification({
            userId: coord.id,
            type: 'SYSTEM',
            title: 'পাসওয়ার্ড রিসেট অনুরোধ',
            body: `${user.fullName} (${user.phone || user.loginId}) পাসওয়ার্ড রিসেটের অনুরোধ করেছেন${reason ? `: ${reason}` : '।' }`,
            linkUrl: '/admin/batches',
          })
        ),
      ]);
    }

    // Privacy-safe uniform response
    return NextResponse.json({
      success: true,
      message:
        'আপনার পাসওয়ার্ড রিসেট অনুরোধ গ্রহণ করা হয়েছে। কোঅর্ডিনেটর টিম যাচাই করে আপনার সাথে যোগাযোগ করবেন।',
    });
  } catch (err) {
    console.error('Forgot password error:', err);
    return NextResponse.json(
      { error: 'অনুরোধ পাঠানো যায়নি। কিছুক্ষণ পর আবার চেষ্টা করুন।' },
      { status: 500 }
    );
  }
}
