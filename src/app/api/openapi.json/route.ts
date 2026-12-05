import { NextResponse } from "next/server";

export async function GET() {
  const spec = {
    openapi: "3.0.3",
    info: {
      title: "PUI – R6 Manifestations scientifiques API",
      version: "2.0.0",
      description:
        "API REST complète du cycle de vie des manifestations scientifiques universitaires (M1 Événement & validation RG-02/RG-03/RG-04/RG-14/RG-15, M2 Double-aveugle & COI RG-05/RG-06/RG-07, M3 Programme & RG-08, M4 Inscriptions & SATIM/CIB idempotent, M5 Notifications, M6 Éditions PDF/CSV & 5 attestations QR, M7 Tableaux de bord Organisateur/Faculté/Rectorat).",
    },
    servers: [{ url: "/" }],
    tags: [
      { name: "Auth & Referentials", description: "Authentification JWT, référentiels et paramètres réglables" },
      { name: "M1 Events & Validation", description: "Propositions, RG-14, circuit RG-02, comités scientifique et d'organisation" },
      { name: "M2 Call & Double-Blind", description: "Soumissions RG-05, auto-affectation & remplacement COI RG-06, décision RG-07" },
      { name: "M3 Programme & RG-08", description: "Sessions, conférenciers invités, conflits salle/auteur, retrait RG-08" },
      { name: "M4 Registrations & SATIM", description: "Inscriptions présentiel/en ligne, loi 18-07, SATIM/CIB idempotent, pointage" },
      { name: "M5 Notifications", description: "Centre in-app avec compteur de non-lus et e-mails" },
      { name: "M6 Editions & Certificates", description: "Programme PDF, Livre des résumés, Émargement, CSV et 5 attestations QR" },
      { name: "M7 Dashboards", description: "Tableaux de bord Organisateur, Faculté (N2) et Rectorat (N3)" },
    ],
    paths: {
      "/api/auth/login": {
        post: {
          tags: ["Auth & Referentials"],
          summary: "Connexion utilisateur (cookie HttpOnly JWT)",
          responses: { "200": { description: "Session ouverte" }, "401": { description: "Identifiants invalides" } },
        },
      },
      "/api/referentials": {
        get: {
          tags: ["Auth & Referentials"],
          summary: "Référentiels : 8 facultés, départements, labos, salles, calendrier rectorat, types fixes",
          responses: { "200": { description: "Référentiels complets" } },
        },
      },
      "/api/settings": {
        get: {
          tags: ["Auth & Referentials"],
          summary: "Lire les paramètres réglementaires configurables",
          responses: { "200": { description: "Paramètres actifs" } },
        },
        patch: {
          tags: ["Auth & Referentials"],
          summary: "Modifier les paramètres réglementaires (Rectorat N3 uniquement)",
          responses: { "200": { description: "Paramètres mis à jour" }, "403": { description: "Réservé N3" } },
        },
      },
      "/api/events": {
        get: {
          tags: ["M1 Events & Validation"],
          summary: "Lister les manifestations (scope=public pour l'agenda public, ou vue interne filtrable)",
          parameters: [
            { name: "scope", in: "query", schema: { type: "string", enum: ["public", "internal", "admin"] } },
            { name: "facultyId", in: "query", schema: { type: "string" } },
            { name: "type", in: "query", schema: { type: "string" } },
            { name: "from", in: "query", schema: { type: "string" } },
            { name: "to", in: "query", schema: { type: "string" } },
          ],
          responses: { "200": { description: "Liste des manifestations" } },
        },
        post: {
          tags: ["M1 Events & Validation"],
          summary: "Créer un brouillon ou soumettre une proposition (RG-14, RG-02, RG-03, RG-15, RG-04)",
          responses: {
            "201": { description: "Manifestation créée" },
            "400": { description: "Refus RG-14 ou formulaire invalide" },
            "409": { description: "Conflit de salle RG-04" },
          },
        },
      },
      "/api/events/{id}/validate": {
        post: {
          tags: ["M1 Events & Validation"],
          summary: "Validation hiérarchique automatique RG-02 (N1_N4 → N2 → N3)",
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
          responses: { "200": { description: "Validation enregistrée" }, "403": { description: "RBAC refusé" } },
        },
      },
      "/api/events/{id}/organizing-committee": {
        get: { tags: ["M1 Events & Validation"], summary: "Lister le comité d'organisation", responses: { "200": { description: "OK" } } },
        post: { tags: ["M1 Events & Validation"], summary: "Ajouter un membre (Président, Trésorier, Logistique, Com, Bénévole)", responses: { "201": { description: "Ajouté" } } },
      },
      "/api/submissions": {
        get: { tags: ["M2 Call & Double-Blind"], summary: "Mes soumissions avec rapport anonymisé (RG-07)", responses: { "200": { description: "OK" } } },
        post: { tags: ["M2 Call & Double-Blind"], summary: "Déposer une communication (RG-05 : oral/poster, ar/fr/en, <=300 mots, <=10 Mo, max 3/auteur)", responses: { "201": { description: "OK" }, "400": { description: "Refus RG-05" } } },
      },
      "/api/events/{id}/auto-assign": {
        post: { tags: ["M2 Call & Double-Blind"], summary: "Auto-affectation équilibrée sans conflit d'affiliation ni co-auteur (RG-06)", responses: { "200": { description: "OK" } } },
      },
      "/api/reviews": {
        get: { tags: ["M2 Call & Double-Blind"], summary: "Espace évaluateur double-aveugle (URL signée temporaire, zéro identité)", responses: { "200": { description: "OK" } } },
      },
      "/api/reviews/{assignmentId}": {
        post: { tags: ["M2 Call & Double-Blind"], summary: "Soumettre notation pondérée + recommandation", responses: { "200": { description: "OK" } } },
      },
      "/api/reviews/{assignmentId}/conflict": {
        post: { tags: ["M2 Call & Double-Blind"], summary: "Déclarer un conflit d'intérêt → remplacement automatique sans intervention humaine (RG-06)", responses: { "200": { description: "Remplacé" } } },
      },
      "/api/submissions/{id}/decision": {
        post: { tags: ["M2 Call & Double-Blind"], summary: "Décision du président (ACCEPTED_ORAL, ACCEPTED_POSTER, MINOR_REVISION, REJECTED) + rapport anonymisé (RG-07)", responses: { "200": { description: "OK" } } },
      },
      "/api/events/{id}/sessions": {
        get: { tags: ["M3 Programme & RG-08"], summary: "Lister les sessions du programme", responses: { "200": { description: "OK" } } },
        post: { tags: ["M3 Programme & RG-08"], summary: "Créer une session ou programmer une présentation (blocage conflits salle/orateur)", responses: { "201": { description: "OK" }, "409": { description: "Conflit salle ou orateur" } } },
      },
      "/api/events/{id}/invited-speakers": {
        post: { tags: ["M3 Programme & RG-08"], summary: "Ajouter un conférencier invité avec inscription gratuite automatique", responses: { "201": { description: "OK" } } },
      },
      "/api/events/{id}/rg08-check": {
        post: { tags: ["M3 Programme & RG-08"], summary: "Exécuter rappel J-7 ou retrait automatique RG-08 (J-15)", responses: { "200": { description: "OK" } } },
      },
      "/api/registrations": {
        post: { tags: ["M4 Registrations & SATIM"], summary: "Inscription présentiel/en ligne avec consentement Loi 18-07 et contrôle capacité", responses: { "201": { description: "Créée" } } },
      },
      "/api/registrations/online-checkin": {
        get: { tags: ["M4 Registrations & SATIM"], summary: "Pointage en ligne via lien personnel", responses: { "200": { description: "Pointé" } } },
      },
      "/api/payments/initiate": {
        post: { tags: ["M4 Registrations & SATIM"], summary: "Initialiser paiement simulé SATIM / CIB / Dahabia", responses: { "200": { description: "OK" } } },
      },
      "/api/payments/webhook": {
        post: { tags: ["M4 Registrations & SATIM"], summary: "Webhook idempotent SATIM / CIB / Dahabia", responses: { "200": { description: "OK" } } },
      },
      "/api/ats/scan": {
        post: { tags: ["M4 Registrations & SATIM"], summary: "Scan badge QR par ATS ou bénévole", responses: { "200": { description: "Présence confirmée" } } },
      },
      "/api/notifications": {
        get: { tags: ["M5 Notifications"], summary: "Centre de notifications in-app par utilisateur avec compteur de non-lus", responses: { "200": { description: "OK" } } },
        patch: { tags: ["M5 Notifications"], summary: "Marquer comme lu", responses: { "200": { description: "OK" } } },
      },
      "/api/events/{id}/editions": {
        get: {
          tags: ["M6 Editions & Certificates"],
          summary: "Exporter Programme PDF, Livre des résumés PDF, Participants PDF ou Feuille d'émargement PDF/CSV",
          parameters: [
            { name: "id", in: "path", required: true, schema: { type: "string" } },
            { name: "type", in: "query", schema: { type: "string", enum: ["programme", "abstract_book", "participants_pdf", "attendance_sheet"] } },
            { name: "format", in: "query", schema: { type: "string", enum: ["pdf", "csv"] } },
          ],
          responses: { "200": { description: "Document généré" } },
        },
      },
      "/api/certificates/issue": {
        post: {
          tags: ["M6 Editions & Certificates"],
          summary: "Émettre une attestation PDF A4 paysage avec QR code (Participation, Communication, Évaluateur, Comité org., Bénévole)",
          description: "Exige la fin de la manifestation, vérifie les conditions métier en base de données et garantit l'unicité (aucun doublon par personne, manifestation et type).",
          responses: {
            "200": { description: "Attestation déjà délivrée retournée sans doublon (alreadyIssued: true)" },
            "201": { description: "Attestation générée avec notification et code QR unique" },
            "400": { description: "Condition métier non remplie (événement non terminé, absent, session non tenue, évaluations incomplètes)" },
            "403": { description: "Accès refusé (réservé au bénéficiaire ou à l'organisateur autorisé)" },
          },
        },
      },
      "/api/documents/{id}/download": {
        get: {
          tags: ["M6 Editions & Certificates"],
          summary: "Télécharger un document ou une attestation PDF",
          description: "Pour les attestations, l'accès est strictement réservé au bénéficiaire ou à un organisateur autorisé sur la manifestation.",
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
          responses: {
            "307": { description: "Redirection vers l'URL signée du PDF" },
            "401": { description: "Authentification requise pour les attestations" },
            "403": { description: "Téléchargement interdit aux tiers non autorisés" },
          },
          "/api/events/{id}/checkin": {
            post: {
              tags: ["M4 Registrations & SATIM"],
              summary: "Check-in jour J par QR réservé à ATS ou bénévole",
              parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
              requestBody: { required: true, content: { "application/json": { schema: { type: "object", properties: { code: { type: "string" } } } } } },
              responses: { "200": { description: "Pointage, déjà pointé ou refus" }, "402": { description: "Paiement non réglé" }, "410": { description: "QR révoqué" }, "429": { description: "Limitation de débit" } },
            },
          },
          "/api/documents/{id}/qr": {
            get: {
              tags: ["M6 Editions & Certificates"],
              summary: "Image PNG du QR opaque signé",
              parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
              responses: { "200": { description: "Image PNG", content: { "image/png": {} } } },
            },
          },
          "/api/documents/{id}/revoke": {
            post: {
              tags: ["M6 Editions & Certificates"],
              summary: "Révoquer un QR avec motif",
              parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
              responses: { "200": { description: "Document révoqué" }, "403": { description: "Organisateur requis" } },
            },
          },
          "/api/verify/{code}": {
            get: {
              tags: ["M6 Editions & Certificates"],
              summary: "Vérification publique minimale par code opaque",
              parameters: [{ name: "code", in: "path", required: true, schema: { type: "string" } }],
              responses: { "200": { description: "Résultat public minimal" }, "429": { description: "Limitation de débit" } },
            },
          },
        },
      },
      "/verify/{code}": {
        get: {
          tags: ["M6 Editions & Certificates"],
          summary: "Vérification publique d'authenticité par QR code (sans connexion)",
          description: "Retourne uniquement la validité, le type, le nom du bénéficiaire, le titre de l'événement et la date d'émission (aucune autre donnée personnelle).",
          parameters: [{ name: "code", in: "path", required: true, schema: { type: "string" } }],
          responses: { "200": { description: "Page de vérification publique" } },
        },
      },
      "/api/dashboards": {
        get: {
          tags: ["M7 Dashboards"],
          summary: "Tableaux de bord Organisateur, Faculté (N2) et Rectorat (N3 — 8 facultés)",
          responses: { "200": { description: "Métriques agrégées" }, "403": { description: "Accès refusé (A1/A3)" } },
        },
      },
      "/api/bonus/r13-rooms": {
        get: {
          tags: ["M1 Events & Validation"],
          summary: "Salles de l'entité & R13 avec vérification de disponibilité sur dates",
          responses: { "200": { description: "OK" } },
        },
      },
    },
  };

  return NextResponse.json(spec);
}
