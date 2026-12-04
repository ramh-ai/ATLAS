import bcrypt from "bcryptjs";
import { PrismaClient, RegistrationCategory, PaymentStatus, SubmissionStatus } from "@prisma/client";
import { generateSampleManuscriptPdf, generateReceiptPdf, generateBadgePdf } from "../src/lib/pdf";
import { uploadBuffer } from "../src/lib/storage";

const prisma = new PrismaClient();

async function main() {
  console.log("[seed] Démarrage du peuplement de la base PUI-R6...");

  const existingUsers = await prisma.user.count();
  if (existingUsers > 0) {
    console.log("[seed] Base déjà peuplée, seed ignoré (idempotent).");
    return;
  }

  const passwordHash = await bcrypt.hash("Demo2026!", 10);

  // 1. Comptes démo + utilisateurs des 3 institutions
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
  ] = await Promise.all([
    prisma.user.create({
      data: {
        email: "organisateur@univ.dz",
        passwordHash,
        name: "Pr. Nadia Benali",
        affiliation: "Université d'Alger 1",
        globalRole: "A2",
      },
    }),
    prisma.user.create({
      data: {
        email: "directeur.labo@univ.dz",
        passwordHash,
        name: "Pr. Karim Mansouri",
        affiliation: "Université d'Alger 1",
        globalRole: "N4",
      },
    }),
    prisma.user.create({
      data: {
        email: "doyen@univ.dz",
        passwordHash,
        name: "Pr. Mourad Boudiaf",
        affiliation: "Université d'Alger 1",
        globalRole: "N2",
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
      },
    }),
    prisma.user.create({
      data: {
        email: "ats@univ.dz",
        passwordHash,
        name: "Mme. Leila Ziani",
        affiliation: "Université d'Alger 1",
        globalRole: "A3",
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
      },
    }),
    prisma.user.create({
      data: {
        email: "participant@univ.dz",
        passwordHash,
        name: "Yasmine Brahimi",
        affiliation: "Université d'Alger 1",
        globalRole: "A1",
      },
    }),
  ]);

  // 2. Conférence internationale avec appel ouvert (validée N2 & N3, publiée)
  const conf = await prisma.event.create({
    data: {
      slug: "ciisd-2026",
      title: "Congrès International sur l'IA et les Systèmes Distribués (CIISD 2026)",
      titleEn: "International Conference on AI and Distributed Systems (CIISD 2026)",
      titleAr: "المؤتمر الدولي للذكاء الاصطناعي والأنظمة الموزعة 2026",
      type: "INTERNATIONAL_CONF",
      status: "PUBLISHED",
      startDate: new Date("2026-12-18T09:00:00Z"),
      endDate: new Date("2026-12-20T17:30:00Z"),
      submissionDeadline: new Date("2026-12-12T23:59:00Z"),
      venue: "Auditorium Central — Université d'Alger 1",
      roomCode: "R13-AUD-01",
      objectives:
        "Réunir chercheurs nationaux et internationaux autour des avancées récentes en intelligence artificielle fiable, architectures distribuées, cybersécurité et calcul haute performance.",
      objectivesEn:
        "Bring together national and international researchers around recent advances in trustworthy AI, distributed architectures, cybersecurity, and high-performance computing.",
      estimatedBudget: 1850000,
      allocatedBudget: 1700000,
      budgetCode: "PUI-2026-R6-042",
      resourcesAllocated: "Auditorium Central + 3 salles de ateliers + Pause-café (150 pers.)",
      reviewersPerSubmission: 2,
      callOpen: true,
      callGuidelines:
        "Format IEEE double colonne, 6 à 8 pages en PDF anonymisé (aucun nom ou affiliation dans le corps du texte).",
      feePresenter: 6000,
      feeListener: 3000,
      feeStudent: 1200,
      accommodationQuota: 40,
      submittedAt: new Date("2026-11-01T10:15:00Z"),
      publishedAt: new Date("2026-11-08T14:30:00Z"),
      organizerId: organisateur.id,
    },
  });

  // Historique de validation W1 pour CIISD 2026
  await prisma.validation.createMany({
    data: [
      {
        eventId: conf.id,
        level: "N2",
        decision: "APPROVED",
        opinion: "Thématique stratégique conforme au plan de recherche facultaire. Avis favorable.",
        authorId: doyenN2.id,
        createdAt: new Date("2026-11-04T11:20:00Z"),
      },
      {
        eventId: conf.id,
        level: "N3",
        decision: "APPROVED",
        opinion: "Budget et logistique approuvés par le Rectorat. Autorisation de publication.",
        allocatedResources: "Auditorium Central + 3 salles d'ateliers + Pause-café",
        budgetCode: "PUI-2026-R6-042",
        authorId: rectoratN3.id,
        createdAt: new Date("2026-11-08T14:30:00Z"),
      },
    ],
  });

  // 3. 4 Thèmes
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

  // 4. 6 Membres du comité scientifique (dont 2 externes)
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
        inviteAcceptedAt: new Date("2026-11-09T09:00:00Z"),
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
        inviteAcceptedAt: new Date("2026-11-09T10:00:00Z"),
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
        inviteAcceptedAt: new Date("2026-11-09T11:00:00Z"),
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
        inviteAcceptedAt: new Date("2026-11-09T12:00:00Z"),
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
        inviteAcceptedAt: new Date("2026-11-10T09:00:00Z"),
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
        inviteAcceptedAt: new Date("2026-11-10T10:00:00Z"),
      },
    }),
  ]);

  // 5. 12 Soumissions issues de 3 institutions (Université d'Alger 1, USTHB, ESI Alger)
  const submissionSpecs: Array<{
    title: string;
    themeIdx: number;
    author: typeof auteurExtEsi;
    status: SubmissionStatus;
  }> = [
    { title: "Apprentissage fédéré résilient aux attaques byzantines en santé connectée", themeIdx: 0, author: auteurExtEsi, status: "ACCEPTED" },
    { title: "Ordonnancement adaptatif de microservices sur clusters Edge hétérogènes", themeIdx: 1, author: auteurUsthb, status: "ACCEPTED" },
    { title: "Détection d'intrusions zéro-jour par transformeurs de graphes temporels", themeIdx: 2, author: auteurUniv1, status: "ACCEPTED" },
    { title: "Jumeaux numériques et réseaux LoRaWAN pour l'irrigation intelligente", themeIdx: 3, author: auteurExtEsi, status: "MINOR_REVISION" },
    { title: "Compression de modèles de langage pour terminaux embarqués basse consommation", themeIdx: 0, author: auteurUsthb, status: "UNDER_REVIEW" },
    { title: "Protocole de consensus léger pour chaînes de blocs industrielles IoT", themeIdx: 1, author: auteurUniv1, status: "UNDER_REVIEW" },
    { title: "Audit formel de contrats intelligents par exécution symbolique distribuée", themeIdx: 2, author: auteurExtEsi, status: "UNDER_REVIEW" },
    { title: "Surveillance cardiaque temps réel par fusion multimodale sur capteurs portables", themeIdx: 3, author: auteurUsthb, status: "SUBMITTED" },
    { title: "Explicabilité locale des classificateurs médicaux par graphes causaux", themeIdx: 0, author: auteurUniv1, status: "ACCEPTED" },
    { title: "Réplication géo-distribuée à cohérence causale pour bases temps réel", themeIdx: 1, author: auteurExtEsi, status: "REJECTED" },
    { title: "Chiffrement homomorphe accéléré sur FPGA pour requêtes génomiques", themeIdx: 2, author: auteurUsthb, status: "SUBMITTED" },
    { title: "Navigation autonome coopérative de drones en environnement contraint", themeIdx: 3, author: auteurUniv1, status: "SUBMITTED" },
  ];

  const evaluatorsPool = committeeMembers.filter((m) => m.role === "EVALUATOR");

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

    const sub = await prisma.submission.create({
      data: {
        eventId: conf.id,
        themeId: themes[spec.themeIdx].id,
        number: num,
        title: spec.title,
        abstract: abstractText,
        keywords: "IA, Systèmes distribués, Évaluation expérimentale, Algérie",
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
        version: 1,
        status: spec.status,
        decisionAt:
          spec.status === "ACCEPTED" || spec.status === "REJECTED" || spec.status === "MINOR_REVISION"
            ? new Date("2026-11-28T16:00:00Z")
            : null,
        decisionById:
          spec.status === "ACCEPTED" || spec.status === "REJECTED" || spec.status === "MINOR_REVISION"
            ? president.id
            : null,
        decisionComment:
          spec.status === "ACCEPTED"
            ? "Contribution solide et résultats expérimentaux convaincants."
            : spec.status === "MINOR_REVISION"
              ? "Clarifier la section méthodologie et ajouter une comparaison sur la latence."
              : spec.status === "REJECTED"
                ? "État de l'art insuffisant et protocole expérimental incomplet."
                : null,
      },
    });

    // Assigner 2 évaluateurs sans conflit d'affiliation pour les soumissions déjà en cours/décidées
    if (spec.status !== "SUBMITTED") {
      const eligible = evaluatorsPool.filter(
        (ev) => ev.affiliation.toLowerCase() !== spec.author.affiliation.toLowerCase()
      );
      const chosen = eligible.slice(0, 2);
      for (let r = 0; r < chosen.length; r++) {
        const assignment = await prisma.reviewAssignment.create({
          data: {
            submissionId: sub.id,
            reviewerMemberId: chosen[r].id,
            completedAt:
              spec.status === "ACCEPTED" || spec.status === "REJECTED" || spec.status === "MINOR_REVISION"
                ? new Date("2026-11-25T15:00:00Z")
                : null,
          },
        });

        if (spec.status === "ACCEPTED" || spec.status === "REJECTED" || spec.status === "MINOR_REVISION") {
          const base = spec.status === "ACCEPTED" ? 16.5 : spec.status === "MINOR_REVISION" ? 13.5 : 8.5;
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
              authorComment:
                spec.status === "ACCEPTED"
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

  // 6. 30 Inscrits sur les 3 catégories (PRESENTER, LISTENER, STUDENT)
  const categories: RegistrationCategory[] = ["PRESENTER", "LISTENER", "STUDENT"];
  const fees: Record<RegistrationCategory, number> = {
    PRESENTER: 6000,
    LISTENER: 3000,
    STUDENT: 1200,
  };
  const institutions = ["Université d'Alger 1", "USTHB", "ESI Alger", "Université de Béjaïa", "Université de Constantine 2"];

  for (let i = 1; i <= 30; i++) {
    const category = categories[(i - 1) % 3];
    const isMainDemoParticipant = i === 3;
    const fullName = isMainDemoParticipant ? participantA1.name : `Participant Démo ${String(i).padStart(2, "0")}`;
    const email = isMainDemoParticipant ? participantA1.email : `inscrit.${i}@univ-alger.dz`;
    const affiliation = isMainDemoParticipant ? participantA1.affiliation : institutions[i % institutions.length];
    const paymentStatus: PaymentStatus = i <= 22 ? "PAID" : i <= 27 ? "PENDING" : "FAILED";
    const txRef = paymentStatus === "PAID" ? `SATIM-2026-${String(1000 + i)}` : null;
    const paidAt = paymentStatus === "PAID" ? new Date(`2026-11-${String((i % 20) + 10).padStart(2, "0")}T10:30:00Z`) : null;
    const checkedInAt = paymentStatus === "PAID" && i <= 8 ? new Date("2026-12-01T08:45:00Z") : null;

    const reg = await prisma.registration.create({
      data: {
        eventId: conf.id,
        userId: isMainDemoParticipant ? participantA1.id : null,
        fullName,
        email,
        affiliation,
        category,
        feeAmount: fees[category],
        paymentStatus,
        transactionRef: txRef,
        idempotencyKey: `seed-reg-${conf.id}-${i}`,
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
          amount: fees[category],
          status: "SUCCEEDED",
          externalRef: txRef,
          idempotencyKey: `seed-tx-${conf.id}-${i}`,
        },
      });

      // Générer reçu + badge pour les 5 premiers inscrits payés
      if (i <= 5) {
        const receiptCode = `REC-CIISD26-${String(i).padStart(3, "0")}`;
        const badgeCode = `BDG-CIISD26-${String(i).padStart(3, "0")}`;
        const recBuf = await generateReceiptPdf({
          eventTitle: conf.title,
          participantName: fullName,
          participantEmail: email,
          categoryLabel: category,
          amount: fees[category],
          transactionRef: txRef,
          paidAt,
          verificationCode: receiptCode,
        });
        const recKey = `documents/${conf.id}/${receiptCode}.pdf`;
        await uploadBuffer(recKey, recBuf);

        const bdgBuf = await generateBadgePdf({
          eventTitle: conf.title,
          eventDates: "18-20 Déc. 2026",
          venue: conf.venue,
          participantName: fullName,
          affiliation,
          categoryLabel: category,
          verificationCode: badgeCode,
          qrTargetUrl: `${process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"}/verify/${badgeCode}`,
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
              fileKey: recKey,
              registrationId: reg.id,
            },
            {
              eventId: conf.id,
              type: "BADGE",
              targetName: fullName,
              targetEmail: email,
              verificationCode: badgeCode,
              fileKey: bdgKey,
              registrationId: reg.id,
            },
          ],
        });
      }
    }
  }

  await prisma.auditLog.create({
    data: {
      actorId: rectoratN3.id,
      action: "EVENT_PUBLISHED",
      entityType: "Event",
      entityId: conf.id,
      metadataJson: { slug: conf.slug, budgetCode: conf.budgetCode },
    },
  });

  console.log("[seed] Seed terminé : 1 conférence ouverte, 4 thèmes, 6 membres comité, 12 soumissions, 30 inscrits, 16 comptes.");
}

main()
  .catch((e) => {
    console.error("[seed] Erreur:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
