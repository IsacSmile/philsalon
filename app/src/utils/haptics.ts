import { Platform } from 'react-native';
import * as Haptics from 'expo-haptics';

/** Single in-app toggle to enable or disable all haptic feedback. */
export const HAPTICS_ENABLED = true;

function canFireHaptics(): boolean {
  return HAPTICS_ENABLED && Platform.OS !== 'web';
}

/** Very light tap for keypad keys and standard button presses. */
export function hapticTap(): void {
  if (!canFireHaptics()) return;
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
}

/** Subtle selection feedback for service tiles, payment toggles, and switches. */
export function hapticSelect(): void {
  if (!canFireHaptics()) return;
  void Haptics.selectionAsync().catch(() => undefined);
}

/** Positive completion feedback for saves, updates, and restores. */
export function hapticSuccess(): void {
  if (!canFireHaptics()) return;
  void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
}

/** Cautionary feedback for void, archive, and deactivate confirmations. */
export function hapticWarning(): void {
  if (!canFireHaptics()) return;
  void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => undefined);
}

/** Error feedback for wrong PIN and failed validations/submissions. */
export function hapticError(): void {
  if (!canFireHaptics()) return;
  void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => undefined);
}

// Legacy aliases kept so existing imports stay compatible
export const triggerLightHaptic = hapticTap;
export const triggerSuccessHaptic = hapticSuccess;
export const triggerErrorHaptic = hapticError;
