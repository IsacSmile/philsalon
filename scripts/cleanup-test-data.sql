-- Philsalon Register — Optional Manual Cleanup of Pre-Go-Live Smoke Test Artifacts
--
-- DO NOT RUN AUTOMATICALLY.
-- Review the preview queries first, take a pg_dump backup, and run manually in psql or Neon SQL Editor.
--
-- What this removes:
--   1. Audit rows belonging to voided test entries (`entries.is_voided = true`).
--   2. Those voided test entries themselves (cannot be deleted through the app).
--   3. The archived smoke-test service `'ZZ Smoke Test v2'` (`is_active = false`).
--
-- Note: Only run this BEFORE real business voided entries exist, OR add a date/barber filter
-- below if real voided entries have already been recorded!

-- ---------------------------------------------------------------------------
-- 1. Preview rows that would be deleted (run these SELECTs first)
-- ---------------------------------------------------------------------------
-- SELECT id, barber_id, counter_no, amount, tip, created_at, voided_at
-- FROM entries
-- WHERE is_voided = true
-- ORDER BY created_at DESC;
--
-- SELECT ea.id, ea.entry_id, ea.changed_at
-- FROM entry_audit ea
-- JOIN entries e ON e.id = ea.entry_id
-- WHERE e.is_voided = true;
--
-- SELECT id, name, icon, sort_order, is_active
-- FROM services
-- WHERE name = 'ZZ Smoke Test v2' AND is_active = false;

-- ---------------------------------------------------------------------------
-- 2. Execute cleanup transactionally
-- ---------------------------------------------------------------------------
BEGIN;

DELETE FROM entry_audit
WHERE entry_id IN (
  SELECT id
  FROM entries
  WHERE is_voided = true
);

DELETE FROM entries
WHERE is_voided = true;

DELETE FROM services
WHERE name = 'ZZ Smoke Test v2'
  AND is_active = false;

COMMIT;

