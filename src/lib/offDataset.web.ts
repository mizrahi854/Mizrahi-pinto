import Constants from 'expo-constants';
import { kvGet, kvSet } from './kv';

/**
 * Web/PWA: the Open Food Facts (Israel) dataset is a separate static file (keeps the app bundle small).
 * It is fetched once, stored in IndexedDB, and also precached by the service worker → works offline.
 */
const VERSION = 'off-il@3';
export async function loadOffRaw(): Promise<unknown> {
  const cached = await kvGet<unknown>(VERSION);
  if (cached) return cached;
  const base = ((Constants.expoConfig as any)?.experiments?.baseUrl as string | undefined) ?? '';
  // production serves /public under the base path; the dev server serves it at the root
  for (const url of [...new Set([`${base}/data/off-il.json`, '/data/off-il.json'])]) {
    try {
      const res = await fetch(url);
      if (!res.ok || !(res.headers.get('content-type') ?? '').includes('json')) continue;
      const data = await res.json();
      kvSet(VERSION, data);
      return data;
    } catch {}
  }
  throw new Error('catalogue unavailable');
}
