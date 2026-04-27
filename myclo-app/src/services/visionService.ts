import * as FileSystem from 'expo-file-system/legacy'
import { env } from '../config/env'
import { supabase } from '../lib/supabase'
import type { WardrobeItem } from '../types'

type RecognizeResponse = {
  name: string
  category: WardrobeItem['category']
  color: string
  season: WardrobeItem['season']
  confidence: number
}

export async function recognizeWardrobeItem(localUri: string): Promise<RecognizeResponse> {
  if (!env.bffBaseUrl) {
    throw new Error('BFF base URL is not configured')
  }
  if (!supabase) {
    throw new Error('Supabase is not configured')
  }

  const { data: sessionData } = await supabase.auth.getSession()
  const token = sessionData.session?.access_token
  if (!token) {
    throw new Error('Not signed in')
  }

  const imageBase64 = await FileSystem.readAsStringAsync(localUri, {
    encoding: FileSystem.EncodingType.Base64,
  })

  const response = await fetch(`${env.bffBaseUrl}/recognize`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ imageBase64, mimeType: 'image/jpeg' }),
  })

  if (!response.ok) {
    const text = await response.text()
    throw new Error(text || 'Recognition failed')
  }

  return (await response.json()) as RecognizeResponse
}
