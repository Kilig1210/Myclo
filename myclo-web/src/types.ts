export type SceneType = 'interview' | 'date' | 'commute' | 'travel'

export type WardrobeCategory = 'top' | 'bottom' | 'dress' | 'outerwear' | 'accessory'

export type WardrobeItem = {
  id: string
  name: string
  category: WardrobeCategory
  season: 'spring' | 'summer' | 'autumn' | 'winter' | 'all'
  color: string
}

export type AvatarProfile = {
  id: string
  nickname: string
  bodyShape: 'slim' | 'standard' | 'curvy'
  heightCm: number
}

export type Outfit = {
  id: string
  title: string
  scene: SceneType
  itemIds: string[]
  confidence: number
}

export type AppMetric = {
  label: string
  value: string
  trend: 'up' | 'down' | 'flat'
}
