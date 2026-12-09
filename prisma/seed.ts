import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function hash(pw: string) {
  return bcrypt.hash(pw, 10);
}

async function main() {
  console.log('Seeding ASSDI SBMC Automation System...');

  // 1. System Settings (Configurable Thresholds - never hardcoded)
  const defaultSettings = [
    { key: 'LOW_UNDERSTANDING_THRESHOLD', value: '50', description: 'Threshold % below which student subject understanding triggers alert' },
    { key: 'QUESTION_OVERDUE_HOURS', value: '24', description: 'Hours before unanswered student question is flagged overdue' },
    { key: 'MIN_ATTENDANCE_FOR_COMPLETION', value: '80', description: 'Minimum attendance % required for SBMC course completion' },
    { key: 'QR_ROTATION_SECONDS', value: '45', description: 'Dynamic QR token rotation interval in seconds' },
  ];
  for (const s of defaultSettings) {
    await prisma.systemSetting.upsert({
      where: { key: s.key },
      update: { value: s.value, description: s.description },
      create: s,
    });
  }

  // 2. Feature Configurations (Section 23)
  const features = [
    { featureKey: 'RESIDENTIAL_CLEARANCE', name: 'Course-end Residential Clearance', nameBn: 'কোর্স-শেষ আবাসিক ছাড়পত্র', description: 'Optional clearance checklist at course completion', isEnabled: true, category: 'MODULE' },
    { featureKey: 'EMERGENCY_CONTACT', name: 'Emergency Contact Person', nameBn: 'জরুরি যোগাযোগের তথ্য', description: 'Show emergency contact fields on student profiles', isEnabled: true, category: 'FIELD' },
    { featureKey: 'BREAKING_BANNER', name: 'Breaking-News Notice Banner', nameBn: 'ব্রেকিং-নিউজ নোটিশ ব্যানার', description: 'Display prominent top notice strip across dashboards', isEnabled: true, category: 'MODULE' },
    { featureKey: 'LEAVE_CATCHUP', name: 'Leave & Catch-up Management', nameBn: 'ছুটি ও ক্যাচ-আপ ক্লাস ব্যবস্থাপনা', description: 'Allow leave applications and catch-up scheduling', isEnabled: true, category: 'MODULE' },
    { featureKey: 'SPEAKING_VIDEOS', name: 'Speaking Video Submissions', nameBn: 'স্পিকিং ভিডিও সাবমিশন', description: 'Enable student speaking video uploads & rubric grading', isEnabled: true, category: 'MODULE' },
    { featureKey: 'BATCH_LEVEL_CUSTOM_FIELDS', name: 'Optional Batch/Level Fields', nameBn: 'ঐচ্ছিক ব্যাচ ও লেভেল ফিল্ড', description: 'Allow custom batch/level metadata fields', isEnabled: true, category: 'FIELD' },
  ];
  for (const f of features) {
    await prisma.featureConfiguration.upsert({
      where: { featureKey: f.featureKey },
      update: { name: f.name, nameBn: f.nameBn, description: f.description },
      create: f,
    });
  }

  // 3. Exclusive SBMC Course (Sections 1 & 4)
  const course = await prisma.course.upsert({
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

  // 4. Staff Users (All 6 Roles from Section 27)
  const pwAdmin = await hash('AdminPass2026!');
  const pwCoord = await hash('CoordPass2026!');
  const pwTeacher = await hash('TeacherPass2026!');
  const pwRes = await hash('ResidentialPass2026!');
  const pwStudent = await hash('StudentPass2026!');

  const superAdmin = await prisma.user.upsert({
    where: { loginId: 'superadmin01' },
    update: {},
    create: {
      loginId: 'superadmin01',
      fullName: 'Tariqul Islam (Super Admin)',
      role: 'SUPER_ADMIN',
      email: 'superadmin@assdi-sbmc.local',
      phone: '01700-000001',
      passwordHash: pwAdmin,
      locale: 'bn',
    },
  });

  const adminUser = await prisma.user.upsert({
    where: { loginId: 'admin01' },
    update: {},
    create: {
      loginId: 'admin01',
      fullName: 'Rahim Uddin (Admin)',
      role: 'ADMIN',
      email: 'admin@assdi-sbmc.local',
      phone: '01700-000002',
      passwordHash: pwAdmin,
      locale: 'bn',
    },
  });

  const coordUser = await prisma.user.upsert({
    where: { loginId: 'coord01' },
    update: {},
    create: {
      loginId: 'coord01',
      fullName: 'Karim Mahmud (Coordinator)',
      role: 'COORDINATOR',
      email: 'coordinator@assdi-sbmc.local',
      phone: '01700-000003',
      passwordHash: pwCoord,
      locale: 'bn',
    },
  });

  const resStaff = await prisma.user.upsert({
    where: { loginId: 'resstaff01' },
    update: {},
    create: {
      loginId: 'resstaff01',
      fullName: 'Habibur Rahman (Hostel Warden)',
      role: 'RESIDENTIAL_STAFF',
      email: 'residential@assdi-sbmc.local',
      phone: '01700-000004',
      passwordHash: pwRes,
      locale: 'bn',
    },
  });

  // 5. Batches (Level 1 & Level 2)
  const now = new Date();
  const batchStart42 = new Date(now.getTime() - 45 * 86400000);
  const batchEnd42 = new Date(now.getTime() + 45 * 86400000);
  const batchStart43 = new Date(now.getTime() - 15 * 86400000);
  const batchEnd43 = new Date(now.getTime() + 75 * 86400000);

  const batch42 = await prisma.batch.upsert({
    where: { code: 'SBMC-42' },
    update: {},
    create: {
      courseId: course.id,
      batchNumber: 42,
      code: 'SBMC-42',
      name: 'SBMC Batch 42 (Level 1)',
      level: 'LEVEL_1',
      campus: 'Kazi Bari Campus, North Badda, Dhaka',
      capacity: 150,
      startDate: batchStart42,
      expectedEndDate: batchEnd42,
      status: 'ONGOING',
    },
  });

  const batch43 = await prisma.batch.upsert({
    where: { code: 'SBMC-43' },
    update: {},
    create: {
      courseId: course.id,
      batchNumber: 43,
      code: 'SBMC-43',
      name: 'SBMC Batch 43 (Level 2)',
      level: 'LEVEL_2',
      campus: 'Kazi Bari Campus, North Badda, Dhaka',
      capacity: 150,
      startDate: batchStart43,
      expectedEndDate: batchEnd43,
      status: 'ONGOING',
    },
  });

  // 6. SBMC Subjects & Topics
  const subjectsData = [
    { code: 'MS-OFFICE', name: 'Microsoft Office & Productivity', nameBn: 'মাইক্রোসফট অফিস ও প্রোডাক্টিভিটি', department: 'Business Operations', audienceType: 'ALL', level: 'LEVEL_1' },
    { code: 'ACCT-101', name: 'Theoretical and Practical Accounting', nameBn: 'থিওরিটিক্যাল ও প্র্যাকটিক্যাল অ্যাকাউন্টিং', department: 'Business Operations', audienceType: 'ALL', level: 'BOTH' },
    { code: 'ADMIN-LEAD', name: 'Office Administration and Leadership', nameBn: 'অফিস অ্যাডমিনিস্ট্রেশন ও লিডারশিপ', department: 'Business Operations', audienceType: 'ALL', level: 'LEVEL_2' },
    { code: 'GRAPHIC-DES', name: 'Graphic Design & Brand Assets', nameBn: 'গ্রাফিক ডিজাইন ও ব্র্যান্ড অ্যাসেটস', department: 'Creative', audienceType: 'ALL', level: 'LEVEL_1' },
    { code: 'VIDEO-EDIT', name: 'Digital Video Editing', nameBn: 'ডিজিটাল ভিডিও এডিটিং', department: 'Creative', audienceType: 'ALL', level: 'LEVEL_1' },
    { code: 'META-MKTG', name: 'Meta Business & Digital Outreach', nameBn: 'মেটা বিজনেস ও ডিজিটাল আউটরিচ', department: 'Creative', audienceType: 'ALL', level: 'LEVEL_2' },
    { code: 'ENG-LANG', name: 'English Language & Business Communication', nameBn: 'ইংরেজি ভাষা ও বিজনেস কমিউনিকেশন', department: 'Common', audienceType: 'ALL', level: 'BOTH' },
    { code: 'ISLAMIC-GEN', name: 'Islamic Ethics & Business Fiqh (General)', nameBn: 'ইসলামিক বেসিকস ও ব্যবসা ফিকহ (জেনারেল)', department: 'Common', audienceType: 'GENERAL', level: 'BOTH' },
    { code: 'ISLAMIC-MAD', name: 'Islamic Ethics & Business Fiqh (Madrasa)', nameBn: 'ইসলামিক বেসিকস ও ব্যবসা ফিকহ (মাদরাসা)', department: 'Common', audienceType: 'MADRASA', level: 'BOTH' },
  ];

  const subjects: Record<string, any> = {};
  const topicsBySubject: Record<string, any[]> = {};

  for (const s of subjectsData) {
    const sub = await prisma.subject.upsert({
      where: { code: s.code },
      update: {},
      create: { courseId: course.id, ...s },
    });
    subjects[s.code] = sub;

    const existingTopics = await prisma.topic.findMany({ where: { subjectId: sub.id } });
    if (existingTopics.length === 0) {
      const t1 = await prisma.topic.create({
        data: { subjectId: sub.id, title: `${s.name} — Core Fundamentals`, titleBn: `${s.nameBn} — মূল ভিত্তি`, description: 'Foundational concepts and practical classroom exercises.', learningObjectives: 'Understand core workflows and terminology.', orderIndex: 1 },
      });
      const t2 = await prisma.topic.create({
        data: { subjectId: sub.id, title: `${s.name} — Applied Workshop`, titleBn: `${s.nameBn} — ব্যবহারিক অনুশীলন`, description: 'Hands-on case study and small business application.', learningObjectives: 'Apply skills to real small business scenarios.', orderIndex: 2 },
      });
      const t3 = await prisma.topic.create({
        data: { subjectId: sub.id, title: `${s.name} — Assessment Review`, titleBn: `${s.nameBn} — মূল্যায়ন ও রিভিউ`, description: 'Problem solving, Q&A, and assessment readiness.', learningObjectives: 'Resolve common difficulties before examination.', orderIndex: 3 },
      });
      topicsBySubject[s.code] = [t1, t2, t3];
    } else {
      topicsBySubject[s.code] = existingTopics;
    }
  }

  // 7. Teachers (6 faculty members)
  const teacherConfigs = [
    { loginId: 'teacher_msoffice', code: 'TCH-2026-001', name: 'Mahmudul Hasan', dept: 'Business Operations', designation: 'Senior Instructor', subjects: ['MS-OFFICE', 'ENG-LANG'] },
    { loginId: 'teacher_acct', code: 'TCH-2026-002', name: 'Abdur Rahman', dept: 'Business Operations', designation: 'Lead Accounting Instructor', subjects: ['ACCT-101', 'ISLAMIC-GEN'] },
    { loginId: 'teacher_admin', code: 'TCH-2026-003', name: 'Sharif Ullah', dept: 'Business Operations', designation: 'Management Instructor', subjects: ['ADMIN-LEAD'] },
    { loginId: 'teacher_graphic', code: 'TCH-2026-004', name: 'Zubair Ahmed', dept: 'Creative', designation: 'Creative Lead', subjects: ['GRAPHIC-DES'] },
    { loginId: 'teacher_video', code: 'TCH-2026-005', name: 'Kawsar Hossain', dept: 'Creative', designation: 'Media & Ethics Instructor', subjects: ['VIDEO-EDIT', 'ISLAMIC-MAD'] },
    { loginId: 'teacher_marketing', code: 'TCH-2026-006', name: 'Imran Nazir', dept: 'Creative', designation: 'Growth & E-Commerce Instructor', subjects: ['META-MKTG'] },
  ];

  const teacherUsers: Record<string, any> = {};
  for (let idx = 0; idx < teacherConfigs.length; idx++) {
    const tc = teacherConfigs[idx];
    const teacherPhone = `01711-00010${idx + 1}`;
    const u = await prisma.user.upsert({
      where: { loginId: tc.loginId },
      update: { phone: teacherPhone },
      create: {
        loginId: tc.loginId,
        fullName: tc.name,
        role: 'TEACHER',
        email: `${tc.loginId}@assdi-sbmc.local`,
        phone: teacherPhone,
        passwordHash: pwTeacher,
        locale: 'bn',
      },
    });
    teacherUsers[tc.loginId] = u;
    await prisma.teacherProfile.upsert({
      where: { userId: u.id },
      update: {},
      create: {
        userId: u.id,
        teacherCode: tc.code,
        designation: tc.designation,
        department: tc.dept,
      },
    });
    for (const sc of tc.subjects) {
      for (const b of [batch42, batch43]) {
        await prisma.teacherAssignment.upsert({
          where: { teacherUserId_batchId_subjectId: { teacherUserId: u.id, batchId: b.id, subjectId: subjects[sc].id } },
          update: {},
          create: { teacherUserId: u.id, batchId: b.id, subjectId: subjects[sc].id, isPrimary: true },
        });
      }
    }
  }

  // 8. Residential Buildings, Floors, Rooms, Seats (Section 18)
  const bldgA = await prisma.residentialBuilding.upsert({
    where: { code: 'KBC-RES-A' },
    update: {},
    create: {
      code: 'KBC-RES-A',
      name: 'Kazi Bari Residence Hall A',
      campus: 'Kazi Bari Campus, North Badda, Dhaka',
      totalFloors: 3,
      wardenName: 'Habibur Rahman',
    },
  });

  const allSeats: any[] = [];
  for (let floorNum = 1; floorNum <= 2; floorNum++) {
    const floor = await prisma.residentialFloor.upsert({
      where: { buildingId_floorNumber: { buildingId: bldgA.id, floorNumber: floorNum } },
      update: {},
      create: { buildingId: bldgA.id, floorNumber: floorNum, name: `Floor ${floorNum}` },
    });
    for (let r = 1; r <= 5; r++) {
      const roomNum = `${floorNum}0${r}`;
      const room = await prisma.residentialRoom.upsert({
        where: { floorId_roomNumber: { floorId: floor.id, roomNumber: roomNum } },
        update: {},
        create: { floorId: floor.id, roomNumber: roomNum, capacity: 4, status: 'ACTIVE' },
      });
      for (let s = 1; s <= 4; s++) {
        const seatNum = `${roomNum}-S${s}`;
        const seat = await prisma.residentialSeat.upsert({
          where: { roomId_seatNumber: { roomId: room.id, seatNumber: seatNum } },
          update: {},
          create: { roomId: room.id, seatNumber: seatNum, status: 'AVAILABLE' },
        });
        allSeats.push(seat);
      }
    }
  }

  // 9. 40 Dummy Students across Batch 42 (Level 1) & Batch 43 (Level 2)
  const firstNames = ['Abdullah', 'Mohammad', 'Tanvir', 'Ariful', 'Hasan', 'Mahmud', 'Naimur', 'Saiful', 'Kamrul', 'Hasibur', 'Zakir', 'Mehedi', 'Shakil', 'Tariqul', 'Farhan', 'Sadiq', 'Mizanur', 'Noman', 'Foysal', 'Rashed'];
  const lastNames = ['Hossain', 'Rahman', 'Miah', 'Islam', 'Ullah', 'Gazi', 'Chowdhury', 'Ahmed', 'Sikder', 'Bhuiyan'];
  const bgs = ['GENERAL', 'ALIYA', 'QAWMI'];
  const bloods = ['A+', 'B+', 'O+', 'AB+', 'O-'];
  const studentsList: any[] = [];

  for (let idx = 0; idx < 40; idx++) {
    const isBatch42 = idx < 20;
    const batch = isBatch42 ? batch42 : batch43;
    const numStr = String((idx % 20) + 1).padStart(3, '0');
    const batchTag = isBatch42 ? '042' : '043';
    const studentIdNumber = `STD-2026-${batchTag}-${numStr}`;
    const regNo = `REG-2026-${batchTag}-${numStr}`;
    const fullName = `${firstNames[idx % 20]} ${lastNames[idx % 10]} (Demo)`;
    const bg = bgs[idx % 3];

    const u = await prisma.user.upsert({
      where: { loginId: studentIdNumber },
      update: {},
      create: {
        loginId: studentIdNumber,
        fullName,
        role: 'STUDENT',
        email: `student.${batchTag}.${numStr}@assdi-sbmc.local`,
        phone: `01710-000${String(idx + 10).padStart(3, '0')}`,
        passwordHash: pwStudent,
        locale: 'bn',
      },
    });

    const student = await prisma.student.upsert({
      where: { studentIdNumber },
      update: {},
      create: {
        userId: u.id,
        studentIdNumber,
        registrationNo: regNo,
        batchId: batch.id,
        level: batch.level,
        educationBackground: bg,
        dateOfBirth: new Date(2002, idx % 12, (idx % 25) + 1),
        address: 'Dhaka, Bangladesh (Demo Campus Address)',
        bloodGroup: bloods[idx % bloods.length],
        emergencyContactName: `Guardian of ${firstNames[idx % 20]}`,
        emergencyContactPhone: `01810-000${String(idx + 10).padStart(3, '0')}`,
        status: 'ACTIVE',
      },
    });
    studentsList.push(student);

    await prisma.admission.upsert({
      where: { studentId: student.id },
      update: {},
      create: {
        studentId: student.id,
        admissionNumber: `ADM-2026-${batchTag}-${numStr}`,
        batchId: batch.id,
        level: batch.level,
        status: 'COMPLETED',
        createdById: adminUser.id,
      },
    });

    // Assign residential seat if not assigned yet
    const existingSeatAssign = await prisma.residentialAssignment.findFirst({
      where: { studentId: student.id, isActive: true },
    });
    if (!existingSeatAssign && allSeats[idx]) {
      await prisma.residentialAssignment.create({
        data: {
          studentId: student.id,
          seatId: allSeats[idx].id,
          isActive: true,
          assignedBy: resStaff.id,
        },
      });
      await prisma.residentialSeat.update({
        where: { id: allSeats[idx].id },
        data: { status: 'ASSIGNED' },
      });
    }
  }

  // 10. Class Sessions (Past + Today Published + Draft Routine awaiting Double Approval)
  const existingSessions = await prisma.classSession.count();
  if (existingSessions === 0) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const sessionConfigs = [
      { batch: batch42, sub: 'MS-OFFICE', teacher: 'teacher_msoffice', dayOffset: -3, start: '09:00', end: '10:30', room: 'Lab 1', status: 'PUBLISHED', classStatus: 'COMPLETED' },
      { batch: batch42, sub: 'ACCT-101', teacher: 'teacher_acct', dayOffset: -2, start: '11:00', end: '12:30', room: 'Room 102', status: 'PUBLISHED', classStatus: 'COMPLETED' },
      { batch: batch42, sub: 'GRAPHIC-DES', teacher: 'teacher_graphic', dayOffset: -1, start: '14:00', end: '15:30', room: 'Lab 2', status: 'PUBLISHED', classStatus: 'COMPLETED' },
      { batch: batch42, sub: 'ENG-LANG', teacher: 'teacher_msoffice', dayOffset: 0, start: '09:00', end: '10:30', room: 'Room 101', status: 'PUBLISHED', classStatus: 'SCHEDULED' },
      { batch: batch42, sub: 'VIDEO-EDIT', teacher: 'teacher_video', dayOffset: 0, start: '11:00', end: '12:30', room: 'Lab 2', status: 'PUBLISHED', classStatus: 'SCHEDULED' },
      { batch: batch43, sub: 'ADMIN-LEAD', teacher: 'teacher_admin', dayOffset: 0, start: '09:30', end: '11:00', room: 'Room 201', status: 'PUBLISHED', classStatus: 'SCHEDULED' },
      { batch: batch43, sub: 'META-MKTG', teacher: 'teacher_marketing', dayOffset: 1, start: '10:00', end: '11:30', room: 'Lab 1', status: 'DRAFT', classStatus: 'SCHEDULED' },
      { batch: batch42, sub: 'ISLAMIC-GEN', teacher: 'teacher_acct', dayOffset: 1, start: '14:00', end: '15:30', room: 'Hall A', status: 'STEP1_APPROVED', classStatus: 'SCHEDULED' },
    ];

    const createdSessions: any[] = [];
    for (const sc of sessionConfigs) {
      const sDate = new Date(today.getTime() + sc.dayOffset * 86400000);
      const sess = await prisma.classSession.create({
        data: {
          batchId: sc.batch.id,
          subjectId: subjects[sc.sub].id,
          teacherUserId: teacherUsers[sc.teacher].id,
          topicId: topicsBySubject[sc.sub]?.[0]?.id ?? null,
          sessionDate: sDate,
          startTime: sc.start,
          endTime: sc.end,
          room: sc.room,
          classStatus: sc.classStatus,
          approvalStatus: sc.status,
          step1ApprovedBy: sc.status !== 'DRAFT' ? coordUser.id : null,
          step1ApprovedAt: sc.status !== 'DRAFT' ? new Date() : null,
          publishedBy: sc.status === 'PUBLISHED' ? adminUser.id : null,
          publishedAt: sc.status === 'PUBLISHED' ? new Date() : null,
          createdById: coordUser.id,
        },
      });
      createdSessions.push(sess);
    }

    // Seed Attendance, Learning Feedback & Subject Understanding for completed sessions
    for (const sess of createdSessions.slice(0, 3)) {
      const batchStudents = studentsList.filter((st) => st.batchId === sess.batchId);
      for (let i = 0; i < batchStudents.length; i++) {
        const st = batchStudents[i];
        const attStatus = i === 0 && sess === createdSessions[0] ? 'ABSENT' : i % 7 === 0 ? 'LATE' : 'PRESENT';
        await prisma.attendanceRecord.create({
          data: {
            classSessionId: sess.id,
            studentId: st.id,
            status: attStatus,
            method: i % 2 === 0 ? 'QR' : 'MANUAL',
            markedById: sess.teacherUserId,
          },
        });
        if (attStatus !== 'ABSENT') {
          const pct = i % 5 === 0 ? 45 : i % 3 === 0 ? 70 : 88;
          await prisma.learningFeedback.create({
            data: {
              classSessionId: sess.id,
              studentId: st.id,
              batchId: sess.batchId,
              subjectId: sess.subjectId,
              topicId: sess.topicId,
              understandingPercent: pct,
              needsHelp: pct < 60,
              comment: pct < 60 ? 'এই টপিকের প্র্যাকটিক্যাল অংশটি আরেকবার বুঝলে ভালো হতো।' : 'ক্লাস খুব পরিষ্কারভাবে বুঝেছি।',
            },
          });
        }
      }
    }

    // Seed Subject Understanding Progress (Section 9.1) for first 10 students
    const subKeys = ['MS-OFFICE', 'ACCT-101', 'GRAPHIC-DES', 'ENG-LANG'];
    for (let i = 0; i < 10; i++) {
      const st = studentsList[i];
      for (let j = 0; j < subKeys.length; j++) {
        const sub = subjects[subKeys[j]];
        const pct = (i === 0 && j === 1) ? 42 : 65 + ((i * 7 + j * 9) % 30);
        const rec = await prisma.subjectUnderstandingRecord.upsert({
          where: { studentId_subjectId: { studentId: st.id, subjectId: sub.id } },
          update: {},
          create: {
            studentId: st.id,
            batchId: st.batchId,
            subjectId: sub.id,
            level: st.level,
            understandingPercentage: pct,
            previousPercentage: Math.max(0, pct - 10),
            notes: pct < 50 ? 'জার্নাল ও লেজার ব্যালেন্সিং অংশে সহায়তা প্রয়োজন।' : 'নিয়মিত অনুশীলনের মাধ্যমে উন্নতি হচ্ছে।',
          },
        });
        await prisma.subjectUnderstandingHistory.create({
          data: {
            recordId: rec.id,
            previousPercent: Math.max(0, pct - 10),
            updatedPercent: pct,
            notes: rec.notes,
          },
        });
      }
    }

    // Seed Student Questions & Teacher Responses (Section 9.2-9.5)
    const q1 = await prisma.studentQuestion.create({
      data: {
        studentId: studentsList[0].id,
        batchId: batch42.id,
        level: 'LEVEL_1',
        subjectId: subjects['ACCT-101'].id,
        classSessionId: createdSessions[1].id,
        topicId: topicsBySubject['ACCT-101'][0].id,
        assignedTeacherId: teacherUsers['teacher_acct'].id,
        unclearPart: 'ডাবল এন্ট্রি লেজার সমন্বয়',
        questionText: 'ক্যাশবুক ও ব্যাংক রিকনসিলিয়েশনের সময় সমন্বয় এন্ট্রি কীভাবে মেলাব বুঝতে পারছি না।',
        reportedUnderstanding: 42,
        status: 'AWAITING_TEACHER',
        isOverdue: true,
        createdAt: new Date(Date.now() - 30 * 3600000),
      },
    });
    await prisma.questionStatusHistory.create({
      data: { questionId: q1.id, toStatus: 'AWAITING_TEACHER', changedById: studentsList[0].userId, note: 'Question submitted by student' },
    });

    const q2 = await prisma.studentQuestion.create({
      data: {
        studentId: studentsList[1].id,
        batchId: batch42.id,
        level: 'LEVEL_1',
        subjectId: subjects['MS-OFFICE'].id,
        classSessionId: createdSessions[0].id,
        assignedTeacherId: teacherUsers['teacher_msoffice'].id,
        unclearPart: 'VLOOKUP ও INDEX-MATCH ফর্মুলা',
        questionText: 'বাম দিকের কলাম থেকে ডেটা আনতে VLOOKUP কাজ করছে না, সমাধান কী?',
        reportedUnderstanding: 65,
        status: 'ANSWERED',
        firstResponseAt: new Date(Date.now() - 4 * 3600000),
        lastResponseAt: new Date(Date.now() - 4 * 3600000),
      },
    });
    await prisma.teacherResponse.create({
      data: {
        questionId: q2.id,
        teacherUserId: teacherUsers['teacher_msoffice'].id,
        responseText: 'বাম দিকের কলাম থেকে লুকআপ করার জন্য INDEX এবং MATCH একসাথে ব্যবহার করতে হয়, যেমন: =INDEX(A2:A20, MATCH(E2, B2:B20, 0))।',
        responseStatus: 'ANSWERED',
      },
    });
  }

  // 11. Examinations & Double Approval Demo (Section 12)
  const existingExams = await prisma.examination.count();
  if (existingExams === 0) {
    const exam1 = await prisma.examination.create({
      data: {
        name: 'SBMC Batch 42 — Midterm Assessment (Accounting)',
        batchId: batch42.id,
        level: 'LEVEL_1',
        subjectId: subjects['ACCT-101'].id,
        examType: 'MIDTERM',
        examDate: new Date(Date.now() - 5 * 86400000),
        startTime: '10:00',
        endTime: '11:30',
        room: 'Examination Hall A',
        syllabus: 'Double-Entry Bookkeeping, Trial Balance, Cashbook',
        totalMarks: 100,
        passMarks: 50,
        createdById: coordUser.id,
      },
    });
    // Half published (both steps complete), half awaiting Step 2 on another exam
    for (let i = 0; i < 10; i++) {
      const marks = 58 + (i * 4);
      await prisma.examResult.create({
        data: {
          examinationId: exam1.id,
          studentId: studentsList[i].id,
          marksObtained: marks,
          percentage: marks,
          grade: marks >= 80 ? 'A+' : marks >= 70 ? 'A' : 'B',
          isPassed: true,
          approvalStatus: 'PUBLISHED',
          step1ApprovedBy: coordUser.id,
          step1ApprovedAt: new Date(Date.now() - 2 * 86400000),
          publishedBy: adminUser.id,
          publishedAt: new Date(Date.now() - 1 * 86400000),
        },
      });
    }

    const exam2 = await prisma.examination.create({
      data: {
        name: 'SBMC Batch 42 — Practical Evaluation (MS Office)',
        batchId: batch42.id,
        level: 'LEVEL_1',
        subjectId: subjects['MS-OFFICE'].id,
        examType: 'PRACTICAL',
        examDate: new Date(Date.now() - 1 * 86400000),
        startTime: '14:00',
        endTime: '15:30',
        room: 'Computer Lab 1',
        syllabus: 'Excel Formulas, Financial Sheet, Business Proposal in Word',
        totalMarks: 100,
        passMarks: 50,
        createdById: coordUser.id,
      },
    });
    for (let i = 0; i < 10; i++) {
      const marks = 62 + (i * 3);
      await prisma.examResult.create({
        data: {
          examinationId: exam2.id,
          studentId: studentsList[i].id,
          marksObtained: marks,
          percentage: marks,
          grade: marks >= 80 ? 'A+' : marks >= 70 ? 'A' : 'B+',
          isPassed: true,
          approvalStatus: 'APPROVED_FOR_PUBLICATION',
          step1ApprovedBy: coordUser.id,
          step1ApprovedAt: new Date(),
        },
      });
    }
  }

  // 12. Breaking-News Notices (Section 24)
  const existingNotices = await prisma.notice.count();
  if (existingNotices === 0) {
    await prisma.notice.create({
      data: {
        title: 'SBMC ব্যাচ ৪২-এর মিডটার্ম অ্যাসেসমেন্ট ও প্র্যাকটিক্যাল পরীক্ষার রুটিন প্রকাশিত হয়েছে',
        summary: 'আগামী সপ্তাহের প্র্যাকটিক্যাল ল্যাব পরীক্ষার প্রস্তুতি ও অ্যাসাইনমেন্ট জমা দেওয়ার চূড়ান্ত সময়সীমা।',
        content: 'সকল শিক্ষার্থীকে জানানো যাচ্ছে যে, SBMC ব্যাচ ৪২ (লেভেল ১)-এর প্র্যাকটিক্যাল ও মৌখিক মূল্যায়নের সময়সূচি প্রকাশিত হয়েছে। অনুগ্রহ করে প্রত্যেকে নিজ নিজ ড্যাশবোর্ড থেকে স্টাডি ম্যাটেরিয়াল সংগ্রহ করে নিন এবং কোনো অধ্যায় বুঝতে অসুবিধা হলে "Ask My Teacher" সেকশনে প্রশ্ন জমা দিন।',
        label: 'URGENT ANNOUNCEMENT',
        priority: 'CRITICAL',
        showInBanner: true,
        requireAck: true,
        keepInArchive: true,
        status: 'PUBLISHED',
        targetAudience: 'ALL',
        publishAt: new Date(Date.now() - 3600000),
        expiresAt: new Date(Date.now() + 7 * 86400000),
        createdById: adminUser.id,
      },
    });

    await prisma.notice.create({
      data: {
        title: 'আবাসিক হলে রাত ১০:০০ টার মধ্যে উপস্থিতি ও রোল-কল নিশ্চিত করার নির্দেশনা',
        summary: 'কাজী বাড়ি আবাসিক ক্যাম্পাসের সকল শিক্ষার্থীর জন্য বাধ্যতামূলক রাত্রিকালীন নিয়ম।',
        content: 'আবাসিক শিক্ষার্থীদের অবগতির জন্য জানানো যাচ্ছে যে, প্রতি রাত ১০:০০ টায় নিজ নিজ রুম ও সিটে উপস্থিত থেকে রেসিডেন্সিয়াল স্টাফের নিকট রোল-কল সম্পন্ন করতে হবে। ক্যাম্পাসের বাইরে যেতে হলে পূর্বেই অনুমোদিত ছুটির আবেদন করতে হবে।',
        label: 'IMPORTANT NOTICE',
        priority: 'HIGH',
        showInBanner: true,
        requireAck: false,
        keepInArchive: true,
        status: 'PUBLISHED',
        targetAudience: 'ALL',
        publishAt: new Date(Date.now() - 7200000),
        expiresAt: new Date(Date.now() + 14 * 86400000),
        createdById: superAdmin.id,
      },
    });
  }

  // 13. Sample Study Material, Speaking Video, Maintenance & Leave
  const existingMaterials = await prisma.studyMaterial.count();
  if (existingMaterials === 0) {
    await prisma.studyMaterial.create({
      data: {
        title: 'SBMC Accounting Workbook & Ledger Templates',
        subjectId: subjects['ACCT-101'].id,
        batchId: batch42.id,
        level: 'LEVEL_1',
        fileType: 'PDF',
        fileUrl: '/api/v1/materials/sample-workbook',
        fileName: 'SBMC_Accounting_Workbook_v1.pdf',
        mimeType: 'application/pdf',
        fileSize: 245760,
        uploadedById: teacherUsers['teacher_acct'].id,
      },
    });

    await prisma.maintenanceRequest.create({
      data: {
        buildingId: bldgA.id,
        title: 'Room 102 Ceiling Fan & Study Lamp Inspection',
        description: 'Fan regulator speed control needs replacement in Room 102.',
        priority: 'HIGH',
        status: 'PENDING',
        responsible: 'Campus Maintenance Team',
        reportedById: resStaff.id,
      },
    });

    await prisma.leaveApplication.create({
      data: {
        studentId: studentsList[2].id,
        batchId: batch42.id,
        leaveType: 'ACADEMIC_AND_RESIDENTIAL',
        startDate: new Date(Date.now() + 86400000),
        endDate: new Date(Date.now() + 2 * 86400000),
        expectedReturn: new Date(Date.now() + 2 * 86400000),
        reason: 'পারিবারিক জরুরি প্রয়োজনে ২ দিনের ছুটি আবেদন।',
        status: 'PENDING',
      },
    });
  }

  console.log('Seed completed successfully! All 6 roles, SBMC batches, 40 students, residential hall, routines, exams, and notices are ready.');
}

main()
  .catch((e) => {
    console.error('Seed error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
