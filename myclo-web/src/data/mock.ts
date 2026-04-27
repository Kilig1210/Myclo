import type { AppMetric, AvatarProfile, Outfit, WardrobeItem } from '../types'

export const wardrobeItems: WardrobeItem[] = [
  { id: 'w1', name: '白色衬衫', category: 'top', season: 'all', color: 'white' },
  { id: 'w2', name: '黑色西装裤', category: 'bottom', season: 'all', color: 'black' },
  { id: 'w3', name: '浅蓝牛仔外套', category: 'outerwear', season: 'spring', color: 'blue' },
  { id: 'w4', name: '米色连衣裙', category: 'dress', season: 'summer', color: 'beige' },
  { id: 'w5', name: '银色耳饰', category: 'accessory', season: 'all', color: 'silver' },
]

export const avatars: AvatarProfile[] = [
  { id: 'a1', nickname: '工作日模特', bodyShape: 'standard', heightCm: 165 },
]

export const outfits: Outfit[] = [
  { id: 'o1', title: '面试稳妥通勤套装', scene: 'interview', itemIds: ['w1', 'w2'], confidence: 0.91 },
  { id: 'o2', title: '周末约会轻松感', scene: 'date', itemIds: ['w4', 'w5'], confidence: 0.88 },
]

export const metrics: AppMetric[] = [
  { label: '试衣完成率', value: '84%', trend: 'up' },
  { label: '推荐采纳率', value: '46%', trend: 'up' },
  { label: '平均决策时长', value: '5.8 min', trend: 'down' },
  { label: 'D7留存', value: '31%', trend: 'flat' },
]
