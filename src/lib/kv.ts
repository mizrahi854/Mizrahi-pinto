import AsyncStorage from '@react-native-async-storage/async-storage';

/** Native key–value store for large cached data (AsyncStorage). The web build uses IndexedDB (kv.web.ts). */
export async function kvGet<T>(key: string): Promise<T | undefined> {
  try {
    const v = await AsyncStorage.getItem(`kv:${key}`);
    return v ? (JSON.parse(v) as T) : undefined;
  } catch {
    return undefined;
  }
}
export async function kvSet(key: string, value: unknown) {
  try { await AsyncStorage.setItem(`kv:${key}`, JSON.stringify(value)); } catch {}
}
export async function kvDel(key: string) {
  try { await AsyncStorage.removeItem(`kv:${key}`); } catch {}
}
