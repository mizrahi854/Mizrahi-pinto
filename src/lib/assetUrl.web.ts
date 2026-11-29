import Constants from 'expo-constants';

/** URL of a file in /public: production serves it under the base path, the dev server at the root. */
const BASE = ((Constants.expoConfig as any)?.experiments?.baseUrl as string | undefined) ?? '';
const prefix = typeof window !== 'undefined' && BASE && window.location.pathname.startsWith(BASE) ? BASE : '';
export const assetUrl = (path: string): string | undefined => `${prefix}/${path.replace(/^\//, '')}`;
