import { supabase } from '../lib/supabase'
import type { WardrobeCategory, WardrobeItem } from '../types'

type WardrobeRow = {
  id: string
  user_id: string
  name: string
  category: string
  season: string
  color: string
  image_url: string | null
}

const CATEGORIES: WardrobeCategory[] = ['top', 'bottom', 'dress', 'outerwear', 'accessory']

function mapCategory(value: string): WardrobeCategory {
  return CATEGORIES.includes(value as WardrobeCategory) ? (value as WardrobeCategory) : 'top'
}

function mapSeason(value: string): WardrobeItem['season'] {
  const allowed: WardrobeItem['season'][] = ['spring', 'summer', 'autumn', 'winter', 'all']
  return allowed.includes(value as WardrobeItem['season']) ? (value as WardrobeItem['season']) : 'all'
}

export function mapWardrobeRow(row: WardrobeRow): WardrobeItem {
  return {
    id: row.id,
    name: row.name,
    category: mapCategory(row.category),
    season: mapSeason(row.season),
    color: row.color,
    imageUrl: row.image_url ?? undefined,
  }
}

export async function listWardrobeItems(): Promise<WardrobeItem[]> {
  if (!supabase) {
    throw new Error('Supabase is not configured')
  }
  const { data, error } = await supabase
    .from('wardrobe_items')
    .select('*')
    .order('created_at', { ascending: false })
  if (error) {
    throw error
  }
  return (data as WardrobeRow[]).map(mapWardrobeRow)
}

export async function uploadWardrobeImage(localUri: string, userId: string) {
  if (!supabase) {
    throw new Error('Supabase is not configured')
  }

  const fileName = `${userId}/${Date.now()}.jpg`
  const response = await fetch(localUri)
  const blob = await response.blob()

  const { error } = await supabase.storage.from('wardrobe-images').upload(fileName, blob, {
    contentType: 'image/jpeg',
    upsert: false,
  })

  if (error) {
    throw error
  }

  const { data } = supabase.storage.from('wardrobe-images').getPublicUrl(fileName)
  return data.publicUrl
}

export async function saveWardrobeItem(params: {
  userId: string
  name: string
  category: WardrobeItem['category']
  season: WardrobeItem['season']
  color: string
  imageUrl?: string
}): Promise<WardrobeItem> {
  if (!supabase) {
    throw new Error('Supabase is not configured')
  }

  const { data, error } = await supabase
    .from('wardrobe_items')
    .insert({
      user_id: params.userId,
      name: params.name,
      category: params.category,
      season: params.season,
      color: params.color,
      image_url: params.imageUrl ?? null,
    })
    .select()
    .single()

  if (error) {
    throw error
  }

  return mapWardrobeRow(data as WardrobeRow)
}
