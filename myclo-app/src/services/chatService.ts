import { env } from '../config/env'
import { supabase } from '../lib/supabase'
import type { Message, SceneType, WardrobeItem } from '../types'

type ChatResponse = {
  reply: string
  sessionId: string
}

export async function sendChatMessage(params: {
  sessionId?: string
  scene: SceneType
  message: string
  wardrobe: WardrobeItem[]
}) {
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

  const response = await fetch(`${env.bffBaseUrl}/chat`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(params),
  })

  if (!response.ok) {
    const text = await response.text()
    throw new Error(text || 'Chat request failed')
  }

  return (await response.json()) as ChatResponse
}

export function createMessage(role: Message['role'], content: string): Message {
  return {
    id: `${role}-${Date.now()}-${Math.random().toString(16).slice(2)}`,
    role,
    content,
    createdAt: new Date().toISOString(),
  }
}
