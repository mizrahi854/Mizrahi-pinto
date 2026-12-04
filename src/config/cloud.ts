/**
 * MIZRAHI PINTO cloud backend (Supabase). These are PUBLIC values: the project URL and the publishable key are meant
 * to ship inside the app; every table is protected by Row Level Security. Secret keys (service role, VAPID private)
 * live only on the server and are never part of this repository. Override with EXPO_PUBLIC_SUPABASE_URL /
 * EXPO_PUBLIC_SUPABASE_ANON_KEY at build time to point at another project.
 */
export const CLOUD = {
  url: process.env.EXPO_PUBLIC_SUPABASE_URL || 'https://epmefghiziadiymdlvhv.supabase.co',
  publishableKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || 'sb_publishable_IdYXWWOV7uW926envp2o5Q_uOy9R4TP',
} as const;
