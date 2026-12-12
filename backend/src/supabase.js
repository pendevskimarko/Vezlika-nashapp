import { createClient } from '@supabase/supabase-js';

let supabaseClient = null;

export function getSupabase() {
  if (supabaseClient) return supabaseClient;

  const url = process.env.SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_KEY?.trim();

  if (!url || !key) {
    throw new Error('SUPABASE_URL или SUPABASE_SERVICE_KEY не се конфигурирани во backend/.env');
  }

  supabaseClient = createClient(url, key, {
    auth: { persistSession: false }
  });

  return supabaseClient;
}
