# Philsalon Register — API Reference

Base URL: `http://0.0.0.0:3001` (local dev over Wi-Fi) or deployed HTTPS Vercel URL.
> **Note:** Plain HTTP is acceptable for local LAN development only. Release app builds (Phase 8) must use the HTTPS Vercel URL.
All timestamps are captured server-side (`now()`) and grouped/displayed in `Asia/Dubai` (`UTC+4`). Money values are strings matching `^\d{1,8}(\.\d{1,2})?$`.

## Auth Flow & Token Versioning

1. **Staff / Barber flow**
   - `POST /auth/staff` with `{ pin }` verifies against the hashed shop PIN and returns a `staff` JWT (30d) stamped with `tv` (`settings.staff_token_version`, defaulting to `0`).
   - `GET /barbers` lists active barbers (`id`, `name`, `counterNo`).
   - `POST /auth/staff/barber` with `{ barberId }` upgrades the session to a `barber` JWT (30d) containing `{ barberId, tv }`.
   - `requireBarber` verifies `tv` matches `staff_token_version` AND checks `barbers.is_active` via a single primary-key lookup so deactivated barbers are signed out immediately (`401 BARBER_INACTIVE`).
2. **Super Admin flow**
   - `POST /auth/admin` with `{ email, password }` returns an `admin` JWT (12h) stamped with `tv` (`settings.admin_token_version`, defaulting to `0`).
   - `admin` tokens cannot call barber/staff routes (`403`), and `staff`/`barber` tokens cannot call `/admin/*` routes (`403`).
3. **Rate limiting**
   - `/auth/*`, `PATCH /admin/settings/staff-pin`, and `PATCH /admin/settings/password` enforce a Postgres-backed limit (`auth_attempts`) of **5 failed attempts per 15 minutes per IP + route**, returning `429` with `Retry-After`. Successful verification resets the counter.

## Changing Credentials

- `db:seed` is insert-only for `admins` and `settings.staff_pin_hash` so re-running seeds never overwrites live credentials.
- In-app Super Admin **Settings** (`PATCH /admin/settings/staff-pin` and `PATCH /admin/settings/password`) updates hashes in Postgres and bumps `staff_token_version` / `admin_token_version` to revoke old tokens immediately.
- Once credentials are changed in-app, `SEED_*` values in `/api/.env` are **no longer** the source of truth; running `npm run db:set-credentials --workspace=@philsalon/api` overwrites the in-app credentials with `/api/.env` and bumps both token versions.

## Summary Totals Semantics (`GET /admin/summary`)

All summary totals exclude voided entries (`is_voided = false`) and are summed in Postgres `NUMERIC`:
- `totals.cash`: Cash service sales (`SUM(amount)` for `CASH`)
- `totals.card`: Card service sales (`SUM(amount)` for `CARD`)
- `totals.cashTips`: Cash tips (`SUM(tip)` for `CASH`)
- `totals.cardTips`: Card tips (`SUM(tip)` for `CARD`)
- `totals.totalTips`: `cashTips + cardTips`
- `totals.cashCollected`: `cash + cashTips` (cash expected in drawer)
- `totals.cardCollected`: `card + cardTips` (total card terminal receipts)
- **`totals.grandTotal`**: `cash + card + totalTips` (**explicitly includes tips**, i.e., total collected across Cash + Card + Tips)
- `totals.customerCount`: count of non-voided entries
- `voidedCount`: count of voided entries on that Dubai day
- Also returns `date`, `todayDubai`, `timezone`, `updatedDubaiTime`, and `perBarber[]`.

## Error Format

All errors return a consistent JSON shape (`ApiErrorSchema`):

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Human-readable message",
    "details": {}
  }
}
```

## Endpoints

| Method | Path | Role | Purpose |
| --- | --- | --- | --- |
| `GET` | `/`, `/health` | Public | Returns `{ ok: true, serverTime }` in production (`shop`/`timezone` only in dev/test) |
| `GET` | `/health/db` | Public | Executes `SELECT 1` against Postgres and returns `{ ok: true }` (`503` `{ ok: false }` on failure) |
| `POST` | `/auth/staff` | Public | Verify shop PIN; return `staff` JWT (30d) |
| `POST` | `/auth/staff/barber` | Staff | Pick active barber; return `barber` JWT (30d) |
| `POST` | `/auth/admin` | Public | Admin email/password login; return `admin` JWT (12h) |
| `GET` | `/barbers` | Staff | List active barbers ordered by `counterNo` |
| `GET` | `/admin/barbers` | Admin | List all barbers (active + inactive) |
| `POST` | `/admin/barbers` | Admin | Create barber (`name` 1–40 chars, unique `counterNo` 1–99) |
| `PATCH` | `/admin/barbers/:id` | Admin | Rename or activate/deactivate barber (`409` if last active barber) |
| `GET` | `/services` | Staff | List active services (`?includeArchived=true` includes archived) |
| `POST` | `/services` | Staff | Create service (40-char max trimmed name, unique active name) |
| `PATCH` | `/services/:id` | Staff | Update service or restore (`isActive: true` places at end) |
| `POST` | `/services/reorder` | Staff | Reorder active services atomically (`{ orderedIds }`) |
| `DELETE` | `/services/:id` | Staff | Archive service (`isActive = false`, `409` if last active) |
| `GET/POST/PATCH/DELETE` | `/admin/services*` | Admin | Same service management endpoints guarded by `requireAdmin` |
| `POST` | `/entries` | Barber | Create entry with idempotency key (`201` new, `200` replay) |
| `GET` | `/entries` | Barber | List acting barber's entries for `?date=YYYY-MM-DD` (`date`, `todayDubai`, `items`) |
| `PATCH` | `/entries/:id` | Barber (owner) | Edit own non-voided entry + write `entry_audit` row |
| `POST` | `/entries/:id/void` | Barber (owner) | Idempotently void own entry + write `entry_audit` row |
| `GET` | `/admin/summary` | Admin | Daily Closing totals (`cashCollected`, `cardCollected`, `grandTotal` incl. tips) + `perBarber` |
| `GET` | `/admin/ledger` | Admin | Cursor-paginated ledger filtered by Dubai range, barber, counter, method, voided |
| `GET` | `/admin/entries/:id/audit` | Admin | Entry details (`voidedByName`, `voidedDubaiTime`) + audit history newest first |
| `PATCH` | `/admin/settings/staff-pin` | Admin | Verify current password, update shop PIN hash, bump `staff_token_version` |
| `PATCH` | `/admin/settings/password` | Admin | Verify current password, update admin password hash, bump `admin_token_version`, return fresh JWT |
