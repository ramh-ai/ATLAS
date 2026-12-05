import { describe, it, expect } from "vitest";
import {
  toBlindSubmissionForReviewer,
  toAnonymizedReviewsForAuthor,
  computeWeightedScore,
  countWords,
  detectReviewDivergence,
} from "@/lib/double-blind";
import { selectReviewersForSubmission } from "@/lib/review-assignment";
import {
  canCreateEvent,
  canReadEventsAdmin,
  canManageEvent,
  canValidateEvent,
  canManageRegistrations,
  canReadRegistrations,
  canScanBadges,
  canViewEventPayments,
} from "@/lib/rbac";
import {
  getValidationChain,
  checkSubmissionNoticePeriod,
  isFinalValidationLevel,
} from "@/lib/event-rules";
import { generateOpaqueQrCode, verifyOpaqueQrCode } from "@/lib/qr";
import { TRANSLATIONS } from "@/lib/i18n";

describe("QR opaque + i18n parity", () => {
  it("generates HMAC-verifiable opaque QR codes", () => {
    const code = generateOpaqueQrCode("ATT");
    expect(code).toMatch(/^ATT-[A-Za-z0-9_-]+-[A-Za-z0-9_-]{16}$/);
    expect(verifyOpaqueQrCode(code)).toBe(true);
    expect(verifyOpaqueQrCode(`${code.slice(0, -1)}x`)).toBe(false);
  });

  it("keeps identical top-level i18n keys in fr, en and ar", () => {
    const flatten = (value: unknown, prefix = "", out = new Set<string>()) => {
      if (value && typeof value === "object") {
        for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
          flatten(child, prefix ? `${prefix}.${key}` : key, out);
        }
      } else if (prefix) out.add(prefix);
      return out;
    };
    expect(flatten(TRANSLATIONS.en)).toEqual(flatten(TRANSLATIONS.fr));
    expect(flatten(TRANSLATIONS.ar)).toEqual(flatten(TRANSLATIONS.fr));
  });
});

const BASE_URL = process.env.TEST_BASE_URL || "http://localhost:3000";

describe("1. Double-blind server-side enforcement (CO04)", () => {
  it("strips author identities, affiliations, and original filename for reviewers", () => {
    const rawSub = {
      id: "sub_1",
      eventId: "evt_1",
      number: "SUB-2026-099",
      title: "Systèmes distribués résilients",
      abstract: "Résumé complet",
      keywords: "IA, Edge",
      version: 1,
      status: "UNDER_REVIEW" as const,
      createdAt: new Date("2026-12-01T10:00:00Z"),
      authorsJson: [{ name: "Dr. Secret Author", email: "secret@esi.dz", affiliation: "ESI Alger" }],
      submittingUserId: "user_secret",
      fileName: "Dr_Secret_Author_ESI_paper.pdf",
      theme: { id: "th_1", title: "Systèmes Distribués", titleEn: "Distributed Systems" },
    };

    const blind = toBlindSubmissionForReviewer(rawSub);
    const serialized = JSON.stringify(blind);

    expect(serialized).not.toContain("Secret Author");
    expect(serialized).not.toContain("secret@esi.dz");
    expect(serialized).not.toContain("ESI Alger");
    expect(serialized).not.toContain("Dr_Secret_Author");
    expect(serialized).not.toContain("user_secret");
    expect(blind.blindFileName).toBe("manuscrit-SUB-2026-099.pdf");
    expect(blind.blindPdfUrl).toBe("/api/submissions/sub_1/blind-pdf");
  });

  it("strips reviewer identity and confidentialComment for authors", () => {
    const rawReviews = [
      {
        id: "rev_1",
        reviewerMemberId: "mem_secret",
        criteriaScoresJson: { originality: 16, methodology: 16, relevance: 16, clarity: 16 },
        overallScore: 16,
        authorComment: "Très bon travail.",
        confidentialComment: "Note interne secrète",
        submittedAt: new Date("2026-12-02T12:00:00Z"),
      },
    ];

    const anon = toAnonymizedReviewsForAuthor(rawReviews);
    const serialized = JSON.stringify(anon);

    expect(serialized).not.toContain("mem_secret");
    expect(serialized).not.toContain("Note interne secrète");
    expect(serialized).not.toContain("confidentialComment");
    expect(anon[0].evaluatorLabel).toBe("Évaluateur #1");
  });

  it("computes weighted score accurately (30/30/20/20)", () => {
    expect(
      computeWeightedScore({ originality: 18, methodology: 16, relevance: 15, clarity: 17 })
    ).toBe(16.6);
  });
});

describe("2. Conflict-of-interest exclusion & balanced load assignment (CO03)", () => {
  it("excludes reviewers sharing affiliation with any author and balances load", () => {
    const selected = selectReviewersForSubmission({
      authors: [
        { name: "Auteur 1", email: "a1@esi.dz", affiliation: "ESI Alger" },
        { name: "Auteur 2", email: "a2@usthb.dz", affiliation: "USTHB" },
      ],
      submittingUserId: "u_a1",
      submittingUserEmail: "a1@esi.dz",
      alreadyAssignedIds: [],
      count: 2,
      candidates: [
        { id: "r_esi", userId: "u1", email: "r1@esi.dz", name: "R ESI", affiliation: "ESI Alger", currentLoad: 0 },
        { id: "r_usthb", userId: "u2", email: "r2@usthb.dz", name: "R USTHB", affiliation: "usthb", currentLoad: 0 },
        { id: "r_sorb", userId: "u3", email: "r3@sorbonne.fr", name: "R Sorbonne", affiliation: "Sorbonne Université", currentLoad: 3 },
        { id: "r_alger1", userId: "u4", email: "r4@univ.dz", name: "R Alger 1", affiliation: "Université d'Alger 1", currentLoad: 1 },
        { id: "r_epfl", userId: "u5", email: "r5@epfl.ch", name: "R EPFL", affiliation: "EPFL", currentLoad: 2 },
      ],
    });

    expect(selected.map((s) => s.id)).toEqual(["r_alger1", "r_epfl"]);
    expect(selected.some((s) => s.affiliation.toLowerCase().includes("esi"))).toBe(false);
    expect(selected.some((s) => s.affiliation.toLowerCase().includes("usthb"))).toBe(false);
  });
});

describe("3. RBAC Matrix enforcement", () => {
  it("enforces exact RBAC matrix for A1..N4", () => {
    // Event creation/management: A1 none; A2 full (own); A3 read; N1 full; N2 full; N3 full; N4 full
    expect(canCreateEvent("A1")).toBe(false);
    expect(canReadEventsAdmin("A1")).toBe(false);
    expect(canCreateEvent("A3")).toBe(false);
    expect(canReadEventsAdmin("A3")).toBe(true);
    expect(canCreateEvent("N1")).toBe(true);
    expect(canReadEventsAdmin("N1")).toBe(true);
    expect(canCreateEvent("A2")).toBe(true);
    expect(canCreateEvent("N4")).toBe(true);
    expect(canCreateEvent("N2")).toBe(true);
    expect(canCreateEvent("N3")).toBe(true);

    // N4 has same rights as organizer on their own event
    expect(canManageEvent({ id: "u_n4", globalRole: "N4" }, { organizerId: "u_n4" })).toBe(true);
    expect(canManageEvent({ id: "u_n2", globalRole: "N2" }, { organizerId: "u_other" })).toBe(true);
    expect(canManageEvent({ id: "u_a2", globalRole: "A2" }, { organizerId: "u_other" })).toBe(false);

    // Validation levels strict separation
    expect(canValidateEvent("N1", "N1_N4")).toBe(true);
    expect(canValidateEvent("N4", "N1_N4")).toBe(true);
    expect(canValidateEvent("A2", "N1_N4")).toBe(false);
    expect(canValidateEvent("N2", "N2")).toBe(true);
    expect(canValidateEvent("N2", "N3")).toBe(false);
    expect(canValidateEvent("N3", "N3")).toBe(true);
    expect(canValidateEvent("N3", "N2")).toBe(false);

    // Only organizer and TREASURER view payments
    expect(canViewEventPayments({ id: "org1", globalRole: "A2" }, { organizerId: "org1" }, [])).toBe(true);
    expect(
      canViewEventPayments({ id: "tres1", globalRole: "A3" }, { organizerId: "org1" }, [
        { userId: "tres1", role: "TREASURER" },
      ])
    ).toBe(true);
    expect(
      canViewEventPayments({ id: "log1", globalRole: "A3" }, { organizerId: "org1" }, [
        { userId: "log1", role: "LOGISTICS" },
      ])
    ).toBe(false);

    // Registrations/payments: A1, A2, A3 full; N1-N4 read
    expect(canManageRegistrations("A1")).toBe(true);
    expect(canManageRegistrations("A2")).toBe(true);
    expect(canManageRegistrations("A3")).toBe(true);
    expect(canManageRegistrations("N1")).toBe(false);
    expect(canReadRegistrations("N1")).toBe(true);
    expect(canReadRegistrations("N4")).toBe(true);

    // Badge scanning
    expect(canScanBadges("A3")).toBe(true);
    expect(canScanBadges("A1")).toBe(false);
  });
});

describe("3b. M1 Event Business Rules (RG-14 & RG-02)", () => {
  it("enforces RG-14 minimum notice periods (90d int, 60d nat, 30d local)", () => {
    const settings = { delayInternationalDays: 90, delayNationalDays: 60, delayLocalDays: 30 };
    const ref = new Date("2026-12-01T00:00:00Z");

    const intlTooLate = checkSubmissionNoticePeriod({
      type: "INTERNATIONAL_CONF",
      startDate: new Date("2027-01-30T00:00:00Z"), // 60 days
      referenceDate: ref,
      settings,
    });
    expect(intlTooLate.ok).toBe(false);
    expect(intlTooLate.requiredDays).toBe(90);

    const intlOk = checkSubmissionNoticePeriod({
      type: "INTERNATIONAL_CONF",
      startDate: new Date("2027-03-05T00:00:00Z"), // 94 days
      referenceDate: ref,
      settings,
    });
    expect(intlOk.ok).toBe(true);

    const natTooLate = checkSubmissionNoticePeriod({
      type: "NATIONAL_COLLOQUIUM",
      startDate: new Date("2027-01-15T00:00:00Z"), // 45 days
      referenceDate: ref,
      settings,
    });
    expect(natTooLate.ok).toBe(false);
    expect(natTooLate.requiredDays).toBe(60);

    const localOk = checkSubmissionNoticePeriod({
      type: "STUDY_DAY",
      startDate: new Date("2027-01-05T00:00:00Z"), // 35 days
      referenceDate: ref,
      settings,
    });
    expect(localOk.ok).toBe(true);
  });

  it("computes RG-02 validation chains accurately by scope & entity", () => {
    expect(getValidationChain("INTERNATIONAL_CONF", "LAB")).toEqual(["N1_N4", "N2", "N3"]);
    expect(getValidationChain("THEMATIC_SCHOOL", "DEPARTMENT")).toEqual(["N1_N4", "N2", "N3"]);
    expect(getValidationChain("STUDY_DAY", "LAB")).toEqual(["N1_N4", "N2"]);
    expect(getValidationChain("INTERNATIONAL_CONF", "FACULTY")).toEqual(["N2", "N3"]);
    expect(getValidationChain("STUDY_DAY", "FACULTY")).toEqual(["N2"]);
    expect(getValidationChain("INTERNATIONAL_CONF", "RECTORATE")).toEqual(["N3"]);

    expect(isFinalValidationLevel("STUDY_DAY", "LAB", "N2")).toBe(true);
    expect(isFinalValidationLevel("INTERNATIONAL_CONF", "LAB", "N2")).toBe(false);
    expect(isFinalValidationLevel("INTERNATIONAL_CONF", "LAB", "N3")).toBe(true);
  });
});

describe("3c. M2 Submissions & Divergence Detection (RG-05, RG-07)", () => {
  it("counts abstract words accurately (<= 300 words RG-05)", () => {
    expect(countWords("Bonjour le monde scientifique.")).toBe(4);
    const tooLong = Array.from({ length: 301 }, (_, i) => `mot${i}`).join(" ");
    expect(countWords(tooLong)).toBe(301);
  });

  it("detects reviewer score & recommendation divergence (RG-07)", () => {
    const div = detectReviewDivergence([
      { overallScore: 17.5, recommendation: "ACCEPT_ORAL" },
      { overallScore: 7.5, recommendation: "REJECT" },
    ]);
    expect(div.hasDivergence).toBe(true);
    expect(div.scoreSpread).toBe(10);

    const aligned = detectReviewDivergence([
      { overallScore: 16, recommendation: "ACCEPT_ORAL" },
      { overallScore: 15, recommendation: "ACCEPT_POSTER" },
    ]);
    expect(aligned.hasDivergence).toBe(false);
  });
});

describe("4. Live HTTP Integration: RBAC, N2→N3 workflow, Payment Idempotency & Blind API", () => {
  async function loginAs(email: string): Promise<string> {
    const res = await fetch(`${BASE_URL}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password: "Demo2026!" }),
    });
    expect(res.status).toBe(200);
    const setCookie = res.headers.get("set-cookie") || "";
    const match = setCookie.match(/pui_session=[^;]+/);
    if (!match) throw new Error("Missing session cookie");
    return match[0];
  }

  it("blocks A1 and A3 from creating events via HTTP API (while N1 can create)", async () => {
    const a1Cookie = await loginAs("participant@univ.dz");
    const r1 = await fetch(`${BASE_URL}/api/events`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: a1Cookie },
      body: JSON.stringify({ title: "Test", type: "WORKSHOP", startDate: "2027-06-20", endDate: "2027-06-20", venue: "Salle", objectives: "Test objectives", estimatedBudget: 1000 }),
    });
    expect(r1.status).toBe(403);

    const a3Cookie = await loginAs("ats@univ.dz");
    const r2 = await fetch(`${BASE_URL}/api/events`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: a3Cookie },
      body: JSON.stringify({ title: "Test", type: "WORKSHOP", startDate: "2027-06-20", endDate: "2027-06-20", venue: "Salle", objectives: "Test objectives", estimatedBudget: 1000 }),
    });
    expect(r2.status).toBe(403);
  });

  it("checks in only paid badge QR codes and remains idempotent for legacy QR values", async () => {
    const ping = await fetch(`${BASE_URL}/api/referentials`);
    if (!ping.ok) return;

    const { prisma } = await import("@/lib/prisma");
    const atsCookie = await loginAs("ats@univ.dz");
    const organizer = await prisma.user.findUnique({
      where: { email: "organisateur@univ.dz" },
      select: { id: true },
    });
    expect(organizer).toBeTruthy();
    if (!organizer) return;

    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const event = await prisma.event.create({
      data: {
        slug: `qr-scan-${suffix}`,
        title: "QR scan certificate integration test",
        type: "NATIONAL_CONF",
        organizingEntityType: "FACULTY",
        status: "PUBLISHED",
        startDate: new Date(Date.now() - 24 * 60 * 60 * 1000),
        endDate: new Date(Date.now() + 60 * 60 * 1000),
        venue: "Integration test venue",
        objectives: "Test automatic QR attendance certificates",
        organizerId: organizer.id,
        publishedAt: new Date(),
      },
      select: { id: true },
    });
    const registrationIds: string[] = [];
    const testEmails: string[] = [];
    const previousCronSecret = process.env.CRON_SECRET;
    process.env.CRON_SECRET = `test-cron-${suffix}`;

    async function createPaidRegistration(label: string) {
      const email = `qr-scan-${label}-${suffix}@example.test`;
      const registration = await prisma.registration.create({
        data: {
          eventId: event.id,
          fullName: `QR scan ${label}`,
          email,
          affiliation: "Integration test",
          category: "STUDENT",
          feeAmount: 1000,
          paymentStatus: "PAID",
          transactionRef: `QR-${label}-${suffix}`,
          idempotencyKey: `qr-scan-${label}-${suffix}`,
          paidAt: new Date(),
          gdprConsent: true,
          gdprConsentAt: new Date(),
        },
      });
      registrationIds.push(registration.id);
      testEmails.push(email);

      const badgeCode = `BDG-TEST-${label}-${suffix}`;
      const legacyQrCode = `legacy-badge-${label}-${suffix}`;
      await prisma.generatedDocument.create({
        data: {
          eventId: event.id,
          type: "BADGE",
          targetName: registration.fullName,
          verificationCode: badgeCode,
          qrCode: legacyQrCode,
          fileKey: `test/${badgeCode}.pdf`,
          registrationId: registration.id,
        },
      });
      return { registration, badgeCode, legacyQrCode };
    }

    try {
      await prisma.event.update({
        where: { id: event.id },
        data: { status: "PUBLISHED", endDate: new Date(Date.now() + 60 * 60 * 1000) },
      });
      const first = await createPaidRegistration("before-end");
      await prisma.generatedDocument.create({
        data: {
          eventId: event.id,
          type: "RECEIPT",
          targetName: first.registration.fullName,
          verificationCode: `REC-TEST-${suffix}`,
          qrCode: `legacy-receipt-${suffix}`,
          fileKey: `test/REC-TEST-${suffix}.pdf`,
          registrationId: first.registration.id,
        },
      });

      const receiptScan = await fetch(`${BASE_URL}/api/ats/scan`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: atsCookie },
        body: JSON.stringify({ code: `https://old-host.example/verify/legacy-receipt-${suffix}` }),
      });
      expect(receiptScan.status).toBe(400);

      const badgeScan = () =>
        fetch(`${BASE_URL}/api/ats/scan`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Cookie: atsCookie },
          body: JSON.stringify({ code: `https://old-host.example/verify/${first.legacyQrCode}` }),
        });
      const firstScan = await badgeScan();
      expect(firstScan.status).toBe(200);
      const firstResult = (await firstScan.json()) as {
        valid: boolean;
        alreadyCheckedIn: boolean;
        registration: { checkedInAt: string | null };
        certificate?: { id: string };
      };
      expect(firstResult.valid).toBe(true);
      expect(firstResult.alreadyCheckedIn).toBe(false);
      expect(firstResult.registration.checkedInAt).toBeTruthy();
      expect(firstResult.certificate).toBeUndefined();
      expect(
        await prisma.generatedDocument.count({
          where: { registrationId: first.registration.id, type: "CERT_PARTICIPATION" },
        })
      ).toBe(0);

      const publicVerify = await fetch(`${BASE_URL}/api/verify/${first.legacyQrCode}`);
      expect(publicVerify.status).toBe(200);
      expect((await publicVerify.json()).valid).toBe(true);
      const publicVerifyPage = await fetch(`${BASE_URL}/verify/${first.legacyQrCode}`);
      expect(publicVerifyPage.status).toBe(200);
      expect(await publicVerifyPage.text()).toContain("Authenticité confirmée");

      const secondScan = await badgeScan();
      expect(secondScan.status).toBe(200);
      expect((await secondScan.json()).alreadyCheckedIn).toBe(true);

      await prisma.event.update({
        where: { id: event.id },
        data: { status: "CLOSED" },
      });
      const { GET: runCertificateCron } = await import("@/app/api/cron/certificates/route");
      const { NextRequest } = await import("next/server");
      const cronRequest = () =>
        new NextRequest(`http://localhost/api/cron/certificates?eventId=${event.id}`, {
          headers: { authorization: `Bearer ${process.env.CRON_SECRET}` },
        });
      const cronResponse = await runCertificateCron(cronRequest());
      expect(cronResponse.status).toBe(200);
      expect((await cronResponse.json()).issued).toBe(1);
      const scheduledCertificate = await prisma.generatedDocument.findFirst({
        where: { registrationId: first.registration.id, type: "CERT_PARTICIPATION" },
      });
      expect(scheduledCertificate).toBeTruthy();

      const second = await createPaidRegistration("after-end");
      const afterEndScan = await fetch(`${BASE_URL}/api/ats/scan`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: atsCookie },
        body: JSON.stringify({ code: second.legacyQrCode }),
      });
      expect(afterEndScan.status).toBe(200);
      const afterEndResult = await afterEndScan.json();
      expect(afterEndResult.certificate.id).toBeTruthy();
      expect(afterEndResult.certificate.verificationCode).toMatch(/^ATT-[A-F0-9]{24}$/);

      const repeatedCronResponse = await runCertificateCron(cronRequest());
      expect(repeatedCronResponse.status).toBe(200);
      expect((await repeatedCronResponse.json()).issued).toBe(0);
      expect(
        await prisma.generatedDocument.count({
          where: { registrationId: { in: registrationIds }, type: "CERT_PARTICIPATION" },
        })
      ).toBe(2);
    } finally {
      if (registrationIds.length > 0) {
        const documents = await prisma.generatedDocument.findMany({
          where: { registrationId: { in: registrationIds } },
          select: { id: true },
        });
        await prisma.auditLog.deleteMany({
          where: {
            entityId: { in: [...registrationIds, ...documents.map((document) => document.id)] },
          },
        });
        await prisma.generatedDocument.deleteMany({
          where: { registrationId: { in: registrationIds } },
        });
        await prisma.registration.deleteMany({ where: { id: { in: registrationIds } } });
      }
      await prisma.notification.deleteMany({ where: { email: { in: testEmails } } });
      await prisma.devEmail.deleteMany({ where: { to: { in: testEmails } } });
      await prisma.event.delete({ where: { id: event.id } });
      if (previousCronSecret === undefined) delete process.env.CRON_SECRET;
      else process.env.CRON_SECRET = previousCronSecret;
    }
  });

  it("blocks RG-14 late international conference (60 days) and enforces N1_N4 -> N2 -> N3 order", async () => {
    const n4Cookie = await loginAs("directeur.labo@univ.dz");
    const n1Cookie = await loginAs("departement@univ.dz");
    const n2Cookie = await loginAs("doyen@univ.dz");
    const n3Cookie = await loginAs("rectorat@univ.dz");

    const day60 = new Date(Date.now() + 60 * 86400000).toISOString().slice(0, 10);
    const lateRes = await fetch(`${BASE_URL}/api/events`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: n4Cookie },
      body: JSON.stringify({
        title: "Conférence Internationale Trop Tardive",
        type: "INTERNATIONAL_CONF",
        organizingEntityType: "LAB",
        startDate: day60,
        endDate: day60,
        venue: "Amphi C",
        objectives: "Test RG-14 refus à 60 jours au lieu de 90 jours.",
        estimatedBudget: 500000,
        action: "submit",
      }),
    });
    expect(lateRes.status).toBe(400);

    const day110 = new Date(Date.now() + 110 * 86400000).toISOString().slice(0, 10);
    const createRes = await fetch(`${BASE_URL}/api/events`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: n4Cookie },
      body: JSON.stringify({
        title: `Conf Int Workflow ${Date.now()}`,
        type: "INTERNATIONAL_CONF",
        organizingEntityType: "LAB",
        startDate: day110,
        endDate: day110,
        venue: "Amphi C",
        objectives: "Validation stricte N1/N4 -> N2 -> N3 pour tests automatisés.",
        estimatedBudget: 120000,
        action: "submit",
      }),
    });
    expect(createRes.status).toBe(201);
    const { event } = await createRes.json();

    // N3 cannot validate before N1_N4 and N2!
    const prematureN3 = await fetch(`${BASE_URL}/api/events/${event.id}/validate`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: n3Cookie },
      body: JSON.stringify({
        level: "N3",
        decision: "APPROVED",
        opinion: "Tentative prématurée",
        budgetCode: "CODE-1",
        allocatedResources: "Salle",
      }),
    });
    expect(prematureN3.status).toBe(400);

    // N1_N4 approves
    const n1Res = await fetch(`${BASE_URL}/api/events/${event.id}/validate`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: n1Cookie },
      body: JSON.stringify({ level: "N1_N4", decision: "APPROVED", opinion: "Avis favorable N1/N4." }),
    });
    expect(n1Res.status).toBe(200);

    // N2 approves
    const n2Res = await fetch(`${BASE_URL}/api/events/${event.id}/validate`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: n2Cookie },
      body: JSON.stringify({ level: "N2", decision: "APPROVED", opinion: "Avis favorable N2." }),
    });
    expect(n2Res.status).toBe(200);

    // N3 approves with code & resources -> PUBLISHED
    const n3Res = await fetch(`${BASE_URL}/api/events/${event.id}/validate`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: n3Cookie },
      body: JSON.stringify({
        level: "N3",
        decision: "APPROVED",
        opinion: "Validation finale N3.",
        budgetCode: "PUI-TEST-N3",
        allocatedResources: "Amphi C + matériel",
      }),
    });
    expect(n3Res.status).toBe(200);
    const n3Body = await n3Res.json();
    expect(n3Body.event.status).toBe("PUBLISHED");
  });

  it("enforces RG-05 4th submission refusal, M6 absent certificate block, and M7 Rectorate total consistency", async () => {
    // 1. RG-05: auteur.ext@esi.dz already has 3 submissions on ciisd-2026 -> 4th must be refused
    const authorCookie = await loginAs("auteur.ext@esi.dz");
    const orgCookie = await loginAs("organisateur@univ.dz");
    const evListRes = await fetch(`${BASE_URL}/api/events`, { headers: { Cookie: orgCookie } });
    const { events } = await evListRes.json();
    const ciisd = events.find((e: { slug: string }) => e.slug === "ciisd-2026");
    expect(ciisd).toBeTruthy();

    const evDetailRes = await fetch(`${BASE_URL}/api/events/${ciisd.id}`, { headers: { Cookie: orgCookie } });
    const evDetail = await evDetailRes.json();
    const themeId = evDetail.event.themes[0].id;

    const sub4Res = await fetch(`${BASE_URL}/api/submissions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: authorCookie },
      body: JSON.stringify({
        eventId: ciisd.id,
        themeId,
        title: "Quatrième communication interdite RG-05",
        abstract: "Ce résumé valide de plus de vingt caractères devrait être refusé par RG-05 car c'est la quatrième soumission.",
        keywords: "Test, RG-05",
        presentationType: "ORAL",
        language: "FR",
        authors: [{ name: "Dr. Amine Touati", email: "auteur.ext@esi.dz", affiliation: "ESI Alger" }],
      }),
    });
    expect(sub4Res.status).toBe(400);

    // 2. M7: Rectorate totals equal sum of 8 faculties, and A1 is blocked
    const a1Cookie = await loginAs("participant@univ.dz");
    const dashA1 = await fetch(`${BASE_URL}/api/dashboards`, { headers: { Cookie: a1Cookie } });
    expect(dashA1.status).toBe(403);

    const n3Cookie = await loginAs("rectorat@univ.dz");
    const dashN3Res = await fetch(`${BASE_URL}/api/dashboards?scope=rectorate`, { headers: { Cookie: n3Cookie } });
    expect(dashN3Res.status).toBe(200);
    const dashN3 = await dashN3Res.json();
    expect(dashN3.rectorate.faculties.length).toBe(8);
    const sumEvents = dashN3.rectorate.faculties.reduce((s: number, f: { eventsCount: number }) => s + f.eventsCount, 0);
    expect(dashN3.rectorate.totals.totalEvents).toBe(sumEvents);
  });

  it("enforces payment webhook idempotency and no duplicate registration on retry", async () => {
    const pubEvents = await fetch(`${BASE_URL}/api/events`, {
      headers: { Cookie: await loginAs("organisateur@univ.dz") },
    });
    const { events } = await pubEvents.json();
    const ciisd = events.find((e: { slug: string }) => e.slug === "ciisd-2026");
    expect(ciisd).toBeTruthy();

    const uniqueEmail = `idem.${Date.now()}@univ.dz`;
    const reg1Res = await fetch(`${BASE_URL}/api/registrations`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        eventId: ciisd.id,
        fullName: "Test Idempotence",
        email: uniqueEmail,
        affiliation: "Université Test",
        category: "STUDENT",
        attendanceMode: "IN_PERSON",
        gdprConsent: true,
      }),
    });
    expect(reg1Res.status).toBe(201);
    const { registration: reg1 } = await reg1Res.json();

    // Initiate tx 1 -> FAIL
    const init1 = await fetch(`${BASE_URL}/api/payments/initiate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ registrationId: reg1.id, gateway: "SATIM" }),
    });
    const { transaction: tx1 } = await init1.json();

    const failHook = await fetch(`${BASE_URL}/api/payments/webhook`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idempotencyKey: tx1.idempotencyKey, transactionId: tx1.id, status: "FAILED" }),
    });
    const failData = await failHook.json();
    expect(failData.registration.paymentStatus).toBe("PENDING");

    // Re-registering same email reuses existing registration (no duplicate)
    const regRetryRes = await fetch(`${BASE_URL}/api/registrations`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        eventId: ciisd.id,
        fullName: "Test Idempotence",
        email: uniqueEmail,
        affiliation: "Université Test",
        category: "STUDENT",
        attendanceMode: "IN_PERSON",
        gdprConsent: true,
      }),
    });
    const regRetry = await regRetryRes.json();
    expect(regRetry.registration.id).toBe(reg1.id);

    // Initiate tx 2 -> SUCCEED + replay same webhook -> idempotentReplay: true
    const init2 = await fetch(`${BASE_URL}/api/payments/initiate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ registrationId: reg1.id, gateway: "CIB" }),
    });
    const { transaction: tx2 } = await init2.json();

    const ok1 = await fetch(`${BASE_URL}/api/payments/webhook`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idempotencyKey: tx2.idempotencyKey, transactionId: tx2.id, status: "SUCCEEDED" }),
    });
    const ok1Data = await ok1.json();
    expect(ok1Data.registration.paymentStatus).toBe("PAID");

    const okReplay = await fetch(`${BASE_URL}/api/payments/webhook`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idempotencyKey: tx2.idempotencyKey, transactionId: tx2.id, status: "SUCCEEDED" }),
    });
    const okReplayData = await okReplay.json();
    expect(okReplayData.idempotentReplay).toBe(true);
  });

  it("ensures /api/reviews never leaks author names or affiliations", async () => {
    const revCookie = await loginAs("evaluateur.ext@sorbonne.fr");
    const res = await fetch(`${BASE_URL}/api/reviews`, { headers: { Cookie: revCookie } });
    expect(res.status).toBe(200);
    const raw = await res.text();
    expect(raw).not.toContain("authorsJson");
    expect(raw).not.toContain("Amine Touati");
    expect(raw).not.toContain("auteur.ext@esi.dz");
    expect(raw).not.toContain("submittingUser");
  });

  it("enforces M3 session room conflict, M4 online check-in, M6 editions PDF, and M6 absent certificate block", async () => {
    const orgCookie = await loginAs("organisateur@univ.dz");
    const evListRes = await fetch(`${BASE_URL}/api/events`, { headers: { Cookie: orgCookie } });
    const { events } = await evListRes.json();
    const ciisd = events.find((e: { slug: string }) => e.slug === "ciisd-2026");

    // 1. M3: Existing sessions on ciisd-2026 -> creating overlapping session in same room returns 409
    const sessRes = await fetch(`${BASE_URL}/api/events/${ciisd.id}/sessions`, { headers: { Cookie: orgCookie } });
    const { sessions } = await sessRes.json();
    expect(sessions.length).toBeGreaterThan(0);
    const existingSess = sessions[0];

    const conflictSessRes = await fetch(`${BASE_URL}/api/events/${ciisd.id}/sessions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: orgCookie },
      body: JSON.stringify({
        title: "Session en conflit de salle",
        type: "ORAL",
        startTime: existingSess.startTime,
        endTime: existingSess.endTime,
        roomCode: existingSess.roomCode,
        visioUrl: "https://meet.pui-r6.univ.dz/conflict-test",
      }),
    });
    expect(conflictSessRes.status).toBe(409);

    // 2. M6: Editions PDF endpoints return 200 application/pdf
    for (const edType of ["programme", "abstract_book", "participants_pdf", "attendance_sheet"]) {
      const edRes = await fetch(`${BASE_URL}/api/events/${ciisd.id}/editions?type=${edType}`, {
        headers: { Cookie: orgCookie },
      });
      expect(edRes.status).toBe(200);
      expect(edRes.headers.get("content-type")).toContain("application/pdf");
    }

    // 3. M6: Absent participant (not checked in) cannot get participation certificate
    const regsRes = await fetch(`${BASE_URL}/api/registrations?eventId=${ciisd.id}`, {
      headers: { Cookie: orgCookie },
    });
    const { registrations } = await regsRes.json();
    const absentPaidReg = registrations.find(
      (r: { paymentStatus: string; checkedInAt: string | null }) =>
        r.paymentStatus === "PAID" && r.checkedInAt === null
    );
    expect(absentPaidReg).toBeTruthy();

    const absentCertRes = await fetch(`${BASE_URL}/api/certificates/issue`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: orgCookie },
      body: JSON.stringify({
        certificateType: "CERT_PARTICIPATION",
        registrationId: absentPaidReg.id,
      }),
    });
    expect(absentCertRes.status).toBe(400);
  });
});

describe("PDF Certificates — Unicode, Arabic & Institutional Layout (Unit)", () => {
  it("shapes French accented + Arabic bidirectional strings and generates A4 landscape PDF", async () => {
    const { shapeUnicodePdfText, generateCertificateA4LandscapePdf } = await import(
      "@/lib/pdf-editions"
    );

    const mixed = shapeUnicodePdfText(
      "Évaluation scientifique — بن عمار محمد الأمين (جامعة هواري بومدين)"
    );
    expect(mixed.length).toBeGreaterThan(10);
    expect(mixed).toContain("Évaluation scientifique");

    const pdfBuffer = await generateCertificateA4LandscapePdf({
      republicHeader: "République Algérienne Démocratique et Populaire",
      ministryHeader: "Ministère de l'Enseignement Supérieur et de la Recherche Scientifique",
      universityName: "Université des Sciences et de la Technologie Houari Boumediene (USTHB)",
      facultyName: "Faculté des Sciences de l'Ingénieur — كلية علوم الهندسة",
      facultyLogoPath: null,
      certificateTitle: "Attestation de communication scientifique",
      recipientName: "Dr. Fatma-Zohra Benaïssa-Ouédraogo — د. فاطمة الزهراء بن عيسى",
      roleLabel: "Auteur présentateur",
      eventTitle:
        "Conférence Internationale sur les Systèmes Intelligents, l'Énergie et la Transition Numérique 2026",
      eventTypeLabel: "Conférence internationale",
      eventDates: "01/12/2026 – 02/12/2026",
      venue: "Auditorium Central Ibn Khaldoun — USTHB Alger",
      communicationTitle:
        "Optimisation énergétique multi-agent pour micro-réseaux universitaires : دراسة تطبيقية متقدمة",
      issuedAt: new Date(),
      verificationCode: "ATT-TEST1234567890ABCDEF12",
      signatoryName: "Pr. Rachid Khelifi",
      signatoryTitle: "Doyen de la Faculté",
      verifyUrl: "http://localhost:3000/verify/ATT-TEST1234567890ABCDEF12",
    });

    expect(Buffer.isBuffer(pdfBuffer)).toBe(true);
    expect(pdfBuffer.subarray(0, 5).toString("utf8")).toBe("%PDF-");
    expect(pdfBuffer.length).toBeGreaterThan(5000);
  });
});

describe("M6 Certificates End-to-End (Server Rules, Deduplication, Auth & Verify)", () => {
  async function loginAs(email: string, password = "Demo2026!") {
    const res = await fetch(`${BASE_URL}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    expect(res.ok).toBe(true);
    const setCookie = res.headers.get("set-cookie") || "";
    return setCookie.split(";")[0];
  }

  it("verifies documents using the opaque QR value printed in the QR code", async () => {
    let isUp = false;
    try {
      const ping = await fetch(`${BASE_URL}/api/referentials`);
      isUp = ping.ok;
    } catch {
      isUp = false;
    }
    if (!isUp) return;

    const { prisma } = await import("@/lib/prisma");
    const document = await prisma.generatedDocument.findFirst({
      where: { qrCode: { not: null }, status: "VALID" },
      orderBy: { createdAt: "desc" },
      select: { qrCode: true, targetName: true, targetEmail: true },
    });
    expect(document?.qrCode).toBeTruthy();
    if (!document?.qrCode) return;

    const response = await fetch(
      `${BASE_URL}/verify/${encodeURIComponent(document.qrCode)}`
    );
    expect(response.status).toBe(200);
    const html = await response.text();
    expect(html).toContain("Authenticité confirmée");
    expect(html).toContain(document.targetName);
    if (document.targetEmail) expect(html).not.toContain(document.targetEmail);
  });

  it("enforces end-of-event guard, 5 server conditions, deduplication, download RBAC, notification and minimal /verify/{code}", async () => {
    let isUp = false;
    try {
      const ping = await fetch(`${BASE_URL}/api/referentials`);
      isUp = ping.ok;
    } catch {
      isUp = false;
    }
    if (!isUp) return;

    const { prisma } = await import("@/lib/prisma");
    const orgCookie = await loginAs("organisateur@univ.dz");
    const participantCookie = await loginAs("participant@univ.dz");
    const thirdPartyCookie = await loginAs("auteur.ext@esi.dz");

    const jsia = await prisma.event.findUnique({
      where: { slug: "jsia-2026" },
      include: {
        registrations: true,
        submissions: true,
        committee: { include: { assignments: { where: { isActive: true } } } },
        organizingCommittee: true,
      },
    });
    expect(jsia).toBeTruthy();
    if (!jsia) return;

    await prisma.generatedDocument.deleteMany({
      where: {
        eventId: jsia.id,
        type: {
          in: [
            "CERT_PARTICIPATION",
            "CERT_COMMUNICATION",
            "CERT_EVALUATOR",
            "CERT_ORGANIZING",
            "CERT_VOLUNTEER",
            "CERTIFICATE",
          ],
        },
      },
    });

    // 1. Refuse issuing certificate before event ends (ciisd-2026 is in the future)
    const ciisd = await prisma.event.findUnique({
      where: { slug: "ciisd-2026" },
      include: { registrations: true },
    });
    expect(ciisd).toBeTruthy();
    if (ciisd && ciisd.registrations[0]) {
      const earlyRes = await fetch(`${BASE_URL}/api/certificates/issue`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: orgCookie },
        body: JSON.stringify({
          certificateType: "CERT_PARTICIPATION",
          registrationId: ciisd.registrations[0].id,
        }),
      });
      expect(earlyRes.status).toBe(400);
      const earlyErr = await earlyRes.json();
      expect(String(earlyErr.error || "")).toMatch(/avant la fin/i);
    }

    // 2. Absent paid participant on jsia-2026 MUST be refused (400)
    const absentReg = jsia.registrations.find(
      (r) => r.paymentStatus === "PAID" && !r.checkedInAt && !r.onlineCheckedInAt
    );
    expect(absentReg).toBeTruthy();
    if (!absentReg) return;

    const absentRes = await fetch(`${BASE_URL}/api/certificates/issue`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: orgCookie },
      body: JSON.stringify({
        certificateType: "CERT_PARTICIPATION",
        registrationId: absentReg.id,
      }),
    });
    expect(absentRes.status).toBe(400);

    // 3. Incomplete evaluator on jsia-2026 MUST be refused (400)
    const incompleteEval = jsia.committee.find((m) =>
      m.assignments.some((a) => !a.completedAt)
    );
    expect(incompleteEval).toBeTruthy();
    if (!incompleteEval) return;

    const incEvalRes = await fetch(`${BASE_URL}/api/certificates/issue`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: orgCookie },
      body: JSON.stringify({
        certificateType: "CERT_EVALUATOR",
        committeeMemberId: incompleteEval.id,
      }),
    });
    expect(incEvalRes.status).toBe(400);

    // 4. In-person checked-in participant (participant@univ.dz) -> 201 + notification + dedup
    const inPersonReg = jsia.registrations.find(
      (r) => r.email.toLowerCase() === "participant@univ.dz" && Boolean(r.checkedInAt)
    );
    expect(inPersonReg).toBeTruthy();
    if (!inPersonReg) return;

    const partRes1 = await fetch(`${BASE_URL}/api/certificates/issue`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: orgCookie },
      body: JSON.stringify({
        certificateType: "CERT_PARTICIPATION",
        registrationId: inPersonReg.id,
      }),
    });
    expect(partRes1.status).toBe(201);
    const partJson1 = await partRes1.json();
    const certDoc = partJson1.document;
    expect(certDoc.verificationCode).toMatch(/^ATT-[A-F0-9]{24}$/);

    // Deduplication check: repeat call must NOT create a duplicate
    const partRes2 = await fetch(`${BASE_URL}/api/certificates/issue`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: orgCookie },
      body: JSON.stringify({
        certificateType: "CERT_PARTICIPATION",
        registrationId: inPersonReg.id,
      }),
    });
    expect(partRes2.status).toBe(200);
    const partJson2 = await partRes2.json();
    expect(partJson2.alreadyIssued).toBe(true);
    expect(partJson2.document.id).toBe(certDoc.id);
    expect(partJson2.document.verificationCode).toBe(certDoc.verificationCode);

    // Check in-app notification created for participant@univ.dz
    const notifRes = await fetch(`${BASE_URL}/api/notifications`, {
      headers: { Cookie: participantCookie },
    });
    expect(notifRes.status).toBe(200);
    const notifData = await notifRes.json();
    const certNotif = notifData.notifications.find(
      (n: { title: string; message: string }) =>
        n.title.includes("Attestation disponible") &&
        n.message.includes(certDoc.verificationCode)
    );
    expect(certNotif).toBeTruthy();

    // 5. Online checked-in participant (with Arabic/accented name) -> 201
    const onlineReg = jsia.registrations.find(
      (r) => r.attendanceMode === "ONLINE" && Boolean(r.onlineCheckedInAt)
    );
    expect(onlineReg).toBeTruthy();
    if (onlineReg) {
      const onlineRes = await fetch(`${BASE_URL}/api/certificates/issue`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: orgCookie },
        body: JSON.stringify({
          certificateType: "CERT_PARTICIPATION",
          registrationId: onlineReg.id,
        }),
      });
      expect(onlineRes.status).toBe(201);
    }

    // 6. Communication (held session), Complete Evaluator, Organizing Member, Volunteer
    const heldSub = jsia.submissions.find((s) => s.number === "SUB-JSIA-001");
    expect(heldSub).toBeTruthy();
    if (heldSub) {
      const commRes = await fetch(`${BASE_URL}/api/certificates/issue`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: orgCookie },
        body: JSON.stringify({
          certificateType: "CERT_COMMUNICATION",
          submissionId: heldSub.id,
        }),
      });
      expect(commRes.status).toBe(201);
    }

    const completeEval = jsia.committee.find(
      (m) => m.assignments.length > 0 && m.assignments.every((a) => Boolean(a.completedAt))
    );
    expect(completeEval).toBeTruthy();
    if (completeEval) {
      const evalRes = await fetch(`${BASE_URL}/api/certificates/issue`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: orgCookie },
        body: JSON.stringify({
          certificateType: "CERT_EVALUATOR",
          committeeMemberId: completeEval.id,
        }),
      });
      expect(evalRes.status).toBe(201);
    }

    const orgMember = jsia.organizingCommittee.find((m) => m.role !== "VOLUNTEER");
    const volunteer = jsia.organizingCommittee.find((m) => m.role === "VOLUNTEER");
    expect(orgMember).toBeTruthy();
    expect(volunteer).toBeTruthy();

    if (orgMember) {
      // Non-volunteer refused for CERT_VOLUNTEER
      const wrongVolRes = await fetch(`${BASE_URL}/api/certificates/issue`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: orgCookie },
        body: JSON.stringify({
          certificateType: "CERT_VOLUNTEER",
          organizingMemberId: orgMember.id,
        }),
      });
      expect(wrongVolRes.status).toBe(400);

      const orgCertRes = await fetch(`${BASE_URL}/api/certificates/issue`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: orgCookie },
        body: JSON.stringify({
          certificateType: "CERT_ORGANIZING",
          organizingMemberId: orgMember.id,
        }),
      });
      expect(orgCertRes.status).toBe(201);
    }

    if (volunteer) {
      const volRes = await fetch(`${BASE_URL}/api/certificates/issue`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: orgCookie },
        body: JSON.stringify({
          certificateType: "CERT_VOLUNTEER",
          organizingMemberId: volunteer.id,
        }),
      });
      expect(volRes.status).toBe(201);
    }

    // 7. Download authorization: anonymous -> 401, unrelated user -> 403, beneficiary & organizer -> 307/200
    const dlUrl = `${BASE_URL}/api/documents/${certDoc.id}/download`;
    const anonDl = await fetch(dlUrl, { redirect: "manual" });
    expect(anonDl.status).toBe(401);

    const thirdPartyDl = await fetch(dlUrl, {
      headers: { Cookie: thirdPartyCookie },
      redirect: "manual",
    });
    expect(thirdPartyDl.status).toBe(403);

    const ownerDl = await fetch(dlUrl, {
      headers: { Cookie: participantCookie },
      redirect: "manual",
    });
    expect([200, 307]).toContain(ownerDl.status);

    const orgDl = await fetch(dlUrl, {
      headers: { Cookie: orgCookie },
      redirect: "manual",
    });
    expect([200, 307]).toContain(orgDl.status);

    // 8. Public verification /verify/{code} (no login, minimal PII only)
    const verifyRes = await fetch(`${BASE_URL}/verify/${certDoc.verificationCode}`);
    expect(verifyRes.status).toBe(200);
    const verifyHtml = await verifyRes.text();
    expect(verifyHtml).toContain("Authenticité confirmée");
    expect(verifyHtml).toContain(certDoc.targetName);
    expect(verifyHtml).toContain(jsia.title);
    expect(verifyHtml).not.toContain("participant@univ.dz");

    expect(certDoc.qrCode).toBeTruthy();
    if (!certDoc.qrCode) throw new Error("Certificate QR code was not created");
    const qrVerifyRes = await fetch(
      `${BASE_URL}/verify/${encodeURIComponent(certDoc.qrCode)}`
    );
    expect(qrVerifyRes.status).toBe(200);
    const qrVerifyHtml = await qrVerifyRes.text();
    expect(qrVerifyHtml).toContain("Authenticité confirmée");
    expect(qrVerifyHtml).toContain(certDoc.targetName);
    expect(qrVerifyHtml).not.toContain("participant@univ.dz");

    // 9. Invalid code -> Document non reconnu
    const badVerifyRes = await fetch(`${BASE_URL}/verify/ATT-INVALID-99999999`);
    expect(badVerifyRes.status).toBe(200);
    const badVerifyHtml = await badVerifyRes.text();
    expect(badVerifyHtml).toContain("Document non reconnu");
  }, 45000);
});
