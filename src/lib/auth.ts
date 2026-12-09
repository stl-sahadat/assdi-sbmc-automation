import { SignJWT, jwtVerify } from 'jose';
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

const PBKDF2_ITERATIONS = 100_000;

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function fromHex(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

async function derivePbkdf2Sha256(password: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: salt as BufferSource, iterations, hash: 'SHA-256' },
    key,
    256
  );
  return new Uint8Array(bits);
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const derived = await derivePbkdf2Sha256(password, salt, PBKDF2_ITERATIONS);
  return `pbkdf2_sha256$${PBKDF2_ITERATIONS}$${toHex(salt)}$${toHex(derived)}`;
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  if (hash.startsWith('pbkdf2_sha256$')) {
    const parts = hash.split('$');
    if (parts.length !== 4) return false;
    const iterations = Number(parts[1]);
    if (!Number.isFinite(iterations) || iterations < 1000) return false;
    const salt = fromHex(parts[2]);
    const expected = fromHex(parts[3]);
    const actual = await derivePbkdf2Sha256(password, salt, iterations);
    if (actual.length !== expected.length) return false;
    let diff = 0;
    for (let i = 0; i < actual.length; i++) {
      diff |= actual[i] ^ expected[i];
    }
    return diff === 0;
  }
  const bcrypt = (await import('bcryptjs')).default;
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
