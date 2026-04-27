import { StatusBar } from 'expo-status-bar'
import { CameraView, useCameraPermissions } from 'expo-camera'
import * as ImagePicker from 'expo-image-picker'
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  Alert,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
  type StyleProp,
  type ViewStyle,
} from 'react-native'
import { useAuth } from '../auth/AuthContext'
import { avatars, metrics, outfits } from '../data/mock'
import { hasBffConfig, hasSupabaseConfig } from '../config/env'
import { fetchProfile, upsertProfileFields } from '../services/profileService'
import { createMessage, sendChatMessage } from '../services/chatService'
import { recognizeWardrobeItem } from '../services/visionService'
import { listWardrobeItems, saveWardrobeItem, uploadWardrobeImage } from '../services/wardrobeService'
import type { Message, SceneType, WardrobeItem } from '../types'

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

const COL = {
  ink: '#000000',
  paper: '#ffffff',
  cream: '#ffe8c8',
  yellow: '#ffc56e',
  lime: '#c6f06e',
  pink: '#ffb6d9',
  lilac: '#e9d5ff',
}

const BORDER = 3
const RADIUS = 18
const SHADOW = 4

type BrutalSurfaceProps = {
  children: ReactNode
  backgroundColor?: string
  borderRadius?: number
  style?: StyleProp<ViewStyle>
  containerStyle?: StyleProp<ViewStyle>
}

function BrutalSurface({
  children,
  backgroundColor = COL.paper,
  borderRadius = RADIUS,
  style,
  containerStyle,
}: BrutalSurfaceProps) {
  return (
    <View style={[styles.brutalWrap, containerStyle]}>
      <View
        style={[
          styles.brutalShadowPlate,
          {
            borderRadius,
            transform: [{ translateX: SHADOW }, { translateY: SHADOW }],
          },
        ]}
      />
      <View
        style={[
          styles.brutalFace,
          {
            backgroundColor,
            borderRadius,
          },
          style,
        ]}
      >
        {children}
      </View>
    </View>
  )
}

export default function MainShell() {
  const { user, signOut } = useAuth()

  const [activeTab, setActiveTab] = useState<TabKey>('home')
  const [scene, setScene] = useState<SceneType>('interview')
  const [keyword, setKeyword] = useState('')
  const [wardrobe, setWardrobe] = useState<WardrobeItem[]>([])
  const [messages, setMessages] = useState<Message[]>([
    createMessage('assistant', '你好，我是语音助手。点击右上角菜单激活我，我会给你快速搭配建议。'),
  ])
  const [chatInput, setChatInput] = useState('')
  const [chatSessionId, setChatSessionId] = useState<string | undefined>()
  const [isBusy, setIsBusy] = useState(false)
  const [isSidebarOpen, setIsSidebarOpen] = useState(false)
  const [isAssistantOpen, setIsAssistantOpen] = useState(false)
  const [cameraPermission, requestCameraPermission] = useCameraPermissions()
  const [isLivePreviewEnabled, setIsLivePreviewEnabled] = useState(false)
  const [previewItemName, setPreviewItemName] = useState('上身预览')
  const [lastRecognitionHint, setLastRecognitionHint] = useState('尚未进行识别')

  const [profileDisplayName, setProfileDisplayName] = useState('')
  const [profileBio, setProfileBio] = useState('')
  const [profileAvatarUrl, setProfileAvatarUrl] = useState('')

  const { height: screenHeight } = useWindowDimensions()
  const previewHeight = Math.max(148, Math.min(220, Math.round(screenHeight * 0.22)))

  const refreshWardrobe = useCallback(async () => {
    if (!hasSupabaseConfig || !user?.id) {
      return
    }
    try {
      const items = await listWardrobeItems()
      setWardrobe(items)
    } catch (error) {
      setLastRecognitionHint(`衣柜加载失败：${error instanceof Error ? error.message : '请稍后重试'}`)
      setWardrobe([])
    }
  }, [user?.id])

  useEffect(() => {
    void refreshWardrobe()
  }, [refreshWardrobe])

  useEffect(() => {
    if (!hasSupabaseConfig || !user?.id) {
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

  const phoneTint = useMemo(() => {
    const map: Partial<Record<TabKey, string>> = {
      home: COL.cream,
      recommend: '#f0ffc8',
      wardrobe: '#ffe0f0',
      share: '#fff5e0',
      settings: '#f2dcff',
    }
    return map[activeTab] ?? COL.cream
  }, [activeTab])

  const filteredOutfits = useMemo(
    () => outfits.filter((item) => item.scene === scene && item.title.includes(keyword)),
    [keyword, scene],
  )

  const importFromGallery = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync()
    if (!permission.granted) {
      Alert.alert('需要权限', '请先授权访问相册')
      return
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.8,
    })
    if (result.canceled) {
      return
    }
    await handleImportedImage(result.assets[0].uri, '图库导入')
  }

  const importFromCamera = async () => {
    const permission = await ImagePicker.requestCameraPermissionsAsync()
    if (!permission.granted) {
      Alert.alert('需要权限', '请先授权访问相机')
      return
    }
    const result = await ImagePicker.launchCameraAsync({
      quality: 0.8,
    })
    if (result.canceled) {
      return
    }
    await handleImportedImage(result.assets[0].uri, '相机拍摄')
  }

  const handleImportedImage = async (uri: string, source: string) => {
    if (!user?.id) {
      Alert.alert('未登录', '请先登录后再导入衣柜')
      return
    }
    setIsBusy(true)
    try {
      let recognized = {
        name: source === '相机拍摄' ? '相机新衣物' : '图库新衣物',
        category: 'top' as WardrobeItem['category'],
        season: 'all' as WardrobeItem['season'],
        color: 'unknown',
      }

      let usedAiRecognition = false
      if (hasBffConfig) {
        try {
          const ai = await recognizeWardrobeItem(uri)
          recognized = {
            name: ai.name || recognized.name,
            category: ai.category || recognized.category,
            season: ai.season || recognized.season,
            color: ai.color || recognized.color,
          }
          usedAiRecognition = true
          setLastRecognitionHint(`AI识别成功：${recognized.name} · ${recognized.category} · ${recognized.color}`)
        } catch (error) {
          setLastRecognitionHint(
            `AI识别失败，已降级为默认分类：${error instanceof Error ? error.message : '未知错误'}`
          )
        }
      } else {
        setLastRecognitionHint('未配置 BFF，使用默认衣物分类入库')
      }

      if (hasSupabaseConfig) {
        const imageUrl = await uploadWardrobeImage(uri, user.id)
        const saved = await saveWardrobeItem({
          userId: user.id,
          name: recognized.name,
          category: recognized.category,
          season: recognized.season,
          color: recognized.color,
          imageUrl,
        })
        setWardrobe((prev) => [saved, ...prev.filter((row) => row.id !== saved.id)])
        setPreviewItemName(saved.name)
        Alert.alert('导入成功', `${source}已加入衣柜：${saved.name}${usedAiRecognition ? '（AI识别）' : '（默认分类）'}`)
        return
      }

      const item: WardrobeItem = {
        id: `local-${Date.now()}`,
        name: recognized.name,
        category: recognized.category,
        season: recognized.season,
        color: recognized.color,
        imageUrl: uri,
      }
      setWardrobe((prev) => [item, ...prev])
      setPreviewItemName(item.name)
      Alert.alert('导入成功', `${source}已加入衣柜（本地模式）`)
    } catch (error) {
      Alert.alert('导入失败', error instanceof Error ? error.message : '请稍后重试')
    } finally {
      setIsBusy(false)
    }
  }


  const onSendMessage = async () => {
    const text = chatInput.trim()
    if (!text || isBusy) {
      return
    }
    const userMessage = createMessage('user', text)
    setMessages((prev) => [...prev, userMessage])
    setChatInput('')

    if (!hasBffConfig) {
      setMessages((prev) => [
        ...prev,
        createMessage('assistant', 'BFF 未配置。请设置 EXPO_PUBLIC_BFF_BASE_URL 后重试。'),
      ])
      return
    }

    setIsBusy(true)
    try {
      const response = await sendChatMessage({
        sessionId: chatSessionId,
        scene,
        message: text,
        wardrobe,
      })
      setChatSessionId(response.sessionId)
      setMessages((prev) => [...prev, createMessage('assistant', response.reply)])
    } catch (error) {
      setMessages((prev) => [
        ...prev,
        createMessage('assistant', `助手请求失败：${error instanceof Error ? error.message : '未知错误'}`),
      ])
    } finally {
      setIsBusy(false)
    }
  }

  const renderPanel = () => {
    if (activeTab === 'home') {
      return (
        <>
          <Text style={styles.panelTitle}>实时上身预览（前置摄像头）</Text>
          <Text style={styles.subText}>授权后可实时查看上身效果，叠加当前识别衣物。</Text>
          <Text style={styles.cameraTip}>提示：模拟器常见黑屏，建议用真机查看实时效果。</Text>
          <View style={styles.previewActionsRow}>
            <Pressable
              style={styles.enableCameraBtn}
              onPress={async () => {
                const result = await requestCameraPermission()
                if (result.granted) {
                  setIsLivePreviewEnabled(true)
                  return
                }
                Alert.alert('未授权相机', '请在系统设置中允许相机权限后重试')
              }}
            >
              <Text style={styles.enableCameraBtnText}>开启预览</Text>
            </Pressable>
            <Pressable style={styles.disableCameraBtn} onPress={() => setIsLivePreviewEnabled(false)}>
              <Text style={styles.disableCameraBtnText}>关闭预览</Text>
            </Pressable>
          </View>
          <View style={[styles.livePreviewFrame, { minHeight: previewHeight }]}>
            {isLivePreviewEnabled && cameraPermission?.granted ? (
              <CameraView style={[styles.livePreviewCamera, { height: previewHeight }]} facing="front" />
            ) : (
              <View style={[styles.livePreviewPlaceholder, { height: previewHeight }]}>
                <Text style={styles.subText}>预览未开启。点击“开启预览”后查看上身效果。</Text>
              </View>
            )}
            <View style={styles.tryOnOverlay}>
              <Text style={styles.tryOnTitle}>当前上身衣物</Text>
              <Text style={styles.tryOnName}>{previewItemName}</Text>
            </View>
          </View>

          <BrutalSurface backgroundColor={COL.lilac} style={styles.listCardInner}>
            <Text style={styles.cardTitle}>识别 + 入库</Text>
            <Text style={styles.subText}>{lastRecognitionHint}</Text>
            <Text style={styles.subText}>在衣柜页“相机导入/图库导入”后会自动识别名称、类别、颜色与季节。</Text>
            <Text style={styles.subText}>识别结果将作为数字衣柜条目展示。</Text>
          </BrutalSurface>
        </>
      )
    }

    if (activeTab === 'recommend') {
      return (
        <>
          <Text style={styles.panelTitle}>场景化推荐</Text>
          <View style={styles.sceneRow}>
            {(Object.keys(sceneLabels) as SceneType[]).map((sceneKey) => (
              <Pressable
                key={sceneKey}
                style={[styles.chip, scene === sceneKey && styles.chipActive]}
                onPress={() => setScene(sceneKey)}
              >
                <Text style={[styles.chipText, scene === sceneKey && styles.chipTextActive]}>
                  {sceneLabels[sceneKey]}
                </Text>
              </Pressable>
            ))}
          </View>
          <TextInput
            style={styles.input}
            placeholder="输入关键词筛选，例如 通勤"
            placeholderTextColor="rgba(0,0,0,0.45)"
            value={keyword}
            onChangeText={setKeyword}
          />
          {filteredOutfits.map((item) => (
            <BrutalSurface key={item.id} backgroundColor={COL.paper} style={styles.listCardInner}>
              <Text style={styles.cardTitle}>{item.title}</Text>
              <Text style={styles.subText}>场景：{sceneLabels[item.scene]}</Text>
              <Text style={styles.subText}>置信度：{Math.round(item.confidence * 100)}%</Text>
            </BrutalSurface>
          ))}
        </>
      )
    }

    if (activeTab === 'wardrobe') {
      return (
        <>
          <Text style={styles.panelTitle}>衣柜管理</Text>
          <View style={styles.actionRow}>
            <Pressable style={styles.actionButtonPrimary} onPress={importFromCamera}>
              <Text style={styles.actionTextPrimary}>相机导入</Text>
            </Pressable>
            <Pressable style={styles.actionButtonSecondary} onPress={importFromGallery}>
              <Text style={styles.actionTextSecondary}>图库导入</Text>
            </Pressable>
          </View>
          {wardrobe.map((item) => (
            <BrutalSurface key={item.id} backgroundColor={COL.paper} style={styles.listCardInner}>
              <Text style={styles.cardTitle}>{item.name}</Text>
              <Text style={styles.subText}>
                {item.category} · {item.season} · {item.color}
              </Text>
              {item.imageUrl ? <Text style={styles.subText}>已关联图片</Text> : null}
              {item.color !== 'unknown' ? <Text style={styles.aiTag}>AI识别入库</Text> : <Text style={styles.defaultTag}>默认分类入库</Text>}
            </BrutalSurface>
          ))}
        </>
      )
    }

    if (activeTab === 'share') {
      return (
        <>
          <Text style={styles.panelTitle}>分享广场</Text>
          <Text style={styles.subText}>参考 Instagram Reels/发布流，后续可扩展搭配短帖和点赞收藏。</Text>
          <BrutalSurface backgroundColor={COL.paper} style={styles.listCardInner}>
            <Text style={styles.cardTitle}>发布入口（P2）</Text>
            <Text style={styles.subText}>上传今日搭配、标注场景、添加话题。</Text>
          </BrutalSurface>
        </>
      )
    }

    return (
      <>
        <Text style={styles.panelTitle}>我的与数据</Text>
        <Text style={styles.subText}>登录账号：{user?.email ?? '—'}</Text>
        <Text style={styles.subText}>完成率、采纳率等仅在此查看，不在首页实时显示。</Text>

        <Text style={styles.panelTitle}>个人资料</Text>
        <Text style={styles.subText}>昵称</Text>
        <TextInput
          style={styles.input}
          value={profileDisplayName}
          onChangeText={setProfileDisplayName}
          placeholder="显示名称"
          placeholderTextColor="rgba(0,0,0,0.45)"
        />
        <Text style={styles.subText}>简介</Text>
        <TextInput
          style={[styles.input, styles.bioInput]}
          value={profileBio}
          onChangeText={setProfileBio}
          placeholder="一句话介绍你的穿搭风格"
          placeholderTextColor="rgba(0,0,0,0.45)"
          multiline
        />
        <Text style={styles.subText}>头像 URL（可选）</Text>
        <TextInput
          style={styles.input}
          value={profileAvatarUrl}
          onChangeText={setProfileAvatarUrl}
          placeholder="https://..."
          placeholderTextColor="rgba(0,0,0,0.45)"
          autoCapitalize="none"
        />
        <Pressable
          style={styles.actionButtonPrimary}
          onPress={async () => {
            if (!user?.id) {
              return
            }
            if (!hasSupabaseConfig) {
              Alert.alert('未配置', '请配置 Supabase 后保存资料')
              return
            }
            setIsBusy(true)
            try {
              await upsertProfileFields({
                userId: user.id,
                displayName: profileDisplayName,
                bio: profileBio,
                avatarUrl: profileAvatarUrl || undefined,
              })
              Alert.alert('已保存', '个人资料已更新')
            } catch (error) {
              Alert.alert('保存失败', error instanceof Error ? error.message : '请稍后重试')
            } finally {
              setIsBusy(false)
            }
          }}
        >
          <Text style={styles.actionTextPrimary}>保存个人资料</Text>
        </Pressable>

        <Text style={styles.panelTitle}>产品指标（示例）</Text>
        {metrics.map((metric) => (
          <BrutalSurface key={metric.label} backgroundColor={COL.paper} style={styles.metricRowInner}>
            <View style={styles.metricLine}>
              <Text style={styles.metricRowLabel}>{metric.label}</Text>
              <Text style={styles.metricRowValue}>{metric.value}</Text>
            </View>
            <Text style={styles.metricTrend}>趋势：{metric.trend}</Text>
          </BrutalSurface>
        ))}

        <Pressable
          style={styles.signOutBtn}
          onPress={async () => {
            await signOut()
          }}
        >
          <Text style={styles.signOutText}>退出登录</Text>
        </Pressable>
      </>
    )
  }

  return (
    <SafeAreaView style={styles.page}>
      <StatusBar style="dark" />
      <View style={[styles.phone, { backgroundColor: phoneTint }]}>
        <View style={styles.topBar}>
          <View style={styles.topRightActions}>
            <Text style={styles.topHint}>MyClo iOS</Text>
            <Pressable style={styles.menuButton} onPress={() => setIsSidebarOpen(true)}>
              <Text style={styles.menuButtonText}>菜单</Text>
            </Pressable>
          </View>
        </View>

        <Text style={styles.title}>掌上试衣间</Text>
        <Text style={styles.modeHint}>
          {hasSupabaseConfig ? `云端同步 · ${user?.email ?? ''}` : 'Supabase 未配置（本地模式）'}
        </Text>

        <BrutalSurface backgroundColor={COL.paper} containerStyle={styles.panelOuter}>
          <ScrollView style={styles.panelScroll} contentContainerStyle={styles.panelContent}>
            {renderPanel()}
            {isBusy ? <Text style={styles.loadingText}>处理中...</Text> : null}
          </ScrollView>
        </BrutalSurface>

        <View style={styles.tabBarOuter}>
          <View style={styles.tabBarShadow} />
          <View style={styles.tabBar}>
            {tabs.map((tab) => (
              <Pressable
                key={tab.key}
                onPress={() => setActiveTab(tab.key)}
                style={[styles.tabItem, activeTab === tab.key && styles.tabItemActive]}
              >
                <Text style={[styles.tabText, activeTab === tab.key && styles.tabTextActive]}>{tab.label}</Text>
              </Pressable>
            ))}
          </View>
        </View>

        {isSidebarOpen ? (
          <View style={styles.overlayRoot}>
            <Pressable style={styles.overlayMask} onPress={() => setIsSidebarOpen(false)} />
            <View style={styles.sideSheetWrap}>
              <BrutalSurface backgroundColor={COL.paper} style={styles.sideSheetFace}>
                <Text style={styles.sideTitle}>快捷菜单</Text>
                <Pressable style={styles.sideActionPrimary} onPress={() => {
                  setIsAssistantOpen(true)
                  setIsSidebarOpen(false)
                }}>
                  <Text style={styles.sideActionPrimaryText}>激活语音助手</Text>
                </Pressable>
                <Pressable style={styles.sideActionSecondary} onPress={() => {
                  setActiveTab('settings')
                  setIsSidebarOpen(false)
                }}>
                  <Text style={styles.sideActionSecondaryText}>查看完成率与数据</Text>
                </Pressable>
              </BrutalSurface>
            </View>
          </View>
        ) : null}

        {isAssistantOpen ? (
          <View style={styles.overlayRoot}>
            <Pressable style={styles.overlayMask} onPress={() => setIsAssistantOpen(false)} />
            <View style={styles.assistantSheetWrap}>
              <BrutalSurface backgroundColor={COL.pink} style={styles.assistantSheetFace}>
                <View style={styles.assistantHeadRow}>
                  <Text style={styles.panelTitle}>语音助手</Text>
                  <Pressable style={styles.closePill} onPress={() => setIsAssistantOpen(false)}>
                    <Text style={styles.closePillText}>关闭</Text>
                  </Pressable>
                </View>
                <Text style={styles.subText}>
                  {hasBffConfig ? '已连接 BFF 代理' : '未配置 BFF，请设置 EXPO_PUBLIC_BFF_BASE_URL'}
                </Text>
                <ScrollView style={styles.chatWrap} contentContainerStyle={styles.chatWrapContent}>
                  {messages.slice(-10).map((msg) => (
                    <View
                      key={msg.id}
                      style={[styles.bubble, msg.role === 'user' ? styles.userBubble : styles.assistantBubble]}
                    >
                      <Text style={[styles.bubbleText, msg.role === 'user' && styles.userBubbleText]}>
                        {msg.content}
                      </Text>
                    </View>
                  ))}
                </ScrollView>
                <View style={styles.chatInputRow}>
                  <TextInput
                    style={[styles.input, styles.chatInput]}
                    placeholder="例如：我晚上约会穿什么"
                    placeholderTextColor="rgba(0,0,0,0.45)"
                    value={chatInput}
                    onChangeText={setChatInput}
                  />
                  <Pressable style={styles.sendButton} onPress={onSendMessage}>
                    <Text style={styles.sendText}>发送</Text>
                  </Pressable>
                </View>
              </BrutalSurface>
            </View>
          </View>
        ) : null}
      </View>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  brutalWrap: {
    position: 'relative',
    alignSelf: 'stretch',
  },
  brutalShadowPlate: {
    position: 'absolute',
    left: 0,
    top: 0,
    right: 0,
    bottom: 0,
    backgroundColor: COL.ink,
    borderRadius: RADIUS,
  },
  brutalFace: {
    borderWidth: BORDER,
    borderColor: COL.ink,
    overflow: 'hidden',
  },
  page: {
    flex: 1,
    backgroundColor: COL.yellow,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
  },
  phone: {
    width: '100%',
    maxWidth: 420,
    height: '100%',
    maxHeight: 860,
    borderRadius: 32,
    padding: 14,
    paddingBottom: 12,
    borderWidth: BORDER + 1,
    borderColor: COL.ink,
    alignSelf: 'center',
    overflow: 'hidden',
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginBottom: 4,
    alignItems: 'center',
  },
  topRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  menuButton: {
    borderWidth: BORDER,
    borderColor: COL.ink,
    borderRadius: 999,
    paddingVertical: 4,
    paddingHorizontal: 10,
    backgroundColor: COL.paper,
  },
  menuButtonText: {
    color: COL.ink,
    fontFamily: 'DMSans_700Bold',
    fontWeight: '700',
    fontSize: 12,
  },
  topHint: {
    color: COL.ink,
    fontFamily: 'DMSans_700Bold',
    fontWeight: '700',
  },
  title: {
    fontSize: 26,
    fontFamily: 'ArchivoBlack_400Regular',
    color: COL.ink,
    letterSpacing: -0.5,
  },
  modeHint: {
    color: COL.ink,
    marginBottom: 10,
    fontFamily: 'DMSans_400Regular',
    opacity: 0.85,
  },
  panelOuter: {
    flex: 1,
    marginBottom: 10,
    minHeight: 120,
    alignSelf: 'stretch',
    marginRight: SHADOW,
  },
  panelScroll: {
    flex: 1,
  },
  panelContent: {
    padding: 12,
    gap: 10,
    paddingBottom: 14,
  },
  panelTitle: {
    fontSize: 18,
    fontFamily: 'ArchivoBlack_400Regular',
    color: COL.ink,
  },
  subText: {
    color: COL.ink,
    fontFamily: 'DMSans_400Regular',
    opacity: 0.9,
  },
  sceneRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    borderRadius: 999,
    borderWidth: BORDER,
    borderColor: COL.ink,
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: COL.paper,
  },
  chipActive: {
    backgroundColor: COL.ink,
    borderColor: COL.ink,
  },
  chipText: {
    color: COL.ink,
    fontFamily: 'DMSans_700Bold',
    fontWeight: '700',
  },
  chipTextActive: {
    color: COL.paper,
  },
  input: {
    borderWidth: BORDER,
    borderColor: COL.ink,
    backgroundColor: COL.paper,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: COL.ink,
    fontFamily: 'DMSans_400Regular',
  },
  listCardInner: {
    padding: 12,
    gap: 4,
  },
  cardTitle: {
    fontFamily: 'ArchivoBlack_400Regular',
    color: COL.ink,
    fontSize: 16,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
    flexWrap: 'wrap',
  },
  actionButtonPrimary: {
    backgroundColor: COL.ink,
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderWidth: BORDER,
    borderColor: COL.ink,
  },
  actionTextPrimary: {
    color: COL.paper,
    fontFamily: 'DMSans_700Bold',
    fontWeight: '700',
  },
  actionButtonSecondary: {
    backgroundColor: COL.paper,
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderWidth: BORDER,
    borderColor: COL.ink,
  },
  actionTextSecondary: {
    color: COL.ink,
    fontFamily: 'DMSans_700Bold',
    fontWeight: '700',
  },
  metricRowInner: {
    padding: 12,
    gap: 6,
  },
  metricLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  metricRowLabel: {
    fontFamily: 'DMSans_600SemiBold',
    fontSize: 14,
    color: COL.ink,
  },
  metricRowValue: {
    fontFamily: 'ArchivoBlack_400Regular',
    color: COL.ink,
    fontSize: 16,
  },
  metricTrend: {
    color: COL.ink,
    opacity: 0.75,
    fontFamily: 'DMSans_400Regular',
  },
  loadingText: {
    color: COL.ink,
    fontFamily: 'DMSans_700Bold',
    fontWeight: '700',
  },
  tabBarOuter: {
    position: 'relative',
    marginTop: 8,
    paddingRight: SHADOW,
    paddingBottom: SHADOW,
  },
  tabBarShadow: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: COL.ink,
    borderRadius: 20,
    transform: [{ translateX: SHADOW }, { translateY: SHADOW }],
  },
  tabBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    backgroundColor: COL.ink,
    borderRadius: 20,
    borderWidth: BORDER,
    borderColor: COL.ink,
    padding: 10,
  },
  tabItem: {
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderRadius: 12,
    backgroundColor: COL.paper,
    borderWidth: BORDER,
    borderColor: COL.ink,
    minWidth: '30%',
    flexGrow: 1,
    alignItems: 'center',
  },
  tabItemActive: {
    backgroundColor: COL.lime,
  },
  tabText: {
    color: COL.ink,
    fontFamily: 'DMSans_700Bold',
    fontWeight: '700',
    fontSize: 12,
  },
  tabTextActive: {
    color: COL.ink,
  },
  overlayRoot: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 20,
  },
  overlayMask: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.28)',
  },
  sideSheetWrap: {
    position: 'absolute',
    right: 12,
    top: 96,
    width: '72%',
    paddingRight: SHADOW,
    paddingBottom: SHADOW,
  },
  sideSheetFace: {
    padding: 12,
    gap: 10,
  },
  sideTitle: {
    fontFamily: 'ArchivoBlack_400Regular',
    color: COL.ink,
    fontSize: 18,
  },
  sideActionPrimary: {
    backgroundColor: COL.ink,
    borderRadius: 12,
    borderWidth: BORDER,
    borderColor: COL.ink,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  sideActionPrimaryText: {
    color: COL.paper,
    fontFamily: 'DMSans_700Bold',
    textAlign: 'center',
  },
  sideActionSecondary: {
    backgroundColor: COL.paper,
    borderRadius: 12,
    borderWidth: BORDER,
    borderColor: COL.ink,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  sideActionSecondaryText: {
    color: COL.ink,
    fontFamily: 'DMSans_700Bold',
    textAlign: 'center',
  },
  assistantSheetWrap: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 12,
    paddingRight: SHADOW,
    paddingBottom: SHADOW,
    maxHeight: '78%',
  },
  assistantSheetFace: {
    padding: 12,
    gap: 8,
    minHeight: 320,
  },
  assistantHeadRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  closePill: {
    borderWidth: BORDER,
    borderColor: COL.ink,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    backgroundColor: COL.paper,
  },
  closePillText: {
    color: COL.ink,
    fontFamily: 'DMSans_700Bold',
    fontSize: 12,
  },
  chatWrap: {
    flex: 1,
  },
  chatWrapContent: {
    gap: 8,
    paddingBottom: 6,
  },
  bubble: {
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 12,
    maxWidth: '88%',
    borderWidth: BORDER,
    borderColor: COL.ink,
  },
  assistantBubble: {
    backgroundColor: COL.paper,
    alignSelf: 'flex-start',
  },
  userBubble: {
    backgroundColor: COL.ink,
    alignSelf: 'flex-end',
  },
  bubbleText: {
    color: COL.ink,
    fontFamily: 'DMSans_400Regular',
  },
  userBubbleText: {
    color: COL.paper,
  },
  chatInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
  },
  chatInput: {
    flex: 1,
  },
  sendButton: {
    backgroundColor: COL.ink,
    borderRadius: 14,
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderWidth: BORDER,
    borderColor: COL.ink,
  },
  sendText: {
    color: COL.paper,
    fontFamily: 'DMSans_700Bold',
    fontWeight: '700',
  },
  aiTag: {
    marginTop: 4,
    alignSelf: 'flex-start',
    backgroundColor: COL.lime,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
    color: COL.ink,
    fontFamily: 'DMSans_700Bold',
    fontSize: 11,
    overflow: 'hidden',
  },
  defaultTag: {
    marginTop: 4,
    alignSelf: 'flex-start',
    backgroundColor: '#e5e7eb',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
    color: COL.ink,
    fontFamily: 'DMSans_700Bold',
    fontSize: 11,
    overflow: 'hidden',
  },
  cameraTip: {
    color: COL.ink,
    fontFamily: 'DMSans_400Regular',
    fontSize: 12,
    opacity: 0.75,
  },
  previewActionsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 6,
  },
  enableCameraBtn: {
    backgroundColor: COL.ink,
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  enableCameraBtnText: {
    color: COL.paper,
    fontFamily: 'DMSans_700Bold',
    fontSize: 12,
  },
  disableCameraBtn: {
    backgroundColor: COL.paper,
    borderRadius: 10,
    borderWidth: BORDER,
    borderColor: COL.ink,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  disableCameraBtnText: {
    color: COL.ink,
    fontFamily: 'DMSans_700Bold',
    fontSize: 12,
  },
  bioInput: {
    minHeight: 72,
    textAlignVertical: 'top',
  },
  signOutBtn: {
    marginTop: 12,
    backgroundColor: COL.paper,
    borderRadius: 14,
    borderWidth: BORDER,
    borderColor: COL.ink,
    paddingVertical: 12,
    alignItems: 'center',
  },
  signOutText: {
    color: COL.ink,
    fontFamily: 'DMSans_700Bold',
    fontWeight: '700',
  },
  livePreviewFrame: {
    borderWidth: BORDER,
    borderColor: COL.ink,
    borderRadius: 18,
    overflow: 'hidden',
    backgroundColor: '#111827',
  },
  livePreviewCamera: {
    width: '100%',
  },
  livePreviewPlaceholder: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
    backgroundColor: '#e5e7eb',
  },
  tryOnOverlay: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 12,
    backgroundColor: 'rgba(0,0,0,0.72)',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  tryOnTitle: {
    color: '#c6f06e',
    fontFamily: 'DMSans_700Bold',
    fontSize: 12,
  },
  tryOnName: {
    color: COL.paper,
    fontFamily: 'ArchivoBlack_400Regular',
    fontSize: 15,
  },

})

