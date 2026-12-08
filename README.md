# Philsalon Register

A lightweight, dark-mode native register app (iOS, Android, phones, and tablets) replacing the paper counter register for **Philsalon** in the UAE (`AED`, `Asia/Dubai` timezone).

## Architecture & Workspaces

- `/app` (`@philsalon/app`): Expo (React Native) + TypeScript + Expo Router + TanStack Query + Zustand + `expo-secure-store`
- `/api` (`@philsalon/api`): Hono TypeScript API deployed on Vercel Serverless Functions + Drizzle ORM (`drizzle-orm/neon-http` + `@neondatabase/serverless` WebSocket transactions)
- `/packages/shared` (`@philsalon/shared`): Shared Zod validation schemas, money normalization helpers, and domain constants (`SHOP_CURRENCY`, `SHOP_TIMEZONE`)
- `/scripts`: Operational utilities (`smoke-remote.mjs`, `cleanup-test-data.sql`)
- `/docs`: Project documentation and runbooks

## Local Setup

### Prerequisites
- Node.js `>= 20` and npm
- A Neon Postgres connection string in `/api/.env`
- Expo Go or an EAS development build on phone/tablet on the same Wi-Fi network

### 1. Install dependencies
```bash
npm install
```

### 2. Configure environment files
Copy `.env.example` in each workspace:
```bash
cp api/.env.example api/.env
cp app/.env.example app/.env
```
Fill in `/api/.env` with your Neon `DATABASE_URL`, a local `JWT_SECRET` (32+ chars), `ALLOWED_ORIGINS`, and seed credentials.
Set `/app/.env` `EXPO_PUBLIC_API_URL` to your local API URL (for physical devices on Wi-Fi: `http://<YOUR_LAN_IP>:3001`; Android emulator: `http://10.0.2.2:3001`).

### 3. Run locally
```bash
# Terminal 1: Start Hono API on port 3001 (0.0.0.0)
npm run dev:api

# Terminal 2: Start Expo Dev Server
npm run dev:app
```

## Environment Variables

### Server (`/api/.env` & Vercel Environment Variables)
| Variable | Required | Scope | Description |
|---|---|---|---|
| `DATABASE_URL` | Yes | Server only | Neon Postgres connection string (`sslmode=require`). Never expose to `/app`. |
| `JWT_SECRET` | Yes | Server only | Random 32+ char secret for signing JWTs. Use a fresh secret generated via `openssl rand -hex 32` in Vercel. |
| `ALLOWED_ORIGINS` | No | Server only | Comma-separated CORS allowlist (e.g. `http://localhost:8081`). Native mobile clients send no `Origin` header. |
| `PORT` | No | Local dev only | Port for `dev.ts` (defaults to `3001`). |
| `SEED_ADMIN_EMAIL` | CLI only | DB scripts only | Admin email used by `db:seed` and `db:set-credentials`. |
| `SEED_ADMIN_PASSWORD` | CLI only | DB scripts only | Admin password used by `db:seed` and `db:set-credentials`. |
| `SEED_STAFF_PIN` | CLI only | DB scripts only | Shop staff PIN (`4-8` digits) used by `db:seed` and `db:set-credentials`. |
| `ENV_FILE` | No | DB scripts only | Optional custom path to env file for Drizzle/DB scripts (defaults to `api/.env`). |

### Mobile App (`/app/.env` & EAS Environment)
| Variable | Required | Scope | Description |
|---|---|---|---|
| `EXPO_PUBLIC_API_URL` | Yes | Client bundle | Public HTTPS URL of the deployed API in release builds (or LAN IP in local dev). **Never put secrets here.** |

### Remote Smoke Script (`/scripts/smoke-remote.mjs`)
| Variable | Required | Description |
|---|---|---|
| `API_URL` | Yes | Target API base URL (`https://...vercel.app`). |
| `STAFF_PIN` | Yes | Active staff PIN to verify staff auth & reads. |
| `ADMIN_EMAIL` | Yes | Active Super Admin email. |
| `ADMIN_PASSWORD` | Yes | Active Super Admin password. |
| `MODE` | No | `readonly` (default) or `full`. |
| `SMOKE_ALLOW_WRITES` | Full mode only | Must be set to `yes` to permit `MODE=full`. |

## Common Scripts

- `npm run lint` — ESLint across all workspaces
- `npm run typecheck` — TypeScript check across `@philsalon/shared`, `@philsalon/api`, and `@philsalon/app`
- `npm test` — Vitest unit and Neon integration tests
- `npm run db:verify --workspace=@philsalon/api` — Read-only DB schema, counts, and Dubai clock check
- `npm run db:migrate --workspace=@philsalon/api` — Apply pending Drizzle SQL migrations
- `npm run db:seed --workspace=@philsalon/api` — Insert-only seed (does not overwrite existing admin/PIN)
- `npm run db:set-credentials --workspace=@philsalon/api -- --confirm` — Overwrites admin password + staff PIN from `ENV_FILE` and revokes active tokens (`--confirm` required)
- `npm run smoke:remote` — Runs remote HTTP smoke checks against deployed API (`MODE=readonly` by default)

## Documentation Index

- [API.md](file:///home/faiz/Desktop/Philsalon/docs/API.md) — API endpoints, auth scopes, Dubai day boundaries, rate limits
- [APP.md](file:///home/faiz/Desktop/Philsalon/docs/APP.md) — App screens, layout breakpoints, WCAG AA contrast, haptics, accessibility
- [UI-AUDIT.md](file:///home/faiz/Desktop/Philsalon/docs/UI-AUDIT.md) — Phase 7 screen-by-screen responsive & accessibility audit
- [DEPLOY.md](file:///home/faiz/Desktop/Philsalon/docs/DEPLOY.md) — Vercel API deploy, EAS mobile builds, and Go-Live checklist
- [OPERATIONS.md](file:///home/faiz/Desktop/Philsalon/docs/OPERATIONS.md) — Daily shop usage, backups, credential rotation, and cleanup notes
- [TRACKER.md](file:///home/faiz/Desktop/Philsalon/docs/TRACKER.md) — Phase build tracker

