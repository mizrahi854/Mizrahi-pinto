import 'react-native-url-polyfill/auto';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { CLOUD } from '@/config/cloud';

/**
 * Supabase client (auth + cloud sync + push subscriptions). Only the public URL and publishable key are used here;
 * never put a service-role key in the app. "Continue without an account" still works fully offline (local mode).
 */

const url = CLOUD.url;
const key = CLOUD.publishableKey;

export const supabaseConfigured = !!(url && key);

export const supabase: SupabaseClient | null = supabaseConfigured
  ? createClient(url!, key!, {
      auth: {
        storage: AsyncStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: Platform.OS === 'web',
      },
    })
  : null;
