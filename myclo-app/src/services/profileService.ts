import { supabase } from '../lib/supabase'

export type Profile = {
  id: string
  display_name: string | null
  avatar_url: string | null
  bio: string | null
  updated_at: string | null
}

export async function fetchProfile(userId: string): Promise<Profile | null> {
  if (!supabase) {
    return null
  }
  const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle()
  if (error) {
    throw error
  }
  return data as Profile | null
}

export async function upsertProfileFields(params: {
  userId: string
  displayName: string
  bio: string
  avatarUrl?: string
}) {
  if (!supabase) {
    throw new Error('Supabase is not configured')
  }
  const { error } = await supabase.from('profiles').upsert(
    {
      id: params.userId,
      display_name: params.displayName || null,
      bio: params.bio || null,
      avatar_url: params.avatarUrl ?? null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'id' },
  )
  if (error) {
    throw error
  }
}
