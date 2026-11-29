import { useLiveQuery } from 'dexie-react-hooks'
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { db } from '../lib/db'
import { logicalToday } from '../lib/dates'
import { computeGame, type GameState } from '../lib/engine'
import type { DayRecord, Objective, Settings, UnlockedAchievement, WeeklyQuest } from '../lib/types'

export interface GameCtx {
  settings: Settings
  objectives: Objective[]
  active: Objective[]
  days: Map<string, DayRecord>
  achievements: UnlockedAchievement[]
  quests: WeeklyQuest[]
  reviewed: boolean
  today: string
  game: GameState
}

const Ctx = createContext<GameCtx | null>(null)

export function useGame(): GameCtx {
  const c = useContext(Ctx)
  if (!c) throw new Error('useGame outside provider')
  return c
}

function useClock(dayStartHour: number | undefined) {
  const [today, setToday] = useState(() => logicalToday(dayStartHour ?? 4))
  useEffect(() => {
    const tick = () => setToday(logicalToday(dayStartHour ?? 4))
    tick()
    const t = setInterval(tick, 30_000)
    document.addEventListener('visibilitychange', tick)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', tick) }
  }, [dayStartHour])
  return today
}

export function GameProvider({ children, fallback }: { children: ReactNode; fallback: ReactNode }) {
  const data = useLiveQuery(async () => {
    const [settings, objectives, days, achievements, quests, firstUse, reviewed] = await Promise.all([
      db.settings.get('main'),
      db.objectives.orderBy('order').toArray(),
      db.days.toArray(),
      db.achievements.toArray(),
      db.quests.toArray(),
      db.meta.get('firstUse'),
      db.meta.get('reviewed'),
    ])
    return { settings, objectives, days, achievements, quests, firstUse: firstUse?.value as string | undefined, reviewed: !!reviewed?.value }
  }, [])
  const today = useClock(data?.settings?.dayStartHour)

  const value = useMemo<GameCtx | null>(() => {
    if (!data?.settings) return null
    const { settings, objectives, days, achievements, quests } = data
    const game = computeGame({ days, objectives, settings, quests, today, firstUse: data.firstUse ?? today })
    return {
      settings,
      objectives,
      active: objectives.filter((o) => !o.archivedOn),
      days: new Map(days.map((d) => [d.date, d])),
      achievements,
      quests,
      reviewed: data.reviewed,
      today,
      game,
    }
  }, [data, today])

  if (!value) return <>{fallback}</>
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
