import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function hash(pw: string) {
  return bcrypt.hash(pw, 10);
}

async function cleanAllDemoData() {
  console.log('Clearing all demo data across SBMC Automation System...');

  // 1. Delete dependent transaction/child records first
  await prisma.auditLog.deleteMany({});
  await prisma.databaseBackup.deleteMany({});
  await prisma.emailLog.deleteMany({});
  await prisma.notification.deleteMany({});
  await prisma.noticeAcknowledgment.deleteMany({});
  await prisma.notice.deleteMany({});

  await prisma.customFieldValue.deleteMany({});
  await prisma.configChangeHistory.deleteMany({});

  await prisma.exportLog.deleteMany({});
  await prisma.importLog.deleteMany({});
  await prisma.importJob.deleteMany({});
  await prisma.fileUpload.deleteMany({});

  await prisma.residentialClearance.deleteMany({});
  await prisma.maintenanceRequest.deleteMany({});
  await prisma.incidentComplaint.deleteMany({});
  await prisma.residentialAttendance.deleteMany({});
  await prisma.residentialTransferHistory.deleteMany({});
  await prisma.residentialAssignment.deleteMany({});
  await prisma.residentialSeat.deleteMany({});
  await prisma.residentialRoom.deleteMany({});
  await prisma.residentialFloor.deleteMany({});
  await prisma.residentialBuilding.deleteMany({});

  await prisma.catchUpClass.deleteMany({});
  await prisma.leaveApplication.deleteMany({});

  await prisma.examResultVersion.deleteMany({});
  await prisma.examResult.deleteMany({});
  await prisma.examination.deleteMany({});

  await prisma.speakingVideoSubmission.deleteMany({});
  await prisma.assignmentSubmission.deleteMany({});
  await prisma.assignment.deleteMany({});
  await prisma.studyMaterialVersion.deleteMany({});
  await prisma.studyMaterial.deleteMany({});

  await prisma.questionStatusHistory.deleteMany({});
  await prisma.questionFollowup.deleteMany({});
  await prisma.teacherResponse.deleteMany({});
  await prisma.studentQuestion.deleteMany({});

  await prisma.subjectUnderstandingHistory.deleteMany({});
  await prisma.subjectUnderstandingRecord.deleteMany({});
  await prisma.learningFeedback.deleteMany({});

  await prisma.qrChallenge.deleteMany({});
  await prisma.attendanceCorrectionLog.deleteMany({});
  await prisma.attendanceRecord.deleteMany({});
  await prisma.routineVersion.deleteMany({});
  await prisma.classSession.deleteMany({});
  await prisma.classSchedule.deleteMany({});

  await prisma.studentDocument.deleteMany({});
  await prisma.batchTransferHistory.deleteMany({});
  await prisma.admission.deleteMany({});
  await prisma.student.deleteMany({});

  await prisma.teacherLeave.deleteMany({});
  await prisma.teacherAttendance.deleteMany({});
  await prisma.teacherAssignment.deleteMany({});
  await prisma.teacherProfile.deleteMany({});

  await prisma.topic.deleteMany({});
  await prisma.subject.deleteMany({});
  await prisma.batch.deleteMany({});

  // 2. Remove all demo STUDENT and TEACHER user accounts
  await prisma.user.deleteMany({
    where: {
      role: { in: ['STUDENT', 'TEACHER'] },
    },
  });

  // 3. Ensure core Course & Admin/Coordinator authentication accounts remain ready
  await prisma.course.upsert({
    where: { code: 'SBMC' },
    update: {},
    create: {
      code: 'SBMC',
      name: 'Small Business Management Course (SBMC)',
      institution: 'As-Sunnah Skill Development Institute',
      courseType: 'Three-month residential course',
      durationMonths: 3,
      isActive: true,
    },
  });

  const pwCoord = await hash('CoordPass2026!');
  const pwAdmin = await hash('AdminPass2026!');
  const pwTeacher = await hash('TeacherPass2026!');
  const pwStudent = await hash('StudentPass2026!');

  await prisma.user.upsert({
    where: { loginId: 'coord01' },
    update: { isActive: true, phone: '01700-000003' },
    create: {
      loginId: 'coord01',
      fullName: 'Karim Mahmud',
      role: 'COORDINATOR',
      email: 'coordinator@assdi-sbmc.local',
      phone: '01700-000003',
      passwordHash: pwCoord,
      locale: 'bn',
    },
  });

  await prisma.user.upsert({
    where: { loginId: 'superadmin01' },
    update: { isActive: true, phone: '01700-000001' },
    create: {
      loginId: 'superadmin01',
      fullName: 'Tariqul Islam',
      role: 'SUPER_ADMIN',
      email: 'superadmin@assdi-sbmc.local',
      phone: '01700-000001',
      passwordHash: pwAdmin,
      locale: 'bn',
    },
  });

  await prisma.user.upsert({
    where: { loginId: 'teacher01' },
    update: { isActive: true, phone: '01711-000101' },
    create: {
      loginId: 'teacher01',
      fullName: 'Mahmudul Hasan',
      role: 'TEACHER',
      email: 'teacher@assdi-sbmc.local',
      phone: '01711-000101',
      passwordHash: pwTeacher,
      locale: 'bn',
    },
  });

  await prisma.user.upsert({
    where: { loginId: 'student01' },
    update: { isActive: true, phone: '01710-000010' },
    create: {
      loginId: 'student01',
      fullName: 'Abdullah Al Mamun',
      role: 'STUDENT',
      email: 'student@assdi-sbmc.local',
      phone: '01710-000010',
      passwordHash: pwStudent,
      locale: 'bn',
    },
  });

  // Keep clean system thresholds and feature flags
  const settings: Array<[string, string]> = [
    ['LOW_UNDERSTANDING_THRESHOLD', '50'],
    ['QUESTION_OVERDUE_HOURS', '24'],
  ];
  for (const [key, value] of settings) {
    await prisma.systemSetting.upsert({
      where: { key },
      update: {},
      create: { key, value },
    });
  }

  console.log('Clean reset complete! 0 demo students, 0 demo teachers, 0 demo batches, 0 demo notices/routines/exams.');
}

cleanAllDemoData()
  .catch((e) => {
    console.error('Clean reset error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
