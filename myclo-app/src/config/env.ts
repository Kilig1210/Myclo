export const env = {
  supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL ?? '',
  supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '',
  bffBaseUrl: process.env.EXPO_PUBLIC_BFF_BASE_URL ?? '',
}

export const hasSupabaseConfig = Boolean(env.supabaseUrl && env.supabaseAnonKey)
export const hasBffConfig = Boolean(env.bffBaseUrl)
