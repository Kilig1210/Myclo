import 'dotenv/config'
import cors from 'cors'
import express from 'express'
import { createClient } from '@supabase/supabase-js'
import { getBearerToken, verifyUserIdFromJwt } from './auth/jwt.js'

const app = express()
app.use(cors())
app.use(express.json({ limit: '12mb' }))

const PORT = process.env.PORT || 8787
const MODEL = process.env.LLM_MODEL || 'gpt-4o-mini'
const LLM_BASE_URL = process.env.LLM_BASE_URL || 'https://api.openai.com/v1'
const LLM_API_KEY = process.env.LLM_API_KEY || ''
const SUPABASE_URL = process.env.SUPABASE_URL || ''
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || ''
const SUPABASE_JWT_SECRET = process.env.SUPABASE_JWT_SECRET || ''

const supabase =
  SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY
    ? createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)
    : null

async function getAuthedUserId(req, res) {
  const token = getBearerToken(req)
  if (!token) {
    res.status(401).send('Missing Authorization Bearer token')
    return null
  }

  // Preferred: verify via Supabase Auth API (works for ECC/RSA projects)
  if (supabase) {
    const { data, error } = await supabase.auth.getUser(token)
    if (error || !data?.user?.id) {
      res.status(401).send('Invalid or expired token')
      return null
    }
    return data.user.id
  }

  // Fallback for legacy HS256 setups without Supabase client
  try {
    return verifyUserIdFromJwt(token, SUPABASE_JWT_SECRET)
  } catch {
    res.status(401).send('Invalid or expired token')
    return null
  }
}

function parseJsonFromContent(content) {
  if (!content || typeof content !== 'string') {
    return null
  }
  const cleaned = content.trim()
  try {
    return JSON.parse(cleaned)
  } catch {
    const match = cleaned.match(/\{[\s\S]*\}/)
    if (!match) {
      return null
    }
    try {
      return JSON.parse(match[0])
    } catch {
      return null
    }
  }
}

app.get('/health', (_req, res) => {
  res.json({
    ok: true,
    model: MODEL,
    supabase: Boolean(supabase),
  })
})

app.post('/recognize', async (req, res) => {
  try {
    const userId = await getAuthedUserId(req, res)
    if (!userId) {
      return
    }

    const { imageBase64, mimeType = 'image/jpeg' } = req.body ?? {}
    if (!imageBase64 || typeof imageBase64 !== 'string') {
      return res.status(400).send('Missing imageBase64')
    }
    if (!LLM_API_KEY) {
      return res.status(500).send('LLM_API_KEY is not configured')
    }

    const dataUrl = `data:${mimeType};base64,${imageBase64}`
    const prompt =
      '识别这张服饰图片中的主衣物。严格返回 JSON：{"name":"","category":"top|bottom|dress|outerwear|accessory","color":"","season":"spring|summer|autumn|winter|all","confidence":0到1数字}。如果不确定，给最接近的类别。'

    const response = await fetch(`${LLM_BASE_URL}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${LLM_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: MODEL,
        temperature: 0.1,
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: prompt },
              { type: 'image_url', image_url: { url: dataUrl } },
            ],
          },
        ],
      }),
    })

    if (!response.ok) {
      const errorText = await response.text()
      return res.status(502).send(errorText || 'LLM provider failed')
    }

    const completion = await response.json()
    const content = completion?.choices?.[0]?.message?.content
    const parsed = parseJsonFromContent(content)

    const payload = {
      name: typeof parsed?.name === 'string' ? parsed.name : '识别衣物',
      category:
        typeof parsed?.category === 'string'
          ? parsed.category
          : 'top',
      color: typeof parsed?.color === 'string' ? parsed.color : 'unknown',
      season: typeof parsed?.season === 'string' ? parsed.season : 'all',
      confidence:
        typeof parsed?.confidence === 'number' ? parsed.confidence : 0.5,
      userId,
    }

    return res.json(payload)
  } catch (error) {
    return res.status(500).send(error instanceof Error ? error.message : 'Internal error')
  }
})

app.post('/chat', async (req, res) => {
  try {
    const userId = await getAuthedUserId(req, res)
    if (!userId) {
      return
    }

    const { sessionId, scene, message, wardrobe } = req.body ?? {}
    if (!message || typeof message !== 'string') {
      return res.status(400).send('Missing message')
    }
    if (!LLM_API_KEY) {
      return res.status(500).send('LLM_API_KEY is not configured')
    }

    const context = Array.isArray(wardrobe)
      ? wardrobe
          .slice(0, 20)
          .map((item) => `${item.name} (${item.category}, ${item.season}, ${item.color})`)
          .join('; ')
      : '无衣柜上下文'

    const systemPrompt =
      '你是MyClo穿搭助手。请用简洁中文给出可执行穿搭建议，并优先基于用户衣柜，不要编造不存在的衣物。'

    const completionResponse = await fetch(`${LLM_BASE_URL}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${LLM_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: MODEL,
        temperature: 0.4,
        messages: [
          { role: 'system', content: systemPrompt },
          {
            role: 'user',
            content: `场景: ${scene ?? '未知'}\n用户消息: ${message}\n衣柜: ${context}`,
          },
        ],
      }),
    })

    if (!completionResponse.ok) {
      const errorText = await completionResponse.text()
      return res.status(502).send(errorText || 'LLM provider failed')
    }

    const completion = await completionResponse.json()
    const reply = completion?.choices?.[0]?.message?.content || '我暂时没有生成有效回复，请稍后重试。'
    const resolvedSessionId = sessionId || `session_${Date.now()}`

    if (supabase) {
      const now = new Date().toISOString()
      await supabase.from('chat_sessions').upsert({
        id: resolvedSessionId,
        user_id: userId,
        scene: scene ?? null,
        updated_at: now,
      })
      await supabase.from('chat_messages').insert([
        {
          session_id: resolvedSessionId,
          role: 'user',
          content: message,
          created_at: now,
        },
        {
          session_id: resolvedSessionId,
          role: 'assistant',
          content: reply,
          created_at: now,
        },
      ])
    }

    return res.json({
      sessionId: resolvedSessionId,
      reply,
    })
  } catch (error) {
    return res.status(500).send(error instanceof Error ? error.message : 'Internal error')
  }
})

app.listen(PORT, () => {
  console.log(`MyClo BFF listening on http://localhost:${PORT}`)
})
