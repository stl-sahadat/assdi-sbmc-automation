/**
 * Shared Prisma `where` builder & in-memory band filters for student search & bulk export.
 */

export interface StudentFilterParams {
  search: string;
  cycleFilter: string;
  batchId: string;
  rollPrefix: string;
  trackGroup: string;
  level: string;
  dawahGroup: string;
  status: string;
  registeredParam: string;
  questionStatus: string;
  attendanceBand: string;
  understandingBand: string;
  docsStatus: string;
  roomQuery: string;
}

export function parseStudentFilterParams(sp: URLSearchParams): StudentFilterParams {
  const rollPrefixRaw = sp.get('rollPrefix')?.trim() || '';
  const rollPrefix = rollPrefixRaw.replace(/[০-৯]/g, (ch) => String('০১২৩৪৫৬৭৮৯'.indexOf(ch)));
  return {
    search: sp.get('search')?.trim() || '',
    cycleFilter: sp.get('cycle')?.trim() || '',
    batchId: sp.get('batchId')?.trim() || '',
    rollPrefix,
    trackGroup: sp.get('trackGroup')?.trim() || '',
    level: sp.get('level')?.trim() || '',
    dawahGroup: sp.get('dawahGroup')?.trim() || '',
    status: sp.get('status')?.trim() || '',
    registeredParam: sp.get('registered')?.trim() || '',
    questionStatus: sp.get('questionStatus')?.trim() || '',
    attendanceBand: sp.get('attendanceBand')?.trim() || '',
    understandingBand: sp.get('understandingBand')?.trim() || '',
    docsStatus: sp.get('docsStatus')?.trim() || '',
    roomQuery: sp.get('room')?.trim() || '',
  };
}

export function buildStudentWhereClause(params: StudentFilterParams): any {
  const where: any = {};
  if (params.batchId) where.batchId = params.batchId;
  if (params.rollPrefix) {
    where.AND = [...(where.AND || []), { studentIdNumber: { startsWith: params.rollPrefix } }];
  }
  if (params.trackGroup) where.trackGroup = params.trackGroup;
  if (params.level) where.level = params.level;
  if (params.dawahGroup === 'ALEM') where.educationBackground = { in: ['ALIYA', 'QAWMI'] };
  else if (params.dawahGroup === 'GENERAL') where.educationBackground = 'GENERAL';
  if (params.status) where.status = params.status;
  if (params.registeredParam === 'true') where.isRegistered = true;
  if (params.registeredParam === 'false') where.isRegistered = false;
  if (params.search) {
    where.OR = [
      { studentIdNumber: { contains: params.search } },
      { registrationNo: { contains: params.search } },
      { user: { fullName: { contains: params.search } } },
      { user: { phone: { contains: params.search } } },
      { fatherName: { contains: params.search } },
      { admission: { admissionNumber: { contains: params.search } } },
    ];
  }
  if (params.roomQuery) {
    where.residentialAssigns = {
      some: {
        isActive: true,
        seat: {
          OR: [
            { seatNumber: { contains: params.roomQuery } },
            { room: { roomNumber: { contains: params.roomQuery } } },
          ],
        },
      },
    };
  }
  if (params.questionStatus === 'ALL_OPEN') {
    where.questions = { some: { status: { not: 'RESOLVED' } } };
  } else if (params.questionStatus === 'OVERDUE') {
    where.questions = { some: { status: { not: 'RESOLVED' }, isOverdue: true } };
  } else if (params.questionStatus) {
    where.questions = { some: { status: params.questionStatus } };
  }
  return where;
}

export function matchesComputedStudentBands(
  st: {
    cycleLabel: string;
    attendanceRecordsCount: number;
    attendancePercentage: number;
    avgUnderstandingPercentage: number | null;
    hasMissingDocs: boolean;
  },
  params: StudentFilterParams
): boolean {
  if (params.cycleFilter && st.cycleLabel !== params.cycleFilter) return false;

  if (params.attendanceBand === 'lt75') {
    if (st.attendanceRecordsCount === 0 || st.attendancePercentage >= 75) return false;
  } else if (params.attendanceBand === '75to89') {
    if (st.attendanceRecordsCount === 0 || st.attendancePercentage < 75 || st.attendancePercentage >= 90) return false;
  } else if (params.attendanceBand === 'gte90') {
    if (st.attendanceRecordsCount === 0 || st.attendancePercentage < 90) return false;
  } else if (params.attendanceBand === 'none') {
    if (st.attendanceRecordsCount > 0) return false;
  }

  if (params.understandingBand === 'lt50') {
    if (st.avgUnderstandingPercentage === null || st.avgUnderstandingPercentage >= 50) return false;
  } else if (params.understandingBand === '50to79') {
    if (st.avgUnderstandingPercentage === null || st.avgUnderstandingPercentage < 50 || st.avgUnderstandingPercentage >= 80) return false;
  } else if (params.understandingBand === 'gte80') {
    if (st.avgUnderstandingPercentage === null || st.avgUnderstandingPercentage < 80) return false;
  } else if (params.understandingBand === 'none') {
    if (st.avgUnderstandingPercentage !== null) return false;
  }

  if (params.docsStatus === 'missing' && !st.hasMissingDocs) return false;
  if (params.docsStatus === 'complete' && st.hasMissingDocs) return false;
  return true;
}
