# Philsalon Register — Mobile & Tablet App

## Folder Structure

- `/app/src/app`: Expo Router screens and layouts
  - `_layout.tsx`: SafeAreaProvider, shared `appQueryClient` provider, SecureStore hydration splash
  - `index.tsx`: Startup gate using `resolveStartRoute` (handles locked-barber silent sign-in + offline retry)
  - `staff-login.tsx`: Staff PIN pad + quiet Admin link
  - `barber-picker.tsx`: Responsive active barber grid + confirm sheet with device-lock switch
  - `(staff)/_layout.tsx`: Staff header (acting barber + Switch barber / Log out), global toast, bottom tabs
  - `(staff)/index.tsx`: **New Entry** (services grid, Cash/Card toggle, custom AED keypad, AsyncStorage draft + idempotent save)
  - `(staff)/entries.tsx`: **My Entries** (server-driven Dubai date switcher, entries list, edited/voided badges)
  - `(staff)/entry/[id].tsx`: **Edit & Void Entry** (pure PATCH diff, archived-service snapshot support, unsaved changes & void confirm sheets)
  - `(staff)/services.tsx`: **Services** (renders shared `ServicesManager` with `scope="staff"`)
  - `admin-login.tsx`: Super Admin email + password sign-in
  - `(admin)/_layout.tsx`: Admin header (`Super Admin`, Log out), global toast, bottom tabs (`Closing`, `Ledger`, `Barbers`, `Settings`)
  - `(admin)/index.tsx`: **Daily Closing** (calendar picker, Cash/Card/Collected/Tips/Grand Total cards, per-barber table/cards, voided alert jump)
  - `(admin)/ledger.tsx`: **Ledger** (presets, calendar range, custom HH:mm time keypad, barber/method/voided filters, cursor infinite list)
  - `(admin)/entry/[id].tsx`: **Entry Detail & Audit** (read-only entry + newest-first before/after diff timeline)
  - `(admin)/barbers.tsx`: **Barbers** (add with counter keypad, rename, deactivate/reactivate with last-barber guard)
  - `(admin)/settings.tsx`: **Settings** (shared `ServicesManager` with `scope="admin"`, Change Staff PIN, Change Admin Password, shop info)
- `/app/src/domain`: Pure unit-tested helpers (`keypad.ts`, `entryForm.ts`, `dates.ts`, `services.ts`, `moneyFormat.ts`, `calendar.ts`, `ledger.ts`, `auditDiff.ts`, `adminForms.ts`, `layout.ts`)
- `/app/src/constants`: Shared service icon mapping (`serviceIcons.ts`)
- `/app/src/theme`: Dark charcoal + warm gold design tokens (`colors`, `spacing`, `radii`, `typography`, `touchTargets`, `getMaxFontSizeMultiplier`)
- `/app/src/hooks`: `useLayout()` responsive dimensions hook (`isTablet`, `isLandscape`, `isShortHeight`, `columns`, `touchTarget`, `contentMaxWidth`) and `useReduceMotion()`
- `/app/src/components`: Custom accessible component set (`Screen`, `AppText`, `Button`, `Card`, `PinPad`, `BarberCard`, `ServiceGrid`, `ServiceFormSheet`, `ServicesManager`, `PaymentSelector`, `MoneyKeypadPanel`, `EntryForm`, `CalendarPickerModal`, `TimeKeypadModal`, `ConfirmSheet`, `SwitchRow`, `Toast`, `LoadingState`, `SkeletonList`, `EmptyState`, `ErrorState`, `OfflineBanner`, `AppErrorBoundary`)
- `/app/src/api`: Typed fetch wrapper (`10s` timeout, Zod response validation, central `toUserErrorMessage` error mapping, role-scoped `Authorization` headers) and TanStack Query hooks (`hooks.ts`)
- `/app/src/session`: Zustand store backed by `expo-secure-store` (`store.ts`), singleton `appQueryClient` (`queryClient.ts`), pure `resolveStartRoute()` (`routing.ts`), AsyncStorage entry draft store (`draftStore.ts`), toast store (`toastStore.ts`), and network status store (`networkStore.ts`)

## Session Isolation & Query Cache Rules

- Auth tokens live strictly in `expo-secure-store` (never `AsyncStorage`), split into two independent keys:
  - `philsalon_staff_session_v1`: `{ staffToken, barberToken, lockedBarberId, barber }`
  - `philsalon_admin_session_v1`: `{ adminToken, adminEmail }`
- Staff/barber API calls always send `staff`/`barber` tokens; admin API calls always send `admin` tokens. Admin tokens are never sent on staff routes and vice versa.
- TanStack Query keys are strictly separated under `['staff', ...]` and `['admin', ...]`, and **the entire `appQueryClient` cache is cleared whenever either role logs out or gets a `401`**.
- **Token versioning & deactivation**:
  - Changing the staff PIN in Super Admin Settings bumps `staff_token_version` server-side; existing staff/barber tokens receive `401` and prompt for the new PIN while preserving device locks.
  - Deactivating a barber immediately rejects that barber's token with `401` on the next API call.
  - Changing the admin password returns a fresh admin token for the current device and revokes older admin sessions.

## Responsive Layout Rules

- Computed centrally via `computeLayoutInfo(width, height)` in `/app/src/domain/layout.ts` and consumed via `useLayout()`:
  - **Tablet breakpoint**: `isTablet = width >= 600`
  - **Orientation**: `isLandscape = width > height`
  - **Short height mode**: `isShortHeight = height < 500` (compacts headers, keypads, modal heights, and footers on landscape phones)
  - **Content max width**: `520dp` on phones, `720dp` on portrait tablets, `920dp` on landscape tablets
  - **Service grid columns**: `2` portrait phone, `3` landscape phone / portrait tablet, `4` landscape tablet
  - **Minimum touch target**: `48dp` on phones, `56dp` on tablets (`hitSlop` added to smaller header/icon controls)
- Modals and bottom sheets use `react-native-safe-area-context` (`insets.top` / `insets.bottom`) and wrap long content in `ScrollView` so buttons stay reachable in landscape.

## Accessibility, Typography & Contrast (WCAG AA)

- **Dynamic Type / Font Scaling**: All text sets `allowFontScaling` with variant-aware caps in `getMaxFontSizeMultiplier(variant, dense)`:
  - `1.3x` for dense controls, keypads, pills, badges, captions, labels, and tabular numerals (`dense` flag also caps any text inside compact grids/rows)
  - `1.4x` for `display`, `title`, and text inputs
  - `1.6x` for `body` and `heading`
- **Verified WCAG AA Palette Ratios** (`>= 4.5:1` for normal text):
  - `textPrimary (#F5F2EB)` on `background (#121212)`: `16.76:1`
  - `textPrimary (#F5F2EB)` on `surface (#1C1C1E)`: `15.22:1`
  - `textSecondary (#A1A1AA)` on `surface (#1C1C1E)`: `6.64:1`
  - `accent (#C9A24D)` on `surface (#1C1C1E)`: `7.10:1`
  - `textInverse (#121212)` on `accent (#C9A24D)`: `7.81:1`
  - `danger (#F87171)` on `surface (#1C1C1E)`: `6.15:1`
  - `textPrimary (#F5F2EB)` on `dangerFill (#B91C1C)`: `5.79:1`
  - `success (#4ADE80)` on `surface (#1C1C1E)`: `9.76:1`
  - `warning (#FBBF24)` on `surface (#1C1C1E)`: `10.19:1`
- **Screen Readers & Focus**: All interactive buttons/tiles/rows declare `accessibilityRole`, concise `accessibilityLabel`, and `accessibilityState` (`selected`, `checked`, `disabled`, `expanded`). Decorative icons are hidden with `accessibilityElementsHidden` and `importantForAccessibility="no-hide-descendants"`. Open modals/sheets use `accessibilityViewIsModal`, and `Toast` announces updates via `AccessibilityInfo.announceForAccessibility`.
- **Reduce Motion**: `useReduceMotion()` subscribes to `AccessibilityInfo.isReduceMotionEnabled()`; when enabled, modals, transitions, and `SkeletonList` pulse animations disable motion.
- **Navigation & Error Resilience**: Staff and Admin tab navigators set `backBehavior="initialRoute"`; open modals handle `onRequestClose` before screen-level `BackHandler` listeners run; network/timeout errors surface the slim `OfflineBanner` and safe user-facing messages via `toUserErrorMessage`; root `AppErrorBoundary` offers a safe `Restart` that preserves session tokens and drafts.

## Haptic Vocabulary

Defined centrally in `/app/src/utils/haptics.ts` behind a single `HAPTICS_ENABLED = true` constant guard (no settings UI toggle):
- `hapticTap()`: light impact on keypad keys, navigation arrows, icon actions
- `hapticSelect()`: selection feedback on services, payment method, filters, switches
- `hapticSuccess()`: success notification on completed save, void, or credential change
- `hapticWarning()`: warning notification on dangerous confirmation sheets (void / deactivate)
- `hapticError()`: error notification on failed PIN, invalid input, or request error

## Environment Keys

- `/app/.env` contains only public client config:
  - `EXPO_PUBLIC_API_URL`: Base URL for the Hono API (e.g. `http://<LAN-IP>:3001` for local Wi-Fi testing, `http://10.0.2.2:3001` for Android emulator).
- **Transport security**: Plain HTTP (`http://...`) is acceptable for local Wi-Fi development only. **Release builds (Phase 8) must use the HTTPS Vercel URL.**

## Running on a Physical Device

1. Ensure the API is running locally (`npm run dev:api` from repo root, bound to `0.0.0.0:3001`).
2. Set `EXPO_PUBLIC_API_URL=http://<YOUR_LAPTOP_LAN_IP>:3001` in `/app/.env`.
3. Connect your phone/tablet to the **same Wi-Fi network** as your laptop.
4. Start Expo from `/app`:
   ```bash
   npm run dev:app
   ```
5. Scan the QR code with Expo Go (or open in your EAS development build).
