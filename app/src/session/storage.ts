import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

export const STAFF_SESSION_KEY = 'philsalon_staff_session_v1';
export const ADMIN_SESSION_KEY = 'philsalon_admin_session_v1';
export const REMEMBERED_STAFF_PIN_KEY = 'philsalon_remembered_staff_pin_v1';
export const REMEMBERED_ADMIN_CRED_KEY = 'philsalon_remembered_admin_cred_v1';

// Web fallback only (native iOS/Android always use expo-secure-store).
const webMemoryStore = new Map<string, string>();

export async function readSecureItem(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    return webMemoryStore.get(key) ?? null;
  }
  return SecureStore.getItemAsync(key);
}

export async function writeSecureItem(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    webMemoryStore.set(key, value);
    return;
  }
  await SecureStore.setItemAsync(key, value);
}

export async function deleteSecureItem(key: string): Promise<void> {
  if (Platform.OS === 'web') {
    webMemoryStore.delete(key);
    return;
  }
  await SecureStore.deleteItemAsync(key);
}
