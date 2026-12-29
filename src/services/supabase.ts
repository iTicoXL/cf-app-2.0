import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';
import { secureStorage } from './secureStorage';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim();
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
export const canPreview = __DEV__ && !url && !key;

const validUrl = url && (
  /^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(url) ||
  (__DEV__ && /^http:\/\/(localhost|127\.0\.0\.1):\d+\/?$/.test(url))
);

export const supabase =
  url &&
  validUrl &&
  key &&
  /^sb_publishable_[\w-]+$/.test(key)
    ? createClient(url, key, {
        auth: {
          storage: Platform.OS === 'web' ? undefined : secureStorage,
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: Platform.OS === 'web',
        },
      })
    : null;
