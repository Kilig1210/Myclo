import './App.css'
import { type FormEvent, useCallback, useEffect, useMemo, useState } from 'react'
import { useAuth } from './auth/AuthContext'
import { avatars, metrics, outfits, wardrobeItems } from './data/mock'
import { supabase, supabaseEnabled } from './lib/supabase'
import { fetchProfile, upsertProfileFields } from './services/profileService'
import type { SceneType } from './types'

type TabKey = 'home' | 'recommend' | 'wardrobe' | 'share' | 'settings'

const tabs: { key: TabKey; label: string }[] = [
  { key: 'home', label: '首页' },
  { key: 'recommend', label: '推荐' },
  { key: 'wardrobe', label: '衣柜' },
  { key: 'share', label: '分享' },
  { key: 'settings', label: '我的' },
]

const sceneLabels: Record<SceneType, string> = {
  interview: '面试',
  date: '约会',
  commute: '通勤',
  travel: '出游',
}

type Message = {
  id: string
  role: 'assistant' | 'user'
  content: string
}

function buildAssistantReply(input: string, scene: SceneType) {
  if (input.includes('面试')) {
    return '建议优先选择“白色衬衫 + 黑色西装裤”，并加一件浅色外套，风格更专业稳重。'
  }
  if (input.includes('约会')) {
    return '约会场景推荐“米色连衣裙 + 轻配饰”，突出轻松和亲和力。'
  }
  if (input.includes('推荐') || input.includes('穿什么')) {
    return `我已按“${sceneLabels[scene]}”场景筛选推荐，你可以先看推荐页的前两套方案。`
  }
  return '我可以帮你做场景穿搭建议、单品替换建议，或者根据你的活动给出三套快速决策方案。'
}

const bffBaseUrl = import.meta.env.VITE_BFF_BASE_URL ?? ''

function AuthForm() {
  const { signIn, signUp } = useAuth()
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)
    setBusy(true)
    try {
      const action = mode === 'login' ? signIn : signUp
      const { error: err } = await action(email, password)
      if (err) {
        setError(err.message)
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="auth-page">
      <form className="auth-card" onSubmit={onSubmit}>
        <h1 className="auth-title">{mode === 'login' ? '登录 MyClo' : '注册账号'}</h1>
        {!supabaseEnabled ? (
          <p className="auth-warn">未配置 VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY，无法登录。</p>
        ) : null}
        {error ? <p className="auth-err">{error}</p> : null}
        <label className="auth-label" htmlFor="email">
          邮箱
        </label>
        <input
          id="email"
          className="auth-input"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <label className="auth-label" htmlFor="password">
          密码
        </label>
        <input
          id="password"
          className="auth-input"
          type="password"
          autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        <button type="submit" className="auth-submit" disabled={busy}>
          {busy ? '请稍候…' : mode === 'login' ? '登录' : '注册'}
        </button>
        <button
          type="button"
          className="auth-switch"
          onClick={() => {
            setMode(mode === 'login' ? 'register' : 'login')
            setError(null)
          }}
        >
          {mode === 'login' ? '没有账号？注册' : '已有账号？登录'}
        </button>
      </form>
    </div>
  )
}

function MyCloApp() {
  const { user, signOut } = useAuth()
  const [activeTab, setActiveTab] = useState<TabKey>('home')
  const [scene, setScene] = useState<SceneType>('interview')
  const [keyword, setKeyword] = useState('')
  const [assistantInput, setAssistantInput] = useState('')
  const [chatSessionId, setChatSessionId] = useState<string | undefined>()
  const [isSidebarOpen, setIsSidebarOpen] = useState(false)
  const [isAssistantOpen, setIsAssistantOpen] = useState(false)
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 'm1',
      role: 'assistant',
      content: '你好，我是语音助手。点击右上角菜单激活我，我会给你穿搭建议。',
    },
  ])

  const [profileDisplayName, setProfileDisplayName] = useState('')
  const [profileBio, setProfileBio] = useState('')
  const [profileAvatarUrl, setProfileAvatarUrl] = useState('')
  const [profileSavedHint, setProfileSavedHint] = useState<string | null>(null)

  const filteredOutfits = useMemo(
    () => outfits.filter((item) => item.scene === scene && item.title.includes(keyword)),
    [keyword, scene],
  )

  useEffect(() => {
    if (!user?.id || !supabase) {
      return
    }
    let cancelled = false
    fetchProfile(user.id)
      .then((row) => {
        if (cancelled || !row) {
          return
        }
        setProfileDisplayName(row.display_name ?? '')
        setProfileBio(row.bio ?? '')
        setProfileAvatarUrl(row.avatar_url ?? '')
      })
      .catch(() => {
        /* ignore */
      })
    return () => {
      cancelled = true
    }
  }, [user?.id])

  const sendAssistantMessage = useCallback(async () => {
    const input = assistantInput.trim()
    if (!input) {
      return
    }
    const userMessage: Message = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: input,
    }
    setMessages((prev) => [...prev, userMessage])
    setAssistantInput('')

    if (bffBaseUrl && supabase) {
      try {
        const { data: sessionData } = await supabase.auth.getSession()
        const token = sessionData.session?.access_token
        if (!token) {
          throw new Error('未登录')
        }
        const response = await fetch(`${bffBaseUrl.replace(/\/$/, '')}/chat`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            sessionId: chatSessionId,
            scene,
            message: input,
            wardrobe: wardrobeItems,
          }),
        })
        if (!response.ok) {
          const text = await response.text()
          throw new Error(text || '助手请求失败')
        }
        const data = (await response.json()) as { reply: string; sessionId: string }
        setChatSessionId(data.sessionId)
        setMessages((prev) => [
          ...prev,
          { id: `a-${Date.now()}`, role: 'assistant', content: data.reply },
        ])
        return
      } catch (e) {
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: 'assistant',
            content: `助手请求失败：${e instanceof Error ? e.message : '未知错误'}`,
          },
        ])
        return
      }
    }

    const reply: Message = {
      id: `a-${Date.now()}`,
      role: 'assistant',
      content: buildAssistantReply(input, scene),
    }
    setMessages((prev) => [...prev, reply])
  }, [assistantInput, chatSessionId, scene])

  return (
    <main className="ios-page">
      <section className="iphone-shell">
        <div className="dynamic-island" />
        <div className="ios-statusbar">
          <span>9:41</span>
          <div className="status-icons" aria-hidden="true">
            <span className="signal" />
            <span className="wifi" />
            <span className="battery" />
          </div>
        </div>
        <header className="ios-header">
          <div>
            <p className="eyebrow">MyClo iOS</p>
            <h1>掌上试衣间</h1>
          </div>
          <div className="header-right">
            <div className={`status ${supabaseEnabled ? 'on' : 'off'}`}>
              {user?.email ?? (supabaseEnabled ? 'Cloud On' : 'Mock Mode')}
            </div>
            <button type="button" className="menu-btn" onClick={() => setIsSidebarOpen(true)}>
              菜单
            </button>
          </div>
        </header>

        <section className="panel">
          {activeTab === 'home' && (
            <>
              <h3>今日搭配流</h3>
              <p className="muted">参考 Instagram 首页逻辑：首页只展示内容流，不实时显示运营指标。</p>
              <div className="list">
                <article className="list-card lilac">
                  <h4>通勤 Look</h4>
                  <p>当前模特：{avatars[0].nickname}</p>
                  <p>白衬衫 + 黑西裤 + 浅蓝外套</p>
                </article>
                <article className="list-card">
                  <h4>今日动作</h4>
                  <p>去推荐页筛场景，或从右上角菜单激活语音助手。</p>
                </article>
              </div>
            </>
          )}

          {activeTab === 'recommend' && (
            <>
              <h3>场景化推荐</h3>
              <div className="controls">
                <select value={scene} onChange={(event) => setScene(event.target.value as SceneType)}>
                  {Object.entries(sceneLabels).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
                <input
                  value={keyword}
                  onChange={(event) => setKeyword(event.target.value)}
                  placeholder="搜索关键词，例如 通勤"
                />
              </div>
              <div className="list">
                {filteredOutfits.map((item) => (
                  <article key={item.id} className="list-card">
                    <h4>{item.title}</h4>
                    <p>场景：{sceneLabels[item.scene]}</p>
                    <p>置信度：{Math.round(item.confidence * 100)}%</p>
                  </article>
                ))}
                {filteredOutfits.length === 0 && (
                  <p className="empty">当前条件下暂无推荐，请调整场景或关键词。</p>
                )}
              </div>
            </>
          )}

          {activeTab === 'wardrobe' && (
            <>
              <h3>数字衣柜</h3>
              <div className="list">
                {wardrobeItems.map((item) => (
                  <article key={item.id} className="list-card">
                    <h4>{item.name}</h4>
                    <p>分类：{item.category}</p>
                    <p>季节：{item.season}</p>
                  </article>
                ))}
              </div>
            </>
          )}

          {activeTab === 'share' && (
            <>
              <h3>分享广场</h3>
              <p className="muted">对齐 Instagram 互动逻辑：搭配帖、点赞、收藏、转发可在这里扩展。</p>
              <div className="list">
                <article className="list-card">
                  <h4>发布入口（P2）</h4>
                  <p>上传穿搭图、添加场景标签、同步到搭配流。</p>
                </article>
              </div>
            </>
          )}

          {activeTab === 'settings' && (
            <>
              <h3>我的与数据</h3>
              <p className="muted">账号：{user?.email ?? '—'}</p>

              <h3 className="settings-sub">个人资料</h3>
              <label className="profile-label" htmlFor="disp">
                昵称
              </label>
              <input
                id="disp"
                className="profile-field"
                value={profileDisplayName}
                onChange={(e) => setProfileDisplayName(e.target.value)}
              />
              <label className="profile-label" htmlFor="bio">
                简介
              </label>
              <textarea
                id="bio"
                className="profile-textarea"
                rows={3}
                value={profileBio}
                onChange={(e) => setProfileBio(e.target.value)}
              />
              <label className="profile-label" htmlFor="avatar">
                头像 URL（可选）
              </label>
              <input
                id="avatar"
                className="profile-field"
                value={profileAvatarUrl}
                onChange={(e) => setProfileAvatarUrl(e.target.value)}
              />
              <button
                type="button"
                className="profile-save"
                onClick={async () => {
                  if (!user?.id || !supabase) {
                    return
                  }
                  setProfileSavedHint(null)
                  try {
                    await upsertProfileFields({
                      userId: user.id,
                      displayName: profileDisplayName,
                      bio: profileBio,
                      avatarUrl: profileAvatarUrl || undefined,
                    })
                    setProfileSavedHint('已保存')
                  } catch (e) {
                    setProfileSavedHint(e instanceof Error ? e.message : '保存失败')
                  }
                }}
              >
                保存个人资料
              </button>
              {profileSavedHint ? <p className="profile-hint">{profileSavedHint}</p> : null}

              <h3 className="settings-sub">产品指标（示例）</h3>
              <p className="muted">完成率等运营数据仅在设置板块查阅。</p>
              <div className="list">
                {metrics.map((metric) => (
                  <article key={metric.label} className="list-card metric-row">
                    <div className="metric-line">
                      <h4>{metric.label}</h4>
                      <strong>{metric.value}</strong>
                    </div>
                    <p>趋势：{metric.trend}</p>
                  </article>
                ))}
              </div>

              <button type="button" className="sign-out-btn" onClick={() => void signOut()}>
                退出登录
              </button>
            </>
          )}
        </section>

        <nav className="tabbar">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              className={activeTab === tab.key ? 'active' : ''}
              onClick={() => setActiveTab(tab.key)}
            >
              {tab.label}
            </button>
          ))}
        </nav>

        {isSidebarOpen && (
          <div className="overlay" onClick={() => setIsSidebarOpen(false)}>
            <aside className="sidebar" onClick={(event) => event.stopPropagation()}>
              <h3>快捷菜单</h3>
              <button
                type="button"
                className="primary"
                onClick={() => {
                  setIsAssistantOpen(true)
                  setIsSidebarOpen(false)
                }}
              >
                激活语音助手
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('settings')
                  setIsSidebarOpen(false)
                }}
              >
                查看完成率与数据
              </button>
            </aside>
          </div>
        )}

        {isAssistantOpen && (
          <div className="overlay" onClick={() => setIsAssistantOpen(false)}>
            <section className="assistant-sheet" onClick={(event) => event.stopPropagation()}>
              <div className="assistant-header">
                <strong>语音助手</strong>
                <button type="button" onClick={() => setIsAssistantOpen(false)}>
                  关闭
                </button>
              </div>
              <p className="muted small-hint">
                {bffBaseUrl ? `BFF：${bffBaseUrl}` : '未配置 VITE_BFF_BASE_URL，使用本地模拟回复'}
              </p>
              <div className="messages">
                {messages.map((message) => (
                  <div key={message.id} className={`bubble ${message.role}`}>
                    {message.content}
                  </div>
                ))}
              </div>
              <div className="assistant-input">
                <input
                  value={assistantInput}
                  onChange={(event) => setAssistantInput(event.target.value)}
                  placeholder="例如：我今晚约会穿什么？"
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      void sendAssistantMessage()
                    }
                  }}
                />
                <button type="button" onClick={() => void sendAssistantMessage()}>
                  发送
                </button>
              </div>
            </section>
          </div>
        )}
      </section>
    </main>
  )
}

export default function App() {
  const { session, loading } = useAuth()

  if (loading) {
    return (
      <div className="auth-page">
        <p className="auth-loading">加载会话…</p>
      </div>
    )
  }

  if (!session) {
    return <AuthForm />
  }

  return <MyCloApp />
}
