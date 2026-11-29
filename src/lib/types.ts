// Core data model. Everything the user records lives in these records;
// all progression (levels, XP, streaks, stats) is DERIVED from them by the engine.

export type AttributeId = 'fitness' | 'intellect' | 'career' | 'finance' | 'discipline'

/** Known kinds power lifetime stats + achievements. User-created objectives are 'custom'. */
export type ObjectiveKind =
  | 'gym' | 'work' | 'study' | 'reading' | 'projects' | 'sleep'
  | 'nutrition' | 'scrolling' | 'finance' | 'custom'

export interface Objective {
  id: string
  name: string
  kind: ObjectiveKind
  attribute: AttributeId
  /** 'daily' = expected every day. 'weekly' = expected `weeklyTarget` times per Mon–Sun week. */
  target: 'daily' | 'weekly'
  weeklyTarget: number
  trackHours: boolean
  order: number
  /** Logical date (YYYY-MM-DD) the objective became active. */
  createdOn: string
  /** Logical date it was removed. Removed objectives are kept so history never breaks. */
  archivedOn: string | null
}

export interface DayRecord {
  /** Logical date YYYY-MM-DD (the day rolls over at settings.dayStartHour). */
  date: string
  completed: string[]
  hours: Record<string, number>
  wins: string[]
  mistakes: string[]
  mood: number | null
  energy: number | null
  updatedAt: number
}

/** A polygon configuration, effective from a logical date onward. History is append-only. */
export interface PolygonConfig {
  from: string
  sides: number
  chargePerSide: number
  objectiveIds: string[]
}

export interface Settings {
  id: 'main'
  playerName: string
  soundOn: boolean
  volume: number
  dayStartHour: number
  polygonHistory: PolygonConfig[]
  /** Number of completed polygon levels the user has already seen celebrated. */
  celebratedLevels: number
  includeAiPrompt: boolean
  /** Optional for records created before music existed. */
  musicOn?: boolean
  musicVolume?: number
  createdAt: number
}

export interface UnlockedAchievement {
  id: string
  unlockedAt: number
}

export type QuestType = 'objective_count' | 'perfect_days' | 'journal_days' | 'checkin_days' | 'hours'

export interface WeeklyQuest {
  weekStart: string
  type: QuestType
  objectiveId: string | null
  target: number
  rerolled: boolean
}

export interface Meta {
  key: string
  value: unknown
}
