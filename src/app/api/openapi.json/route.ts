import { NextResponse } from "next/server";

export async function GET() {
  const spec = {
    openapi: "3.0.3",
    info: {
      title: "PUI – R6 Manifestations scientifiques API",
      version: "1.0.0",
      description:
        "API REST complète du cycle de vie des manifestations scientifiques universitaires (M1–M5, passerelle de paiement simulée SATIM/CIB/Dahabia idempotente, double-aveugle serveur, badges/attestations QR et modules bonus).",
    },
    servers: [{ url: "/" }],
    tags: [
      { name: "Auth", description: "Authentification JWT & session" },
      { name: "Events (M1/M2)", description: "Propositions EV01, validations N2/N3 EV02, comité EV03" },
      { name: "Submissions & Reviews (M3)", description: "Appels, soumissions CO02, auto-affectation CO03, double-aveugle CO04/CO05" },
      { name: "Registrations & Payment Mock (M4)", description: "Inscriptions IN01 & passerelle simulée SATIM/CIB/Dahabia IN02" },
      { name: "Badges & Certificates (M5)", description: "Scan ATS IN04 & attestations QR IN05" },
      { name: "Bonus (EV05/EV06/PO)", description: "R13 Salles, Programme auto, Actes PDF, BIB & ASJP" },
    ],
    paths: {
      "/api/auth/login": {
        post: {
          tags: ["Auth"],
          summary: "Connexion utilisateur (cookie HttpOnly JWT)",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["email", "password"],
                  properties: {
                    email: { type: "string", example: "organisateur@univ.dz" },
                    password: { type: "string", example: "Demo2026!" },
                  },
                },
              },
            },
          },
          responses: { "200": { description: "Session ouverte" }, "401": { description: "Identifiants invalides" } },
        },
      },
      "/api/events": {
        get: {
          tags: ["Events (M1/M2)"],
          summary: "Lister les manifestations (RBAC: A2, A3, N1-N4)",
          responses: { "200": { description: "Liste des manifestations" }, "403": { description: "Accès refusé (A1)" } },
        },
        post: {
          tags: ["Events (M1/M2)"],
          summary: "Créer un brouillon ou soumettre une proposition (EV01)",
          responses: { "201": { description: "Manifestation créée" }, "403": { description: "Accès refusé" } },
        },
      },
      "/api/events/{id}/validate": {
        post: {
          tags: ["Events (M1/M2)"],
          summary: "Validation hiérarchique N2 (Doyen) puis N3 (Rectorat)",
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["level", "decision", "opinion"],
                  properties: {
                    level: { type: "string", enum: ["N2", "N3"] },
                    decision: { type: "string", enum: ["APPROVED", "REFUSED"] },
                    opinion: { type: "string" },
                    allocatedBudget: { type: "number" },
                    allocatedResources: { type: "string" },
                    budgetCode: { type: "string", example: "PUI-2026-R6-108" },
                  },
                },
              },
            },
          },
          responses: { "200": { description: "Validation enregistrée" } },
        },
      },
      "/api/submissions": {
        get: {
          tags: ["Submissions & Reviews (M3)"],
          summary: "Mes soumissions avec rapport anonymisé (CO07 — sans identité évaluateur)",
          responses: { "200": { description: "Soumissions de l'auteur" } },
        },
        post: {
          tags: ["Submissions & Reviews (M3)"],
          summary: "Déposer une communication (CO02) ou révision (CO08)",
          responses: { "201": { description: "Soumission enregistrée avec numéro unique" } },
        },
      },
      "/api/events/{id}/auto-assign": {
        post: {
          tags: ["Submissions & Reviews (M3)"],
          summary: "Auto-affectation équilibrée de N évaluateurs sans conflit d'affiliation (CO03)",
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
          responses: { "200": { description: "Affectations créées" } },
        },
      },
      "/api/reviews": {
        get: {
          tags: ["Submissions & Reviews (M3)"],
          summary: "Espace évaluateur double-aveugle (CO04 — auteurs & affiliations masqués côté serveur)",
          responses: { "200": { description: "Affectations anonymisées" } },
        },
      },
      "/api/reviews/{assignmentId}": {
        post: {
          tags: ["Submissions & Reviews (M3)"],
          summary: "Soumettre une grille pondérée (CO05)",
          parameters: [{ name: "assignmentId", in: "path", required: true, schema: { type: "string" } }],
          responses: { "200": { description: "Évaluation enregistrée" } },
        },
      },
      "/api/registrations": {
        post: {
          tags: ["Registrations & Payment Mock (M4)"],
          summary: "Créer ou réutiliser une inscription par catégorie (IN01 — sans doublon)",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["eventId", "fullName", "email", "affiliation", "category"],
                  properties: {
                    eventId: { type: "string" },
                    fullName: { type: "string" },
                    email: { type: "string" },
                    affiliation: { type: "string" },
                    category: { type: "string", enum: ["PRESENTER", "LISTENER", "STUDENT"] },
                  },
                },
              },
            },
          },
          responses: { "201": { description: "Inscription créée" }, "200": { description: "Inscription en attente réutilisée" } },
        },
      },
      "/api/payments/initiate": {
        post: {
          tags: ["Registrations & Payment Mock (M4)"],
          summary: "Initialiser une transaction simulée SATIM / CIB / Dahabia (IN02)",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["registrationId", "gateway"],
                  properties: {
                    registrationId: { type: "string" },
                    gateway: { type: "string", enum: ["SATIM", "CIB", "DAHABIA"] },
                  },
                },
              },
            },
          },
          responses: { "200": { description: "URL du terminal simulé /payment/{txId}" } },
        },
      },
      "/api/payments/webhook": {
        post: {
          tags: ["Registrations & Payment Mock (M4)"],
          summary: "Webhook idempotent de confirmation SATIM / CIB / Dahabia (IN02)",
          description:
            "Reçoit le résultat simulé (SUCCEEDED, FAILED, GATEWAY_DOWN). Un échec ou une panne laisse l'inscription PENDING pour permettre une réessai sans doublon. Un rejeu sur le même idempotencyKey est strictement idempotent.",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["idempotencyKey", "transactionId", "status"],
                  properties: {
                    idempotencyKey: { type: "string", example: "tx-demo-001" },
                    transactionId: { type: "string" },
                    status: { type: "string", enum: ["SUCCEEDED", "FAILED", "GATEWAY_DOWN"] },
                    externalRef: { type: "string", example: "SATIM-2026-991122" },
                  },
                },
              },
            },
          },
          responses: { "200": { description: "Webhook traité (ou idempotentReplay: true)" } },
        },
      },
      "/api/ats/scan": {
        post: {
          tags: ["Badges & Certificates (M5)"],
          summary: "Scanner un badge QR (personnel ATS A3) — confirme inscription, paiement et pointe la présence (IN04)",
          responses: { "200": { description: "Badge validé & présence enregistrée" }, "402": { description: "Paiement non réglé" } },
        },
      },
      "/api/certificates/issue": {
        post: {
          tags: ["Badges & Certificates (M5)"],
          summary: "Délivrer l'attestation de présence PDF avec QR code (IN05 — uniquement si présent)",
          responses: { "201": { description: "Attestation générée" }, "400": { description: "Participant non pointé présent" } },
        },
      },
      "/api/bonus/r13-rooms": {
        get: {
          tags: ["Bonus (EV05/EV06/PO)"],
          summary: "API mock R13 — Disponibilité des amphithéâtres et salles (EV05)",
          responses: { "200": { description: "Liste des salles disponibles" } },
        },
      },
    },
  };

  return NextResponse.json(spec);
}
