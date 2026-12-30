import { createBrowserClient, createServerClient, type CookieOptions } from '@supabase/ssr';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '';
const service = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';

export const isSupabaseConfigured = Boolean(url && anon);

/** Klien browser untuk Auth & query yang dilindungi RLS. */
export function createSupabaseBrowser() {
  if (!isSupabaseConfigured) return null;
  return createBrowserClient(url, anon);
}

/** Klien server (App Router / Route Handler) dengan cookie sesi. */
export function createSupabaseServer(cookies: {
  getAll: () => { name: string; value: string }[];
  setAll: (cookiesToSet: { name: string; value: string; options: CookieOptions }[]) => void;
}): SupabaseClient | null {
  if (!isSupabaseConfigured) return null;
  return createServerClient(url, anon, { cookies });
}

/** Service role: HANYA dipakai di Route Handler server untuk operasi privileged (snapshot, audit, RPC wali). */
export function createSupabaseAdmin(): SupabaseClient | null {
  if (!url || !service) return null;
  return createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
}
