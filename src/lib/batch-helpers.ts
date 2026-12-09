import { prisma } from '@/lib/prisma';

/**
 * Ensures the root SBMC Course row exists in the database.
 */
export async function ensureSbmcCourse() {
  const existing = await prisma.course.findUnique({ where: { code: 'SBMC' } });
  if (existing) return existing;

  return prisma.course.create({
    data: {
      code: 'SBMC',
      name: 'Small Business Management Course',
      institution: 'As-Sunnah Skill Development Institute',
      courseType: 'Three-month residential course',
      durationMonths: 3,
      isActive: true,
    },
  });
}

/**
 * Ensures at least one active default Subject exists under SBMC so homework/video submissions never fail on empty DBs.
 */
export async function ensureDefaultSbmcSubject() {
  const existing = await prisma.subject.findFirst({ where: { isActive: true }, orderBy: { name: 'asc' } });
  if (existing) return existing;

  const course = await ensureSbmcCourse();
  return prisma.subject.upsert({
    where: { code: 'SBMC-GENERAL' },
    update: { isActive: true },
    create: {
      courseId: course.id,
      code: 'SBMC-GENERAL',
      name: 'General / Video & Homework',
      nameBn: 'সাধারণ / ভিডিও ও হোমওয়ার্ক',
      department: 'Common',
      audienceType: 'ALL',
      level: 'BOTH',
      isActive: true,
    },
  });
}

/**
 * Generates an unused unique batchNumber and code from a batch display name.
 */
export async function allocateBatchIdentifiers(batchName: string, excludeId?: string) {
  const allBatches = await prisma.batch.findMany({
    select: { id: true, batchNumber: true, code: true },
  });
  const usedNumbers = new Set(allBatches.filter((b) => b.id !== excludeId).map((b) => b.batchNumber));
  const usedCodes = new Set(allBatches.filter((b) => b.id !== excludeId).map((b) => b.code.toLowerCase()));

  const digitsMatch = batchName.replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d))).match(/\d+/);
  let candidateNum = digitsMatch ? Number(digitsMatch[0]) : 0;
  if (!candidateNum || candidateNum <= 0 || usedNumbers.has(candidateNum)) {
    const maxNum = allBatches.reduce((max, b) => Math.max(max, b.batchNumber), 0);
    candidateNum = Math.max(1, maxNum + 1);
    while (usedNumbers.has(candidateNum)) candidateNum += 1;
  }

  const slugBase =
    batchName
      .trim()
      .replace(/\s+/g, '-')
      .replace(/[^a-zA-Z0-9\u0980-\u09FF-]/g, '')
      .toUpperCase() || `SBMC-${candidateNum}`;
  let code = slugBase.slice(0, 32);
  let suffix = 2;
  while (usedCodes.has(code.toLowerCase())) {
    code = `${slugBase.slice(0, 26)}-${suffix}`;
    suffix += 1;
  }

  return { batchNumber: candidateNum, code };
}

/**
 * Resolves valid startDate and expectedEndDate with sensible defaults when omitted.
 */
export function resolveBatchDates(rawStart?: string, rawEnd?: string): {
  startDate: Date;
  expectedEndDate: Date;
} {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const startDate = rawStart ? new Date(rawStart) : new Date(today);
  if (isNaN(startDate.getTime())) {
    throw new Error('ব্যাচ শুরুর সঠিক তারিখ দিন।');
  }

  const defaultEnd = new Date(startDate);
  defaultEnd.setMonth(defaultEnd.getMonth() + 3);
  const expectedEndDate = rawEnd ? new Date(rawEnd) : defaultEnd;
  if (isNaN(expectedEndDate.getTime())) {
    throw new Error('ব্যাচ সমাপ্তির সঠিক তারিখ দিন।');
  }

  if (expectedEndDate <= startDate) {
    throw new Error('ব্যাচ সমাপ্তির তারিখ অবশ্যই শুরুর তারিখের পর হতে হবে।');
  }

  return { startDate, expectedEndDate };
}
