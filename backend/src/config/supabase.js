import { createClient } from '@supabase/supabase-js';
import { env } from './env.js';

// This privileged client is server-only. Session persistence and token refresh
// are browser concerns and are intentionally disabled here.
export const supabase = createClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
  auth: {
    autoRefreshToken: false,
    detectSessionInUrl: false,
    persistSession: false,
  },
});
