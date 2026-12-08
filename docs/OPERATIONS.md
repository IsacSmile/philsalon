# Philsalon Register — Shop Operations & Maintenance Guide

## 1. Daily Barbershop Workflow

### Counter Tablet / Barber Phone Setup
1. Staff opens the app and enters the **Shop Staff PIN** (`4-8` digits).
2. On the **Barber Picker** screen, select the barber at that counter.
   - Turn **"Lock this device to [Barber]"** **ON** on a barber's personal phone or dedicated counter tablet so subsequent PIN logins open directly into their New Entry screen.
   - Leave device lock **OFF** on a shared multi-barber station.

### Recording, Editing & Voiding Entries
- **New Entry**: Tap one or more services, choose **Cash** or **Card**, enter the **Amount** (and optional **Tip**) on the AED keypad, and tap **Save**.
  - Unfinished forms are saved as a local draft across temporary interruptions; saving uses a UUID `idempotencyKey` so retrying on weak Wi-Fi never double-charges.
- **My Entries**: Shows that barber's entries for the selected Dubai day (`Asia/Dubai`, midnight cutoff). Tap any non-voided entry to edit services, method, amount, or tip (logged in `entry_audit`), or **Void entry** with confirmation. Voided entries remain visible but greyed out and struck through, and are excluded from revenue totals.
- **Services**: Any staff member (and Admin via Settings) can add, rename, change icon, reorder, archive, or restore services. At least one active service must always remain.

### End-of-Day Closing (Super Admin)
1. Tap **Admin** on the staff login screen and sign in with the Super Admin email and password.
2. **Closing** shows Cash Collected (`Sales + Tips`), Card Collected (`Sales + Tips`), Grand Total, Total Tips, Customer Count, and the **Per-Barber Breakdown**.
3. If any entries were voided that day, tap the voided alert chip to jump straight to those entries in **Ledger** and review their audit history.

---

## 2. Pre-Existing Test Data in Production

The live Neon database contains harmless pre-go-live artifacts from initial test runs:
- **Voided smoke-test entries** (`is_voided = true`): excluded from all revenue and tip totals, shown only in **Ledger** when **Include voided entries** is switched ON.
- **Archived test service `"ZZ Smoke Test v2"`**: hidden from New Entry, shown only under the collapsed **Archived** group on Services.

Because the app intentionally blocks hard-deleting entries or services, these cannot be removed inside the UI. They do not affect daily closing figures. To delete them manually from Postgres, inspect and run [cleanup-test-data.sql](file:///home/faiz/Desktop/Philsalon/scripts/cleanup-test-data.sql) in `psql` / Neon SQL Editor after taking a backup.

---

## 3. Credential Rotation & Session Recovery

- **Routine changes (recommended)**: Change the Staff PIN or Admin Password inside **Super Admin -> Settings -> Security & Info**.
  - Changing the Staff PIN increments `staff_token_version`, signing out all staff/barber tokens immediately on their next API request while **keeping device locks intact** (locked devices ask only for the new PIN, then resume on the locked barber).
  - Changing the Admin Password returns a fresh token to the current device and revokes other admin sessions.
  - Deactivating a barber in **Admin -> Barbers** immediately invalidates that barber's active tokens (`401`).
- **Emergency CLI reset**: Only if all admins are locked out, update `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`, and `SEED_STAFF_PIN` in `/api/.env` and run:
  ```bash
  npm run db:set-credentials --workspace=@philsalon/api -- --confirm
  ```
  Always pass `--confirm`. Never leave weak passwords in `.env` after using it.

---

## 4. Backups, Restore & Future Migrations

### Taking a Backup
Run `pg_dump` using your local `/api/.env` `DATABASE_URL` (do not echo or log the URL):
```bash
set -a && source api/.env && set +a
pg_dump "$DATABASE_URL" --format=custom --no-owner --file="backup-philsalon-$(date +%Y%m%d-%H%M).dump"
```
Keep regular periodic backups (e.g. weekly or before any schema migration) in an encrypted folder / cloud drive outside git.

### Restoring from Backup
```bash
set -a && source api/.env && set +a
pg_restore --clean --if-exists --no-owner --dbname="$DATABASE_URL" backup-philsalon-YYYYMMDD-HHMM.dump
```

### Future Schema Migrations
1. Back up the database first (`pg_dump` above).
2. Run migrations:
   ```bash
   npm run db:migrate --workspace=@philsalon/api
   ```
3. Verify schema & counts:
   ```bash
   npm run db:verify --workspace=@philsalon/api
   ```

---

## 5. Troubleshooting

- **App shows `"No connection · Check Wi-Fi and retry"`**: Confirm device Wi-Fi works, check Vercel deployment status, and test `https://<your-api-domain>.vercel.app/health` in a browser.
- **`429` Too many login attempts**: Rate-limited per IP and route (`5` failed attempts in `15` minutes in `auth_attempts`). Wait the displayed number of minutes before retrying; successful login clears the counter.
- **Monitoring**: Check **Vercel Logs** (function invocations / `500` errors) and **Neon Console** (compute hours, storage, connection count).

