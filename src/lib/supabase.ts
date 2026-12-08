import { createClient } from '@supabase/supabase-js'

// Yayınlanabilir (public) anahtar: tarayıcıda bulunması güvenlidir, erişimi RLS kuralları sınırlar.
const url = import.meta.env.VITE_SUPABASE_URL ?? 'https://bwaxbfdsxcllpyvghtbk.supabase.co'
const key = import.meta.env.VITE_SUPABASE_KEY ?? 'sb_publishable_InTPMKmdlozWXVPLqMhSzA_B5Tsz9t-'

export const supabase = createClient(url, key, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
})
