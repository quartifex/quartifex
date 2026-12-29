export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";

/** False where no keys are set (CI, a fresh clone): the Lab then runs with everyone signed out. */
export const hasSupabase = Boolean(SUPABASE_URL && SUPABASE_KEY);
