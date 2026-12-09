import { SignJWT, jwtVerify } from 'jose';
import bcrypt from 'bcryptjs';
import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { env as cfEnv } from 'cloudflare:workers';
import { prisma } from './prisma';

export const ROLES = {
  SUPER_ADMIN: 'SUPER_ADMIN',
  ADMIN: 'ADMIN',
  COORDINATOR: 'COORDINATOR',
  TEACHER: 'TEACHER',
  RESIDENTIAL_STAFF: 'RESIDENTIAL_STAFF',
  STUDENT: 'STUDENT',
} as const;

export type RoleType = (typeof ROLES)[keyof typeof ROLES];

export const ROLE_HOME_MAP: Record<RoleType, string> = {
  SUPER_ADMIN: '/admin',
  ADMIN: '/admin',
  COORDINATOR: '/coordinator',
  TEACHER: '/teacher',
  RESIDENTIAL_STAFF: '/residential',
  STUDENT: '/student',
};

function getJwtSecretBytes(): Uint8Array {
  const secret =
    (cfEnv as unknown as { JWT_SECRET?: string })?.JWT_SECRET ||
    process.env.JWT_SECRET ||
    'assdi-sbmc-super-secret-dev-key-change-in-production-2026';
  return new TextEncoder().encode(secret);
}

export const AUTH_COOKIE_NAME = 'sbmc_auth_token';

export interface SessionPayload {
  userId: string;
  loginId: string;
  role: RoleType;
  fullName: string;
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export async function signToken(payload: SessionPayload): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('7d')
    .sign(getJwtSecretBytes());
}

export async function verifyToken(token: string): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecretBytes());
    if (!payload.userId || !payload.role) return null;
    return {
      userId: String(payload.userId),
      loginId: String(payload.loginId),
      role: String(payload.role) as RoleType,
      fullName: String(payload.fullName || ''),
    };
  } catch {
    return null;
  }
}

export async function getSessionUser(req?: NextRequest) {
  let token: string | undefined;

  if (req) {
    const authHeader = req.headers.get('authorization');
    if (authHeader?.startsWith('Bearer ')) {
      token = authHeader.slice(7).trim();
    }
    if (!token) {
      token = req.cookies.get(AUTH_COOKIE_NAME)?.value;
    }
  } else {
    const cookieStore = await cookies();
    token = cookieStore.get(AUTH_COOKIE_NAME)?.value;
  }

  if (!token) return null;
  const payload = await verifyToken(token);
  if (!payload) return null;

  const user = await prisma.user.findUnique({
    where: { id: payload.userId },
    select: {
      id: true,
      loginId: true,
      fullName: true,
      role: true,
      email: true,
      phone: true,
      locale: true,
      isActive: true,
      studentProfile: {
        select: {
          id: true,
          studentIdNumber: true,
          registrationNo: true,
          batchId: true,
          trackGroup: true,
          level: true,
          educationBackground: true,
          photoUrl: true,
          status: true,
          batch: { select: { id: true, code: true, name: true, batchNumber: true, level: true } },
        },
      },
      teacherProfile: {
        select: {
          id: true,
          teacherCode: true,
          designation: true,
          department: true,
        },
      },
    },
  });

  if (!user || !user.isActive) return null;
  return user;
}

export function unauthorizedResponse(message = 'Authentication required') {
  return NextResponse.json({ error: message }, { status: 401 });
}

export function forbiddenResponse(message = 'You do not have permission to perform this action') {
  return NextResponse.json({ error: message }, { status: 403 });
}

export async function requireRole(req: NextRequest, allowedRoles: RoleType[]) {
  const user = await getSessionUser(req);
  if (!user) {
    return { user: null, error: unauthorizedResponse() };
  }
  if (!allowedRoles.includes(user.role as RoleType)) {
    // Log unauthorized access attempt (Section 29)
    await prisma.auditLog
      .create({
        data: {
          actorUserId: user.id,
          action: 'UNAUTHORIZED_ACCESS_ATTEMPT',
          entityName: req.nextUrl.pathname,
          newValues: JSON.stringify({ role: user.role, required: allowedRoles }),
          ipAddress: req.headers.get('x-forwarded-for') || '127.0.0.1',
        },
      })
      .catch(() => null);
    return { user: null, error: forbiddenResponse() };
  }
  return { user, error: null };
}
