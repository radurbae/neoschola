import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";

// Penyimpanan lintas platform: localStorage di Web, Expo SecureStore di Native,
// dan fallback memori saat berjalan di lingkungan test atau saat storage gagal.
const memoryStorage: Record<string, string> = {};

export function isWebStorageAvailable(): boolean {
  return (
    Platform.OS === "web" &&
    typeof window !== "undefined" &&
    Boolean(window.localStorage)
  );
}

/**
 * Membaca nilai secara sinkron. Hanya menjamin data terbaru di Web dan di
 * lingkungan yang memakai fallback memori; pada Native gunakan storageGet.
 */
export function storageGetSync(key: string): string | null {
  try {
    if (isWebStorageAvailable()) {
      const value = window.localStorage.getItem(key);
      if (value !== null) return value;
    }
  } catch {}
  return memoryStorage[key] ?? null;
}

export async function storageGet(key: string): Promise<string | null> {
  try {
    if (isWebStorageAvailable()) {
      const value = window.localStorage.getItem(key);
      if (value !== null) {
        memoryStorage[key] = value;
        return value;
      }
      return memoryStorage[key] ?? null;
    }
    if (Platform.OS !== "web" && typeof SecureStore.getItemAsync === "function") {
      const value = await SecureStore.getItemAsync(key);
      if (value !== null) {
        memoryStorage[key] = value;
        return value;
      }
      return memoryStorage[key] ?? null;
    }
  } catch {}
  return memoryStorage[key] ?? null;
}

export async function storageSet(key: string, value: string): Promise<void> {
  memoryStorage[key] = value;
  try {
    if (isWebStorageAvailable()) {
      window.localStorage.setItem(key, value);
      return;
    }
    if (Platform.OS !== "web" && typeof SecureStore.setItemAsync === "function") {
      await SecureStore.setItemAsync(key, value);
    }
  } catch {}
}

export async function storageRemove(key: string): Promise<void> {
  delete memoryStorage[key];
  try {
    if (isWebStorageAvailable()) {
      window.localStorage.removeItem(key);
      return;
    }
    if (Platform.OS !== "web" && typeof SecureStore.deleteItemAsync === "function") {
      await SecureStore.deleteItemAsync(key);
    }
  } catch {}
}
