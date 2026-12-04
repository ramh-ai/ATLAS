# PUI – R6 Manifestations scientifiques

Plateforme universitaire complète du cycle de vie des manifestations scientifiques (proposition EV01, validation hiérarchique N2 → N3, comité scientifique EV03, page publique auto-générée EV04, appel à communications en double-aveugle serveur CO01–CO08, inscriptions & passerelle simulée SATIM/CIB/Dahabia idempotente IN01–IN03, badges QR, scan ATS et attestations vérifiables IN04–IN05, plus modules bonus EV05/EV06/IN06/IN07/PO-01..04 et Arabe RTL).

## Stack Technique

- **Frontend / Backend** : Next.js 16 (App Router), TypeScript, Tailwind CSS v4
- **Base de données** : MySQL 8.4 + Prisma ORM (diagramme ERD dans [docs/database-schema.mmd](docs/database-schema.mmd))
- **Stockage fichiers** : MinIO (S3-compatible) avec URLs signées temporaires (mode local signé disponible hors Docker)
- **E-mails** : Nodemailer + MailHog (`:1025` / `:8025`) + boîte de développement intégrée `/dev/emails`
- **Auth & Sécurité** : JWT signé (`jose`) en cookie `HttpOnly` + RBAC serveur strict + journal d'audit horodaté
- **PDF & QR** : `pdf-lib` + `qrcode`
- **Documentation API** : OpenAPI 3.0 (`/api/openapi.json`) + explorateur interactif (`/api/docs`)

---

## Lancement en une commande (Docker)

```bash
docker compose up --build
```

Cela démarre :
- **App Next.js** : `http://localhost:3000` (migration Prisma + seed automatique au démarrage)
- **MySQL 8.4** : `localhost:3306`
- **MinIO (S3)** : `http://localhost:9000` (Console : `http://localhost:9001`)
- **MailHog** : `http://localhost:8025`

### Exécution locale sans Docker (mode développement)

```bash
npm install
npm run dev
```

`npm run dev` démarre automatiquement MySQL embarqué, prépare le schéma Prisma,
charge les données de démonstration et lance Next.js. Il n'est pas nécessaire
d'activer séparément la base de données.

---

## Comptes de démonstration (mot de passe commun : `Demo2026!`)

| Rôle | Nom | E-mail | Droits RBAC |
|---|---|---|---|
| **Organisateur (A2)** | Pr. Nadia Benali | `organisateur@univ.dz` | Création & gestion complète |
| **Directeur de labo (N4)** | Pr. Karim Mansouri | `directeur.labo@univ.dz` | Mêmes droits qu'organisateur |
| **Doyen de faculté (N2)** | Pr. Mourad Boudiaf | `doyen@univ.dz` | 1ère validation N2 + gestion |
| **Rectorat (N3)** | Pr. Samira Khelifi | `rectorat@univ.dz` | Validation finale N3, budget & code |
| **Département (N1)** | Dr. Youcef Haddad | `departement@univ.dz` | Lecture seule |
| **Personnel ATS (A3)** | Mme. Leila Ziani | `ats@univ.dz` | Liste inscrits & scan badges QR |
| **Président de comité** | Pr. Rachid Amrani | `president@univ.dz` | Dashboard décision, auto-affectation & relance |
| **Évaluateur interne** | Dr. Selma Cherifi | `evaluateur@univ.dz` | Évaluation double-aveugle (USTHB) |
| **Évaluateur externe** | Pr. Marc Lefèvre | `evaluateur.ext@sorbonne.fr` | Évaluation double-aveugle (Sorbonne) |
| **Auteur externe** | Dr. Amine Touati | `auteur.ext@esi.dz` | Dépôt communication & rapport anonymisé |
| **Participant / Étudiant (A1)** | Yasmine Brahimi | `participant@univ.dz` | Inscription, paiement & attestation (aucun accès admin) |

---

## Données initiales (Seed)

- **1 conférence internationale publiée avec appel ouvert** : *CIISD 2026* (`/events/ciisd-2026`, mode EN/FR/AR RTL)
- **4 thèmes scientifiques**
- **6 membres du comité scientifique** (dont 2 externes : Sorbonne Université & EPFL)
- **12 soumissions** issues de 3 institutions (`Université d'Alger 1`, `USTHB`, `ESI Alger`)
- **30 inscrits** répartis sur les 3 catégories (`PRESENTER`, `LISTENER`, `STUDENT`)

---

## Script de démonstration (Scénario obligatoire)

1. Connectez-vous en **Directeur de labo (N4)** sur `/login` → créez une *Journée d'étude* sur `/admin/events/new` et soumettez-la. Invitez des membres du comité (ex: `president@univ.dz`, `evaluateur@univ.dz`, `evaluateur.ext@sorbonne.fr`).
2. Connectez-vous en **Doyen (N2)** → ouvrez le dossier et validez (ou testez un refus motivé puis re-soumission).
3. Connectez-vous en **Rectorat (N3)** → renseignez budget, ressources et code budgétaire puis **Valider & Publier** : la page publique `/events/<slug>` devient accessible sans connexion.
4. Connectez-vous en **Auteur externe** (`auteur.ext@esi.dz`) → déposez une communication : le numéro `SUB-2026-...` est généré.
5. Connectez-vous en **Président du comité** → cliquez sur **Auto-affecter les évaluateurs (CO03)** : le système affecte 2 évaluateurs hors *ESI Alger* (zéro conflit d'affiliation).
6. Connectez-vous en **Évaluateur externe** → vérifiez `/reviews` (aucun nom d'auteur ni affiliation, PDF `manuscrit-SUB-...pdf`), remplissez la grille pondérée.
7. Revenez en **Président** → **Accepter** la communication (l'auteur reçoit la décision + rapport anonymisé sans nom d'évaluateur).
8. Inscrivez un **Participant** sur `/register/<slug>` → simulez **Échec de paiement** sur `/payment/<txId>`, puis **Réessayer** et simulez **Succès** : aucune inscription en double n'est créée ; le reçu PDF et le badge QR sont disponibles.
9. Connectez-vous en **ATS (A3)** → ouvrez `/ats/scan`, scannez le badge pour confirmer le paiement et pointer la présence, puis cliquez sur **Délivrer attestation**.
10. Ouvrez `/verify/<code_certificat>` sans connexion : l'authenticité est confirmée publiquement.

---

## Tests automatisés

```bash
# Tests unitaires & d'intégration HTTP (double-aveugle, COI, idempotence paiement, N2→N3, RBAC)
npx vitest run

# Test E2E Playwright du scénario démo obligatoire complet
npx playwright test
```

## Choix techniques & simplifications documentées

- **Passerelle de paiement simulée (SATIM / CIB / Dahabia)** : page dédiée `/payment/[txId]` sans collecte de carte bancaire, appelant un webhook idempotent (`POST /api/payments/webhook`).
- **API R13 / BIB / ASJP** : implémentées en mocks structurés (`/api/bonus/r13-rooms` et `/api/events/[id]/post-event`) conformément au cahier des charges.
- **Mode local sans Docker** : lorsqu'aucune instance MySQL/MinIO/MailHog n'est lancée, `scripts/local-mysql.ts` (MySQL 8.4 embarqué), le stockage local HMAC-signé et `/dev/emails` prennent le relais de manière transparente.
