# ERP · SIRH — Système d'Information des Ressources Humaines

Application web full-stack de gestion des ressources humaines et de la paie, conçue selon une architecture modulaire **Spring Boot 3 / React TypeScript / PostgreSQL** et conteneurisée avec **Docker Compose**.

---

## 1. Schéma d'Architecture

```text
                                 NAVIGATEUR CLIENT
              http://localhost (seul port exposé hors de la machine)

                 |                                               |
             HTTP :80                                        HTTP :8080
                 v                                               v
+---------------------------------+             +---------------------------------+
|      erp-sirh-frontend          |             |       erp-sirh-backend          |
|  Nginx 1.27 Alpine (React SPA)  | -- /api --> |  Spring Boot 3.4 / Java 21 JRE  |
|                                 |             |  - Spring Security + JWT        |
|                                 |             |  - Migrations Flyway            |
|                                 |             |  - Calcul Paie (CNSS/AMO/IR)    |
|                                 |             |  - Export PDF (OpenPDF)         |
|                                 |             |  - SpringDoc / Swagger UI       |
+---------------------------------+             +----------------+----------------+
                                                                 | JDBC :5432
                                                                 v
                                                +---------------------------------+
                                                |       erp-sirh-postgres         |
                                                |      PostgreSQL 16 Alpine       |
                                                |  Volume: erp-sirh_postgres_data |
                                                +---------------------------------+
```

---

## 2. Fonctionnalités Métier

- **Organisation & Référentiel** : gestion des départements, des postes et des fourchettes salariales.
- **Dossiers Collaborateurs & Contrats** : fiches employés (`EMP-XXX`), numéro CNSS, RIB, gestion des contrats (CDI, CDD, STAGE, FREELANCE) avec désactivation automatique des contrats précédents.
- **Temps & Absences** : pointage quotidien (`PRESENT`, `REMOTE`, `ABSENT`, `LEAVE`) avec calcul des heures travaillées et validation des congés à deux niveaux (Manager N+1 → Direction RH). Le nombre de jours est calculé en jours ouvrables (dimanche exclu) ; les RH peuvent le réduire pour un jour férié. Deux demandes actives d'un même employé ne peuvent pas se chevaucher, et personne ne valide sa propre demande.
- **Paie & Export PDF** : calcul automatique du salaire brut vers le net selon les règles marocaines (CNSS, AMO, Impôt sur le Revenu, charges de famille), suivi des statuts (`DRAFT` → `VALIDATED` → `PAID`, un bulletin payé est verrouillé) et téléchargement du bulletin en PDF A4.
- **Recrutement, Formations & Évaluations** : offres d'emploi, candidatures, catalogue de formations et évaluations annuelles.
- **Administration & Sécurité** : création des comptes utilisateurs et attribution des rôles RBAC depuis l'interface d'administration.

---

## 3. Rôles & Habilitations (RBAC)

| Rôle | Périmètre |
|------|-----------|
| `ROLE_ADMIN` | Accès complet, création des comptes utilisateurs et administration système |
| `ROLE_HR_DIRECTOR` | Supervision globale RH, validation finale des congés, paie, reporting et gestion des accès |
| `ROLE_HR_MANAGER` | Gestion des départements, postes, employés, contrats, recrutement et formations |
| `ROLE_PAYROLL_MANAGER` | Génération, calcul, validation et paiement des bulletins de paie |
| `ROLE_MANAGER` | Validation N+1 des demandes de congés et évaluations **de son équipe directe uniquement** (employés dont il est le manager) |
| `ROLE_EMPLOYEE` | Espace self-service : pointage, demandes de congés, consultation et export PDF de ses bulletins |

### Rôles personnalisés

L'administrateur peut créer des rôles personnalisés (ex. `ROLE_AUDITOR`) depuis la page *Utilisateurs*. Un rôle personnalisé **hérite des permissions** d'un ou plusieurs rôles système choisis à sa création : un utilisateur qui le porte obtient exactement les accès de ces rôles, plus le code du rôle lui-même (utilisable dans de futures règles `@PreAuthorize("hasRole('AUDITOR')")`).

Limites actuelles : un rôle personnalisé ne peut pas définir de permissions plus fines que celles des rôles système (pas de droit par écran ou par action), et ses permissions ne sont pas modifiables après création. Les rôles personnalisés créés avant cette version n'héritent de rien et ne donnent donc aucun accès supplémentaire.

---

## 4. Installation & Commandes Docker

### Prérequis

- Docker Desktop démarré (moteur Linux / WSL2 actif).
- Ports `80`, `8080` et `5432` disponibles. `8080` (API) et `5432` (PostgreSQL) ne sont publiés que sur `127.0.0.1` : depuis une autre machine, l'application n'est joignable que par Nginx sur le port `80`.

### Démarrer l'application (sans lancer Maven ou Vite en local)

```bash
git clone https://github.com/The-Mezz/erp-sirh.git
cd erp-sirh
docker compose up -d --build
```

### Configuration & secrets (`.env`)

Aucun secret n'est codé en dur. Avant un déploiement, copiez le modèle et renseignez les valeurs :

```bash
cp .env.example .env
# puis éditez .env (JWT_SECRET, ADMIN_PASSWORD, DB_PASSWORD...)
```

| Variable | Rôle | Si absente |
|----------|------|-----------|
| `JWT_SECRET` | Clé de signature des jetons (≥ 32 caractères, ex. `openssl rand -base64 48`) | Clé aléatoire à chaque démarrage : les sessions sont perdues au redémarrage |
| `JWT_EXPIRATION` | Durée de validité des jetons (ms) | 24 h |
| `ADMIN_EMAIL` | Compte administrateur créé au premier démarrage | `admin@erp-sirh.ma` |
| `ADMIN_PASSWORD` | Mot de passe de ce compte (≥ 8 caractères) | Mot de passe aléatoire affiché **une seule fois** dans les logs : `docker compose logs backend \| grep "mot de passe"` |
| `CORS_ALLOWED_ORIGINS` | Origines autorisées à appeler l'API directement, séparées par des virgules (`*` refusé) | `http://localhost:5173,http://localhost:3000` |
| `DB_NAME`, `DB_USER`, `DB_PASSWORD` | Base PostgreSQL | `erp_sirh` / `postgres` / `postgres` |

Le compte administrateur n'est créé que s'il n'existe pas : changer `ADMIN_PASSWORD` après le premier démarrage ne modifie pas un compte existant. L'interface servie par Nginx appelle l'API via `/api` (même origine), donc `CORS_ALLOWED_ORIGINS` ne concerne que le développement (Vite) ou un front hébergé sur un autre domaine.

### URLs d'accès

- Application Web (Nginx) : http://localhost
- API REST & Swagger UI : http://localhost:8080/swagger-ui.html

### Commandes Docker courantes

```bash
# État des conteneurs
docker compose ps

# Logs du backend en temps réel
docker compose logs -f backend

# Arrêter la stack (données PostgreSQL conservées)
docker compose down

# Redémarrer la stack sans rebuild
docker compose up -d

# Réinitialiser la base de données (supprime le volume)
docker compose down -v
```

---

## 5. Règles de Paie (Maroc, LF 2025)

Implémentées dans `backend/src/main/java/com/erp/sirh/payroll/MoroccanPayrollRules.java` (part salariale, montants arrondis au centime).

| Élément | Règle |
|---------|-------|
| CNSS | 4,48 % du brut, plafonné à 6 000 MAD/mois (soit 268,80 MAD au plus) |
| AMO | 2,26 % du brut, sans plafond |
| Frais professionnels | 35 % plafonnés à 2 500 MAD/mois si brut ≤ 6 500 MAD, sinon 25 % plafonnés à 2 916,67 MAD/mois |
| Revenu net imposable | Brut − CNSS − AMO − frais professionnels |
| IR | Barème mensuel : 0 % jusqu'à 3 333,33 · 10 % jusqu'à 5 000 · 20 % jusqu'à 6 666,67 · 30 % jusqu'à 8 333,33 · 34 % jusqu'à 15 000 · 37 % au-delà (avec somme à déduire) |
| Charges de famille | −500 MAD/an (41,67 MAD/mois) d'IR par personne à charge, 6 personnes au plus (250 MAD/mois). Renseignez *Personnes à charge* sur la fiche employé. L'IR ne devient jamais négatif. |
| Net à payer | Brut − CNSS − AMO − IR − autres retenues |

Exemple : brut 11 500 MAD, 3 personnes à charge → imposable 8 096,30, IR 928,89 − 125,00 = **803,89**.

Workflow des bulletins : `DRAFT` → `VALIDATED` → `PAID`. Un brouillon ne peut pas être marqué payé directement, et un bulletin `PAID` ne peut plus changer de statut.

---

## 6. Développement Local (sans Docker)

Prérequis : Java 21, Node.js 22, PostgreSQL 16.

```bash
# 1. Base de données
createdb erp_sirh            # utilisateur/mot de passe par défaut : postgres / postgres

# 2. Backend (http://localhost:8080) — Flyway applique les migrations au démarrage
cd backend
JWT_SECRET=$(openssl rand -base64 48) ADMIN_PASSWORD='Admin@1234' ./mvnw spring-boot:run

# 3. Frontend (http://localhost:5173) — Vite redirige /api vers le port 8080
cd frontend
npm install
npm run dev
```

Connexion : `admin@erp-sirh.ma` avec le mot de passe défini dans `ADMIN_PASSWORD`.

---

## 7. Tests

| Commande | Contenu |
|----------|---------|
| `cd backend && ./mvnw test` | Tests unitaires : paie (CNSS/AMO/IR, charges de famille, workflow des statuts), services, JWT, limitation des tentatives de connexion |
| `cd frontend && npm run build` | Vérification TypeScript et build de production |
| `cd frontend && npx playwright install chromium && npm run test:e2e` | Parcours navigateur sur une stack démarrée (`E2E_BASE_URL`, par défaut `http://localhost`) |
| `pwsh scripts/e2e-api.ps1` | Parcours API complet (lit `ADMIN_PASSWORD` dans l'environnement ou `.env`) |

L'image Docker du backend est construite avec `-DskipTests` : lancez `./mvnw test` avant chaque push. La CI GitHub (`.github/workflows/ci.yml`) exécute les tests backend et le build frontend sur chaque push et pull request.

---

## 8. Déploiement en Production

1. **Secrets** : `cp .env.example .env`, puis renseignez au minimum `JWT_SECRET` (`openssl rand -base64 48`), `ADMIN_PASSWORD` et `DB_PASSWORD`. Ne commitez jamais `.env`.
2. **Démarrage** : `docker compose up -d --build`. Au premier lancement, connectez-vous avec le compte admin et changez son mot de passe.
3. **HTTPS** : placez un reverse proxy TLS (Caddy, Traefik ou Nginx + Let's Encrypt) devant le port `80`, ou ajoutez un bloc `listen 443 ssl` dans `frontend/nginx.conf`. Les jetons JWT ne doivent pas circuler en clair.
4. **Ports** : seul le port `80` (ou `443`) doit être ouvert dans le pare-feu. L'API et PostgreSQL sont déjà liés à `127.0.0.1`.
5. **Limitation des connexions** : 10 échecs de connexion par minute et par IP sur `/api/auth/login` (les connexions réussies ne sont pas comptées, pour ne pas bloquer un bureau entier derrière une même IP). L'IP réelle est lue dans l'en-tête `X-Real-IP` posé par Nginx. Si vous ajoutez un autre proxy devant, il doit transmettre l'adresse du client à Nginx (`set_real_ip_from` / `real_ip_header`).
6. **Sauvegardes** :
   ```bash
   docker compose exec -T postgres pg_dump -U postgres erp_sirh > backup_$(date +%F).sql
   # Restauration
   docker compose exec -T postgres psql -U postgres erp_sirh < backup_2026-12-06.sql
   ```
7. **Mise à jour** : `git pull && docker compose up -d --build`. Les nouvelles migrations Flyway (`backend/src/main/resources/db/migration/V*.sql`) s'appliquent automatiquement au démarrage du backend. Ne modifiez jamais une migration déjà appliquée : ajoutez un nouveau fichier `V<n+1>__...sql`.
8. **Swagger** : `http://localhost:8080/swagger-ui.html` reste accessible depuis le serveur lui-même (tunnel SSH pour y accéder à distance).

