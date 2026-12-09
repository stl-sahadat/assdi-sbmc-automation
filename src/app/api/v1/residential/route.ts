import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireRole, ROLES } from '@/lib/auth';
import { logAudit } from '@/lib/audit';
import {
  ExportFormat,
  generateExportBuffer,
  generateVisualSeatGridExportBuffer,
  VisualSeatSlot,
} from '@/lib/export-engine';
import { inferCycleLabel, inferRollBatchNumber } from '@/lib/group-labels';

function matchesGroupFilter(
  st: {
    studentIdNumber: string;
    trackGroup?: string | null;
    level?: string | null;
    batchId?: string | null;
  },
  filterKey?: string | null
): boolean {
  const f = String(filterKey || '').trim();
  if (!f || f === 'ALL') return true;
  if (f.startsWith('ROLL_')) {
    return inferRollBatchNumber(st.studentIdNumber) === f.replace('ROLL_', '');
  }
  if (f === 'CREATIVE_A' || f === 'CREATIVE_B' || f === 'BUSINESS') {
    return st.trackGroup === f;
  }
  if (f === 'LEVEL_1' || f === 'LEVEL_2') {
    return st.level === f;
  }
  return st.batchId === f;
}

function buildHostelSlotLabel(index: number, colsPerRow = 6): string {
  const rowIndex = Math.floor(index / colsPerRow);
  const colNumber = (index % colsPerRow) + 1;
  const rowLetter = String.fromCharCode(65 + (rowIndex % 26));
  const prefix = rowIndex >= 26 ? `R${Math.floor(rowIndex / 26) + 1}` : '';
  return `${prefix}${rowLetter}${colNumber}`;
}

const STAFF_RES_ROLES = [
  ROLES.SUPER_ADMIN,
  ROLES.ADMIN,
  ROLES.COORDINATOR,
  ROLES.RESIDENTIAL_STAFF,
];

const ADMIN_TOGGLE_ROLES = [ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.COORDINATOR];

export async function GET(req: NextRequest) {
  const { user, error } = await requireRole(req, [...STAFF_RES_ROLES, ROLES.STUDENT]);
  if (error || !user) return error;

  const clearanceFeature = await prisma.featureConfiguration.findUnique({
    where: { featureKey: 'RESIDENTIAL_CLEARANCE' },
  });
  const clearanceEnabled = clearanceFeature ? clearanceFeature.isEnabled : true;

  if (user.role === 'STUDENT') {
    if (!user.studentProfile) {
      return NextResponse.json({ clearanceEnabled, myAssignment: null, myAttendance: [], myClearance: null });
    }
    const [myAssign, myAtt, myClearance] = await Promise.all([
      prisma.residentialAssignment.findFirst({
        where: { studentId: user.studentProfile.id, isActive: true },
        include: { seat: { include: { room: { include: { floor: { include: { building: true } } } } } } },
      }),
      prisma.residentialAttendance.findMany({
        where: { studentId: user.studentProfile.id },
        orderBy: { date: 'desc' },
        take: 30,
      }),
      clearanceEnabled
        ? prisma.residentialClearance.findUnique({ where: { studentId: user.studentProfile.id } })
        : Promise.resolve(null),
    ]);
    return NextResponse.json({ clearanceEnabled, myAssignment: myAssign, myAttendance: myAtt, myClearance });
  }

  const sp = req.nextUrl.searchParams;
  const dateParam = sp.get('date')?.trim() || new Date().toISOString().slice(0, 10);
  const selectedDayStart = new Date(`${dateParam}T00:00:00.000`);
  const selectedDayEnd = new Date(`${dateParam}T23:59:59.999`);

  const [
    buildings,
    transfersRaw,
    attendances,
    dateAttendances,
    leaveMovements,
    incidents,
    maintenance,
    clearances,
    studentsRaw,
    allSeatsFlat,
  ] = await Promise.all([
    prisma.residentialBuilding.findMany({
      orderBy: { createdAt: 'asc' },
      include: {
        floors: {
          orderBy: { floorNumber: 'asc' },
          include: {
            rooms: {
              orderBy: { roomNumber: 'asc' },
              include: {
                seats: {
                  orderBy: { seatNumber: 'asc' },
                  include: {
                    assignments: {
                      where: { isActive: true },
                      include: {
                        student: {
                          include: { user: { select: { fullName: true, phone: true } }, batch: true },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    }),
    prisma.residentialTransferHistory.findMany({ orderBy: { transferredAt: 'desc' }, take: 50 }),
    prisma.residentialAttendance.findMany({
      include: { student: { include: { user: { select: { fullName: true } }, batch: true } } },
      orderBy: { date: 'desc' },
      take: 150,
    }),
    prisma.residentialAttendance.findMany({
      where: !isNaN(selectedDayStart.getTime())
        ? { date: { gte: selectedDayStart, lte: selectedDayEnd } }
        : undefined,
      include: { student: { include: { user: { select: { fullName: true } }, batch: true } } },
      orderBy: { recordedAt: 'desc' },
    }),
    prisma.leaveApplication.findMany({
      where: {
        leaveType: { in: ['RESIDENTIAL', 'ACADEMIC_AND_RESIDENTIAL'] },
      },
      include: {
        student: {
          include: {
            user: { select: { fullName: true, phone: true } },
            residentialAssigns: {
              where: { isActive: true },
              include: { seat: { include: { room: { include: { floor: { include: { building: true } } } } } } },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 80,
    }),
    prisma.incidentComplaint.findMany({
      include: { student: { include: { user: { select: { fullName: true } } } } },
      orderBy: { reportedAt: 'desc' },
    }),
    prisma.maintenanceRequest.findMany({
      include: { building: true, room: true },
      orderBy: { reportedAt: 'desc' },
    }),
    prisma.residentialClearance.findMany({
      include: { student: { include: { user: { select: { fullName: true } }, batch: true } } },
      orderBy: { updatedAt: 'desc' },
    }),
    prisma.student.findMany({
      where: { status: 'ACTIVE' },
      include: {
        user: { select: { fullName: true, phone: true } },
        batch: true,
        residentialAssigns: {
          where: { isActive: true },
          include: { seat: { include: { room: { include: { floor: { include: { building: true } } } } } } },
        },
      },
      orderBy: { studentIdNumber: 'asc' },
    }),
    prisma.residentialSeat.findMany({
      include: { room: { include: { floor: { include: { building: true } } } } },
    }),
  ]);

  // Build seat & student lookup maps for readable transfer history
  const seatLabelMap = new Map<string, string>();
  for (const s of allSeatsFlat) {
    seatLabelMap.set(
      s.id,
      `${s.room.floor.building.code} • R-${s.room.roomNumber} • ${s.seatNumber}`
    );
  }
  const studentMap = new Map(studentsRaw.map((st) => [st.id, st]));

  const transfers = transfersRaw.map((t) => {
    const st = studentMap.get(t.studentId);
    const cyc = st?.batch ? inferCycleLabel(st.batch.name, st.batch.cycleLabel) : '';
    return {
      ...t,
      studentName: st?.user?.fullName || t.studentId,
      studentRoll: st?.studentIdNumber || '-',
      rollBatch: st ? inferRollBatchNumber(st.studentIdNumber) : null,
      batchName: st?.batch?.name || '',
      cycleLabel: cyc,
      trackGroup: st?.trackGroup || '',
      fromSeatLabel: t.fromSeatId ? seatLabelMap.get(t.fromSeatId) || t.fromSeatId : 'নতুন বরাদ্দ',
      toSeatLabel: t.toSeatId === 'VACATED' ? 'সিট উঠানো হয়েছে (খালি)' : seatLabelMap.get(t.toSeatId) || t.toSeatId,
    };
  });

  const students = studentsRaw.map((st) => {
    const assign = st.residentialAssigns[0];
    const cyc = st.batch ? inferCycleLabel(st.batch.name, st.batch.cycleLabel) : '';
    return {
      id: st.id,
      studentIdNumber: st.studentIdNumber,
      rollBatch: inferRollBatchNumber(st.studentIdNumber),
      trackGroup: st.trackGroup,
      englishLevel: st.level,
      batchId: st.batchId,
      batchName: st.batch?.name || '',
      cycleLabel: cyc,
      user: st.user,
      seatId: assign?.seatId || null,
      seatLabel: assign
        ? `${assign.seat.room.floor.building.code} • R-${assign.seat.room.roomNumber} • ${assign.seat.seatNumber}`
        : null,
    };
  });

  const activeCycleLabel =
    students.find((s) => s.cycleLabel)?.cycleLabel || '39-41';

  const allSeatsList = allSeatsFlat.map((s) => ({
    id: s.id,
    seatNumber: s.seatNumber,
    status: s.status,
    roomId: s.roomId,
    roomNumber: s.room.roomNumber,
    floorName: s.room.floor.name,
    buildingName: s.room.floor.building.name,
    buildingCode: s.room.floor.building.code,
  }));

  const activeResidentStudents = students.filter((s) => Boolean(s.seatId));
  const totalSeats = allSeatsList.filter((s) => s.status !== 'UNUSABLE').length;
  const occupiedSeats = allSeatsList.filter((s) => s.status === 'ASSIGNED').length;
  const availableSeats = allSeatsList.filter((s) => s.status === 'AVAILABLE').length;
  const pendingMaintenanceCount = maintenance.filter((m) => m.status !== 'COMPLETED').length;
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const currentlyOutOnLeaveCount = leaveMovements.filter(
    (l) => l.status === 'APPROVED' && !l.actualReturn
  ).length;
  const overdueReturnCount = leaveMovements.filter((l) => {
    if (l.status !== 'APPROVED' || l.actualReturn) return false;
    const due = new Date(l.expectedReturn || l.endDate);
    return due.getTime() < startOfToday.getTime();
  }).length;

  const [classroomSetting, classroomPlansSetting] = await Promise.all([
    prisma.systemSetting.findUnique({ where: { key: 'CLASSROOM_SEATING_CHART' } }),
    prisma.systemSetting.findUnique({ where: { key: 'CLASSROOM_SEATING_PLANS' } }),
  ]);
  let classroomSeats: Record<string, string> = {};
  if (classroomSetting?.value) {
    try {
      const parsed = JSON.parse(classroomSetting.value);
      if (parsed && typeof parsed === 'object') classroomSeats = parsed;
    } catch {
      classroomSeats = {};
    }
  }
  let classroomPlans: Record<string, any> = {};
  if (classroomPlansSetting?.value) {
    try {
      const parsed = JSON.parse(classroomPlansSetting.value);
      if (parsed && typeof parsed === 'object') classroomPlans = parsed;
    } catch {
      classroomPlans = {};
    }
  }

  // Export support (PDF, DOCX, XLSX, CSV)
  const exportFormat = sp.get('export') as ExportFormat | null;
  const reportType = sp.get('report') || 'seats';
  if (exportFormat && ['pdf', 'docx', 'xlsx', 'csv'].includes(exportFormat)) {
    if (reportType === 'classroom') {
      const batchKey = sp.get('batchKey') || '';
      const plan = batchKey && classroomPlans[batchKey] ? classroomPlans[batchKey] : null;
      const sourceSeats: Record<string, string> = plan?.seats || classroomSeats;
      const seatCount = Number(plan?.seatCount || sp.get('seatCount') || 64);
      const colsPerRow: 4 | 8 = seatCount <= 30 ? 4 : 8;
      const totalRows = Math.max(1, Math.ceil(seatCount / colsPerRow));
      const stByRoll = new Map(students.map((s) => [String(s.studentIdNumber).trim(), s]));
      const gridRows = Array.from({ length: totalRows }, (_, rIdx) => {
        const letter = String.fromCharCode(65 + rIdx);
        return {
          rowLabel: letter,
          slots: Array.from({ length: colsPerRow }, (__, cIdx) => {
            const seatNumberInGrid = rIdx * colsPerRow + cIdx + 1;
            const seatCode = `${letter}${cIdx + 1}`;
            const roll = String(sourceSeats[seatCode] || '').trim();
            const st = roll ? stByRoll.get(roll) : null;
            return {
              seatCode,
              rollNumber: roll || undefined,
              studentName: st?.user?.fullName || undefined,
              exists: seatNumberInGrid <= seatCount,
            } satisfies VisualSeatSlot;
          }),
        };
      });
      const exported = await generateVisualSeatGridExportBuffer({
        title: plan?.title ? `${plan.title} — সিট বিন্যাস` : 'ASSDI SBMC — সিট বিন্যাস',
        subtitle: `মোট সিট: ${seatCount} • ${colsPerRow === 4 ? '২ | রাস্তা | ২' : '২ | রাস্তা | ৪ | রাস্তা | ২'} • তারিখ: ${dateParam}`,
        gridRows,
        format: exportFormat,
        colsPerRow,
      });
      return new NextResponse(new Uint8Array(exported.buffer), {
        headers: {
          'Content-Type': exported.mimeType,
          'Content-Disposition': `attachment; filename="sbmc_seating_${batchKey || 'chart'}.${exported.extension}"`,
        },
      });
    }

    if (reportType === 'room_grid') {
      const reqRoomId = sp.get('roomId') || '';
      let targetRoom: any = null;
      let targetBuilding: any = null;
      for (const b of buildings) {
        for (const fl of b.floors) {
          for (const rm of fl.rooms) {
            if (rm.id === reqRoomId) {
              targetRoom = rm;
              targetBuilding = b;
            }
          }
        }
      }
      if (!targetRoom) {
        return NextResponse.json({ error: 'রুম পাওয়া যায়নি।' }, { status: 404 });
      }
      const seatByCode = new Map<string, any>(targetRoom.seats.map((s: any) => [s.seatNumber, s]));
      const colsPerRow: 6 | 8 = targetRoom.seats.some((s: any) => /^[A-Z][78]$/.test(s.seatNumber)) ? 8 : 6;
      const totalRows = Math.max(1, Math.ceil(Math.max(targetRoom.capacity, targetRoom.seats.length) / colsPerRow));
      const gridRows = Array.from({ length: totalRows }, (_, rIdx) => {
        const letter = String.fromCharCode(65 + rIdx);
        return {
          rowLabel: letter,
          slots: Array.from({ length: colsPerRow }, (__, cIdx) => {
            const seatCode = `${letter}${cIdx + 1}`;
            const seatObj = seatByCode.get(seatCode);
            const occ = seatObj?.assignments?.[0]?.student;
            return {
              seatCode,
              rollNumber: occ?.studentIdNumber || undefined,
              studentName: occ?.user?.fullName || undefined,
              exists: Boolean(seatObj),
            } satisfies VisualSeatSlot;
          }),
        };
      });
      const exported = await generateVisualSeatGridExportBuffer({
        title: `${targetBuilding?.name || 'SBMC'} • রুম ${targetRoom.roomNumber} সিট ম্যাপ`,
        subtitle: `মোট সিট: ${targetRoom.capacity} • ফরম্যাট: ${colsPerRow === 6 ? '২ | রাস্তা | ২ | রাস্তা | ২' : '২ | রাস্তা | ৪ | রাস্তা | ২'}`,
        gridRows,
        format: exportFormat,
        colsPerRow,
      });
      return new NextResponse(new Uint8Array(exported.buffer), {
        headers: {
          'Content-Type': exported.mimeType,
          'Content-Disposition': `attachment; filename="sbmc_room_${targetRoom.roomNumber}_grid.${exported.extension}"`,
        },
      });
    }

    let title = 'ASSDI SBMC Residential Allocation Report';
    let columns: string[] = [];
    let rows: (string | number)[][] = [];

    if (reportType === 'attendance') {
      title = `SBMC Residential Attendance Roster (${dateParam})`;
      columns = ['Roll', 'Student Name', 'Room / Seat', 'Session', 'Status', 'Remarks'];
      const attByStudent = new Map(dateAttendances.map((a) => [a.studentId, a]));
      rows = activeResidentStudents.map((st) => {
        const rec = attByStudent.get(st.id);
        return [
          st.studentIdNumber,
          st.user?.fullName || '-',
          st.seatLabel || '-',
          rec?.sessionType || 'NIGHT_ROLL_CALL',
          rec?.status || 'NOT_MARKED',
          rec?.remarks || '-',
        ];
      });
    } else if (reportType === 'clearance') {
      title = 'SBMC Course-End Residential Clearance Report';
      columns = ['Roll', 'Student Name', 'Batch', 'Seat', 'Room Vacated', 'Items Returned', 'No Maint Issue', 'Officer Confirmed', 'Remarks'];
      const clMap = new Map(clearances.map((c) => [c.studentId, c]));
      rows = students.map((st) => {
        const c = clMap.get(st.id);
        return [
          st.studentIdNumber,
          st.user?.fullName || '-',
          st.batchName || '-',
          st.seatLabel || 'Unassigned',
          c?.roomVacated ? 'Yes' : 'No',
          c?.itemsReturned ? 'Yes' : 'No',
          c?.noMaintenanceIssue ? 'Yes' : 'No',
          c?.officerConfirmed ? 'Confirmed' : 'Pending',
          c?.remarks || '-',
        ];
      });
    } else {
      columns = ['Building', 'Floor', 'Room', 'Seat', 'Status', 'Occupant Roll', 'Occupant Name', 'Batch'];
      const occBySeat = new Map(
        students.filter((s) => s.seatId).map((s) => [s.seatId!, s])
      );
      rows = allSeatsList.map((seat) => {
        const occ = occBySeat.get(seat.id);
        return [
          seat.buildingName,
          seat.floorName,
          seat.roomNumber,
          seat.seatNumber,
          seat.status,
          occ?.studentIdNumber || '-',
          occ?.user?.fullName || '-',
          occ?.batchName || '-',
        ];
      });
    }

    const exported = await generateExportBuffer({
      title,
      columns,
      rows,
      format: exportFormat,
    });
    return new NextResponse(new Uint8Array(exported.buffer), {
      headers: {
        'Content-Type': exported.mimeType,
        'Content-Disposition': `attachment; filename="sbmc_residential_${reportType}.${exported.extension}"`,
      },
    });
  }

  for (const b of buildings) {
    for (const fl of b.floors) {
      for (const rm of fl.rooms) {
        rm.seats.sort((a, bSeat) =>
          a.seatNumber.localeCompare(bSeat.seatNumber, undefined, { numeric: true })
        );
      }
    }
  }

  return NextResponse.json({
    clearanceEnabled,
    classroomSeats,
    classroomPlans,
    activeCycleLabel,
    summary: {
      totalBuildings: buildings.length,
      totalSeats,
      occupiedSeats,
      availableSeats,
      totalStudents: students.length,
      assignedStudentsCount: activeResidentStudents.length,
      unassignedStudentsCount: Math.max(0, students.length - activeResidentStudents.length),
      pendingMaintenanceCount,
      currentlyOutOnLeaveCount,
      overdueReturnCount,
      openIncidentsCount: incidents.filter((i) => i.status !== 'RESOLVED').length,
      confirmedClearancesCount: clearances.filter((c) => c.officerConfirmed).length,
    },
    buildings,
    transfers,
    attendances,
    dateAttendances,
    leaveMovements,
    incidents,
    maintenance,
    clearances,
    students,
  });
}

export async function POST(req: NextRequest) {
  const { user, error } = await requireRole(req, STAFF_RES_ROLES);
  if (error || !user) return error;

  try {
    const body = await req.json();
    const { action } = body;

    // 0. Save Dynamic Classroom / Batch Seat Plan (supports <=30 2-aisle-2 & >30 2-aisle-4-aisle-2)
    if (action === 'save_classroom_seats') {
      const rawMap = body.seats && typeof body.seats === 'object' ? body.seats : {};
      const cleaned: Record<string, string> = {};
      for (const [k, v] of Object.entries(rawMap)) {
        const val = String(v || '').trim();
        if (val) cleaned[String(k)] = val;
      }
      await prisma.systemSetting.upsert({
        where: { key: 'CLASSROOM_SEATING_CHART' },
        update: {
          value: JSON.stringify(cleaned),
          description: 'Latest active seating roll chart',
        },
        create: {
          key: 'CLASSROOM_SEATING_CHART',
          value: JSON.stringify(cleaned),
          description: 'Latest active seating roll chart',
        },
      });

      const batchKey = String(body.batchKey || 'ALL').trim();
      const planTitle = String(body.title || batchKey).trim();
      const seatCount = Math.min(120, Math.max(1, Number(body.seatCount || 64)));
      const existingPlansRow = await prisma.systemSetting.findUnique({ where: { key: 'CLASSROOM_SEATING_PLANS' } });
      let plansObj: Record<string, any> = {};
      if (existingPlansRow?.value) {
        try {
          plansObj = JSON.parse(existingPlansRow.value) || {};
        } catch {
          plansObj = {};
        }
      }
      if (Object.keys(cleaned).length === 0) {
        delete plansObj[batchKey];
      } else {
        plansObj[batchKey] = {
          batchKey,
          title: planTitle,
          seatCount,
          colsPerRow: seatCount <= 30 ? 4 : 8,
          seats: cleaned,
          updatedAt: new Date().toISOString(),
          updatedBy: user.fullName,
        };
      }
      await prisma.systemSetting.upsert({
        where: { key: 'CLASSROOM_SEATING_PLANS' },
        update: { value: JSON.stringify(plansObj), description: 'Batch-wise saved seating plans' },
        create: { key: 'CLASSROOM_SEATING_PLANS', value: JSON.stringify(plansObj), description: 'Batch-wise saved seating plans' },
      });

      await logAudit({
        actorUserId: user.id,
        action: 'SAVE_CLASSROOM_SEATING_CHART',
        entityName: 'SystemSetting',
        entityId: batchKey,
        newValues: { filledCount: Object.keys(cleaned).length, seatCount },
      });
      return NextResponse.json({ success: true, classroomSeats: cleaned, classroomPlans: plansObj });
    }

    if (action === 'delete_classroom_plan') {
      const batchKey = String(body.batchKey || '');
      const existingPlansRow = await prisma.systemSetting.findUnique({ where: { key: 'CLASSROOM_SEATING_PLANS' } });
      let plansObj: Record<string, any> = {};
      if (existingPlansRow?.value) {
        try {
          plansObj = JSON.parse(existingPlansRow.value) || {};
        } catch {
          plansObj = {};
        }
      }
      delete plansObj[batchKey];
      await prisma.systemSetting.upsert({
        where: { key: 'CLASSROOM_SEATING_PLANS' },
        update: { value: JSON.stringify(plansObj) },
        create: { key: 'CLASSROOM_SEATING_PLANS', value: JSON.stringify(plansObj) },
      });
      return NextResponse.json({ success: true, classroomPlans: plansObj });
    }

    // 1. Create Building (with auto-created floors)
    if (action === 'create_building') {
      const name = String(body.name || '').trim();
      const code = String(body.code || '').trim().toUpperCase();
      const totalFloors = Math.min(20, Math.max(1, Number(body.totalFloors || 3)));
      const wardenName = String(body.wardenName || '').trim() || null;

      if (!name || !code) {
        return NextResponse.json({ error: 'ভবনের নাম ও কোড অবশ্যই দিতে হবে।' }, { status: 400 });
      }
      const dup = await prisma.residentialBuilding.findFirst({
        where: { OR: [{ name }, { code }] },
      });
      if (dup) {
        return NextResponse.json({ error: `"${dup.name}" (${dup.code}) ভবনটি ইতিমধ্যেই রয়েছে।` }, { status: 409 });
      }

      const building = await prisma.$transaction(async (tx) => {
        const createdBld = await tx.residentialBuilding.create({
          data: { name, code, totalFloors, wardenName },
        });
        for (let f = 1; f <= totalFloors; f++) {
          await tx.residentialFloor.create({
            data: {
              buildingId: createdBld.id,
              floorNumber: f,
              name: `${f === 1 ? '১ম তলা' : f === 2 ? '২য় তলা' : f === 3 ? '৩য় তলা' : `${f} তলা`}`,
            },
          });
        }
        return createdBld;
      });

      await logAudit({
        actorUserId: user.id,
        action: 'CREATE_RESIDENTIAL_BUILDING',
        entityName: 'ResidentialBuilding',
        entityId: building.id,
        newValues: building,
      });
      return NextResponse.json({ success: true, building }, { status: 201 });
    }

    // 2. Create Floor
    if (action === 'create_floor') {
      const buildingId = String(body.buildingId || '');
      const floorNumber = Number(body.floorNumber || 1);
      const name = String(body.name || `${floorNumber} তলা`).trim();
      if (!buildingId) return NextResponse.json({ error: 'ভবন নির্বাচন করুন।' }, { status: 400 });

      const existing = await prisma.residentialFloor.findFirst({
        where: { buildingId, floorNumber },
      });
      if (existing) {
        return NextResponse.json({ error: 'এই ভবনে এই ফ্লোর নম্বরটি আগেই রয়েছে।' }, { status: 409 });
      }
      const floor = await prisma.residentialFloor.create({
        data: { buildingId, floorNumber, name },
      });
      return NextResponse.json({ success: true, floor }, { status: 201 });
    }

    // 3a. Quick Create Room + Batch Auto-Assignment in Single Click
    if (action === 'quick_create_room_with_batch') {
      const roomNumber = String(body.roomNumber || '').trim();
      if (!roomNumber) {
        return NextResponse.json({ error: 'রুম নম্বর অবশ্যই দিতে হবে।' }, { status: 400 });
      }
      const requestedFloorId = String(body.floorId || '').trim();
      const requestedFloorNumber = Math.min(20, Math.max(1, Number(body.floorNumber || 1)));
      const buildingNameInput = String(body.buildingName || '').trim() || 'মূল ভবন';
      const buildingCodeInput = (String(body.buildingCode || '').trim() || 'MB').toUpperCase();
      const batchFilter = String(body.batchFilter || 'NONE').trim();
      const customBatchNote = String(body.customBatchNote || '').trim();
      const roomType = body.roomType === 'SMALL_ROOM' ? 'SMALL_ROOM' : 'BIG_HALL';
      const requestedCapacity = Number(body.capacity || 0);

      // Find unassigned active students matching selected batch BEFORE creating room
      let matchingUnassigned: Array<{
        id: string;
        studentIdNumber: string;
        trackGroup: string | null;
        level: string | null;
        batchId: string | null;
      }> = [];

      if (batchFilter && batchFilter !== 'NONE') {
        const unassignedCandidates = await prisma.student.findMany({
          where: {
            status: 'ACTIVE',
            residentialAssigns: { none: { isActive: true } },
          },
          select: {
            id: true,
            studentIdNumber: true,
            trackGroup: true,
            level: true,
            batchId: true,
          },
          orderBy: { studentIdNumber: 'asc' },
        });
        matchingUnassigned = unassignedCandidates.filter((st) =>
          matchesGroupFilter(st, batchFilter)
        );
      }

      const autoCapacity =
        requestedCapacity > 0
          ? Math.min(48, Math.max(1, requestedCapacity))
          : matchingUnassigned.length > 0
            ? Math.min(48, Math.max(6, Math.ceil(matchingUnassigned.length / 6) * 6))
            : roomType === 'BIG_HALL'
              ? 24
              : 6;

      const result = await prisma.$transaction(async (tx) => {
        let floor = requestedFloorId
          ? await tx.residentialFloor.findUnique({ where: { id: requestedFloorId } })
          : null;

        let buildingCreated = false;
        if (!floor) {
          let bld = await tx.residentialBuilding.findFirst({
            orderBy: { createdAt: 'asc' },
          });
          if (!bld) {
            bld = await tx.residentialBuilding.create({
              data: {
                name: buildingNameInput,
                code: buildingCodeInput,
                totalFloors: Math.max(4, requestedFloorNumber),
              },
            });
            buildingCreated = true;
            for (let f = 1; f <= Math.max(4, requestedFloorNumber); f++) {
              await tx.residentialFloor.create({
                data: {
                  buildingId: bld.id,
                  floorNumber: f,
                  name: `${f === 1 ? '১ম তলা' : f === 2 ? '২য় তলা' : f === 3 ? '৩য় তলা' : `${f} তলা`}`,
                },
              });
            }
          }
          floor = await tx.residentialFloor.findFirst({
            where: { buildingId: bld.id, floorNumber: requestedFloorNumber },
          });
          if (!floor) {
            floor = await tx.residentialFloor.create({
              data: {
                buildingId: bld.id,
                floorNumber: requestedFloorNumber,
                name: `${requestedFloorNumber === 1 ? '১ম তলা' : requestedFloorNumber === 2 ? '২য় তলা' : requestedFloorNumber === 3 ? '৩য় তলা' : `${requestedFloorNumber} তলা`}`,
              },
            });
          }
        }

        const dupRoom = await tx.residentialRoom.findFirst({
          where: { floorId: floor.id, roomNumber },
        });
        if (dupRoom) {
          return { conflict: `এই ফ্লোরে রুম "${roomNumber}" আগেই তৈরি করা আছে।` };
        }

        const room = await tx.residentialRoom.create({
          data: {
            floorId: floor.id,
            roomNumber,
            capacity: autoCapacity,
            status: roomType === 'BIG_HALL' ? 'ACTIVE_BIG' : 'ACTIVE',
          },
        });

        const createdSeats: Array<{ id: string; seatNumber: string }> = [];
        for (let i = 0; i < autoCapacity; i++) {
          const seatNumber =
            roomType === 'BIG_HALL' ? buildHostelSlotLabel(i, 6) : `S-${i + 1}`;
          const s = await tx.residentialSeat.create({
            data: {
              roomId: room.id,
              seatNumber,
              status: 'AVAILABLE',
            },
          });
          createdSeats.push(s);
        }

        const toAssign = matchingUnassigned.slice(0, createdSeats.length);
        const batchReason = customBatchNote
          ? `${customBatchNote} (${batchFilter})`
          : `ব্যাচ রুম বরাদ্দ (${batchFilter})`;

        for (let i = 0; i < toAssign.length; i++) {
          const st = toAssign[i];
          const seat = createdSeats[i];
          await tx.residentialAssignment.create({
            data: {
              studentId: st.id,
              seatId: seat.id,
              assignedBy: user.id,
              isActive: true,
            },
          });
          await tx.residentialSeat.update({
            where: { id: seat.id },
            data: { status: 'ASSIGNED' },
          });
          await tx.residentialTransferHistory.create({
            data: {
              studentId: st.id,
              fromSeatId: null,
              toSeatId: seat.id,
              reason: batchReason,
              transferredBy: user.fullName,
            },
          });
        }

        return {
          conflict: null,
          room,
          floorId: floor.id,
          buildingCreated,
          assignedCount: toAssign.length,
          remainingCount: Math.max(0, matchingUnassigned.length - toAssign.length),
        };
      });

      if (result.conflict) {
        return NextResponse.json({ error: result.conflict }, { status: 409 });
      }

      await logAudit({
        actorUserId: user.id,
        action: 'QUICK_CREATE_ROOM_WITH_BATCH',
        entityName: 'ResidentialRoom',
        entityId: result.room!.id,
        newValues: {
          roomNumber,
          batchFilter,
          customBatchNote,
          capacity: autoCapacity,
          assignedCount: result.assignedCount,
        },
      });

      return NextResponse.json(
        {
          success: true,
          room: result.room,
          floorId: result.floorId,
          buildingCreated: result.buildingCreated,
          assignedCount: result.assignedCount,
          remainingCount: result.remainingCount,
        },
        { status: 201 }
      );
    }

    // 3. Create Hostel Room (BIG_HALL: 6 serials/row max 6 rows = max 36 seats; SMALL_ROOM: S-1..S-N)
    if (action === 'create_room_and_seats') {
      const floorId = String(body.floorId || '');
      const roomNumber = String(body.roomNumber || '').trim();
      const roomType = body.roomType === 'BIG_HALL' ? 'BIG_HALL' : 'SMALL_ROOM';
      const defaultCap = roomType === 'BIG_HALL' ? 24 : 4;
      const maxCap = roomType === 'BIG_HALL' ? 36 : 12;
      const capacity = Math.min(maxCap, Math.max(1, Number(body.capacity || defaultCap)));

      if (!floorId || !roomNumber) {
        return NextResponse.json({ error: 'ফ্লোর এবং রুম নম্বর অবশ্যই দিতে হবে।' }, { status: 400 });
      }
      const dup = await prisma.residentialRoom.findFirst({ where: { floorId, roomNumber } });
      if (dup) {
        return NextResponse.json({ error: `এই ফ্লোরে রুম "${roomNumber}" আগেই তৈরি করা আছে।` }, { status: 409 });
      }

      const room = await prisma.$transaction(async (tx) => {
        const rm = await tx.residentialRoom.create({
          data: {
            floorId,
            roomNumber,
            capacity,
            status: roomType === 'BIG_HALL' ? 'ACTIVE_BIG' : 'ACTIVE',
          },
        });
        for (let i = 0; i < capacity; i++) {
          await tx.residentialSeat.create({
            data: {
              roomId: rm.id,
              seatNumber: roomType === 'BIG_HALL' ? buildHostelSlotLabel(i, 6) : `S-${i + 1}`,
              status: 'AVAILABLE',
            },
          });
        }
        return rm;
      });

      await logAudit({
        actorUserId: user.id,
        action: 'CREATE_RESIDENTIAL_ROOM',
        entityName: 'ResidentialRoom',
        entityId: room.id,
        newValues: { roomNumber, capacity, roomType },
      });
      return NextResponse.json({ success: true, room }, { status: 201 });
    }

    // 3b. Drag & Drop Move Seat Position (e.g. G1 -> G8) or Swap Slots within a Big Room
    if (action === 'move_seat_slot') {
      const roomId = String(body.roomId || '');
      const sourceSeatId = String(body.sourceSeatId || '');
      const targetSlotCode = String(body.targetSlotCode || '').trim().toUpperCase();
      if (!roomId || !sourceSeatId || !targetSlotCode) {
        return NextResponse.json({ error: 'রুম ও সিটের সঠিক অবস্থান দিন।' }, { status: 400 });
      }
      const sourceSeat = await prisma.residentialSeat.findUnique({ where: { id: sourceSeatId } });
      if (!sourceSeat || sourceSeat.roomId !== roomId) {
        return NextResponse.json({ error: 'সোর্স সিট পাওয়া যায়নি।' }, { status: 404 });
      }
      if (sourceSeat.seatNumber === targetSlotCode) {
        return NextResponse.json({ success: true, seat: sourceSeat });
      }

      const existingTarget = await prisma.residentialSeat.findUnique({
        where: { roomId_seatNumber: { roomId, seatNumber: targetSlotCode } },
      });

      const oldCode = sourceSeat.seatNumber;
      await prisma.$transaction(async (tx) => {
        if (existingTarget) {
          const tmpCode = `__SWAP_${Date.now().toString(36)}__`;
          await tx.residentialSeat.update({
            where: { id: existingTarget.id },
            data: { seatNumber: tmpCode },
          });
          await tx.residentialSeat.update({
            where: { id: sourceSeat.id },
            data: { seatNumber: targetSlotCode },
          });
          await tx.residentialSeat.update({
            where: { id: existingTarget.id },
            data: { seatNumber: oldCode },
          });
        } else {
          await tx.residentialSeat.update({
            where: { id: sourceSeat.id },
            data: { seatNumber: targetSlotCode },
          });
        }
      });

      await logAudit({
        actorUserId: user.id,
        action: 'MOVE_RESIDENTIAL_SEAT_SLOT',
        entityName: 'ResidentialSeat',
        entityId: sourceSeatId,
        oldValues: { seatNumber: oldCode },
        newValues: { seatNumber: targetSlotCode, swapped: Boolean(existingTarget) },
      });
      return NextResponse.json({ success: true, oldCode, newCode: targetSlotCode });
    }

    // 4. Add Extra Seat or Update Room / Seat Status
    if (action === 'update_seat_status') {
      const seatId = String(body.seatId || '');
      const nextStatus = String(body.status || 'AVAILABLE');
      const seat = await prisma.residentialSeat.findUnique({
        where: { id: seatId },
        include: { assignments: { where: { isActive: true } } },
      });
      if (!seat) return NextResponse.json({ error: 'সিট পাওয়া যায়নি।' }, { status: 404 });
      if (seat.assignments.length > 0 && nextStatus !== 'ASSIGNED') {
        return NextResponse.json(
          { error: 'এই সিটে বর্তমানে একজন শিক্ষার্থী রয়েছেন! আগে সিট খালি করুন অথবা অন্য সিটে ট্রান্সফার করুন।' },
          { status: 409 }
        );
      }
      const updated = await prisma.residentialSeat.update({
        where: { id: seatId },
        data: { status: nextStatus },
      });
      return NextResponse.json({ success: true, seat: updated });
    }

    if (action === 'vacate_seat') {
      const seatId = String(body.seatId || '');
      const seat = await prisma.residentialSeat.findUnique({
        where: { id: seatId },
        include: { assignments: { where: { isActive: true } } },
      });
      if (!seat) return NextResponse.json({ error: 'সিট পাওয়া যায়নি।' }, { status: 404 });

      await prisma.$transaction(async (tx) => {
        for (const activeAssign of seat.assignments) {
          await tx.residentialTransferHistory.create({
            data: {
              studentId: activeAssign.studentId,
              fromSeatId: seatId,
              toSeatId: 'VACATED',
              reason: 'সিট খালি / উঠানো হয়েছে',
              transferredBy: user.fullName,
            },
          });
        }
        await tx.residentialAssignment.updateMany({
          where: { seatId, isActive: true },
          data: { isActive: false, vacatedAt: new Date() },
        });
        await tx.residentialSeat.update({
          where: { id: seatId },
          data: { status: 'AVAILABLE' },
        });
      });
      await logAudit({
        actorUserId: user.id,
        action: 'VACATE_RESIDENTIAL_SEAT',
        entityName: 'ResidentialSeat',
        entityId: seatId,
      });
      return NextResponse.json({ success: true });
    }

    if (action === 'delete_room') {
      const roomId = String(body.roomId || '');
      const activeAssigns = await prisma.residentialAssignment.findMany({
        where: { isActive: true, seat: { roomId } },
      });
      await prisma.$transaction(async (tx) => {
        for (const a of activeAssigns) {
          await tx.residentialTransferHistory.create({
            data: {
              studentId: a.studentId,
              fromSeatId: a.seatId,
              toSeatId: 'VACATED',
              reason: 'রুম মুছে ফেলায় সিট খালি করা হয়েছে',
              transferredBy: user.fullName,
            },
          });
        }
        await tx.residentialRoom.delete({ where: { id: roomId } });
      });
      await logAudit({ actorUserId: user.id, action: 'DELETE_RESIDENTIAL_ROOM', entityName: 'ResidentialRoom', entityId: roomId });
      return NextResponse.json({ success: true });
    }

    if (action === 'delete_building') {
      const buildingId = String(body.buildingId || '');
      const activeAssigns = await prisma.residentialAssignment.findMany({
        where: { isActive: true, seat: { room: { floor: { buildingId } } } },
      });
      await prisma.$transaction(async (tx) => {
        for (const a of activeAssigns) {
          await tx.residentialTransferHistory.create({
            data: {
              studentId: a.studentId,
              fromSeatId: a.seatId,
              toSeatId: 'VACATED',
              reason: 'ভবন মুছে ফেলায় সিট খালি করা হয়েছে',
              transferredBy: user.fullName,
            },
          });
        }
        await tx.residentialBuilding.delete({ where: { id: buildingId } });
      });
      await logAudit({ actorUserId: user.id, action: 'DELETE_RESIDENTIAL_BUILDING', entityName: 'ResidentialBuilding', entityId: buildingId });
      return NextResponse.json({ success: true });
    }

    if (action === 'clear_all_hostel_data') {
      await prisma.$transaction(async (tx) => {
        await tx.residentialAssignment.deleteMany({});
        await tx.residentialBuilding.deleteMany({});
        await tx.residentialTransferHistory.deleteMany({});
      });
      await logAudit({ actorUserId: user.id, action: 'CLEAR_ALL_HOSTEL_SEATS', entityName: 'ResidentialBuilding', entityId: 'ALL' });
      return NextResponse.json({ success: true });
    }

    // 5. Assign or Transfer Seat with Capacity & Double-Seat Protection
    if (action === 'assign_seat') {
      const { studentId, seatId, reason } = body;
      const seat = await prisma.residentialSeat.findUnique({
        where: { id: seatId },
        include: { room: { include: { seats: true } }, assignments: { where: { isActive: true } } },
      });
      if (!seat) return NextResponse.json({ error: 'সিট পাওয়া যায়নি।' }, { status: 404 });
      if (seat.status === 'UNUSABLE' || seat.status === 'MAINTENANCE' || seat.room.status === 'MAINTENANCE') {
        return NextResponse.json({ error: `সিট বা রুমটি বর্তমানে ${seat.status} অবস্থায় রয়েছে।` }, { status: 400 });
      }
      if (seat.assignments.length > 0) {
        return NextResponse.json(
          { error: 'ডাবল-সিট সতর্কতা: এই সিটে ইতিমধ্যেই অন্য একজন শিক্ষার্থী বরাদ্দ রয়েছেন!' },
          { status: 409 }
        );
      }

      const occupiedInRoom = seat.room.seats.filter((s) => s.status === 'ASSIGNED').length;
      if (occupiedInRoom >= seat.room.capacity) {
        return NextResponse.json(
          { error: `ধারণক্ষমতা সতর্কতা: রুম ${seat.room.roomNumber}-এ সর্বোচ্চ ধারণক্ষমতা (${seat.room.capacity}) পূর্ণ হয়ে গেছে।` },
          { status: 400 }
        );
      }

      const currentAssign = await prisma.residentialAssignment.findFirst({
        where: { studentId, isActive: true },
      });
      if (currentAssign?.seatId === seatId) {
        return NextResponse.json({ error: 'শিক্ষার্থী ইতিমধ্যেই এই সিটেই বরাদ্দ রয়েছেন।' }, { status: 409 });
      }

      await prisma.$transaction(async (tx) => {
        if (currentAssign) {
          await tx.residentialAssignment.update({
            where: { id: currentAssign.id },
            data: { isActive: false, vacatedAt: new Date() },
          });
          await tx.residentialSeat.update({
            where: { id: currentAssign.seatId },
            data: { status: 'AVAILABLE' },
          });
        }

        await tx.residentialTransferHistory.create({
          data: {
            studentId,
            fromSeatId: currentAssign?.seatId || null,
            toSeatId: seatId,
            reason: reason || (currentAssign ? 'Room/Seat Transfer' : 'Initial Seat Allocation'),
            transferredBy: user.fullName,
          },
        });

        await tx.residentialAssignment.create({
          data: { studentId, seatId, isActive: true, assignedBy: user.id },
        });
        await tx.residentialSeat.update({
          where: { id: seatId },
          data: { status: 'ASSIGNED' },
        });
      });

      await logAudit({
        actorUserId: user.id,
        action: 'ASSIGN_RESIDENTIAL_SEAT',
        entityName: 'ResidentialSeat',
        entityId: seatId,
        newValues: { studentId, reason },
      });
      return NextResponse.json({ success: true });
    }

    // 5b. Auto-Distribute Unassigned Students Sequentially into Available Seats (with Batch/Group Filter)
    if (action === 'auto_assign_seats') {
      const targetRoomId = body.roomId ? String(body.roomId) : null;
      const batchFilter = body.batchFilter ? String(body.batchFilter) : 'ALL';
      const unassignedRaw = await prisma.student.findMany({
        where: {
          status: 'ACTIVE',
          residentialAssigns: { none: { isActive: true } },
        },
        orderBy: { studentIdNumber: 'asc' },
      });
      const unassignedStudents = unassignedRaw.filter((st) => matchesGroupFilter(st, batchFilter));

      if (unassignedStudents.length === 0) {
        return NextResponse.json(
          { error: 'নির্বাচিত ব্যাচ/গ্রুপে সিটবিহীন কোনো সক্রিয় শিক্ষার্থী বাকি নেই।' },
          { status: 400 }
        );
      }

      const availableSeatsRaw = await prisma.residentialSeat.findMany({
        where: {
          status: 'AVAILABLE',
          assignments: { none: { isActive: true } },
          room: {
            status: { in: ['ACTIVE', 'ACTIVE_BIG'] },
            ...(targetRoomId ? { id: targetRoomId } : {}),
          },
        },
        include: {
          room: {
            include: {
              floor: { include: { building: true } },
            },
          },
        },
      });

      // Row-by-row sequential order: Building -> Floor -> Room -> Row A (1..N) -> Row B (1..N)
      const availableSeats = availableSeatsRaw.sort((a, b) => {
        const bCmp = a.room.floor.building.code.localeCompare(b.room.floor.building.code);
        if (bCmp !== 0) return bCmp;
        const fCmp = a.room.floor.floorNumber - b.room.floor.floorNumber;
        if (fCmp !== 0) return fCmp;
        const rCmp = a.room.roomNumber.localeCompare(b.room.roomNumber, undefined, { numeric: true });
        if (rCmp !== 0) return rCmp;
        return a.seatNumber.localeCompare(b.seatNumber, undefined, { numeric: true });
      });

      if (availableSeats.length === 0) {
        return NextResponse.json(
          { error: 'কোনো খালি সিট পাওয়া যায়নি। আগে রুম ও সিট তৈরি করুন।' },
          { status: 400 }
        );
      }

      const countToAssign = Math.min(unassignedStudents.length, availableSeats.length);
      await prisma.$transaction(async (tx) => {
        for (let i = 0; i < countToAssign; i++) {
          const st = unassignedStudents[i];
          const seat = availableSeats[i];
          await tx.residentialAssignment.create({
            data: { studentId: st.id, seatId: seat.id, isActive: true, assignedBy: user.id },
          });
          await tx.residentialSeat.update({
            where: { id: seat.id },
            data: { status: 'ASSIGNED' },
          });
          await tx.residentialTransferHistory.create({
            data: {
              studentId: st.id,
              fromSeatId: null,
              toSeatId: seat.id,
              reason: 'অটো সিট বণ্টন (Auto Seat Allocation)',
              transferredBy: user.fullName,
            },
          });
        }
      });

      await logAudit({
        actorUserId: user.id,
        action: 'AUTO_ASSIGN_RESIDENTIAL_SEATS',
        entityName: 'ResidentialSeat',
        entityId: targetRoomId || 'ALL_ROOMS',
        newValues: { assignedCount: countToAssign },
      });

      return NextResponse.json({
        success: true,
        assignedCount: countToAssign,
        remainingUnassigned: Math.max(0, unassignedStudents.length - countToAssign),
      });
    }

    // 6. Single OR Bulk Residential Attendance Roll-Call
    if (action === 'record_res_attendance') {
      const dateStr = String(body.date || new Date().toISOString().slice(0, 10));
      const date = new Date(`${dateStr}T00:00:00.000`);
      const sessionType = body.sessionType || 'NIGHT_ROLL_CALL';
      const rec = await prisma.residentialAttendance.upsert({
        where: { studentId_date_sessionType: { studentId: body.studentId, date, sessionType } },
        update: { status: body.status, remarks: body.remarks || null, recordedById: user.id },
        create: {
          studentId: body.studentId,
          date,
          sessionType,
          status: body.status || 'PRESENT',
          remarks: body.remarks || null,
          recordedById: user.id,
        },
      });
      return NextResponse.json({ success: true, attendance: rec });
    }

    if (action === 'record_bulk_res_attendance') {
      const dateStr = String(body.date || new Date().toISOString().slice(0, 10));
      const date = new Date(`${dateStr}T00:00:00.000`);
      const sessionType = body.sessionType || 'NIGHT_ROLL_CALL';
      const records: Array<{ studentId: string; status: string; remarks?: string }> = Array.isArray(body.records)
        ? body.records
        : [];
      if (records.length === 0) {
        return NextResponse.json({ error: 'হাজিরা রেকর্ড পাওয়া যায়নি।' }, { status: 400 });
      }
      await prisma.$transaction(
        records.map((r) =>
          prisma.residentialAttendance.upsert({
            where: { studentId_date_sessionType: { studentId: r.studentId, date, sessionType } },
            update: { status: r.status, remarks: r.remarks || null, recordedById: user.id },
            create: {
              studentId: r.studentId,
              date,
              sessionType,
              status: r.status || 'PRESENT',
              remarks: r.remarks || null,
              recordedById: user.id,
            },
          })
        )
      );
      await logAudit({
        actorUserId: user.id,
        action: 'BULK_RESIDENTIAL_ATTENDANCE',
        entityName: 'ResidentialAttendance',
        entityId: dateStr,
        newValues: { count: records.length, sessionType },
      });
      return NextResponse.json({ success: true, savedCount: records.length });
    }

    // 7. Leave Exit & Campus Return Tracking
    if (action === 'log_leave_exit') {
      const { studentId, startDate, expectedReturn, reason } = body;
      const st = await prisma.student.findUnique({ where: { id: studentId } });
      if (!st) return NextResponse.json({ error: 'শিক্ষার্থী পাওয়া যায়নি।' }, { status: 404 });
      const sDate = new Date(startDate || new Date());
      const eDate = new Date(expectedReturn || startDate || new Date());
      const leave = await prisma.leaveApplication.create({
        data: {
          studentId: st.id,
          batchId: st.batchId,
          leaveType: 'RESIDENTIAL',
          startDate: sDate,
          endDate: eDate,
          expectedReturn: eDate,
          reason: String(reason || 'আবাসিক ছুটি').trim(),
          status: 'APPROVED',
          reviewedById: user.id,
          reviewedAt: new Date(),
          reviewNote: 'Logged via Residential Exit Tracker',
        },
      });
      await logAudit({ actorUserId: user.id, action: 'LOG_RESIDENTIAL_EXIT', entityName: 'LeaveApplication', entityId: leave.id });
      return NextResponse.json({ success: true, leave }, { status: 201 });
    }

    if (action === 'mark_leave_return') {
      const leaveId = String(body.leaveId || '');
      const returnDate = body.actualReturn ? new Date(body.actualReturn) : new Date();
      const updated = await prisma.leaveApplication.update({
        where: { id: leaveId },
        data: { actualReturn: returnDate },
      });
      await logAudit({
        actorUserId: user.id,
        action: 'MARK_RESIDENTIAL_RETURN',
        entityName: 'LeaveApplication',
        entityId: leaveId,
        newValues: { actualReturn: returnDate },
      });
      return NextResponse.json({ success: true, leave: updated });
    }

    // 8. Incidents & Complaints (log, verify, resolve)
    if (action === 'create_incident') {
      const incident = await prisma.incidentComplaint.create({
        data: {
          studentId: body.studentId || null,
          title: body.title,
          category: body.category || 'COMPLAINT',
          description: body.description,
          isVerified: false,
          status: 'PENDING',
          nextSteps: body.nextSteps || null,
          reportedById: user.id,
        },
      });
      await logAudit({ actorUserId: user.id, action: 'CREATE_INCIDENT', entityName: 'IncidentComplaint', entityId: incident.id, newValues: incident });
      return NextResponse.json({ success: true, incident }, { status: 201 });
    }

    if (action === 'update_incident') {
      const updated = await prisma.incidentComplaint.update({
        where: { id: body.id },
        data: {
          ...(typeof body.isVerified === 'boolean' ? { isVerified: body.isVerified } : {}),
          ...(body.status ? { status: body.status } : {}),
          ...(body.resolution !== undefined ? { resolution: body.resolution } : {}),
          ...(body.status === 'RESOLVED' ? { resolvedAt: new Date() } : {}),
        },
      });
      await logAudit({ actorUserId: user.id, action: 'UPDATE_INCIDENT', entityName: 'IncidentComplaint', entityId: updated.id, newValues: body });
      return NextResponse.json({ success: true, incident: updated });
    }

    // 9. Maintenance Tickets (create, update status)
    if (action === 'create_maintenance') {
      const reqItem = await prisma.maintenanceRequest.create({
        data: {
          buildingId: body.buildingId || null,
          roomId: body.roomId || null,
          title: body.title,
          description: body.description,
          priority: body.priority || 'NORMAL',
          status: 'PENDING',
          responsible: body.responsible || 'Campus Maintenance',
          reportedById: user.id,
        },
      });
      await logAudit({ actorUserId: user.id, action: 'CREATE_MAINTENANCE', entityName: 'MaintenanceRequest', entityId: reqItem.id });
      return NextResponse.json({ success: true, maintenance: reqItem }, { status: 201 });
    }

    if (action === 'update_maintenance') {
      const updated = await prisma.maintenanceRequest.update({
        where: { id: body.id },
        data: {
          status: body.status,
          resolvedAt: body.status === 'COMPLETED' ? new Date() : null,
        },
      });
      await logAudit({ actorUserId: user.id, action: 'UPDATE_MAINTENANCE', entityName: 'MaintenanceRequest', entityId: updated.id, newValues: { status: body.status } });
      return NextResponse.json({ success: true, maintenance: updated });
    }

    // 10. Non-Destructive Toggle for Optional Residential Clearance
    if (action === 'toggle_clearance_feature') {
      if (!ADMIN_TOGGLE_ROLES.includes(user.role as any)) {
        return NextResponse.json({ error: 'শুধুমাত্র অ্যাডমিন বা কোঅর্ডিনেটর এটি চালু/বন্ধ করতে পারবেন।' }, { status: 403 });
      }
      const nextEnabled = Boolean(body.isEnabled);
      const updated = await prisma.featureConfiguration.upsert({
        where: { featureKey: 'RESIDENTIAL_CLEARANCE' },
        update: { isEnabled: nextEnabled, updatedById: user.id },
        create: {
          featureKey: 'RESIDENTIAL_CLEARANCE',
          name: 'Course-end Residential Clearance',
          nameBn: 'কোর্স-শেষ আবাসিক ছাড়পত্র',
          description: 'Optional clearance checklist at course completion',
          isEnabled: nextEnabled,
          category: 'MODULE',
          updatedById: user.id,
        },
      });
      await logAudit({
        actorUserId: user.id,
        action: nextEnabled ? 'ENABLE_RESIDENTIAL_CLEARANCE' : 'DISABLE_RESIDENTIAL_CLEARANCE',
        entityName: 'FeatureConfiguration',
        entityId: updated.id,
      });
      return NextResponse.json({ success: true, clearanceEnabled: updated.isEnabled });
    }

    // 11. Course-end Residential Clearance per student
    if (action === 'update_clearance') {
      const { studentId, roomVacated, itemsReturned, noMaintenanceIssue, officerConfirmed, remarks } = body;
      const clearance = await prisma.residentialClearance.upsert({
        where: { studentId },
        update: {
          roomVacated: Boolean(roomVacated),
          itemsReturned: Boolean(itemsReturned),
          noMaintenanceIssue: Boolean(noMaintenanceIssue),
          officerConfirmed: Boolean(officerConfirmed),
          confirmedById: officerConfirmed ? user.id : null,
          confirmedAt: officerConfirmed ? new Date() : null,
          remarks: remarks || null,
        },
        create: {
          studentId,
          roomVacated: Boolean(roomVacated),
          itemsReturned: Boolean(itemsReturned),
          noMaintenanceIssue: Boolean(noMaintenanceIssue),
          officerConfirmed: Boolean(officerConfirmed),
          confirmedById: officerConfirmed ? user.id : null,
          confirmedAt: officerConfirmed ? new Date() : null,
          remarks: remarks || null,
        },
      });
      await logAudit({
        actorUserId: user.id,
        action: 'UPDATE_RESIDENTIAL_CLEARANCE',
        entityName: 'ResidentialClearance',
        entityId: clearance.id,
        newValues: clearance,
      });
      return NextResponse.json({ success: true, clearance });
    }

    if (action === 'bulk_update_clearance') {
      const records: Array<{
        studentId: string;
        roomVacated?: boolean;
        itemsReturned?: boolean;
        noMaintenanceIssue?: boolean;
        officerConfirmed?: boolean;
        remarks?: string;
      }> = Array.isArray(body.records) ? body.records : [];
      if (records.length === 0) {
        return NextResponse.json({ error: 'কমপক্ষে একজন শিক্ষার্থী নির্বাচন করুন।' }, { status: 400 });
      }

      await prisma.$transaction(
        records.map((r) =>
          prisma.residentialClearance.upsert({
            where: { studentId: r.studentId },
            update: {
              roomVacated: Boolean(r.roomVacated),
              itemsReturned: Boolean(r.itemsReturned),
              noMaintenanceIssue: Boolean(r.noMaintenanceIssue),
              officerConfirmed: Boolean(r.officerConfirmed),
              confirmedById: r.officerConfirmed ? user.id : null,
              confirmedAt: r.officerConfirmed ? new Date() : null,
              remarks: r.remarks || null,
            },
            create: {
              studentId: r.studentId,
              roomVacated: Boolean(r.roomVacated),
              itemsReturned: Boolean(r.itemsReturned),
              noMaintenanceIssue: Boolean(r.noMaintenanceIssue),
              officerConfirmed: Boolean(r.officerConfirmed),
              confirmedById: r.officerConfirmed ? user.id : null,
              confirmedAt: r.officerConfirmed ? new Date() : null,
              remarks: r.remarks || null,
            },
          })
        )
      );

      await logAudit({
        actorUserId: user.id,
        action: 'BULK_UPDATE_RESIDENTIAL_CLEARANCE',
        entityName: 'ResidentialClearance',
        entityId: 'BULK',
        newValues: { count: records.length },
      });
      return NextResponse.json({ success: true, updatedCount: records.length });
    }

    return NextResponse.json({ error: 'Unknown residential action.' }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Residential operation failed.' }, { status: 400 });
  }
}
