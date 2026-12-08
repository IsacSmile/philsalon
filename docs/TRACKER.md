# Philsalon Register — Build Tracker

Status legend: **Done** | **In progress** | **Next** | **Blocked**

## Phases

- [x] **Phase 0 — Done**: Repo scaffold, env setup, lint/TS config, `TRACKER.md`
  - Monorepo workspaces: `/app` (Expo Router + TS), `/api` (Hono + Vercel entry), `/packages/shared` (Zod + shared constants/types), `/docs`
  - Root TypeScript config (`tsconfig.base.json`), ESLint (`eslint.config.mjs`), `.gitignore`
  - `.env.example` templates in `/api` and `/app` (`DATABASE_URL` server-only)
- [x] **Phase 1 — Done**: Neon schema + migrations + seed (4 barbers, 10 services, admin, staff PIN)
  - Drizzle schema (`api/src/db/schema.ts`), Neon HTTP + Pool client (`api/src/db/client.ts`), `drizzle.config.ts`
  - Initial SQL migration (`api/drizzle/0000_illegal_toad_men.sql`) applied to Neon
  - Idempotent seed (`4` barbers, `10` services, `1` admin, `staff_pin_hash`) and `db:verify` passed
  - Shared Zod schemas (`Barber`, `Service`, `Entry`, `PaymentMethod`, `^\d{1,8}(\.\d{1,2})?$`) in `packages/shared`
- [x] **Phase 2 — Done**: API: auth, barbers, services, entries (+ audit, void), summary, ledger, with tests for totals and Dubai-day boundaries
  - Added `auth_attempts` migration (`api/drizzle/0001_exotic_microbe.sql`) applied to Neon
  - Implemented Hono routes, JWT auth (`jose` + `bcryptjs`), DB-backed rate limiting, Dubai-day helpers, cursor pagination, and `db:set-credentials`
  - Verified 15 Vitest unit + Neon integration tests, `lint`, `typecheck`, and full `dev.ts` smoke flow
  - Added API reference in `/docs/API.md`
- [x] **Phase 3 — Done**: App shell: theme, components, navigation, staff login, barber picker, device lock
  - Dark charcoal + warm gold theme tokens (`app/src/theme`), `useLayout` hook, and custom accessible component set (`app/src/components`)
  - Typed API client (`10s` timeout, error classification, independent role token isolation) and Zustand + `expo-secure-store` session store (`resolveStartRoute`)
  - Expo Router screens: `/staff-login`, `/barber-picker`, `/(staff)` tabs + header (`Switch barber` / `Log out`), `/admin-login`, `/(admin)` placeholder
  - Verified `expo-doctor` (20/20), `expo export --platform android`, 7 app unit tests, LAN `0.0.0.0:3001` `/health`, and `/docs/APP.md`
- [x] **Phase 4 — Done**: New Entry screen + My Entries + edit/void flow
  - Updated `GET /entries` to return `todayDubai` from Postgres `Asia/Dubai` clock alongside `date`, `timezone`, and `editedDubaiTime`
  - Built New Entry (`(staff)/index.tsx`) with service icon grid, Cash/Card toggle, custom AED keypad, AsyncStorage draft persistence/pruning, and idempotent retry
  - Built My Entries (`(staff)/entries.tsx`) with server-driven Dubai date switcher and `(staff)/entry/[id].tsx` with pure PATCH diff, unsaved-changes guard, and void ConfirmSheet
  - Verified API + App unit/integration tests, lint, typecheck, `expo-doctor`, Android bundle export, and full local `dev.ts` smoke test
- [x] **Phase 5 — Done**: Services management
  - Enforced transactional last-active-service archive guard (`409`) and strict active/unique reorder validation (`400`) on the API
  - Built `(staff)/services.tsx` with active list, Up/Down optimistic reorder + rollback, collapsed Archived section with Restore, and `ServiceFormSheet` (name validation, counter, icon picker)
  - Verified API + App tests, lint, typecheck, `expo-doctor`, Android bundle export, and `ZZ Smoke Test` service lifecycle
- [x] **Phase 6 — Done**: Super Admin: Daily Closing, Ledger, audit view, manage barbers, settings
  - Added `todayDubai`, `cashCollected`, `cardCollected`, `updatedDubaiTime` to `GET /admin/summary`, mounted shared `/admin/services*`, enforced last-active-barber `409` & `requireBarber` inactive check, and added token-version invalidation (`staff_token_version`, `admin_token_version`) on PIN/password change
  - Built `(admin)` tab navigator (`Closing`, `Ledger`, `Barbers`, `Settings`) + `entry/[id]` read-only audit timeline, pure React Native calendar & time keypad modals, shared `ServicesManager`, and isolated TanStack Query cache clearing on logout
  - Verified API + App unit/integration tests, lint, typecheck, `expo-doctor`, Android bundle export, and read-only admin smoke test
- [x] **Phase 7 — Done**: Tablet/landscape polish, empty/error/loading states, haptics, accessibility
  - Audited every screen and modal in `/docs/UI-AUDIT.md` (landscape phone `height < 500`, tablet widths `720`/`920`, `insets`-aware sheets/modals, scrollable filter drawer)
  - Enforced WCAG AA dark palette (`>= 5.79:1` across all text/fill pairs), `allowFontScaling` caps (`1.3x` dense / `1.4x` titles & inputs / `1.6x` body), `useReduceMotion()`, `accessibilityViewIsModal`, hidden decorative icons, and screen reader announcements
  - Added `SkeletonList`, consistent `EmptyState`, central `toUserErrorMessage` mapper, slim `OfflineBanner`, root `AppErrorBoundary`, and semantic haptic vocabulary (`HAPTICS_ENABLED`)
  - Stabilized New Entry callbacks and memoized list rows (`EntryListRow`, `ActiveServiceRow`, `LedgerListRow`, `BarberAdminRow`)
  - Documented responsive breakpoints, contrast values, haptics, and accessibility in `/docs/APP.md`; added Phase 7 unit tests in `app.unit.test.ts`
- [x] **Phase 8 — Done (code, assets, hardening & runbooks; deploy steps WAITING ON USER)**: Deploy API to Vercel, build with EAS (internal APK + TestFlight), README with setup + env var list
  - Repo hygiene & commit: hardened `.gitignore`, ran working-tree secret scan (`0` leaks), created initial local commit `"Initial commit: Philsalon Register v1"`
  - Self-contained Vercel bundle: moved entry source to `api/src/vercel.ts`, configured `api/scripts/build-vercel.mjs` (`esbuild` -> single `api/index.mjs` targeting `node20`, bundling `@philsalon/shared`, `bcryptjs`, `drizzle-orm`, `@neondatabase/serverless`, `ws` with unresolved-import build guard), wired `buildCommand` in `api/vercel.json`
  - API hardening: Vercel/trusted-hop client IP extraction (`resolveClientIpFromRequest`), security headers (`nosniff`, `no-referrer`, `no-store` on `/auth/*` & `/admin/*`), `16KB` body limit, `fra1` region + `10s` `maxDuration` in `api/vercel.json`, `/health` production redaction + `/health/db` `SELECT 1` probe, production stack/SQL error redaction
  - DB safety & smoke scripts: `ENV_FILE` loader, mandatory `--confirm` on `db:set-credentials`, insert-only `db:seed`, `scripts/smoke-remote.mjs` (`MODE=readonly` default; `MODE=full` requires `SMOKE_ALLOW_WRITES=yes`), and `scripts/cleanup-test-data.sql`
  - Mobile release & assets: `app/app.json` release IDs/minimal permissions/HTTPS-only, `app/eas.json` single-place API URL placeholder inherited by `production`, `eas-build-post-install` HTTPS/private-IP URL guard, `sharp` monogram asset generator (`#121212` splash match), `/README.md`, `/docs/DEPLOY.md`, `/docs/OPERATIONS.md`
  - **WAITING ON USER**: Vercel login/env vars/Preview+Production deploy, EAS login/Android APK & iOS TestFlight builds, in-app Admin password & Staff PIN change, remote smoke run, pre-launch `pg_dump` backup, optional manual `cleanup-test-data.sql` review
- [ ] **Phase 9 — Next** *(optional)*: CSV export of the ledger for the selected range
