# Philsalon Register — Deployment & Go-Live Runbook

The existing Neon Postgres database referenced by `/api/.env` **is the single live production database**. Keep setup simple and follow the safeguards below carefully.

---

## 1. Database Status & Migrations

The database is already live. For future migrations run `db:migrate`, back up first.

- To inspect schema tables, row counts, `staff_pin_hash` presence, and `Asia/Dubai` clock without modifying data:
  ```bash
  npm run db:verify --workspace=@philsalon/api
  ```
- Optional `ENV_FILE`: All DB scripts support `ENV_FILE=/path/to/env` and default to `api/.env`.
- `db:seed` is strictly insert-only for `admins` and `staff_pin_hash` so re-running never overwrites in-app passwords/PINs.
- `db:set-credentials` always requires `--confirm` (`npm run db:set-credentials --workspace=@philsalon/api -- --confirm`) because it overwrites in-app credentials and revokes all active JWT sessions.

---

## 2. Known Pre-Go-Live Test Data in Production

The live Neon database already contains harmless artifacts left by integration and smoke testing:
- **Voided smoke-test entries** (`entries.is_voided = true`): excluded from all Daily Closing totals and revenue math, visible in Admin Ledger only when **Include voided entries** is toggled on.
- **Archived test service `"ZZ Smoke Test v2"`** (`services.is_active = false`): hidden from staff New Entry, visible only under the collapsed **Archived** section on Services.

These records are harmless and cannot be hard-deleted through the app (the app only voids entries and archives services by design). If you want a clean slate before opening the shop, inspect and manually run [cleanup-test-data.sql](file:///home/faiz/Desktop/Philsalon/scripts/cleanup-test-data.sql) in `psql` or the Neon SQL Editor after taking a backup.

---

## 3. Deploy `/api` to Vercel

1. Sign in to Vercel (`vercel login` or Vercel Dashboard) and import this repository.
2. Configure **Project Settings**:
   - **Root Directory**: `api`
   - **Root Directory Option**: Keep **Include source files outside of the Root Directory** **enabled** during builds because `npm run build:vercel` bundles `../packages/shared/src/index.ts` at build time (at runtime, the emitted `api/index.mjs` is 100% self-contained with zero workspace or `node_modules` imports).
   - **Framework Preset**: `Other`
   - **Install Command**: `cd .. && npm install`
   - **Build & Output Settings**: `buildCommand: "npm run build:vercel"` and `outputDirectory: "public"` are set in [vercel.json](file:///home/faiz/Desktop/Philsalon/api/vercel.json) (compiles [vercel.ts](file:///home/faiz/Desktop/Philsalon/api/src/vercel.ts) via `esbuild` into one self-contained `dist/vercel-bundle.mjs` targeting `node20`, verifies no unresolved imports remain, keeps the tracked 8-line [api/index.mjs](file:///home/faiz/Desktop/Philsalon/api/api/index.mjs) shim so Vercel validates `"functions": { "api/index.mjs" }` before `buildCommand`, and provides [public/robots.txt](file:///home/faiz/Desktop/Philsalon/api/public/robots.txt) to satisfy Vercel's build output directory check).
   - **Region / Timeout / Body Limit / Headers**: Configured in [vercel.json](file:///home/faiz/Desktop/Philsalon/api/vercel.json) (`fra1`, `maxDuration: 10`, rewrite `/(.*) -> /api/index`) and [app.ts](file:///home/faiz/Desktop/Philsalon/api/src/app.ts) (`16KB` request body limit, `nosniff`, `no-referrer`, `Cache-Control: no-store` on `/auth/*` and `/admin/*`, strict CORS allowlist).
3. Set **Environment Variables** in Vercel (**type all values manually in Vercel Dashboard for both Production and Preview**):
   - **`DATABASE_URL`** *(Production & Preview)*: Paste your Neon Postgres connection string (`postgresql://...sslmode=require`). Both environments point to the same database.
   - **`JWT_SECRET`** *(Production & Preview)*: Generate a **new** 64-hex secret locally (different from your local dev secret) and paste it into Vercel:
     ```bash
     openssl rand -hex 32
     ```
   - **`ALLOWED_ORIGINS`** *(Production & Preview)*: Leave empty (`""`) for native-only clients, or comma-separated web origins if ever testing via browser.
4. Deploy and verify `https://<your-api-domain>.vercel.app/health` returns `{ "ok": true, "serverTime": "..." }` and `/health/db` returns `{ "ok": true }`.

---

## 4. Build Mobile & Tablet Apps with EAS

1. Sign in and link the Expo project from `/app`:
   ```bash
   cd app
   npx eas-cli login
   npx eas-cli project:init
   ```
   *(Review `app/app.json` after `project:init` if Expo inserts `extra.eas.projectId` and adjust `bundleIdentifier` / `android.package` if using your own domain.)*
2. Replace the single API URL placeholder **`https://philsalon-api.vercel.app`** in [eas.json](file:///home/faiz/Desktop/Philsalon/app/eas.json) (`build.preview.env.EXPO_PUBLIC_API_URL`, which `production` inherits via `"extends": "preview"`) once your Vercel URL is live, or override per environment in EAS Dashboard.
   - **Release URL Guard**: `eas-build-post-install` runs [check-release-api-url.mjs](file:///home/faiz/Desktop/Philsalon/scripts/check-release-api-url.mjs) and fails `preview`/`production` builds if `EXPO_PUBLIC_API_URL` is missing, not `https://`, or points to `localhost`, `127.0.0.1`, `10.0.2.2`, `.local`, or any private IP range.
   - **Transport & Permissions**: [app.json](file:///home/faiz/Desktop/Philsalon/app/app.json) disables cleartext traffic in release builds (no `usesCleartextTraffic`, no iOS ATS exceptions) and strips unused Android permissions via `permissions: []` + `blockedPermissions`.
3. Build Android internal APK (`preview` profile in [eas.json](file:///home/faiz/Desktop/Philsalon/app/eas.json)):
   ```bash
   npx eas-cli build --platform android --profile preview
   ```
4. Build iOS TestFlight (`production` profile) and submit:
   ```bash
   npx eas-cli build --platform ios --profile production
   npx eas-cli submit --platform ios --latest
   ```

### Replacing Placeholder Brand Artwork
Current placeholder icons/splash assets in `/app/assets` are generated via `npm run assets:generate` ([generate-assets.mjs](file:///home/faiz/Desktop/Philsalon/scripts/generate-assets.mjs)) using the `#121212` background that matches `_layout.tsx` and `Screen.tsx` (preventing any white flash between native splash and React hydration). To replace with final artwork later:
- `app/assets/icon.png` — `1024x1024` **opaque** PNG (no transparency/alpha channel for App Store).
- `app/assets/adaptive-icon.png` — `1024x1024` transparent PNG keeping artwork inside the center `66%` safe circle (`backgroundColor: "#121212"` in `app.json`).
- `app/assets/adaptive-icon-monochrome.png` — `1024x1024` single-color white silhouette on transparent PNG.
- `app/assets/splash-icon.png` — `1024x1024` transparent centered mark rendered on `#121212`.
- `app/assets/favicon.png` — `64x64` PNG.

---

## 5. Remote Verification (`smoke-remote.mjs`)

Default mode is **`MODE=readonly`** (verifies `/health`, staff login, barbers, services, admin login, closing summary, ledger, and admin barbers without writing anything):
```bash
API_URL="https://<your-api-domain>.vercel.app" \
STAFF_PIN="<current-staff-pin>" \
ADMIN_EMAIL="<admin-email>" \
ADMIN_PASSWORD="<current-admin-password>" \
npm run smoke:remote
```

Only if you explicitly want to test write + void paths against the deployed API, run **`MODE=full`** with **`SMOKE_ALLOW_WRITES=yes`**. It creates one `1.00 AED` entry, verifies idempotency and audit, immediately voids that entry, prints only the voided entry ID, and never touches barbers, services, or credentials:
```bash
API_URL="https://<your-api-domain>.vercel.app" \
MODE=full \
SMOKE_ALLOW_WRITES=yes \
STAFF_PIN="<current-staff-pin>" \
ADMIN_EMAIL="<admin-email>" \
ADMIN_PASSWORD="<current-admin-password>" \
npm run smoke:remote
```

---

## 6. Go-Live Checklist (Follow in Order)

- [ ] **(a)** Rotate the Neon Postgres database password in the **Neon Console**.
- [ ] **(b)** Paste the **NEW** `DATABASE_URL` into **Vercel Environment Variables** (both Production and Preview), verify `JWT_SECRET` (new `openssl rand -hex 32`) and `ALLOWED_ORIGINS` are set, and update `/api/.env` locally.
- [ ] **(c)** Deploy `/api` on **Vercel** and confirm `/health` returns `200 OK`.
- [ ] **(d)** Sign in on the installed app as Super Admin and **change the Admin Password and Staff PIN inside the app** (the initial seed admin password and initial seed staff PIN are weak and are not the source of truth anymore).
- [ ] **(e)** Run the **readonly** remote smoke test (`npm run smoke:remote`) using the new in-app credentials and confirm all 8 checks pass.
- [ ] **(f)** Take a `pg_dump` backup of Neon before the first real business day:
  ```bash
  pg_dump "$DATABASE_URL" --format=custom --file="philsalon-prelaunch-$(date +%Y%m%d).dump"
  ```
  *(Optional: if you choose to clean pre-launch test artifacts first using [cleanup-test-data.sql](file:///home/faiz/Desktop/Philsalon/scripts/cleanup-test-data.sql), back up before AND/OR immediately after cleanup.)*

