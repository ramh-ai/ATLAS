import { test, expect } from "@playwright/test";

test("Mandatory Demo Scenario end-to-end: Study Day N4 -> N2 -> N3 -> Public -> Submit -> Blind Review -> Accept -> Pay fail/retry -> ATS Scan -> QR Verify", async ({
  page,
  browser,
}) => {
  const uniqueSuffix = Date.now().toString().slice(-5);
  const studyDayTitle = `Journée d'étude E2E Sécurité ${uniqueSuffix}`;

  // 1. Lab director (N4) proposes a study day
  await page.goto("/login");
  await page.click('button:has-text("Directeur de labo (N4)")');
  await page.waitForURL("**/dashboard");

  await page.goto("/admin/events/new");
  await page.fill('input[placeholder*="Journée d\'étude"]', studyDayTitle);
  await page.fill('input[placeholder*="Amphi A"]', "Auditorium LRI");
  await page.fill(
    'textarea[placeholder*="Décrivez les objectifs"]',
    "Journée d'étude dédiée à la sécurité des systèmes distribués universitaires."
  );
  await page.fill('input[placeholder*="Thème 1"]', "Sécurité des systèmes");
  await page.click('button:has-text("Soumettre pour validation")');
  await page.waitForURL((u) => u.pathname.startsWith("/admin/events/") && !u.pathname.endsWith("/new"));
  const eventUrl = page.url();

  // Add committee: President (USTHB) + 2 Evaluators NOT from ESI Alger (USTHB & Sorbonne)
  const addMember = async (name: string, email: string, affiliation: string, role: "PRESIDENT" | "EVALUATOR", isExt: boolean) => {
    await page.fill('input[placeholder="Pr. Karim Zidoune"]', name);
    await page.fill('input[placeholder="k.zidoune@cnrs.fr"]', email);
    await page.fill('input[placeholder="CNRS Paris"]', affiliation);
    await page.selectOption('select >> nth=0', role);
    const cb = page.locator('input[type="checkbox"]');
    if (isExt) await cb.check();
    else await cb.uncheck();
    await page.click('button:has-text("Inviter au comité scientifique")');
    await page.locator(`td:has-text("${email}")`).waitFor();
  };

  await addMember("Pr. Rachid Amrani", "president@univ.dz", "USTHB", "PRESIDENT", false);
  await addMember("Dr. Selma Cherifi", "evaluateur@univ.dz", "USTHB", "EVALUATOR", false);
  await addMember("Pr. Marc Lefèvre", "evaluateur.ext@sorbonne.fr", "Sorbonne Université", "EVALUATOR", true);
  // Also add an evaluator from ESI Alger to verify COI exclusion skips them!
  await addMember("Pr. Djamel Belkacem", "eval.esi@esi.dz", "ESI Alger", "EVALUATOR", false);

  // 2. Validated by N1/N4 (Department Head) -> then N2 (Dean, final for STUDY_DAY) -> Published
  await page.click('button:has-text("Déconnexion")');
  await page.waitForURL("**/login");
  await page.click('button:has-text("Chef de département (N1)")');
  await page.waitForURL("**/dashboard");
  await page.goto(eventUrl);
  await page.fill('textarea[placeholder*="avis motivé"]', "Avis favorable N1/N4 pour cette journée d'étude.");
  await page.click('button:has-text("Valider (N1_N4)")');
  await page.waitForSelector("text=Validation N1_N4 enregistrée");

  // 3. Validated by N2 (Dean - final for local STUDY_DAY with budget code) -> Public page appears
  await page.click('button:has-text("Déconnexion")');
  await page.waitForURL("**/login");
  await page.click('button:has-text("Doyen de faculté (N2)")');
  await page.waitForURL("**/dashboard");
  await page.goto(eventUrl);
  await page.fill('textarea[placeholder*="avis motivé"]', "Validation finale N2 avec budget alloué.");
  await page.click('button:has-text("Valider (N2) & Publier")');
  await page.waitForSelector("text=Validation N2 enregistrée");
  await page.reload();

  const publicHref = await page.getByRole("link", { name: "Page publique", exact: true }).getAttribute("href");
  expect(publicHref).toBeTruthy();

  // Verify public page appears without login
  const anonCtx = await browser.newContext();
  const anonPage = await anonCtx.newPage();
  await anonPage.goto(publicHref!);
  await expect(anonPage.locator("body")).toContainText(studyDayTitle);
  await anonCtx.close();

  // 4. External author (ESI Alger) submits
  await page.goto("/login");
  await page.click('button:has-text("Auteur externe")');
  await page.waitForURL("**/dashboard");

  const eventId = eventUrl.split("/").pop()!;
  await page.goto(`/submissions/new?eventId=${eventId}`);
  await page.fill('input[placeholder*="Vérification formelle"]', `Protocole Zéro-Confiance ${uniqueSuffix}`);
  await page.fill(
    'textarea[placeholder*="Minimum 20 caractères"]',
    "Contribution soumise dans le cadre du scénario complet E2E de la journée d'étude."
  );
  await page.fill('input[placeholder*="Temps réel"]', "Zero-Trust, Sécurité");
  await page.click('button:has-text("Déposer la communication")');
  await page.waitForSelector("text=Soumission enregistrée");
  const subNumber = (await page.locator("p.font-mono").textContent())!.trim();

  // 5. System assigns 2 reviewers (none from ESI Alger) who cannot see authors
  await page.goto("/login");
  await page.click('button:has-text("Président du comité")');
  await page.waitForURL("**/dashboard");
  await page.goto(`/admin/events/${eventId}/submissions`);
  await page.click('button:has-text("Auto-affecter les évaluateurs")');
  await page.waitForSelector("text=Auto-affectation terminée");
  await page.reload();

  const subCardText = await page.locator(`[data-submission-number="${subNumber}"]`).textContent();
  expect(subCardText).not.toContain("ESI Alger");
  expect(subCardText).toContain("Selma Cherifi");
  expect(subCardText).toContain("Marc Lefèvre");

  // Reviewer checks blind view
  await page.goto("/login");
  await page.click('button:has-text("Évaluateur externe")');
  await page.waitForURL("**/dashboard");
  const reviewsApiText = await page.evaluate(async () => (await fetch("/api/reviews")).text());
  expect(reviewsApiText).not.toContain("Amine Touati");
  expect(reviewsApiText).not.toContain("ESI Alger");

  await page.goto("/reviews");
  const revCard = page.locator(`[data-submission-number="${subNumber}"]`);
  await revCard.locator("textarea").first().fill("Évaluation positive : approche rigoureuse.");
  await revCard.locator('button:has-text("Soumettre l\'évaluation")').click();
  await revCard.locator("text=Grille d'évaluation enregistrée").waitFor();

  // 6. President accepts
  await page.goto("/login");
  await page.click('button:has-text("Président du comité")');
  await page.waitForURL("**/dashboard");
  await page.goto(`/admin/events/${eventId}/submissions`);
  await page.locator(`[data-submission-number="${subNumber}"] button:has-text("Accepter (Oral)")`).click();
  await page.waitForSelector("text=rapport anonymisé envoyé");

  // 7. Participant registers -> first payment fails -> second succeeds with no duplicate
  const partEmail = `e2e.part.${uniqueSuffix}@univ.dz`;
  await page.goto("/login");
  await page.click('button:has-text("Inscription externe")');
  await page.fill('input[placeholder*="Samira"]', "Amel Bouzid");
  await page.fill('input[placeholder*="Constantine"]', "Université d'Alger 1");
  await page.selectOption("select", "A1");
  await page.fill('input[type="email"]', partEmail);
  await page.fill('input[type="password"]', "Demo2026!");
  await page.click('button:has-text("Créer mon compte")');
  await page.waitForURL("**/dashboard");

  const slug = publicHref!.split("/").pop()!;
  await page.goto(`/register/${slug}`);
  await page.click('button:has-text("Étudiant")');
  await page.click('button:has-text("SATIM")');
  await page.locator('input[type="checkbox"]').last().check();
  await page.click('button:has-text("Continuer vers SATIM")');
  await page.waitForURL("**/payment/*");

  await page.click('button:has-text("Simuler Échec de Paiement")');
  await page.waitForSelector("text=Paiement refusé");

  await page.click('button:has-text("Réessayer le paiement")');
  await page.waitForURL("**/payment/*");
  await page.click('button:has-text("Simuler Paiement Réussi")');
  await page.waitForSelector("text=Paiement confirmé");

  await page.goto("/registrations");
  expect(await page.locator("text=Workflow W3").count()).toBe(1);
  const badgeBtn = await page.locator('a:has-text("Badge QR")').textContent();
  const badgeCode = badgeBtn!.match(/BDG-[A-Z0-9-]+/)![0];

  // 8. Badge scanned by ATS
  await page.goto("/login");
  await page.click('button:has-text("Personnel ATS (A3)")');
  await page.waitForURL("**/dashboard");
  await page.goto("/ats/scan");
  await page.fill('input[placeholder="BDG-..."]', badgeCode);
  await page.click('button:has-text("Valider")');
  await page.waitForSelector("text=Badge valide & Payé");

  // 9. Early certificate before event ends is refused; finished event (jsia-2026) certificate is issued & verified publicly
  const row = page.locator(`[data-reg-email="${partEmail}"]`);
  await row.locator('button:has-text("Délivrer attestation")').click();
  await page.waitForSelector("text=avant la fin de la manifestation");

  // Issue certificate for checked-in participant of completed event jsia-2026
  const jsiaRow = page.locator('[data-reg-email="participant@univ.dz"]', { hasText: "BDG-JSIA26-001" }).first();
  await jsiaRow.locator('button:has-text("Délivrer attestation")').click();
  await page.waitForSelector("text=Attestation de présence émise");
  await page.reload();

  const certVerifyHref = await jsiaRow.locator('a[href^="/verify/"]').getAttribute("href");
  expect(certVerifyHref).toBeTruthy();

  const pubVerifyCtx = await browser.newContext();
  const pubVerifyPage = await pubVerifyCtx.newPage();
  await pubVerifyPage.goto(certVerifyHref!);
  await expect(pubVerifyPage.locator("body")).toContainText("Authenticité confirmée");
  await expect(pubVerifyPage.locator("body")).toContainText("Yasmine Brahimi");
  await pubVerifyCtx.close();
});
