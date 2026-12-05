import bcrypt from "bcryptjs";
import {
  PrismaClient,
  RegistrationCategory,
  PaymentStatus,
  SubmissionStatus,
  type OrganizingCommitteeRole,
} from "@prisma/client";
import { generateSampleManuscriptPdf, generateReceiptPdf, generateBadgePdf } from "../src/lib/pdf";
import { uploadBuffer } from "../src/lib/storage";
import { buildVerificationUrl, generateOpaqueQrCode } from "../src/lib/qr";

const prisma = new PrismaClient();

function addDays(base: Date, days: number): Date {
  return new Date(base.getTime() + days * 24 * 60 * 60 * 1000);
}

async function resetAll() {
  await prisma.devEmail.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.auditLog.deleteMany();
  await prisma.generatedDocument.deleteMany();
  await prisma.paymentTransaction.deleteMany();
  await prisma.sessionPresentation.deleteMany();
  await prisma.session.deleteMany();
  await prisma.invitedSpeaker.deleteMany();
  await prisma.registration.deleteMany();
  await prisma.review.deleteMany();
  await prisma.reviewAssignment.deleteMany();
  await prisma.submission.deleteMany();
  await prisma.organizingCommitteeMember.deleteMany();
  await prisma.committeeMember.deleteMany();
  await prisma.theme.deleteMany();
  await prisma.validation.deleteMany();
  await prisma.event.deleteMany();
  await prisma.user.deleteMany();
  await prisma.room.deleteMany();
  await prisma.universityCalendarEntry.deleteMany();
  await prisma.laboratory.deleteMany();
  await prisma.department.deleteMany();
  await prisma.faculty.deleteMany();
  await prisma.systemSettings.deleteMany();
}

async function main() {
  const forceReset = process.argv.includes("--reset") || process.env.RESET_SEED === "1";
  console.log("[seed] Démarrage du peuplement de la base PUI-R6...");

  if (forceReset) {
    console.log("[seed] --reset détecté : nettoyage complet de la base...");
    await resetAll();
  } else {
    const existingFaculties = await prisma.faculty.count();
    const existingUsers = await prisma.user.count();
    if (existingUsers > 0 && existingFaculties > 0) {
      console.log("[seed] Base déjà peuplée (utilisateurs & facultés présents), seed ignoré (idempotent).");
      return;
    }
    if (existingUsers > 0 && existingFaculties === 0) {
      console.log("[seed] Mise à niveau de la base existante avec le modèle étendu M1-M7...");
      await resetAll();
    }
  }

  // 0. Paramètres système réglables
  await prisma.systemSettings.create({
    data: {
      id: "default",
      republicHeader: "République Algérienne Démocratique et Populaire",
      ministryHeader: "Ministère de l'Enseignement Supérieur et de la Recherche Scientifique",
      universityName: "Université Badji Mokhtar – Annaba",
      defaultSignatoryName: "Pr. Samira Khelifi",
      defaultSignatoryTitle: "La Rectrice de l'Université",
      delayInternationalDays: 90,
      delayNationalDays: 60,
      delayLocalDays: 30,
      reviewDelayDays: 15,
      paymentDeadlineDays: 15,
      paymentReminderDays: 7,
      maxSubmissionsPerAuthor: 3,
      maxAbstractWords: 300,
      maxPdfSizeMb: 10,
    },
  });

  // 1. 8 Facultés avec départements et laboratoires
  const facultySpecs = [
    { code: "FSI", name: "Faculté des Sciences de l'Ingénieur", nameEn: "Faculty of Engineering Sciences", dept: "Département d'Informatique", lab: "Laboratoire de Recherche en Informatique (LRI)" },
    { code: "FS", name: "Faculté des Sciences", nameEn: "Faculty of Sciences", dept: "Département de Mathématiques", lab: "Laboratoire de Mathématiques Appliquées (LMA)" },
    { code: "FM", name: "Faculté de Médecine", nameEn: "Faculty of Medicine", dept: "Département de Médecine", lab: "Laboratoire de Recherche Biomédicale (LRB)" },
    { code: "FD", name: "Faculté de Droit et Sciences Politiques", nameEn: "Faculty of Law and Political Sciences", dept: "Département de Droit Public", lab: "Laboratoire de Droit Comparé (LDC)" },
    { code: "FSE", name: "Faculté des Sciences Économiques et Gestion", nameEn: "Faculty of Economics and Management", dept: "Département des Sciences de Gestion", lab: "Laboratoire d'Économie Appliquée (LEA)" },
    { code: "FSHS", name: "Faculté des Sciences Humaines et Sociales", nameEn: "Faculty of Humanities and Social Sciences", dept: "Département de Sociologie", lab: "Laboratoire Société & Culture (LSC)" },
    { code: "FLL", name: "Faculté des Lettres et des Langues", nameEn: "Faculty of Letters and Languages", dept: "Département de Langue Française", lab: "Laboratoire de Linguistique & Traduction (LLT)" },
    { code: "FST", name: "Faculté des Sciences de la Terre", nameEn: "Faculty of Earth Sciences", dept: "Département de Géologie", lab: "Laboratoire des Ressources Minérales (LRM)" },
  ];

  const faculties: Array<{ id: string; code: string; name: string }> = [];
  const departments: Array<{ id: string; code: string; facultyId: string }> = [];
  const laboratories: Array<{ id: string; code: string; facultyId: string; departmentId: string }> = [];

  for (const spec of facultySpecs) {
    const fac = await prisma.faculty.create({
      data: {
        code: spec.code,
        name: spec.name,
        nameEn: spec.nameEn,
        logoPath: "public/logo-ubma-wide.png",
        signatoryName: spec.code === "FSI" ? "Pr. Mourad Boudiaf" : "Le Doyen de la Faculté",
        signatoryTitle: `Doyen — ${spec.code}`,
      },
    });
    const dept = await prisma.department.create({
      data: {
        facultyId: fac.id,
        code: `${spec.code}-DEPT-1`,
        name: spec.dept,
      },
    });
    const lab = await prisma.laboratory.create({
      data: {
        facultyId: fac.id,
        departmentId: dept.id,
        code: `${spec.code}-LAB-1`,
        name: spec.lab,
      },
    });
    faculties.push(fac);
    departments.push(dept);
    laboratories.push({ id: lab.id, code: lab.code, facultyId: fac.id, departmentId: dept.id });
  }

  const fsiFac = faculties[0];
  const fsiDept = departments[0];
  const fsiLab = laboratories[0];
  const fsFac = faculties[1];
  const fsDept = departments[1];
  const fsLab = laboratories[1];

  // 2. Calendrier universitaire (RG-03 : jours fériés, vacances, examens)
  const now = new Date();
  await prisma.universityCalendarEntry.createMany({
    data: [
      {
        title: "Vacances d'hiver universitaires",
        type: "VACATION",
        startDate: addDays(now, 20),
        endDate: addDays(now, 28),
        academicYear: "2026-2027",
      },
      {
        title: "Session d'examens S1",
        type: "EXAMS",
        startDate: addDays(now, 35),
        endDate: addDays(now, 50),
        academicYear: "2026-2027",
      },
      {
        title: "Jour férié national (1er Mai)",
        type: "HOLIDAY",
        startDate: new Date("2027-05-01T00:00:00Z"),
        endDate: new Date("2027-05-01T23:59:59Z"),
        academicYear: "2026-2027",
      },
    ],
  });

  // 3. 6 Salles (entités + R13)
  await prisma.room.createMany({
    data: [
      {
        code: "R13-AUD-01",
        name: "Auditorium Central",
        capacity: 350,
        equipment: "Visioconférence, Sono, Traduction",
        location: "Campus Central",
        isR13: true,
      },
      {
        code: "R13-AMP-A",
        name: "Amphithéâtre A (FSI)",
        capacity: 200,
        equipment: "Projecteur 4K, Micros HF",
        location: "Bloc FSI",
        isR13: true,
        facultyId: fsiFac.id,
      },
      {
        code: "R13-AMP-B",
        name: "Amphithéâtre B (Informatique)",
        capacity: 160,
        equipment: "Projecteur HD, Enregistrement",
        location: "Bloc FSI",
        isR13: true,
        facultyId: fsiFac.id,
        departmentId: fsiDept.id,
      },
      {
        code: "SAL-FSI-102",
        name: "Salle Atelier 102 (FSI)",
        capacity: 45,
        equipment: "Écran interactif, Tableau",
        location: "Département Informatique",
        isR13: false,
        facultyId: fsiFac.id,
        departmentId: fsiDept.id,
      },
      {
        code: "SAL-LRI-204",
        name: "Salle Conférences LRI",
        capacity: 60,
        equipment: "Visioconférence, Wi-Fi Pro",
        location: "Laboratoire LRI",
        isR13: false,
        facultyId: fsiFac.id,
        departmentId: fsiDept.id,
      },
      {
        code: "SAL-FS-301",
        name: "Salle Séminaires Sciences",
        capacity: 80,
        equipment: "Vidéoprojecteur, Visioconférence",
        location: "Faculté des Sciences",
        isR13: false,
        facultyId: fsFac.id,
        departmentId: fsDept.id,
      },
    ],
  });

  const passwordHash = await bcrypt.hash("Demo2026!", 10);

  // 4. Comptes démo + utilisateurs des 3 institutions + trésorier + 3 bénévoles
  const [
    organisateur,
    directeurLabo,
    doyenN2,
    rectoratN3,
    departementN1,
    atsStaff,
    president,
    evaluateurInt1,
    evaluateurInt2,
    evaluateurInt3,
    evaluateurExt1,
    evaluateurExt2,
    auteurExtEsi,
    auteurUsthb,
    auteurUniv1,
    participantA1,
    tresorier,
    benevole1,
    benevole2,
    benevole3,
  ] = await Promise.all([
    prisma.user.create({
      data: {
        email: "organisateur@univ.dz",
        passwordHash,
        name: "Pr. Nadia Benali",
        affiliation: "Université d'Alger 1",
        globalRole: "A2",
        facultyId: fsiFac.id,
        departmentId: fsiDept.id,
        laboratoryId: fsiLab.id,
      },
    }),
    prisma.user.create({
      data: {
        email: "directeur.labo@univ.dz",
        passwordHash,
        name: "Pr. Karim Mansouri",
        affiliation: "Université d'Alger 1",
        globalRole: "N4",
        facultyId: fsiFac.id,
        departmentId: fsiDept.id,
        laboratoryId: fsiLab.id,
      },
    }),
    prisma.user.create({
      data: {
        email: "doyen@univ.dz",
        passwordHash,
        name: "Pr. Mourad Boudiaf",
        affiliation: "Université d'Alger 1",
        globalRole: "N2",
        facultyId: fsiFac.id,
      },
    }),
    prisma.user.create({
      data: {
        email: "rectorat@univ.dz",
        passwordHash,
        name: "Pr. Samira Khelifi",
        affiliation: "Université d'Alger 1",
        globalRole: "N3",
      },
    }),
    prisma.user.create({
      data: {
        email: "departement@univ.dz",
        passwordHash,
        name: "Dr. Youcef Haddad",
        affiliation: "Université d'Alger 1",
        globalRole: "N1",
        facultyId: fsiFac.id,
        departmentId: fsiDept.id,
      },
    }),
    prisma.user.create({
      data: {
        email: "ats@univ.dz",
        passwordHash,
        name: "Mme. Leila Ziani",
        affiliation: "Université d'Alger 1",
        globalRole: "A3",
        facultyId: fsiFac.id,
      },
    }),
    prisma.user.create({
      data: {
        email: "president@univ.dz",
        passwordHash,
        name: "Pr. Rachid Amrani",
        affiliation: "USTHB",
        globalRole: "A2",
      },
    }),
    prisma.user.create({
      data: {
        email: "evaluateur@univ.dz",
        passwordHash,
        name: "Dr. Selma Cherifi",
        affiliation: "USTHB",
        globalRole: "A2",
      },
    }),
    prisma.user.create({
      data: {
        email: "eval.alger1@univ.dz",
        passwordHash,
        name: "Dr. Farid Meziane",
        affiliation: "Université d'Alger 1",
        globalRole: "A2",
        facultyId: fsFac.id,
        departmentId: fsDept.id,
        laboratoryId: fsLab.id,
      },
    }),
    prisma.user.create({
      data: {
        email: "eval.esi@esi.dz",
        passwordHash,
        name: "Pr. Djamel Belkacem",
        affiliation: "ESI Alger",
        globalRole: "A2",
      },
    }),
    prisma.user.create({
      data: {
        email: "evaluateur.ext@sorbonne.fr",
        passwordHash,
        name: "Pr. Marc Lefèvre",
        affiliation: "Sorbonne Université",
        globalRole: "EXTERNAL",
      },
    }),
    prisma.user.create({
      data: {
        email: "eval.ext2@epfl.ch",
        passwordHash,
        name: "Dr. Claire Moreau",
        affiliation: "EPFL Lausanne",
        globalRole: "EXTERNAL",
      },
    }),
    prisma.user.create({
      data: {
        email: "auteur.ext@esi.dz",
        passwordHash,
        name: "Dr. Amine Touati",
        affiliation: "ESI Alger",
        globalRole: "EXTERNAL",
      },
    }),
    prisma.user.create({
      data: {
        email: "auteur.usthb@usthb.dz",
        passwordHash,
        name: "Dr. Meriem Kaci",
        affiliation: "USTHB",
        globalRole: "A2",
      },
    }),
    prisma.user.create({
      data: {
        email: "auteur.univ1@univ.dz",
        passwordHash,
        name: "Dr. Omar Saidi",
        affiliation: "Université d'Alger 1",
        globalRole: "A2",
        facultyId: fsiFac.id,
        departmentId: fsiDept.id,
      },
    }),
    prisma.user.create({
      data: {
        email: "participant@univ.dz",
        passwordHash,
        name: "Yasmine Brahimi",
        affiliation: "Université d'Alger 1",
        globalRole: "A1",
        facultyId: fsiFac.id,
      },
    }),
    prisma.user.create({
      data: {
        email: "tresorier@univ.dz",
        passwordHash,
        name: "M. Sofiane Rahmani",
        affiliation: "Université d'Alger 1",
        globalRole: "A3",
        facultyId: fsiFac.id,
      },
    }),
    prisma.user.create({
      data: {
        email: "benevole1@univ.dz",
        passwordHash,
        name: "Ines Mansour",
        affiliation: "Université d'Alger 1",
        globalRole: "A1",
        facultyId: fsiFac.id,
      },
    }),
    prisma.user.create({
      data: {
        email: "benevole2@univ.dz",
        passwordHash,
        name: "Walid Khelif",
        affiliation: "Université d'Alger 1",
        globalRole: "A1",
        facultyId: fsiFac.id,
      },
    }),
    prisma.user.create({
      data: {
        email: "benevole3@univ.dz",
        passwordHash,
        name: "Sara Benyamina",
        affiliation: "Université d'Alger 1",
        globalRole: "A1",
        facultyId: fsiFac.id,
      },
    }),
  ]);

  // 5. Conférence internationale publiée (CIISD 2026) — Hybride, 4 thèmes, 6 membres CS, comité d'organisation + 3 bénévoles
  const confStart = addDays(now, 14);
  const confEnd = addDays(now, 16);
  const confDeadline = addDays(now, 8);

  const conf = await prisma.event.create({
    data: {
      slug: "ciisd-2026",
      title: "Congrès International sur l'IA et les Systèmes Distribués (CIISD 2026)",
      titleEn: "International Conference on AI and Distributed Systems (CIISD 2026)",
      titleAr: "المؤتمر الدولي للذكاء الاصطناعي والأنظمة الموزعة 2026",
      type: "INTERNATIONAL_CONF",
      organizingEntityType: "FACULTY",
      facultyId: fsiFac.id,
      departmentId: fsiDept.id,
      laboratoryId: fsiLab.id,
      format: "HYBRID",
      status: "PUBLISHED",
      startDate: confStart,
      endDate: confEnd,
      submissionDeadline: confDeadline,
      venue: "Auditorium Central — Université d'Alger 1",
      roomCode: "R13-AUD-01",
      objectives:
        "Réunir chercheurs nationaux et internationaux autour des avancées récentes en intelligence artificielle fiable, architectures distribuées, cybersécurité et calcul haute performance.",
      objectivesEn:
        "Bring together national and international researchers around recent advances in trustworthy AI, distributed architectures, cybersecurity, and high-performance computing.",
      estimatedBudget: 1850000,
      budgetBreakdownJson: [
        { label: "Hébergement & déplacements conférenciers invités", amount: 650000 },
        { label: "Restauration & pauses-café", amount: 500000 },
        { label: "Édition actes, badges & kits participants", amount: 350000 },
        { label: "Captation vidéo & plateforme visio hybride", amount: 350000 },
      ],
      allocatedBudget: 1700000,
      budgetCode: "PUI-2026-R6-042",
      resourcesAllocated: "Auditorium Central + 3 salles d'ateliers + Pause-café (150 pers.)",
      reviewersPerSubmission: 2,
      callOpen: true,
      callGuidelines:
        "Format IEEE double colonne, 6 à 8 pages en PDF anonymisé (aucun nom ou affiliation dans le corps du texte).",
      capacityInPerson: 150,
      feePresenter: 6000,
      feeListener: 3000,
      feeStudent: 1200,
      feePresenterOnline: 3500,
      feeListenerOnline: 1500,
      feeStudentOnline: 600,
      paymentDeadlineDays: 15,
      accommodationQuota: 40,
      submittedAt: addDays(now, -95),
      publishedAt: addDays(now, -80),
      organizerId: organisateur.id,
    },
  });

  await prisma.validation.createMany({
    data: [
      {
        eventId: conf.id,
        level: "N2",
        decision: "APPROVED",
        opinion: "Thématique stratégique conforme au plan de recherche facultaire. Avis favorable.",
        authorId: doyenN2.id,
        createdAt: addDays(now, -88),
      },
      {
        eventId: conf.id,
        level: "N3",
        decision: "APPROVED",
        opinion: "Budget et logistique approuvés par le Rectorat. Autorisation de publication.",
        allocatedResources: "Auditorium Central + 3 salles d'ateliers + Pause-café",
        budgetCode: "PUI-2026-R6-042",
        authorId: rectoratN3.id,
        createdAt: addDays(now, -80),
      },
    ],
  });

  // 4 Thèmes
  const themes = await Promise.all([
    prisma.theme.create({
      data: {
        eventId: conf.id,
        title: "Apprentissage Automatique & IA Générative",
        titleEn: "Machine Learning & Generative AI",
        titleAr: "التعلم الآلي والذكاء الاصطناعي التوليدي",
        description: "Modèles de fondation, explicabilité et éthique de l'IA.",
        sortOrder: 1,
      },
    }),
    prisma.theme.create({
      data: {
        eventId: conf.id,
        title: "Systèmes Distribués & Cloud Edge",
        titleEn: "Distributed Systems & Edge Cloud",
        titleAr: "الأنظمة الموزعة والحوسبة السحابية",
        description: "Consensus, tolérance aux pannes et orchestration Kubernetes.",
        sortOrder: 2,
      },
    }),
    prisma.theme.create({
      data: {
        eventId: conf.id,
        title: "Cybersécurité & Confidentialité des Données",
        titleEn: "Cybersecurity & Data Privacy",
        titleAr: "الأمن السيبراني وخصوصية البيانات",
        description: "Cryptographie post-quantique et détection d'intrusion.",
        sortOrder: 3,
      },
    }),
    prisma.theme.create({
      data: {
        eventId: conf.id,
        title: "Systèmes Cyber-Physiques & IoT",
        titleEn: "Cyber-Physical Systems & IoT",
        titleAr: "الأنظمة السيبرانية الفيزيائية وإنترنت الأشياء",
        description: "Villes intelligentes, télémédecine et réseaux de capteurs.",
        sortOrder: 4,
      },
    }),
  ]);

  // 6 Membres du comité scientifique (dont 2 externes)
  const committeeMembers = await Promise.all([
    prisma.committeeMember.create({
      data: {
        eventId: conf.id,
        userId: president.id,
        email: president.email,
        name: president.name,
        affiliation: president.affiliation,
        isExternal: false,
        role: "PRESIDENT",
        inviteToken: "inv-president-ciisd2026",
        inviteAcceptedAt: addDays(now, -75),
      },
    }),
    prisma.committeeMember.create({
      data: {
        eventId: conf.id,
        userId: evaluateurInt1.id,
        email: evaluateurInt1.email,
        name: evaluateurInt1.name,
        affiliation: evaluateurInt1.affiliation,
        isExternal: false,
        role: "EVALUATOR",
        inviteToken: "inv-eval-usthb-ciisd2026",
        inviteAcceptedAt: addDays(now, -74),
      },
    }),
    prisma.committeeMember.create({
      data: {
        eventId: conf.id,
        userId: evaluateurInt2.id,
        email: evaluateurInt2.email,
        name: evaluateurInt2.name,
        affiliation: evaluateurInt2.affiliation,
        isExternal: false,
        role: "EVALUATOR",
        inviteToken: "inv-eval-alger1-ciisd2026",
        inviteAcceptedAt: addDays(now, -74),
      },
    }),
    prisma.committeeMember.create({
      data: {
        eventId: conf.id,
        userId: evaluateurInt3.id,
        email: evaluateurInt3.email,
        name: evaluateurInt3.name,
        affiliation: evaluateurInt3.affiliation,
        isExternal: false,
        role: "EVALUATOR",
        inviteToken: "inv-eval-esi-ciisd2026",
        inviteAcceptedAt: addDays(now, -73),
      },
    }),
    prisma.committeeMember.create({
      data: {
        eventId: conf.id,
        userId: evaluateurExt1.id,
        email: evaluateurExt1.email,
        name: evaluateurExt1.name,
        affiliation: evaluateurExt1.affiliation,
        isExternal: true,
        role: "EVALUATOR",
        inviteToken: "inv-ext-sorbonne-ciisd2026",
        inviteAcceptedAt: addDays(now, -72),
      },
    }),
    prisma.committeeMember.create({
      data: {
        eventId: conf.id,
        userId: evaluateurExt2.id,
        email: evaluateurExt2.email,
        name: evaluateurExt2.name,
        affiliation: evaluateurExt2.affiliation,
        isExternal: true,
        role: "EVALUATOR",
        inviteToken: "inv-ext-epfl-ciisd2026",
        inviteAcceptedAt: addDays(now, -72),
      },
    }),
  ]);

  // Comité d'organisation (président, trésorier, logistique, communication, 3 bénévoles)
  const orgMembersSpecs: Array<{
    user: typeof organisateur;
    role: OrganizingCommitteeRole;
  }> = [
    { user: organisateur, role: "PRESIDENT" },
    { user: tresorier, role: "TREASURER" },
    { user: departementN1, role: "LOGISTICS" },
    { user: directeurLabo, role: "COMMUNICATION" },
    { user: benevole1, role: "VOLUNTEER" },
    { user: benevole2, role: "VOLUNTEER" },
    { user: benevole3, role: "VOLUNTEER" },
  ];

  for (const spec of orgMembersSpecs) {
    await prisma.organizingCommitteeMember.create({
      data: {
        eventId: conf.id,
        userId: spec.user.id,
        email: spec.user.email,
        name: spec.user.name,
        affiliation: spec.user.affiliation,
        role: spec.role,
        inviteAcceptedAt: addDays(now, -70),
      },
    });
  }

  // 12 Soumissions (dont 1 auteur avec 3 soumissions = auteurUsthb ou auteurUniv1 ; faisons en sorte que auteurUniv1 en ait 3 + auteurUsthb 3 + auteurExtEsi 4 -> wait: prompt says "1 auteur avec 3 soumissions"! Let's give auteurExtEsi 3, auteurUsthb 3? Or auteurUniv1 3, auteurExtEsi 2, auteurUsthb 2... Wait: let's have 12 total: auteurUsthb = 3, auteurExtEsi = 4? No! If max 3 per author, seed must respect max 3 or have 1 author with exact 3 so submitting a 4th is blocked! Let's give auteurExtEsi EXACTLY 3, auteurUsthb EXACTLY 3? Wait: if we have 12 submissions across 3 institutions, 3+3+3=9, plus let's make co-authors or a 4th researcher from one of the 3 institutions (`Dr. Kenza Hamdi` from USTHB or `auteurUniv1` = 3, `auteurExtEsi` = 3, `auteurUsthb` = 3, plus 3 from `doyenN2`/`directeurLabo` at Univ Alger 1!). That way `auteur.ext@esi.dz` has EXACTLY 3 submissions — demonstrating that attempting a 4th submission by `auteur.ext@esi.dz` is immediately blocked by RG-05!)
  const submissionSpecs: Array<{
    title: string;
    themeIdx: number;
    author: typeof auteurExtEsi;
    status: SubmissionStatus;
    presentationType: "ORAL" | "POSTER";
    language: "FR" | "EN" | "AR";
    divergent?: boolean;
  }> = [
    { title: "Apprentissage fédéré résilient aux attaques byzantines en santé connectée", themeIdx: 0, author: auteurExtEsi, status: "ACCEPTED_ORAL", presentationType: "ORAL", language: "FR" },
    { title: "Ordonnancement adaptatif de microservices sur clusters Edge hétérogènes", themeIdx: 1, author: auteurUsthb, status: "ACCEPTED_ORAL", presentationType: "ORAL", language: "EN" },
    { title: "Détection d'intrusions zéro-jour par transformeurs de graphes temporels", themeIdx: 2, author: auteurUniv1, status: "ACCEPTED_POSTER", presentationType: "POSTER", language: "FR" },
    { title: "Jumeaux numériques et réseaux LoRaWAN pour l'irrigation intelligente", themeIdx: 3, author: auteurExtEsi, status: "MINOR_REVISION", presentationType: "POSTER", language: "FR" },
    { title: "Compression de modèles de langage pour terminaux embarqués basse consommation", themeIdx: 0, author: auteurUsthb, status: "UNDER_REVIEW", presentationType: "ORAL", language: "EN", divergent: true },
    { title: "Protocole de consensus léger pour chaînes de blocs industrielles IoT", themeIdx: 1, author: auteurUniv1, status: "UNDER_REVIEW", presentationType: "ORAL", language: "FR" },
    { title: "Audit formel de contrats intelligents par exécution symbolique distribuée", themeIdx: 2, author: auteurExtEsi, status: "UNDER_REVIEW", presentationType: "ORAL", language: "EN" },
    { title: "Surveillance cardiaque temps réel par fusion multimodale sur capteurs portables", themeIdx: 3, author: auteurUsthb, status: "SUBMITTED", presentationType: "POSTER", language: "FR" },
    { title: "Explicabilité locale des classificateurs médicaux par graphes causaux", themeIdx: 0, author: auteurUniv1, status: "ACCEPTED_ORAL", presentationType: "ORAL", language: "FR" },
    { title: "Réplication géo-distribuée à cohérence causale pour bases temps réel", themeIdx: 1, author: directeurLabo, status: "REJECTED", presentationType: "ORAL", language: "EN" },
    { title: "Chiffrement homomorphe accéléré sur FPGA pour requêtes génomiques", themeIdx: 2, author: president, status: "SUBMITTED", presentationType: "POSTER", language: "EN" },
    { title: "Navigation autonome coopérative de drones en environnement contraint", themeIdx: 3, author: departementN1, status: "SUBMITTED", presentationType: "ORAL", language: "FR" },
  ];

  const evaluatorsPool = committeeMembers.filter((m) => m.role === "EVALUATOR");
  const createdSubmissions: Array<{ id: string; number: string; title: string; status: SubmissionStatus; themeId: string }> = [];

  for (let i = 0; i < submissionSpecs.length; i++) {
    const spec = submissionSpecs[i];
    const num = `SUB-2026-${String(i + 1).padStart(3, "0")}`;
    const abstractText = `Ce travail propose une approche innovante concernant "${spec.title}". Les expérimentations menées démontrent une amélioration significative des performances par rapport à l'état de l'art, tout en garantissant la reproductibilité et la robustesse sur des jeux de données réalistes.`;
    const pdfBuf = await generateSampleManuscriptPdf({
      number: num,
      title: spec.title,
      abstract: abstractText,
    });
    const fileKey = `submissions/${conf.id}/${num}.pdf`;
    await uploadBuffer(fileKey, pdfBuf, "application/pdf");

    const isDecided =
      spec.status === "ACCEPTED" ||
      spec.status === "ACCEPTED_ORAL" ||
      spec.status === "ACCEPTED_POSTER" ||
      spec.status === "REJECTED" ||
      spec.status === "MINOR_REVISION";

    const sub = await prisma.submission.create({
      data: {
        eventId: conf.id,
        themeId: themes[spec.themeIdx].id,
        number: num,
        title: spec.title,
        abstract: abstractText,
        keywords: "IA, Systèmes distribués, Évaluation expérimentale, Algérie",
        presentationType: spec.presentationType,
        language: spec.language,
        authorsJson: [
          {
            name: spec.author.name,
            email: spec.author.email,
            affiliation: spec.author.affiliation,
            isCorresponding: true,
          },
        ],
        submittingUserId: spec.author.id,
        fileKey,
        fileName: `${spec.author.name.replace(/\s+/g, "_")}_manuscrit_${i + 1}.pdf`,
        fileSizeBytes: pdfBuf.byteLength,
        version: 1,
        status: spec.status,
        decisionAt: isDecided ? addDays(now, -12) : null,
        decisionById: isDecided ? president.id : null,
        decisionComment:
          spec.status.startsWith("ACCEPTED")
            ? "Contribution solide et résultats expérimentaux convaincants."
            : spec.status === "MINOR_REVISION"
              ? "Clarifier la section méthodologie et ajouter une comparaison sur la latence."
              : spec.status === "REJECTED"
                ? "État de l'art insuffisant et protocole expérimental incomplet."
                : null,
      },
    });
    createdSubmissions.push(sub);

    if (spec.status !== "SUBMITTED") {
      const eligible = evaluatorsPool.filter(
        (ev) => ev.affiliation.toLowerCase() !== spec.author.affiliation.toLowerCase()
      );
      const chosen = eligible.slice(0, 2);
      for (let r = 0; r < chosen.length; r++) {
        const hasReview = isDecided || Boolean(spec.divergent);
        const assignment = await prisma.reviewAssignment.create({
          data: {
            submissionId: sub.id,
            reviewerMemberId: chosen[r].id,
            dueDate: addDays(now, 10),
            completedAt: hasReview ? addDays(now, -14) : null,
          },
        });

        if (spec.divergent) {
          // 1 paire d'évaluations divergentes (17.5 ACCEPT_ORAL vs 7.5 REJECT)
          const score = r === 0 ? 17.5 : 7.5;
          await prisma.review.create({
            data: {
              assignmentId: assignment.id,
              submissionId: sub.id,
              reviewerMemberId: chosen[r].id,
              criteriaScoresJson: {
                originality: score,
                methodology: score,
                relevance: score,
                clarity: score,
              },
              overallScore: score,
              recommendation: r === 0 ? "ACCEPT_ORAL" : "REJECT",
              authorComment:
                r === 0
                  ? "Approche originale avec excellents résultats sur terminaux contraints."
                  : "Manque de preuves formelles et comparaison limitée avec les travaux récents.",
              confidentialComment:
                r === 0
                  ? "Favorable à une présentation orale."
                  : "Divergence importante : recommande le rejet ou révision majeure.",
            },
          });
        } else if (isDecided) {
          const base = spec.status.startsWith("ACCEPTED")
            ? 16.5
            : spec.status === "MINOR_REVISION"
              ? 13.5
              : 8.5;
          await prisma.review.create({
            data: {
              assignmentId: assignment.id,
              submissionId: sub.id,
              reviewerMemberId: chosen[r].id,
              criteriaScoresJson: {
                originality: base,
                methodology: base - 0.5,
                relevance: base + 0.5,
                clarity: base,
              },
              overallScore: base,
              recommendation: spec.status.startsWith("ACCEPTED")
                ? spec.presentationType === "POSTER"
                  ? "ACCEPT_POSTER"
                  : "ACCEPT_ORAL"
                : spec.status === "MINOR_REVISION"
                  ? "MINOR_REVISION"
                  : "REJECT",
              authorComment: spec.status.startsWith("ACCEPTED")
                ? "Article très bien structuré, contribution originale et validation rigoureuse."
                : spec.status === "MINOR_REVISION"
                  ? "Bon sujet mais quelques précisions méthodologiques sont attendues."
                  : "La méthodologie nécessite une refonte majeure avant publication.",
              confidentialComment: "Évaluation validée sans conflit d'intérêt.",
            },
          });
        }
      }
    }
  }

  // 6. 2 Conférenciers invités (avec inscription gratuite automatique)
  const invited1 = await prisma.invitedSpeaker.create({
    data: {
      eventId: conf.id,
      name: "Pr. Hélène Vasseur",
      email: "h.vasseur@inria.fr",
      affiliation: "INRIA Paris",
      bio: "Directrice de recherche en IA de confiance et apprentissage fédéré.",
      topic: "Conférence plénière : IA souveraine et systèmes distribués de grande échelle",
      mode: "IN_PERSON",
    },
  });
  const invited2 = await prisma.invitedSpeaker.create({
    data: {
      eventId: conf.id,
      name: "Pr. Tariq Al-Mansoor",
      email: "t.almansoor@kaust.edu.sa",
      affiliation: "KAUST",
      bio: "Professeur en calcul haute performance et architectures Edge.",
      topic: "Keynote à distance : Edge AI pour les infrastructures critiques",
      mode: "REMOTE",
    },
  });

  // Inscriptions gratuites des 2 invités + 3 bénévoles
  const invited1Reg = await prisma.registration.create({
    data: {
      eventId: conf.id,
      fullName: invited1.name,
      email: invited1.email,
      affiliation: invited1.affiliation,
      category: "INVITED",
      attendanceMode: "IN_PERSON",
      feeAmount: 0,
      isExempt: true,
      gdprConsent: true,
      gdprConsentAt: addDays(now, -20),
      paymentStatus: "PAID",
      transactionRef: "EXEMPT-INVITED-01",
      idempotencyKey: `seed-inv-reg-${conf.id}-1`,
      paidAt: addDays(now, -20),
    },
  });
  await prisma.invitedSpeaker.update({
    where: { id: invited1.id },
    data: { registrationId: invited1Reg.id },
  });

  const invited2Reg = await prisma.registration.create({
    data: {
      eventId: conf.id,
      fullName: invited2.name,
      email: invited2.email,
      affiliation: invited2.affiliation,
      category: "INVITED",
      attendanceMode: "ONLINE",
      feeAmount: 0,
      isExempt: true,
      gdprConsent: true,
      gdprConsentAt: addDays(now, -20),
      paymentStatus: "PAID",
      transactionRef: "EXEMPT-INVITED-02",
      idempotencyKey: `seed-inv-reg-${conf.id}-2`,
      onlineCheckinToken: "online-ciisd26-invited-2",
      paidAt: addDays(now, -20),
    },
  });
  await prisma.invitedSpeaker.update({
    where: { id: invited2.id },
    data: { registrationId: invited2Reg.id },
  });

  // 7. Sessions du programme (Keynote + Orale + Posters)
  const sessionKeynote = await prisma.session.create({
    data: {
      eventId: conf.id,
      themeId: themes[0].id,
      title: "Session plénière d'ouverture — IA & Souveraineté",
      type: "KEYNOTE",
      startTime: new Date(confStart.getTime() + 9 * 3600000),
      endTime: new Date(confStart.getTime() + 11 * 3600000),
      roomCode: "R13-AUD-01",
      visioUrl: "https://meet.pui-r6.univ.dz/ciisd-keynote",
      chairName: president.name,
      chairUserId: president.id,
      isCompleted: true,
      publishedAt: conf.publishedAt,
    },
  });

  const sessionOral = await prisma.session.create({
    data: {
      eventId: conf.id,
      themeId: themes[0].id,
      title: "Session Orale 1 — IA Fédérée, Edge & Explicabilité",
      type: "ORAL",
      startTime: new Date(confStart.getTime() + 14 * 3600000),
      endTime: new Date(confStart.getTime() + 16 * 3600000),
      roomCode: "R13-AMP-A",
      visioUrl: "https://meet.pui-r6.univ.dz/ciisd-oral-1",
      chairName: organisateur.name,
      chairUserId: organisateur.id,
      isCompleted: true,
      publishedAt: conf.publishedAt,
    },
  });

  const sessionPoster = await prisma.session.create({
    data: {
      eventId: conf.id,
      themeId: themes[2].id,
      title: "Session Posters — Cybersécurité & Systèmes Intelligents",
      type: "POSTER",
      startTime: new Date(confStart.getTime() + 33 * 3600000),
      endTime: new Date(confStart.getTime() + 35 * 3600000),
      roomCode: "SAL-FSI-102",
      visioUrl: "https://meet.pui-r6.univ.dz/ciisd-posters",
      chairName: directeurLabo.name,
      chairUserId: directeurLabo.id,
      isCompleted: false,
      publishedAt: conf.publishedAt,
    },
  });

  await prisma.sessionPresentation.createMany({
    data: [
      { sessionId: sessionKeynote.id, invitedSpeakerId: invited1.id, speakerMode: "IN_PERSON", sortOrder: 1 },
      { sessionId: sessionKeynote.id, invitedSpeakerId: invited2.id, speakerMode: "REMOTE", sortOrder: 2 },
      // SUB-2026-001 (auteurExtEsi - payé ci-dessous)
      { sessionId: sessionOral.id, submissionId: createdSubmissions[0].id, speakerMode: "IN_PERSON", sortOrder: 1 },
      // SUB-2026-002 (auteurUsthb - payé ci-dessous)
      { sessionId: sessionOral.id, submissionId: createdSubmissions[1].id, speakerMode: "IN_PERSON", sortOrder: 2 },
      // SUB-2026-009 (auteurUniv1 - AUCUN auteur inscrit/payé -> cas test RG-08 !)
      { sessionId: sessionOral.id, submissionId: createdSubmissions[8].id, speakerMode: "IN_PERSON", sortOrder: 3 },
      // SUB-2026-003 (auteurUniv1 - Poster)
      { sessionId: sessionPoster.id, submissionId: createdSubmissions[2].id, speakerMode: "IN_PERSON", sortOrder: 1 },
    ],
  });

  // 8. 30 Inscrits sur les 3 catégories (PRESENTER, LISTENER, STUDENT)
  // On inclut auteurExtEsi (SUB-001) et auteurUsthb (SUB-002) comme payés,
  // mais PAS auteurUniv1 pour SUB-2026-009 afin de conserver "1 communication acceptée sans auteur inscrit" (RG-08) !
  const categories: RegistrationCategory[] = ["PRESENTER", "LISTENER", "STUDENT"];
  const fees: Record<"PRESENTER" | "LISTENER" | "STUDENT", number> = {
    PRESENTER: 6000,
    LISTENER: 3000,
    STUDENT: 1200,
  };
  const institutions = ["Université d'Alger 1", "USTHB", "ESI Alger", "Université de Béjaïa", "Université de Constantine 2"];

  for (let i = 1; i <= 30; i++) {
    let category = categories[(i - 1) % 3];
    let fullName = `Participant Démo ${String(i).padStart(2, "0")}`;
    let email = `inscrit.${i}@univ-alger.dz`;
    let affiliation = institutions[i % institutions.length];
    let linkedUserId: string | null = null;
    const attendanceMode = i % 5 === 0 ? "ONLINE" : "IN_PERSON";

    if (i === 1) {
      category = "PRESENTER";
      fullName = auteurExtEsi.name;
      email = auteurExtEsi.email;
      affiliation = auteurExtEsi.affiliation;
      linkedUserId = auteurExtEsi.id;
    } else if (i === 2) {
      category = "PRESENTER";
      fullName = auteurUsthb.name;
      email = auteurUsthb.email;
      affiliation = auteurUsthb.affiliation;
      linkedUserId = auteurUsthb.id;
    } else if (i === 3) {
      category = "STUDENT";
      fullName = participantA1.name;
      email = participantA1.email;
      affiliation = participantA1.affiliation;
      linkedUserId = participantA1.id;
    }

    const paymentStatus: PaymentStatus = i <= 22 ? "PAID" : i <= 27 ? "PENDING" : "FAILED";
    const txRef = paymentStatus === "PAID" ? `SATIM-2026-${String(1000 + i)}` : null;
    const paidAt = paymentStatus === "PAID" ? addDays(now, -5) : null;
    const checkedInAt = paymentStatus === "PAID" && i <= 8 ? addDays(now, -1) : null;
    const fee =
      attendanceMode === "ONLINE"
        ? category === "PRESENTER"
          ? 3500
          : category === "LISTENER"
            ? 1500
            : 600
        : fees[category as "PRESENTER" | "LISTENER" | "STUDENT"];

    const reg = await prisma.registration.create({
      data: {
        eventId: conf.id,
        userId: linkedUserId,
        fullName,
        email,
        affiliation,
        category,
        attendanceMode,
        feeAmount: fee,
        gdprConsent: true,
        gdprConsentAt: addDays(now, -10),
        paymentStatus,
        transactionRef: txRef,
        idempotencyKey: `seed-reg-${conf.id}-${i}`,
        onlineCheckinToken: attendanceMode === "ONLINE" ? `online-ciisd26-${i}` : null,
        paidAt,
        checkedInAt,
        checkedInById: checkedInAt ? atsStaff.id : null,
        accommodationRequested: i % 4 === 0,
      },
    });

    if (paymentStatus === "PAID" && txRef && paidAt) {
      await prisma.paymentTransaction.create({
        data: {
          registrationId: reg.id,
          gateway: i % 2 === 0 ? "SATIM" : "CIB",
          amount: fee,
          status: "SUCCEEDED",
          externalRef: txRef,
          idempotencyKey: `seed-tx-${conf.id}-${i}`,
        },
      });

      if (i <= 5) {
        const receiptCode = `REC-CIISD26-${String(i).padStart(3, "0")}`;
        const badgeCode = `BDG-CIISD26-${String(i).padStart(3, "0")}`;
        const receiptQr = generateOpaqueQrCode("REC");
        const badgeQr = generateOpaqueQrCode("BDG");
        const recBuf = await generateReceiptPdf({
          eventTitle: conf.title,
          participantName: fullName,
          participantEmail: email,
          categoryLabel: category,
          amount: fee,
          transactionRef: txRef,
          paidAt,
          verificationCode: receiptCode,
        });
        const recKey = `documents/${conf.id}/${receiptCode}.pdf`;
        await uploadBuffer(recKey, recBuf);

        const bdgBuf = await generateBadgePdf({
          eventTitle: conf.title,
          eventDates: `${confStart.toLocaleDateString("fr-FR")} - ${confEnd.toLocaleDateString("fr-FR")}`,
          venue: conf.venue,
          participantName: fullName,
          affiliation,
          categoryLabel: category,
          verificationCode: badgeCode,
          qrTargetUrl: buildVerificationUrl(badgeQr),
        });
        const bdgKey = `documents/${conf.id}/${badgeCode}.pdf`;
        await uploadBuffer(bdgKey, bdgBuf);

        await prisma.generatedDocument.createMany({
          data: [
            {
              eventId: conf.id,
              type: "RECEIPT",
              targetName: fullName,
              targetEmail: email,
              verificationCode: receiptCode,
              qrCode: receiptQr,
              targetUserId: reg.userId,
              holderRole: "PARTICIPANT",
              fileKey: recKey,
              registrationId: reg.id,
            },
            {
              eventId: conf.id,
              type: "BADGE",
              targetName: fullName,
              targetEmail: email,
              verificationCode: badgeCode,
              qrCode: badgeQr,
              targetUserId: reg.userId,
              holderRole: "PARTICIPANT",
              fileKey: bdgKey,
              registrationId: reg.id,
            },
          ],
        });
      }
    }
  }

  // 9. Les 4 événements à valider demandés dans le seed
  // (a) Journée d'étude (locale, soumise par directeur de labo -> attente N1/N4 ou N2)
  const studyDay = await prisma.event.create({
    data: {
      slug: "je-securite-iot-2027",
      title: "Journée d'étude sur la Sécurité des Systèmes Embarqués et IoT",
      type: "STUDY_DAY",
      organizingEntityType: "LAB",
      facultyId: fsiFac.id,
      departmentId: fsiDept.id,
      laboratoryId: fsiLab.id,
      format: "IN_PERSON",
      status: "SUBMITTED",
      currentValidationLevel: "N1_N4",
      startDate: addDays(now, 45),
      endDate: addDays(now, 45),
      submissionDeadline: addDays(now, 25),
      venue: "Salle Conférences LRI",
      roomCode: "SAL-LRI-204",
      objectives: "Présenter les travaux doctoraux du LRI sur la sécurisation des réseaux de capteurs industriels.",
      estimatedBudget: 180000,
      budgetBreakdownJson: [
        { label: "Pauses-café & déjeuner", amount: 120000 },
        { label: "Impression supports & badges", amount: 60000 },
      ],
      capacityInPerson: 60,
      submittedAt: addDays(now, -2),
      organizerId: organisateur.id,
      themes: {
        create: [
          { title: "Sécurité matérielle & FPGA", sortOrder: 1 },
          { title: "Réseaux IoT basse consommation", sortOrder: 2 },
        ],
      },
    },
  });

  // (b) Conférence internationale hybride à valider (faculté FSI -> départ N2)
  const intlStart = addDays(now, 110);
  const intlEnd = addDays(now, 112);
  const intlConfPending = await prisma.event.create({
    data: {
      slug: "icre-hybrid-2027",
      title: "Conférence Internationale sur les Énergies Renouvelables Hybrides",
      titleEn: "International Conference on Hybrid Renewable Energies",
      type: "INTERNATIONAL_CONF",
      organizingEntityType: "FACULTY",
      facultyId: fsiFac.id,
      departmentId: fsiDept.id,
      format: "HYBRID",
      status: "SUBMITTED",
      currentValidationLevel: "N2",
      startDate: intlStart,
      endDate: intlEnd,
      submissionDeadline: addDays(now, 80),
      venue: "Amphithéâtre A (FSI)",
      roomCode: "R13-AMP-A",
      objectives: "Fédérer les équipes méditerranéennes autour des micro-réseaux intelligents et du stockage hydrogène.",
      objectivesEn: "Unite Mediterranean research teams on smart microgrids and hydrogen storage.",
      estimatedBudget: 2400000,
      budgetBreakdownJson: [
        { label: "Keynotes internationaux", amount: 1100000 },
        { label: "Logistique & streaming hybride", amount: 800000 },
        { label: "Actes & restauration", amount: 500000 },
      ],
      capacityInPerson: 200,
      isOverlapFlagged: true,
      submittedAt: addDays(now, -5),
      organizerId: organisateur.id,
      themes: {
        create: [
          { title: "Micro-réseaux intelligents", sortOrder: 1 },
          { title: "Stockage hydrogène vert", sortOrder: 2 },
        ],
      },
    },
  });

  // (c) Seconde conférence de la MÊME faculté (FSI) aux MÊMES dates (RG-15 chevauchement !)
  const overlapWarn = [
    {
      eventId: intlConfPending.id,
      title: intlConfPending.title,
      type: intlConfPending.type,
      startDate: intlStart.toISOString(),
      endDate: intlEnd.toISOString(),
      message: `RG-15 : Une autre manifestation nationale/internationale de la même faculté ("${intlConfPending.title}") a lieu aux mêmes dates.`,
    },
  ];
  await prisma.event.create({
    data: {
      slug: "cnsd-fsi-2027",
      title: "Colloque National en Sciences des Données et Calcul Intensif",
      type: "NATIONAL_COLLOQUIUM",
      organizingEntityType: "DEPARTMENT",
      facultyId: fsiFac.id,
      departmentId: fsiDept.id,
      format: "IN_PERSON",
      status: "N1_APPROVED",
      currentValidationLevel: "N2",
      startDate: intlStart,
      endDate: intlEnd,
      submissionDeadline: addDays(now, 80),
      venue: "Amphithéâtre B (Informatique)",
      roomCode: "R13-AMP-B",
      objectives: "Échanger sur les infrastructures HPC nationales et l'analyse de données massives.",
      estimatedBudget: 950000,
      capacityInPerson: 160,
      isOverlapFlagged: true,
      overlapWarningsJson: overlapWarn,
      submittedAt: addDays(now, -4),
      organizerId: directeurLabo.id,
      validations: {
        create: {
          level: "N1_N4",
          decision: "APPROVED",
          opinion: "Avis favorable du département avec réserve sur le chevauchement de dates FSI (RG-15).",
          authorId: departementN1.id,
        },
      },
      themes: {
        create: [{ title: "Calcul haute performance & GPU", sortOrder: 1 }],
      },
    },
  });
  await prisma.event.update({
    where: { id: intlConfPending.id },
    data: {
      overlapWarningsJson: [
        {
          title: "Colloque National en Sciences des Données et Calcul Intensif",
          type: "NATIONAL_COLLOQUIUM",
          startDate: intlStart.toISOString(),
          endDate: intlEnd.toISOString(),
          message:
            'RG-15 : Une autre manifestation nationale/internationale de la même faculté ("Colloque National en Sciences des Données et Calcul Intensif") a lieu aux mêmes dates.',
        },
      ],
    },
  });

  // (d) Conférence internationale déposée trop tard (45j < 90j -> prête à tester le blocage RG-14)
  await prisma.event.create({
    data: {
      slug: "ciq-tardive-2027",
      title: "Conférence Internationale sur l'Informatique Quantique (Dépôt tardif RG-14)",
      titleEn: "International Conference on Quantum Computing",
      type: "INTERNATIONAL_CONF",
      organizingEntityType: "LAB",
      facultyId: fsFac.id,
      departmentId: fsDept.id,
      laboratoryId: fsLab.id,
      format: "IN_PERSON",
      status: "DRAFT",
      startDate: addDays(now, 45),
      endDate: addDays(now, 47),
      submissionDeadline: addDays(now, 20),
      venue: "Salle Séminaires Sciences",
      roomCode: "SAL-FS-301",
      objectives: "Brouillon préparé à 45 jours de l'événement pour démontrer le blocage RG-14 (90 jours requis).",
      estimatedBudget: 1200000,
      capacityInPerson: 80,
      organizerId: organisateur.id,
      themes: {
        create: [{ title: "Algorithmes quantiques", sortOrder: 1 }],
      },
    },
  });

  // Notifications de démonstration (validation en attente + chevauchement RG-15)
  await prisma.notification.createMany({
    data: [
      {
        userId: departementN1.id,
        email: departementN1.email,
        title: `Nouvelle manifestation à valider (N1/N4) : ${studyDay.title}`,
        message: `${organisateur.name} a soumis "${studyDay.title}" pour examen de niveau N1/N4.`,
        link: `/admin/events/${studyDay.id}`,
      },
      {
        userId: doyenN2.id,
        email: doyenN2.email,
        title: `Alerte chevauchement RG-15 : 2 conférences FSI aux mêmes dates`,
        message: `"${intlConfPending.title}" et "Colloque National en Sciences des Données et Calcul Intensif" sont programmés aux mêmes dates sur la FSI.`,
        link: `/admin/events/${intlConfPending.id}`,
      },
    ],
  });

  // 10. Manifestation terminée (jsia-2026) pour tester les 5 types d'attestations PDF & QR
  const pastStart = addDays(now, -7);
  const pastEnd = addDays(now, -5);
  const finishedEvent = await prisma.event.create({
    data: {
      slug: "jsia-2026",
      title: "Journée Scientifique sur l'IA Appliquée et les Données (JSIA 2026)",
      titleEn: "Scientific Day on Applied AI and Data (JSIA 2026)",
      type: "STUDY_DAY",
      organizingEntityType: "FACULTY",
      facultyId: fsiFac.id,
      departmentId: fsiDept.id,
      format: "HYBRID",
      status: "PUBLISHED",
      startDate: pastStart,
      endDate: pastEnd,
      venue: "Amphithéâtre A (FSI)",
      roomCode: "R13-AMP-A",
      objectives: "Journée scientifique clôturée dédiée aux applications de l'IA et des données massives.",
      estimatedBudget: 250000,
      allocatedBudget: 250000,
      budgetCode: "PUI-2026-R6-011",
      signatoryName: "Pr. Mourad Boudiaf",
      signatoryTitle: "Le Doyen de la Faculté des Sciences de l'Ingénieur",
      submittedAt: addDays(now, -45),
      publishedAt: addDays(now, -35),
      organizerId: organisateur.id,
    },
  });

  const jsiaTheme = await prisma.theme.create({
    data: { eventId: finishedEvent.id, title: "IA Appliquée & Science des Données", sortOrder: 1 },
  });

  const jsiaEvalDone = await prisma.committeeMember.create({
    data: {
      eventId: finishedEvent.id,
      userId: evaluateurInt1.id,
      email: evaluateurInt1.email,
      name: evaluateurInt1.name,
      affiliation: evaluateurInt1.affiliation,
      role: "EVALUATOR",
      inviteAcceptedAt: addDays(now, -30),
    },
  });

  const jsiaEvalIncomplete = await prisma.committeeMember.create({
    data: {
      eventId: finishedEvent.id,
      userId: evaluateurExt1.id,
      email: evaluateurExt1.email,
      name: evaluateurExt1.name,
      affiliation: evaluateurExt1.affiliation,
      isExternal: true,
      role: "EVALUATOR",
      inviteAcceptedAt: addDays(now, -30),
    },
  });

  const jsiaOrgMember = await prisma.organizingCommitteeMember.create({
    data: {
      eventId: finishedEvent.id,
      userId: departementN1.id,
      email: departementN1.email,
      name: departementN1.name,
      affiliation: departementN1.affiliation,
      role: "LOGISTICS",
      inviteAcceptedAt: addDays(now, -30),
    },
  });

  const jsiaVolunteer = await prisma.organizingCommitteeMember.create({
    data: {
      eventId: finishedEvent.id,
      userId: benevole1.id,
      email: benevole1.email,
      name: benevole1.name,
      affiliation: benevole1.affiliation,
      role: "VOLUNTEER",
      inviteAcceptedAt: addDays(now, -30),
    },
  });

  const jsiaSubPdf = await generateSampleManuscriptPdf({
    number: "SUB-JSIA-001",
    title: "Systèmes prédictifs hybrides pour la santé — دراسة تطبيقية",
    abstract: "Étude appliquée combinant apprentissage fédéré et traitement du langage arabe et français.",
  });
  await uploadBuffer(`submissions/${finishedEvent.id}/SUB-JSIA-001.pdf`, jsiaSubPdf, "application/pdf");

  const jsiaSub = await prisma.submission.create({
    data: {
      eventId: finishedEvent.id,
      themeId: jsiaTheme.id,
      number: "SUB-JSIA-001",
      title: "Systèmes prédictifs hybrides pour la santé — دراسة تطبيقية",
      abstract: "Étude appliquée combinant apprentissage fédéré et traitement du langage arabe et français.",
      keywords: "IA, Santé, Algérie",
      presentationType: "ORAL",
      language: "FR",
      authorsJson: [
        { name: auteurExtEsi.name, email: auteurExtEsi.email, affiliation: auteurExtEsi.affiliation, isCorresponding: true },
      ],
      submittingUserId: auteurExtEsi.id,
      fileKey: `submissions/${finishedEvent.id}/SUB-JSIA-001.pdf`,
      fileName: "sub-jsia-001.pdf",
      status: "ACCEPTED_ORAL",
      decisionAt: addDays(now, -15),
      decisionById: president.id,
    },
  });

  const assignDone = await prisma.reviewAssignment.create({
    data: {
      submissionId: jsiaSub.id,
      reviewerMemberId: jsiaEvalDone.id,
      completedAt: addDays(now, -18),
    },
  });
  await prisma.review.create({
    data: {
      assignmentId: assignDone.id,
      submissionId: jsiaSub.id,
      reviewerMemberId: jsiaEvalDone.id,
      criteriaScoresJson: { originality: 17, methodology: 16, relevance: 18, clarity: 17 },
      overallScore: 17,
      recommendation: "ACCEPT_ORAL",
      authorComment: "Excellent travail expérimental.",
    },
  });

  // Incomplete evaluator (completedAt = null) to verify server blocks certificate!
  await prisma.reviewAssignment.create({
    data: {
      submissionId: jsiaSub.id,
      reviewerMemberId: jsiaEvalIncomplete.id,
      completedAt: null,
    },
  });

  const jsiaSession = await prisma.session.create({
    data: {
      eventId: finishedEvent.id,
      themeId: jsiaTheme.id,
      title: "Session Plénière IA & Santé",
      type: "ORAL",
      startTime: new Date(pastStart.getTime() + 9 * 3600000),
      endTime: new Date(pastEnd.getTime() + 12 * 3600000),
      roomCode: "R13-AMP-A",
      visioUrl: "https://meet.pui-r6.univ.dz/jsia-2026",
      chairName: president.name,
      isCompleted: true,
      publishedAt: finishedEvent.publishedAt,
    },
  });

  await prisma.sessionPresentation.create({
    data: {
      sessionId: jsiaSession.id,
      submissionId: jsiaSub.id,
      speakerMode: "IN_PERSON",
      sortOrder: 1,
    },
  });

  // Checked-in in-person participant, checked-in online participant (Arabic + accents), and ABSENT participant
  const jsiaRegPresent = await prisma.registration.create({
    data: {
      eventId: finishedEvent.id,
      userId: participantA1.id,
      fullName: "Yasmine Brahimi — ياسمين براهيمي",
      email: participantA1.email,
      affiliation: participantA1.affiliation,
      category: "STUDENT",
      attendanceMode: "IN_PERSON",
      feeAmount: 1000,
      gdprConsent: true,
      gdprConsentAt: addDays(now, -12),
      paymentStatus: "PAID",
      transactionRef: "SATIM-JSIA-001",
      idempotencyKey: `seed-jsia-present-${finishedEvent.id}`,
      paidAt: addDays(now, -10),
      checkedInAt: pastStart,
      checkedInById: atsStaff.id,
    },
  });
  const jsiaBadgeCode = `BDG-JSIA26-001`;
  const jsiaBadgeQr = generateOpaqueQrCode("BDG");
  const jsiaBadgeBuf = await generateBadgePdf({
    eventTitle: finishedEvent.title,
    eventDates: `${pastStart.toLocaleDateString("fr-FR")} - ${pastEnd.toLocaleDateString("fr-FR")}`,
    venue: finishedEvent.venue,
    participantName: jsiaRegPresent.fullName,
    affiliation: jsiaRegPresent.affiliation,
    categoryLabel: "STUDENT",
    verificationCode: jsiaBadgeCode,
    qrTargetUrl: buildVerificationUrl(jsiaBadgeQr),
  });
  await uploadBuffer(`documents/${finishedEvent.id}/${jsiaBadgeCode}.pdf`, jsiaBadgeBuf);
  await prisma.generatedDocument.create({
    data: {
      eventId: finishedEvent.id,
      type: "BADGE",
      targetName: jsiaRegPresent.fullName,
      targetEmail: jsiaRegPresent.email,
      verificationCode: jsiaBadgeCode,
      qrCode: jsiaBadgeQr,
      targetUserId: jsiaRegPresent.userId,
      holderRole: "PARTICIPANT",
      fileKey: `documents/${finishedEvent.id}/${jsiaBadgeCode}.pdf`,
      registrationId: jsiaRegPresent.id,
    },
  });

  await prisma.registration.create({
    data: {
      eventId: finishedEvent.id,
      fullName: "Mohamed Amine Benali — محمد أمين بن علي",
      email: "online.jsia@univ.dz",
      affiliation: "Université de Constantine 2",
      category: "LISTENER",
      attendanceMode: "ONLINE",
      feeAmount: 1500,
      gdprConsent: true,
      gdprConsentAt: addDays(now, -12),
      paymentStatus: "PAID",
      transactionRef: "CIB-JSIA-002",
      idempotencyKey: `seed-jsia-online-${finishedEvent.id}`,
      onlineCheckinToken: "online-jsia-2026-checked",
      onlineCheckedInAt: pastStart,
      checkedInAt: pastStart,
      paidAt: addDays(now, -10),
    },
  });

  await prisma.registration.create({
    data: {
      eventId: finishedEvent.id,
      fullName: "Karim Absent",
      email: "absent.jsia@univ.dz",
      affiliation: "Université d'Alger 1",
      category: "LISTENER",
      attendanceMode: "IN_PERSON",
      feeAmount: 2500,
      gdprConsent: true,
      gdprConsentAt: addDays(now, -12),
      paymentStatus: "PAID",
      transactionRef: "SATIM-JSIA-003",
      idempotencyKey: `seed-jsia-absent-${finishedEvent.id}`,
      paidAt: addDays(now, -10),
      checkedInAt: null,
    },
  });

  void jsiaOrgMember;
  void jsiaVolunteer;

  await prisma.auditLog.create({
    data: {
      actorId: rectoratN3.id,
      action: "EVENT_PUBLISHED",
      entityType: "Event",
      entityId: conf.id,
      afterJson: { status: "PUBLISHED", budgetCode: conf.budgetCode },
      reason: "Validation finale Rectorat (N3)",
      metadataJson: { slug: conf.slug, budgetCode: conf.budgetCode },
    },
  });

  const roleSeedSpecs = [
    { type: "BADGE" as const, name: participantA1.name, email: participantA1.email, userId: participantA1.id, role: "PARTICIPANT", prefix: "PART" },
    { type: "CERT_COMMUNICATION" as const, name: auteurExtEsi.name, email: auteurExtEsi.email, userId: auteurExtEsi.id, role: "AUTHOR", prefix: "AUTH" },
    { type: "BADGE" as const, name: invited1.name, email: invited1.email, userId: null, role: "SPEAKER", prefix: "SPK" },
    { type: "CERT_EVALUATOR" as const, name: evaluateurExt1.name, email: evaluateurExt1.email, userId: evaluateurExt1.id, role: "REVIEWER", prefix: "REV" },
    { type: "CERT_ORGANIZING" as const, name: president.name, email: president.email, userId: president.id, role: "SCIENTIFIC_COMMITTEE", prefix: "COM" },
    { type: "CERT_ORGANIZING" as const, name: tresorier.name, email: tresorier.email, userId: tresorier.id, role: "ORGANIZING_COMMITTEE", prefix: "ORG" },
    { type: "CERT_VOLUNTEER" as const, name: benevole1.name, email: benevole1.email, userId: benevole1.id, role: "VOLUNTEER", prefix: "VOL" },
    { type: "BADGE" as const, name: atsStaff.name, email: atsStaff.email, userId: atsStaff.id, role: "ATS", prefix: "ATS" },
  ];

  await prisma.generatedDocument.createMany({
    data: roleSeedSpecs.map((spec) => {
      const verificationCode = `${spec.prefix}-CIISD26-${spec.userId?.slice(-5).toUpperCase() || "EXT"}`;
      return {
        eventId: conf.id,
        type: spec.type,
        targetName: spec.name,
        targetEmail: spec.email,
        targetUserId: spec.userId,
        holderRole: spec.role,
        verificationCode,
        qrCode: generateOpaqueQrCode(spec.prefix),
        qrLanguage: "fr",
        fileKey: `documents/${conf.id}/${verificationCode}.pdf`,
      };
    }),
  });

  console.log(
    "[seed] Seed terminé : 8 facultés, calendrier rectorat, 6 salles, CIISD 2026 + 4 événements à valider, 20 comptes."
  );
}

main()
  .catch((e) => {
    console.error("[seed] Erreur:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
