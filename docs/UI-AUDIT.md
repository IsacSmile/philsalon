# Philsalon Register — Phase 7 UI Audit

Audit across every screen, layout shell, sheet, dialog, and picker in `/app/src/app` and `/app/src/components`.
Status legend: **Pass** (verified compliant) | **Fixed** (updated during Phase 7 polish pass).

## Audit Matrix

| Screen / Modal | Loading | Empty | Error + Retry | Portrait Phone | Landscape Phone (`height < 500`) | Portrait Tablet (`width >= 600`) | Landscape Tablet | Large Font (`<= 1.3x` dense / `1.6x` body) | Screen Reader Labels & Focus | Fix Notes |
|---|---|---|---|---|---|---|---|---|---|---|
| `index.tsx` (Startup Gate) | Pass | N/A | Fixed | Pass | Pass | Pass | Pass | Pass | Pass | Switched error display to central `toUserErrorMessage` (no raw client/network details). |
| `staff-login.tsx` | Pass | N/A | Fixed | Pass | Fixed | Pass | Pass | Fixed | Pass | Added `isShortHeight` compact header/pad sizing, central `toUserErrorMessage`, `hapticSuccess`, `hitSlop={8}` on Admin button, dense scaling caps. |
| `barber-picker.tsx` | Fixed | Fixed | Fixed | Pass | Pass | Pass | Pass | Fixed | Fixed | Replaced generic spinner with `SkeletonList`, added `EmptyState` when no active barbers exist, wired `toUserErrorMessage` and `hapticSuccess`/`hapticError`, added compact `BarberCard` scaling for `isShortHeight`. |
| `(staff)/_layout.tsx` (Shell & Menu) | N/A | N/A | Fixed | Pass | Pass | Pass | Pass | Fixed | Fixed | Mounted `<OfflineBanner />`, set `backBehavior="initialRoute"`, `tabBarAllowFontScaling`, `accessibilityViewIsModal` on Staff Menu modal, `useReduceMotion`, `hapticTap`, hidden decorative icons. |
| `(staff)/index.tsx` (New Entry) | Pass | Fixed | Fixed | Pass | Fixed | Pass | Pass | Fixed | Fixed | Stabilized `useCallback` keypad/grid handlers, moved error banner inside `ScrollView` so Save footer remains reachable in `~360px` landscape, added `EmptyState`, `isShortHeight` compact keypad/footer, `adjustsFontSizeToFit`, `dense` font caps, `accessibilityState` on selectable controls. |
| `(staff)/entries.tsx` (My Entries) | Fixed | Fixed | Pass | Pass | Fixed | Pass | Pass | Fixed | Fixed | Extracted memoized `EntryListRow`, replaced spinner with `SkeletonList`, added unified `EmptyState`, `FlatList` window tuning (`initialNumToRender={12}`, `windowSize={7}`), `isShortHeight` compact date bar, hidden decorative icons. |
| `(staff)/entry/[id].tsx` (Edit & Void) | Pass | N/A | Fixed | Pass | Fixed | Pass | Pass | Pass | Fixed | Guarded Android hardware `BackHandler` when ConfirmSheet is open so back closes the sheet before navigating back; wired `toUserErrorMessage` and stable `useCallback` handlers. |
| `(staff)/services.tsx` / `ServicesManager.tsx` | Fixed | Fixed | Pass | Pass | Pass | Pass | Pass | Fixed | Fixed | Extracted memoized `ActiveServiceRow`, replaced initial spinner with `SkeletonList`, used shared `EmptyState`, wired `toUserErrorMessage` and semantic haptics, hid decorative icons. |
| `admin-login.tsx` | Pass | N/A | Fixed | Pass | Pass | Pass | Pass | Fixed | Fixed | Wired `toUserErrorMessage`, `maxFontSizeMultiplier={1.4}` on text inputs, `hapticSuccess`/`hapticError`, hid decorative password-eye icon inside accessible `Pressable`. |
| `(admin)/_layout.tsx` (Shell & Menu) | N/A | N/A | Fixed | Pass | Pass | Pass | Pass | Fixed | Fixed | Mounted `<OfflineBanner />`, set `backBehavior="initialRoute"`, `tabBarAllowFontScaling`, `accessibilityViewIsModal` on Admin Menu modal, `useReduceMotion`, `hapticTap`, hidden decorative icons. |
| `(admin)/index.tsx` (Daily Closing) | Pass | N/A | Fixed | Pass | Fixed | Pass | Pass | Fixed | Fixed | Wired `toUserErrorMessage`, `isShortHeight` compact date bar, `dense` caps on metric numerals and tablet table cells, `hapticTap`, hidden decorative icons. |
| `(admin)/ledger.tsx` (Ledger + Filters) | Fixed | Fixed | Fixed | Pass | Fixed | Pass | Pass | Fixed | Fixed | Extracted memoized `LedgerListRow`, replaced spinner with `SkeletonList` and inline empty box with `EmptyState` (`Clear filters`), made filter drawer scrollable (`maxHeight: 210` in short height), added `FlatList` tuning (`12` / `7`), wired `toUserErrorMessage`, `hapticSelect`/`hapticTap`, `accessibilityState={{ selected }}`, hidden decorative icons. |
| `(admin)/entry/[id].tsx` (Entry Audit) | Pass | Pass | Fixed | Pass | Pass | Pass | Pass | Pass | Fixed | Wired `toUserErrorMessage`, `hapticTap`, hidden decorative back chevron. |
| `(admin)/barbers.tsx` (Barbers + Add/Rename Modal) | Fixed | Fixed | Fixed | Pass | Fixed | Pass | Pass | Fixed | Fixed | Extracted memoized `BarberAdminRow`, replaced spinner with `SkeletonList`, added `EmptyState`, wired `toUserErrorMessage` and haptics, added `insets.top`/`insets.bottom`, `isShortHeight`, `useReduceMotion`, `accessibilityViewIsModal`, and `maxFontSizeMultiplier={1.4}` to Add/Rename modal. |
| `(admin)/settings.tsx` (Settings) | Pass | N/A | Fixed | Pass | Pass | Pass | Pass | Fixed | Fixed | Wired `toUserErrorMessage`, `hapticSelect`/`hapticSuccess`/`hapticError`, and `maxFontSizeMultiplier={1.4}` on PIN/password `TextInput`s. |
| `ConfirmSheet.tsx` | N/A | N/A | N/A | Pass | Fixed | Pass | Pass | Pass | Fixed | Added `insets.bottom` padding, `useReduceMotion` animation toggle, `accessibilityViewIsModal`, `hapticWarning()` on dangerous confirmations, hidden scrim pressable. |
| `ServiceFormSheet.tsx` | N/A | N/A | Fixed | Pass | Fixed | Pass | Pass | Fixed | Fixed | Added `insets.top`/`insets.bottom`, `isShortHeight` height/spacing compaction, `useReduceMotion`, `accessibilityViewIsModal`, `maxFontSizeMultiplier={1.4}` on `TextInput`, `hapticSelect`, hidden decorative icons. |
| `CalendarPickerModal.tsx` | N/A | N/A | N/A | Pass | Fixed | Pass | Pass | Fixed | Fixed | Added `insets.top`/`insets.bottom`, wrapped calendar content in `ScrollView` for short landscape height, added `accessibilityViewIsModal`, `useReduceMotion`, `dense` caps on day cells, hidden decorative icons. |
| `TimeKeypadModal.tsx` | N/A | N/A | N/A | Pass | Fixed | Pass | Pass | Fixed | Fixed | Added `insets.top`/`insets.bottom`, scrollable keypad container for `isShortHeight`, `accessibilityViewIsModal`, `useReduceMotion`, `dense` key scaling, hidden decorative backspace icon. |
| `Toast.tsx`, `OfflineBanner.tsx`, `AppErrorBoundary.tsx` | N/A | N/A | Fixed | Pass | Pass | Pass | Pass | Fixed | Fixed | Added `AccessibilityInfo.announceForAccessibility` on `Toast`, global `OfflineBanner` driven by network/timeout failures, and root `AppErrorBoundary` with non-destructive `Restart`. |

## Automated Static Checks Run

- Luminance contrast check across all palette pairs (`colors.danger` bumped to `#F87171` for `6.15:1` on surface; `colors.dangerFill` `#B91C1C` for `5.79:1` with `#F5F2EB`).
- Vitest coverage verifying `computeLayoutInfo` across portrait/landscape phone, `isShortHeight`, portrait/landscape tablet, `getMaxFontSizeMultiplier`, and `toUserErrorMessage` / `isConnectivityError`.
- ESLint, TypeScript (`tsc --noEmit`), `expo-doctor`, and Android JS bundle export (`expo export --platform android`).

