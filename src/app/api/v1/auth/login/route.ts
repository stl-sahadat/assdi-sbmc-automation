import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { AUTH_COOKIE_NAME, ROLE_HOME_MAP, RoleType, signToken, verifyPassword } from '@/lib/auth';
import { logAudit } from '@/lib/audit';
import { normalizeIdentifier } from '@/lib/phone';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { raw, candidates } = normalizeIdentifier(body.phone ?? body.loginId);
    const password = String(body.password || '');

    if (!raw || !password) {
      return NextResponse.json({ error: 'Phone number and password are required.' }, { status: 400 });
    }

    const user = await prisma.user.findFirst({
      where: {
        OR: [
          { phone: { in: candidates } },
          { loginId: { in: candidates } },
        ],
      },
      include: {
        studentProfile: { include: { batch: true } },
        teacherProfile: true,
      },
    });

    if (!user || !user.isActive) {
      return NextResponse.json({ error: 'Invalid credentials or inactive account.' }, { status: 401 });
    }

    if (user.lockedUntil && user.lockedUntil > new Date()) {
      return NextResponse.json(
        { error: 'Account temporarily locked due to repeated failed attempts. Try again later.' },
        { status: 429 }
      );
    }

    const ok = await verifyPassword(password, user.passwordHash);
    if (!ok) {
      const attempts = user.failedLoginAttempts + 1;
      await prisma.user.update({
        where: { id: user.id },
        data: {
          failedLoginAttempts: attempts,
          lockedUntil: attempts >= 5 ? new Date(Date.now() + 5 * 60000) : null,
        },
      });
      await logAudit({
        actorUserId: user.id,
        action: 'LOGIN_FAILED',
        entityName: 'User',
        entityId: user.id,
        ipAddress: req.headers.get('x-forwarded-for') || '127.0.0.1',
      });
      return NextResponse.json({ error: 'Invalid credentials.' }, { status: 401 });
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { failedLoginAttempts: 0, lockedUntil: null },
    });

    if (user.role === 'STUDENT' && user.studentProfile && !user.studentProfile.isRegistered) {
      await prisma.student.update({
        where: { id: user.studentProfile.id },
        data: { isRegistered: true },
      });
    }

    const token = await signToken({
      userId: user.id,
      loginId: user.loginId,
      role: user.role as RoleType,
      fullName: user.fullName,
    });

    await logAudit({
      actorUserId: user.id,
      action: 'LOGIN_SUCCESS',
      entityName: 'User',
      entityId: user.id,
      ipAddress: req.headers.get('x-forwarded-for') || '127.0.0.1',
    });

    const redirectPath = ROLE_HOME_MAP[user.role as RoleType] || '/student';
    const response = NextResponse.json({
      success: true,
      accessToken: token,
      redirectPath,
      user: {
        id: user.id,
        loginId: user.loginId,
        fullName: user.fullName,
        role: user.role,
        email: user.email,
        locale: user.locale,
        studentProfile: user.studentProfile,
        teacherProfile: user.teacherProfile,
      },
    });

    response.cookies.set(AUTH_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 7,
    });

    return response;
  } catch (err) {
    console.error('Login error:', err);
    return NextResponse.json({ error: 'Internal server error during login.' }, { status: 500 });
  }
}
