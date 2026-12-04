import { describe, it, expect } from "vitest";
import {
  toBlindSubmissionForReviewer,
  toAnonymizedReviewsForAuthor,
  computeWeightedScore,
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
} from "@/lib/rbac";

const BASE_URL = process.env.TEST_BASE_URL || "http://localhost:3001";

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
    // Event creation/management: A1 none; A2 full; A3 read; N1 read; N2 full; N3 full; N4 full
    expect(canCreateEvent("A1")).toBe(false);
    expect(canReadEventsAdmin("A1")).toBe(false);
    expect(canCreateEvent("A3")).toBe(false);
    expect(canReadEventsAdmin("A3")).toBe(true);
    expect(canCreateEvent("N1")).toBe(false);
    expect(canReadEventsAdmin("N1")).toBe(true);
    expect(canCreateEvent("A2")).toBe(true);
    expect(canCreateEvent("N4")).toBe(true);
    expect(canCreateEvent("N2")).toBe(true);
    expect(canCreateEvent("N3")).toBe(true);

    // N4 has same rights as organizer on their own event
    expect(canManageEvent({ id: "u_n4", globalRole: "N4" }, { organizerId: "u_n4" })).toBe(true);
    expect(canManageEvent({ id: "u_n2", globalRole: "N2" }, { organizerId: "u_other" })).toBe(true);

    // Validation levels strict separation
    expect(canValidateEvent("N2", "N2")).toBe(true);
    expect(canValidateEvent("N2", "N3")).toBe(false);
    expect(canValidateEvent("N3", "N3")).toBe(true);
    expect(canValidateEvent("N3", "N2")).toBe(false);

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

  it("blocks A1 and N1 from creating events via HTTP API", async () => {
    const a1Cookie = await loginAs("participant@univ.dz");
    const r1 = await fetch(`${BASE_URL}/api/events`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: a1Cookie },
      body: JSON.stringify({ title: "Test", type: "WORKSHOP", startDate: "2026-12-20", endDate: "2026-12-20", venue: "Salle", objectives: "Test objectives", estimatedBudget: 1000 }),
    });
    expect(r1.status).toBe(403);

    const n1Cookie = await loginAs("departement@univ.dz");
    const r2 = await fetch(`${BASE_URL}/api/events`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: n1Cookie },
      body: JSON.stringify({ title: "Test", type: "WORKSHOP", startDate: "2026-12-20", endDate: "2026-12-20", venue: "Salle", objectives: "Test objectives", estimatedBudget: 1000 }),
    });
    expect(r2.status).toBe(403);
  });

  it("enforces strict N2 -> N3 validation order", async () => {
    const n4Cookie = await loginAs("directeur.labo@univ.dz");
    const n2Cookie = await loginAs("doyen@univ.dz");
    const n3Cookie = await loginAs("rectorat@univ.dz");

    const createRes = await fetch(`${BASE_URL}/api/events`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: n4Cookie },
      body: JSON.stringify({
        title: `Test Workflow N2-N3 ${Date.now()}`,
        type: "STUDY_DAY",
        startDate: "2026-12-25",
        endDate: "2026-12-25",
        venue: "Amphi C",
        objectives: "Validation stricte N2 avant N3 pour tests automatisés.",
        estimatedBudget: 120000,
        action: "submit",
      }),
    });
    expect(createRes.status).toBe(201);
    const { event } = await createRes.json();

    // N3 cannot validate before N2!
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
});
