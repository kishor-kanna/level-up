// Supabase project for the party (multi-user) feature.
// The anon/publishable key is designed to be public; row-level security (supabase/setup.sql)
// is what keeps each party private and lets people write only their own row.
export const SUPABASE_URL: string = import.meta.env.VITE_SUPABASE_URL ?? ''
export const SUPABASE_KEY: string = import.meta.env.VITE_SUPABASE_KEY ?? ''
