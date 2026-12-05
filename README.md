# PUI – R6 Manifestations scientifiques

Plateforme universitaire complète du cycle de vie des manifestations scientifiques (M1 → M7) : proposition et validation hiérarchique automatique selon la portée (`RG-02`, `RG-14`, `RG-03`, `RG-15`, `RG-04`), appel à communications en double-aveugle serveur (`RG-05`, `RG-06`, `RG-07`), programme & sessions avec règle de retrait `RG-08`, inscriptions présentiel/en ligne et passerelle simulée SATIM/CIB idempotente, pointage ATS/bénévole & en ligne, notifications in-app & e-mail, éditions PDF/CSV & 5 types d'attestations QR vérifiables, et tableaux de bord Organisateur / Faculté (N2) / Rectorat (N3).

## Stack Technique

- **Frontend / Backend** : Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4
- **Base de données** : MySQL 8.4 + Prisma ORM (`prisma/schema.prisma`)
- **Stockage fichiers** : MinIO (S3-compatible) ou mode local HMAC-signé avec URLs signées temporaires
- **E-mails** : Nodemailer + MailHog (`:1025` / `:8025`) + boîte de développement intégrée `/dev/emails`
- **Auth & Sécurité** : JWT signé (`jose`) en cookie `HttpOnly` + RBAC serveur par rôle global (`A1..N4`, `EXTERNAL`) et par événement
- **PDF & QR** : `pdf-lib` + `qrcode`
- **Images des manifestations** : choix dans la bibliothèque intégrée ou téléversement JPEG/PNG/WebP (5 Mo maximum), stockés en mode local ou S3.
- **Documentation API** : OpenAPI 3.0 (`/api/openapi.json`) + explorateur interactif (`/api/docs`)

---

## Installation et lancement en une commande (Docker)

```bash
docker compose up --build
```

Services démarrés :
- **App Next.js** : `http://localhost:3000` (synchronisation Prisma + seed automatique au démarrage)
- **MySQL 8.4** : `localhost:3306`
- **MinIO (S3)** : `http://localhost:9000` (Console : `http://localhost:9001`)
- **MailHog** : `http://localhost:8025`

### Exécution locale sans Docker

```bash
npm install
npx tsx scripts/local-mysql.ts   # Terminal 1 : MySQL 8.4 embarqué
npx prisma db push && npm run db:backfill-published-sessions && npx tsx prisma/seed.ts
npm run dev                      # Terminal 2 : http://localhost:3000
```

---

## Comptes de démonstration (mot de passe commun : `Demo2026!`)

| Profil / Rôle | Nom | E-mail | Portée RBAC |
|---|---|---|---|
| **Organisateur (A2)** | Pr. Nadia Benali | `organisateur@univ.dz` | Création & gestion de ses manifestations, recettes |
| **Directeur de labo (N4)** | Pr. Karim Mansouri | `directeur.labo@univ.dz` | Création/gestion labo, validation `N1_N4` |
| **Chef de département (N1)** | Dr. Youcef Haddad | `departement@univ.dz` | Création/gestion dép., validation `N1_N4` |
| **Doyen de faculté (N2)** | Pr. Mourad Boudiaf | `doyen@univ.dz` | Validation `N2`, tableau de bord Faculté FSI |
| **Rectorat (N3)** | Pr. Samira Khelifi | `rectorat@univ.dz` | Validation finale `N3`, paramètres globaux, tableau Rectorat (8 facultés) |
| **Personnel ATS (A3)** | Mme. Leila Ziani | `ats@univ.dz` | Scan badges QR, suivi présences |
| **Trésorier (Comité org.)** | M. Sofiane Rahmani | `tresorier@univ.dz` | Accès aux paiements et recettes de la manifestation |
| **Bénévoles (3 comptes)** | Ines Mansour, Walid Khelif, Sara Benyamina | `benevole1@univ.dz` .. `benevole3@univ.dz` | Inscription gratuite, scan badges jour J |
| **Président de comité** | Pr. Rachid Amrani | `president@univ.dz` | Auto-affectation, relances, divergences & décisions (`RG-07`) |
| **Évaluateur interne (USTHB)** | Dr. Selma Cherifi | `evaluateur@univ.dz` | Évaluation double-aveugle & déclaration COI |
| **Évaluateur externe (Sorbonne)** | Pr. Marc Lefèvre | `evaluateur.ext@sorbonne.fr` | Évaluation double-aveugle (externe) |
| **Auteur externe (ESI)** | Dr. Amine Touati | `auteur.ext@esi.dz` | 3 soumissions sur CIISD 2026 (4e bloquée par `RG-05`) |
| **Auteur Alger 1 (non inscrit)** | Dr. Omar Saidi | `auteur.univ1@univ.dz` | Soumission acceptée `SUB-2026-009` sans auteur inscrit (`RG-08`) |
| **Participant / Étudiant (A1)** | Yasmine Brahimi | `participant@univ.dz` | Inscription, paiement, attestation (aucun accès admin/dashboard) |

---

## Données initiales (Seed)

- **8 facultés** avec départements et laboratoires, **calendrier universitaire** (vacances, examens, jours fériés), **6 salles** (entités + R13), **paramètres réglables** (`90/60/30j`, `15j` éval, `J-15`/`J-7`, max `3` soumissions, `300` mots, `10` Mo).
- **1 conférence internationale hybride publiée** (*CIISD 2026*, `/events/ciisd-2026`, FR/EN/AR RTL) avec :
  - 4 thèmes, 6 membres du comité scientifique (2 externes), comité d'organisation avec trésorier et 3 bénévoles
  - 12 soumissions issues de 3 institutions (`Université d'Alger 1`, `USTHB`, `ESI Alger`), dont `auteur.ext@esi.dz` avec 3 soumissions et `SUB-2026-005` avec 1 paire d'évaluations divergentes (`17.5` vs `7.5`)
  - 2 conférenciers invités (1 présentiel, 1 à distance) avec inscription gratuite
  - 30 inscrits sur les 3 catégories + 1 communication acceptée sans auteur inscrit (`SUB-2026-009` pour `RG-08`)
- **4 événements à valider** : Journée d'étude (`N1_N4`), Conférence internationale hybride (`FSI`, `N2`), Colloque national FSI aux mêmes dates (chevauchement `RG-15`), Conférence internationale en brouillon à 45j (blocage `RG-14`).

---

## Scénario de démonstration (12 minutes)

1. **M1 — Refus tardif RG-14 + Chevauchement RG-15 + Circuit N1/N4 → N2 → N3 + Page publique (2 min)** :
   - Connecté en `organisateur@univ.dz`, ouvrez la *Conférence Internationale sur l'Informatique Quantique (45j)* sur `/admin/events` et cliquez sur **Soumettre** → refus bloquant **RG-14** (90 jours requis).
   - Ouvrez la *Conférence Internationale sur les Énergies Renouvelables Hybrides* : constatez l'alerte **RG-15** (chevauchement FSI).
   - Validez la *Journée d'étude* avec `departement@univ.dz` (`N1_N4`) puis `doyen@univ.dz` (`N2` + code budgétaire final, car locale) → page publique `/events/...` publiée sans connexion.
2. **M2 — 4e soumission refusée RG-05 (1 min)** :
   - Connecté en `auteur.ext@esi.dz`, tentez une 4e soumission sur `CIISD 2026` via `/submissions/new` → refus serveur **RG-05** (max 3 soumissions par auteur principal).
3. **M2 — Assignation sans conflit + remplacement automatique COI RG-06 (1,5 min)** :
   - Connecté en `president@univ.dz` sur `/admin/events/<ciisd>/submissions`, lancez **Auto-affecter** (exclusion même affiliation).
   - Connecté en `evaluateur.ext@sorbonne.fr` sur `/reviews` (double-aveugle serveur, URL signée temporaire), déclarez un **Conflit d'intérêt** → remplacement automatique sans intervention humaine.
4. **M2 — Divergence tranchée + rapport anonymisé RG-07 (1 min)** :
   - En `president@univ.dz`, repérez le badge **Divergence (10 pts)** sur `SUB-2026-005` (`17.5` vs `7.5`) et tranchez seul (**Accepter Oral**) → l'auteur reçoit le rapport anonymisé sans identité des évaluateurs.
5. **M3 — Conflit de salle refusé + Invité à distance (1,5 min)** :
   - Sur `/admin/events/<ciisd>/programme`, créez une session sur le même créneau et la même salle (`R13-AMP-A`) qu'une session existante → refus `409 Conflit de salle`.
   - Consultez les conférenciers invités (dont `Pr. Tariq Al-Mansoor` à distance) avec inscription gratuite automatique.
6. **M3/M5 — Retrait RG-08 + Notifications (1,5 min)** :
   - Sur `/admin/events/<ciisd>/programme`, constatez `SUB-2026-009` marquée *Aucun auteur payé (cible RG-08)*. Cliquez sur **Envoyer rappel J-7** puis **Exécuter retrait automatique RG-08** → la communication passe à `WITHDRAWN_UNPAID`, disparaît du programme et du livre des résumés, et les notifications sont générées dans la cloche et `/dev/emails`.
7. **M4 — Paiement échoué puis réussi sans doublon + Scan badge + Pointage en ligne (1,5 min)** :
   - Inscrivez un participant sur `/register/ciisd-2026` (consentement Loi 18-07 obligatoire, tarif différencié en ligne/présentiel). Simulez **Échec** sur `/payment/<txId>`, puis **Réessayer** et simulez **Succès** → aucune inscription en double, reçu PDF & badge QR créés.
   - Connecté en `ats@univ.dz` ou `benevole1@univ.dz`, scannez le badge sur `/ats/scan`. Pour un participant en ligne, ouvrez `/checkin/<onlineCheckinToken>` → pointage confirmé.
8. **M6 — Attestations vérifiées par QR, aucune pour un absent (1 min)** :
   - Tentez d'émettre une attestation de participation pour un inscrit non pointé (`POST /api/certificates/issue`) → refusé (`Aucune attestation de participation pour un absent`).
   - Émettez l'attestation d'un participant pointé présent, d'un évaluateur ayant tout rendu, ou d'un bénévole, puis vérifiez publiquement sur `/verify/<code>`.
9. **M6/M7 — Éditions PDF/CSV et Tableaux de bord Doyen/Rectorat (1 min)** :
   - Téléchargez Programme PDF, Livre des résumés PDF, Feuille d'émargement PDF/CSV et Liste participants CSV/PDF.
   - Connecté en `doyen@univ.dz` puis `rectorat@univ.dz` sur `/dashboard` → constatez le scoping faculté FSI (N2) et le tableau comparatif des 8 facultés (N3) aux totaux strictement cohérents.

---

## Tests automatisés

```bash
# Tests unitaires et d'intégration HTTP (avec serveur démarré sur :3000)
npx vitest run

# Tests E2E Playwright
npx playwright test
```

## Automatisation RG-08 sur Vercel

Les crons Vercel utilisent `CRON_SECRET`, envoyé dans l'en-tête
`Authorization: Bearer` :

- `/api/cron/rg08` s'exécute chaque jour à 06:00 UTC. Il envoie le rappel
  pendant la fenêtre J-7 avant l'échéance d'inscription des auteurs
  (`paymentDeadlineDays`) et retire, à l'échéance, les communications
  acceptées sans auteur payé. Le rappel est idempotent pour une échéance donnée.
- `/api/cron/certificates` s'exécute chaque jour à 06:00 UTC. Compatible avec
  l'offre Vercel Hobby, il délivre les attestations de participation des
  inscrits ayant payé et été pointés après la fin de leur manifestation. Un
  scan de badge ou un pointage QR en ligne après la fin déclenche aussi la
  délivrance immédiate. Les attestations déjà émises ne sont pas dupliquées.

Avant le premier déploiement contenant une évolution de schéma, synchronisez la
base MySQL avec `npx prisma db push` après sauvegarde. Les déploiements Docker
appliquent déjà le schéma au démarrage.

Après la synchronisation du schéma, exécutez
`npm run db:backfill-published-sessions` une fois afin que les sessions déjà
visibles sur les manifestations publiées restent publiées après la mise à jour.
