import { count, eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  beneficiaries,
  enrollments,
  lifecycleEvents,
  programs,
  transitionRecommendations,
} from './schema.ts';

const PROGRAM_SEED = [
  {
    code: 'SCH-ADOPT',
    name: 'School Adoption',
    stageOrder: 1,
    category: 'School Education',
    minAge: 10,
    maxAge: 18,
    description:
      'Strengthens government schools with STEM labs, foundational literacy, attendance mentoring, and career readiness.',
    nextProgramCode: 'SKILL-DEV',
    eligibilityCriteria:
      'Grade 10 completion under age 17 transitions to Digital Bridge; Grade 12 or age 17+ transitions to Skill Development.',
  },
  {
    code: 'DIG-BRIDGE',
    name: 'Digital Bridge',
    stageOrder: 2,
    category: 'Digital Readiness',
    minAge: 14,
    maxAge: 21,
    description:
      'Bridges secondary school graduates with foundational computing, digital literacy, workplace communication, and technical readiness.',
    nextProgramCode: 'SKILL-DEV',
    eligibilityCriteria:
      'Completed Digital Bridge assessment (>= 70%) and age >= 17 qualifies for Skill Development.',
  },
  {
    code: 'SKILL-DEV',
    name: 'Skill Development',
    stageOrder: 3,
    category: 'Vocational Skilling',
    minAge: 17,
    maxAge: 28,
    description:
      'Provides industry-certified ITES, cloud support, retail, BFSI, and technical trade training for underserved youth.',
    nextProgramCode: 'IMP-HIRE',
    eligibilityCriteria:
      'Graduates completing Skill Development assessments qualify for Impact Hiring placement drives.',
  },
  {
    code: 'IMP-HIRE',
    name: 'Impact Hiring',
    stageOrder: 4,
    category: 'Placement & Careers',
    minAge: 18,
    maxAge: 30,
    description:
      'Connects skilled youth with formal-sector employers and delivers 6-month post-placement retention support.',
    nextProgramCode: null,
    eligibilityCriteria:
      'Terminal formal employment placement and retention mentoring stage.',
  },
];

async function seed() {
  for (const prog of PROGRAM_SEED) {
    await db.insert(programs).values(prog).onConflictDoNothing({ target: programs.code });
  }

  const allPrograms = await db.select().from(programs);
  const programByCode = new Map(allPrograms.map((p) => [p.code, p]));

  const [{ existingBeneficiaries }] = await db
    .select({ existingBeneficiaries: count() })
    .from(beneficiaries);

  if (existingBeneficiaries > 0) {
    console.log(
      `Programs verified (${allPrograms.length}). Skipping sample data: ${existingBeneficiaries} beneficiaries already exist.`
    );
    return;
  }

  const sch = programByCode.get('SCH-ADOPT')!;
  const dig = programByCode.get('DIG-BRIDGE')!;
  const skl = programByCode.get('SKILL-DEV')!;
  const imp = programByCode.get('IMP-HIRE')!;

  const samplePeople = [
    {
      nirmaanId: 'NRN-2026-0102',
      fullName: 'Ananya Reddy',
      dateOfBirth: '2005-04-12',
      gender: 'Female',
      guardianName: 'Srinivas Reddy',
      phone: '+91 98480 11204',
      district: 'Hyderabad',
      state: 'Telangana',
      educationLevel: 'Graduate',
      householdIncomeBand: 'Below ₹1.5L / yr',
      currentStage: imp.name,
      status: 'Placed',
      enrollments: [
        {
          programId: sch.id,
          cohort: '2021-22 Cohort',
          centerName: 'ZPHS Madhapur, Hyderabad',
          enrolledDate: '2021-06-15',
          exitDate: '2023-03-30',
          enrollmentStatus: 'Completed',
          attendancePct: 94,
          assessmentScore: 86,
          outcomeSummary: 'Completed Grade 12 with STEM Lab distinction.',
        },
        {
          programId: skl.id,
          cohort: '2024 Q3 ITES',
          centerName: 'Nirmaan Skill Center, Begumpet',
          enrolledDate: '2024-07-10',
          exitDate: '2024-11-20',
          enrollmentStatus: 'Completed',
          attendancePct: 96,
          assessmentScore: 91,
          outcomeSummary: 'Certified in Full-Stack Support & CRM operations.',
        },
        {
          programId: imp.id,
          cohort: '2025 Q1 Placement',
          centerName: 'Hyderabad Impact Hiring Hub',
          enrolledDate: '2025-01-08',
          exitDate: '2025-02-14',
          enrollmentStatus: 'Placed',
          attendancePct: 100,
          assessmentScore: 93,
          outcomeSummary: 'Placed as Junior Operations Analyst (₹3.4 LPA).',
        },
      ],
      events: [
        {
          programId: imp.id,
          eventType: 'Placement',
          title: 'Formal Offer Accepted & 90-Day Check-in Completed',
          notes: 'Retained in role with positive employer feedback.',
          eventDate: '2025-05-15',
          recordedBy: 'Nirmaan Placement Cell',
        },
      ],
    },
    {
      nirmaanId: 'NRN-2026-0103',
      fullName: 'Karthik Naik',
      dateOfBirth: '2007-09-22',
      gender: 'Male',
      guardianName: 'Ramesh Naik',
      phone: '+91 97012 44819',
      district: 'Warangal',
      state: 'Telangana',
      educationLevel: 'Grade 12 Completed',
      householdIncomeBand: 'Below ₹1.5L / yr',
      currentStage: dig.name,
      status: 'Transition Ready',
      enrollments: [
        {
          programId: sch.id,
          cohort: '2022-24 Cohort',
          centerName: 'GHS Hanamkonda, Warangal',
          enrolledDate: '2022-06-20',
          exitDate: '2024-04-10',
          enrollmentStatus: 'Completed',
          attendancePct: 91,
          assessmentScore: 84,
          outcomeSummary: 'Completed secondary schooling with strong math scores.',
        },
        {
          programId: dig.id,
          cohort: '2025 Q4 Digital',
          centerName: 'Warangal Digital Bridge Lab',
          enrolledDate: '2025-10-05',
          exitDate: '2026-02-28',
          enrollmentStatus: 'Exited - Ready for Next',
          attendancePct: 95,
          assessmentScore: 88,
          outcomeSummary: 'Mastered spreadsheet automation and business English.',
        },
      ],
      transition: {
        fromProgramId: dig.id,
        toProgramId: skl.id,
        eligibilityReason:
          'Exited Digital Bridge (Grade 12 Completed, age 19, score 88%) — eligible for Skill Development.',
        priority: 'High',
        status: 'Pending Review',
      },
      events: [
        {
          programId: skl.id,
          eventType: 'Transition Triggered',
          title: 'Eligible for Skill Development',
          notes: 'Recommended for Cloud & IT Support cohort in Hyderabad/Warangal.',
          eventDate: '2026-03-02',
          recordedBy: 'Eligibility Engine',
        },
      ],
    },
    {
      nirmaanId: 'NRN-2026-0104',
      fullName: 'Priya Sharma',
      dateOfBirth: '2006-01-18',
      gender: 'Female',
      guardianName: 'Mahesh Sharma',
      phone: '+91 99851 77320',
      district: 'Visakhapatnam',
      state: 'Andhra Pradesh',
      educationLevel: 'ITI / Diploma',
      householdIncomeBand: '₹1.5L – ₹3.0L / yr',
      currentStage: skl.name,
      status: 'Transition Ready',
      enrollments: [
        {
          programId: skl.id,
          cohort: '2025 Q3 BFSI',
          centerName: 'Vizag Skill Academy',
          enrolledDate: '2025-08-01',
          exitDate: '2026-01-25',
          enrollmentStatus: 'Completed',
          attendancePct: 97,
          assessmentScore: 92,
          outcomeSummary: 'Top scorer in BFSI Operations & Tally certification.',
        },
      ],
      transition: {
        fromProgramId: skl.id,
        toProgramId: imp.id,
        eligibilityReason:
          'Exited Skill Development (ITI / Diploma, age 20, score 92%) — eligible for Impact Hiring.',
        priority: 'High',
        status: 'Pending Review',
      },
      events: [
        {
          programId: imp.id,
          eventType: 'Transition Triggered',
          title: 'Eligible for Impact Hiring',
          notes: 'Shortlisted for upcoming BFSI employer hiring drive.',
          eventDate: '2026-01-28',
          recordedBy: 'Eligibility Engine',
        },
      ],
    },
    {
      nirmaanId: 'NRN-2026-0105',
      fullName: 'Mohammed Faizan',
      dateOfBirth: '2010-11-03',
      gender: 'Male',
      guardianName: 'Abdul Rahman',
      phone: '+91 90105 33912',
      district: 'Hyderabad',
      state: 'Telangana',
      educationLevel: 'Grade 10 Completed',
      householdIncomeBand: 'Below ₹1.5L / yr',
      currentStage: sch.name,
      status: 'Transition Ready',
      enrollments: [
        {
          programId: sch.id,
          cohort: '2024-26 Cohort',
          centerName: 'GHS Golconda, Hyderabad',
          enrolledDate: '2024-06-12',
          exitDate: '2026-04-05',
          enrollmentStatus: 'Exited - Ready for Next',
          attendancePct: 92,
          assessmentScore: 81,
          outcomeSummary: 'Cleared Grade 10 boards; interested in coding & electronics.',
        },
      ],
      transition: {
        fromProgramId: sch.id,
        toProgramId: dig.id,
        eligibilityReason:
          'Exited School Adoption (Grade 10 Completed, age 16, score 81%) — eligible for Digital Bridge.',
        priority: 'Medium',
        status: 'Pending Review',
      },
      events: [
        {
          programId: dig.id,
          eventType: 'Transition Triggered',
          title: 'Eligible for Digital Bridge',
          notes: 'Flagged for summer Digital Bridge foundation batch.',
          eventDate: '2026-04-08',
          recordedBy: 'Eligibility Engine',
        },
      ],
    },
    {
      nirmaanId: 'NRN-2026-0106',
      fullName: 'Kavya Gowda',
      dateOfBirth: '2005-07-29',
      gender: 'Female',
      guardianName: 'Nagaraj Gowda',
      phone: '+91 96114 82019',
      district: 'Bengaluru',
      state: 'Karnataka',
      educationLevel: 'Graduate',
      householdIncomeBand: '₹1.5L – ₹3.0L / yr',
      currentStage: imp.name,
      status: 'Placed',
      enrollments: [
        {
          programId: dig.id,
          cohort: '2023 Q2 Digital',
          centerName: 'Bengaluru Digital Hub',
          enrolledDate: '2023-05-10',
          exitDate: '2023-08-20',
          enrollmentStatus: 'Completed',
          attendancePct: 93,
          assessmentScore: 87,
          outcomeSummary: 'Completed digital workspace & spreadsheet modules.',
        },
        {
          programId: skl.id,
          cohort: '2024 Q1 Cloud Ops',
          centerName: 'Nirmaan Tech Center, Whitefield',
          enrolledDate: '2024-01-15',
          exitDate: '2024-05-30',
          enrollmentStatus: 'Completed',
          attendancePct: 95,
          assessmentScore: 89,
          outcomeSummary: 'Earned Cloud Support & Linux Associate badge.',
        },
        {
          programId: imp.id,
          cohort: '2024 Q3 Placement',
          centerName: 'Bengaluru Impact Hiring Cell',
          enrolledDate: '2024-07-01',
          exitDate: '2024-08-10',
          enrollmentStatus: 'Placed',
          attendancePct: 100,
          assessmentScore: 90,
          outcomeSummary: 'Placed as Associate Cloud Support Engineer.',
        },
      ],
      events: [
        {
          programId: imp.id,
          eventType: 'Placement',
          title: 'Joined Formal Employer Partner',
          notes: 'Completed 6-month retention milestone.',
          eventDate: '2025-02-10',
          recordedBy: 'Bengaluru Placement Lead',
        },
      ],
    },
    {
      nirmaanId: 'NRN-2026-0107',
      fullName: 'Rohit Deshmukh',
      dateOfBirth: '2007-03-14',
      gender: 'Male',
      guardianName: 'Sanjay Deshmukh',
      phone: '+91 98220 65104',
      district: 'Pune',
      state: 'Maharashtra',
      educationLevel: 'Grade 12 Completed',
      householdIncomeBand: 'Below ₹1.5L / yr',
      currentStage: skl.name,
      status: 'Active',
      enrollments: [
        {
          programId: dig.id,
          cohort: '2025 Q2 Digital',
          centerName: 'Pune Digital Bridge Center',
          enrolledDate: '2025-04-10',
          exitDate: '2025-08-15',
          enrollmentStatus: 'Completed',
          attendancePct: 89,
          assessmentScore: 82,
          outcomeSummary: 'Transitioned into vocational retail & logistics track.',
        },
        {
          programId: skl.id,
          cohort: '2026 Q1 Retail & Supply Chain',
          centerName: 'Nirmaan Skill Center, Pimpri',
          enrolledDate: '2026-01-20',
          exitDate: null,
          enrollmentStatus: 'Active',
          attendancePct: 91,
          assessmentScore: 80,
          outcomeSummary: 'Currently completing hands-on inventory labs.',
        },
      ],
      events: [
        {
          programId: skl.id,
          eventType: 'Enrollment',
          title: 'Enrolled in Skill Development after Digital Bridge',
          notes: 'Smooth cross-program progression verified.',
          eventDate: '2026-01-20',
          recordedBy: 'Pune Coordinator',
        },
      ],
    },
    {
      nirmaanId: 'NRN-2026-0108',
      fullName: 'Lakshmi Devi',
      dateOfBirth: '2011-08-05',
      gender: 'Female',
      guardianName: 'Venkatesh Rao',
      phone: '+91 94401 29876',
      district: 'Visakhapatnam',
      state: 'Andhra Pradesh',
      educationLevel: 'Grade 9',
      householdIncomeBand: 'Below ₹1.5L / yr',
      currentStage: sch.name,
      status: 'Needs Follow-up',
      enrollments: [
        {
          programId: sch.id,
          cohort: '2025-26 Cohort',
          centerName: 'ZPHS Anakapalli, Visakhapatnam',
          enrolledDate: '2025-06-18',
          exitDate: null,
          enrollmentStatus: 'Active',
          attendancePct: 74,
          assessmentScore: 76,
          outcomeSummary: 'Flagged for family outreach due to seasonal commute gap.',
        },
      ],
      events: [
        {
          programId: sch.id,
          eventType: 'Home Visit',
          title: 'Home Visit Scheduled with Guardian',
          notes: 'Coordinator following up on attendance support.',
          eventDate: '2026-04-12',
          recordedBy: 'Vizag Field Officer',
        },
      ],
    },
  ];

  for (const person of samplePeople) {
    const [created] = await db
      .insert(beneficiaries)
      .values({
        nirmaanId: person.nirmaanId,
        fullName: person.fullName,
        dateOfBirth: person.dateOfBirth,
        gender: person.gender,
        guardianName: person.guardianName,
        phone: person.phone,
        district: person.district,
        state: person.state,
        educationLevel: person.educationLevel,
        householdIncomeBand: person.householdIncomeBand,
        currentStage: person.currentStage,
        status: person.status,
      })
      .returning();

    for (const enr of person.enrollments) {
      await db.insert(enrollments).values({
        beneficiaryId: created.id,
        programId: enr.programId,
        cohort: enr.cohort,
        centerName: enr.centerName,
        enrolledDate: enr.enrolledDate,
        exitDate: enr.exitDate,
        enrollmentStatus: enr.enrollmentStatus,
        attendancePct: enr.attendancePct,
        assessmentScore: enr.assessmentScore,
        outcomeSummary: enr.outcomeSummary,
      });
    }

    if (person.transition) {
      await db.insert(transitionRecommendations).values({
        beneficiaryId: created.id,
        fromProgramId: person.transition.fromProgramId,
        toProgramId: person.transition.toProgramId,
        eligibilityReason: person.transition.eligibilityReason,
        priority: person.transition.priority,
        status: person.transition.status,
      });
    }

    for (const ev of person.events) {
      await db.insert(lifecycleEvents).values({
        beneficiaryId: created.id,
        programId: ev.programId,
        eventType: ev.eventType,
        title: ev.title,
        notes: ev.notes,
        eventDate: ev.eventDate,
        recordedBy: ev.recordedBy,
      });
    }
  }

  // Mark one enrolled transition for Ananya Reddy & Kavya Gowda so reports reflect completed transitions
  const [ananya] = await db
    .select()
    .from(beneficiaries)
    .where(eq(beneficiaries.nirmaanId, 'NRN-2026-0102'));
  if (ananya) {
    await db.insert(transitionRecommendations).values({
      beneficiaryId: ananya.id,
      fromProgramId: skl.id,
      toProgramId: imp.id,
      eligibilityReason:
        'Exited Skill Development (Graduate, age 21, score 91%) — enrolled in Impact Hiring.',
      priority: 'High',
      status: 'Enrolled',
      notes: 'Transition completed and placed.',
    });
  }

  console.log(
    `Seeded ${PROGRAM_SEED.length} programs and ${samplePeople.length} sample beneficiaries.`
  );
}

seed()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('Database seed failed:', err);
    process.exit(1);
  });
