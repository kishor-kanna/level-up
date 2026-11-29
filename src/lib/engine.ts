// The progression engine.
//
// Design rule: nothing about progression is stored incrementally. Every level, XP point,
// streak and stat is recomputed by REPLAYING the saved day records in chronological order.
// That makes progression deterministic: editing a past day correctly updates everything,
// a level can never be awarded twice, and history never disappears when a level begins.
//
// Polygon mechanics ("charge bars"):
//   - The polygon has N sides (5 or 6). Each side is bound to one objective.
//   - Each side needs `chargePerSide` completions of its objective to be fully lit.
//   - A completion on an already-full side is banked as carry-over (max chargePerSide - 1).
//   - When every side is lit at the end of a day, the level is complete (max once per day).
//     The next level starts with the banked carry-over pre-charged.
//   - Missed days simply add nothing. Progress never decays.
//   - Polygon config changes are versioned by date; sides keep their charge if their objective
//     is still on the polygon, new sides start at 0.

import { addDays, diffDays, rangeDays, weekStart } from './dates'
import { EPOCH, SKILL_MILESTONES } from './defaults'
import type { AttributeId, DayRecord, Objective, ObjectiveKind, PolygonConfig, Settings, WeeklyQuest } from './types'

export interface SideState { objectiveId: string; name: string; charge: number; bank: number }

export interface LevelRecord {
  level: number
  startDate: string
  endDate: string
  days: number
  sides: { objectiveId: string; name: string }[]
}

export interface DaySnapshot {
  level: number
  lit: number
  sides: number
  charge: number
  chargeMax: number
  leveledUp: number | null
}

export interface DayStat {
  date: string
  expected: number
  done: number
  pct: number
  doneIds: string[]
  missedIds: string[]
  perfect: boolean
  journaled: boolean
  checkedIn: boolean
  hours: number
}

export interface QuestState {
  quest: WeeklyQuest
  progress: number
  done: boolean
  doneOn: string | null
}

export interface GameState {
  today: string
  firstDate: string
  config: PolygonConfig
  current: {
    level: number
    sides: SideState[]
    chargePerSide: number
    startDate: string | null
    lit: number
    charge: number
    chargeMax: number
  }
  levels: LevelRecord[]
  snapshots: Record<string, DaySnapshot>
  dayStats: Record<string, DayStat>
  xp: { total: number; rank: number; title: string; into: number; size: number; byDay: Record<string, number> }
  streak: { current: number; longest: number; todayCounts: boolean }
  attributes: Record<AttributeId, { completions: number; hours: number; nodes: number; next: number | null }>
  lifetime: {
    completions: number
    checkins: number
    hours: number
    byKind: Partial<Record<ObjectiveKind, { count: number; hours: number }>>
    byObjective: Record<string, { count: number; hours: number }>
    wins: number
    mistakes: number
    journalDays: number
    perfectDays: number
    perfectWeeks: number
    questsDone: number
  }
  quests: Record<string, QuestState>
}

export const XP = {
  completion: 10,
  perfectDay: 25,
  perHour: 5,
  maxHoursPerObjective: 8,
  journal: 10,
  mood: 5,
  levelUp: 100,
  quest: 75,
  streakPerDay: 2,
  streakCap: 20,
  milestones: { 7: 50, 30: 150, 100: 500, 365: 1000 } as Record<number, number>,
}

const RANK_TITLES: [number, string][] = [
  [40, 'Legend'], [30, 'Paragon'], [20, 'Ascendant'], [15, 'Sentinel'], [10, 'Vanguard'], [5, 'Operative'], [1, 'Initiate'],
]

export function rankSize(rank: number): number {
  return 100 + 50 * (rank - 1)
}

export function rankFromXp(total: number) {
  let rank = 1
  let rest = total
  while (rest >= rankSize(rank)) {
    rest -= rankSize(rank)
    rank++
  }
  const title = RANK_TITLES.find(([min]) => rank >= min)![1]
  return { rank, title, into: rest, size: rankSize(rank) }
}

export function isActiveOn(o: Objective, date: string): boolean {
  return o.createdOn <= date && (o.archivedOn === null || o.archivedOn > date)
}

export function configFor(history: PolygonConfig[], date: string): PolygonConfig {
  let cfg = history[0]
  for (const c of history) if (c.from <= date) cfg = c
  return cfg
}

export function hasJournal(d: DayRecord | undefined): boolean {
  if (!d) return false
  return d.wins.some((w) => w.trim()) || d.mistakes.some((m) => m.trim())
}

function dayHours(d: DayRecord, activeIds: Set<string>): number {
  let h = 0
  for (const id of d.completed) if (activeIds.has(id)) h += Math.max(0, d.hours[id] ?? 0)
  return h
}

export interface EngineInput {
  days: DayRecord[]
  objectives: Objective[]
  settings: Settings
  quests: WeeklyQuest[]
  today: string
  firstUse: string
}

export function computeDayStat(date: string, rec: DayRecord | undefined, objectives: Objective[]): DayStat {
  const active = objectives.filter((o) => isActiveOn(o, date))
  const completed = new Set(rec?.completed ?? [])
  const daily = active.filter((o) => o.target === 'daily')
  const weeklyDone = active.filter((o) => o.target === 'weekly' && completed.has(o.id))
  const doneIds = active.filter((o) => completed.has(o.id)).map((o) => o.id)
  const missedIds = daily.filter((o) => !completed.has(o.id)).map((o) => o.id)
  const expected = daily.length + weeklyDone.length
  const done = doneIds.length
  const pct = expected ? Math.round((done / expected) * 100) : 0
  const journaled = hasJournal(rec)
  const activeIds = new Set(active.map((o) => o.id))
  return {
    date,
    expected,
    done,
    pct,
    doneIds,
    missedIds,
    perfect: daily.length > 0 && missedIds.length === 0,
    journaled,
    checkedIn: !!rec && (done > 0 || journaled || rec.mood !== null || rec.energy !== null),
    hours: rec ? dayHours(rec, activeIds) : 0,
  }
}

export function questProgress(q: WeeklyQuest, dayStats: Record<string, DayStat>, days: Map<string, DayRecord>, today: string): QuestState {
  let progress = 0
  let doneOn: string | null = null
  for (const date of rangeDays(q.weekStart, addDays(q.weekStart, 6))) {
    if (date > today) break
    const s = dayStats[date]
    if (!s) continue
    switch (q.type) {
      case 'objective_count': if (q.objectiveId && s.doneIds.includes(q.objectiveId)) progress++; break
      case 'perfect_days': if (s.perfect) progress++; break
      case 'journal_days': if (s.journaled) progress++; break
      case 'checkin_days': if (s.done > 0) progress++; break
      case 'hours': {
        const rec = days.get(date)
        if (rec) progress += s.hours
        break
      }
    }
    if (doneOn === null && progress >= q.target) doneOn = date
  }
  return { quest: q, progress: Math.round(progress * 10) / 10, done: doneOn !== null, doneOn }
}

export function computeGame(input: EngineInput): GameState {
  const { objectives, settings, today } = input
  const byId = new Map(objectives.map((o) => [o.id, o]))
  const nameOf = (id: string) => byId.get(id)?.name ?? 'Removed objective'
  const days = [...input.days].sort((a, b) => (a.date < b.date ? -1 : 1)).filter((d) => d.date <= today)
  const dayMap = new Map(days.map((d) => [d.date, d]))

  const firstRecord = days.find((d) => d.completed.length > 0 || hasJournal(d))?.date
  const firstDate = firstRecord && firstRecord < input.firstUse ? firstRecord : input.firstUse

  // ---- Per-day stats --------------------------------------------------------------------
  const dayStats: Record<string, DayStat> = {}
  for (const d of days) dayStats[d.date] = computeDayStat(d.date, d, objectives)

  // ---- Polygon replay -------------------------------------------------------------------
  const history = settings.polygonHistory
  const eventDates = new Set<string>(days.filter((d) => d.completed.length).map((d) => d.date))
  for (const c of history) if (c.from > EPOCH && c.from <= today) eventDates.add(c.from)
  const ordered = [...eventDates].sort()

  let cfg = configFor(history, ordered[0] ?? today)
  let sides: SideState[] = cfg.objectiveIds.map((id) => ({ objectiveId: id, name: nameOf(id), charge: 0, bank: 0 }))
  let level = 1
  let levelStart: string | null = null
  const levels: LevelRecord[] = []
  const snapshots: Record<string, DaySnapshot> = {}
  const levelUpDays = new Map<string, number>()

  const migrate = (next: PolygonConfig) => {
    const N = next.chargePerSide
    sides = next.objectiveIds.map((id) => {
      const prev = sides.find((s) => s.objectiveId === id)
      return {
        objectiveId: id,
        name: nameOf(id),
        charge: prev ? Math.min(prev.charge, N) : 0,
        bank: prev ? Math.min(prev.bank, N - 1) : 0,
      }
    })
    cfg = next
  }

  for (const date of ordered) {
    const c = configFor(history, date)
    if (c !== cfg) migrate(c)
    const N = cfg.chargePerSide
    const rec = dayMap.get(date)
    if (rec) {
      const done = new Set(rec.completed.filter((id) => { const o = byId.get(id); return o && isActiveOn(o, date) }))
      for (const s of sides) {
        if (!done.has(s.objectiveId)) continue
        if (levelStart === null) levelStart = date
        if (s.charge < N) s.charge++
        else s.bank = Math.min(s.bank + 1, N - 1)
      }
    }
    let leveledUp: number | null = null
    if (sides.length > 0 && sides.every((s) => s.charge >= N)) {
      levels.push({
        level,
        startDate: levelStart ?? date,
        endDate: date,
        days: diffDays(date, levelStart ?? date) + 1,
        sides: sides.map((s) => ({ objectiveId: s.objectiveId, name: s.name })),
      })
      leveledUp = level
      levelUpDays.set(date, level)
      level++
      for (const s of sides) { s.charge = Math.min(s.bank, N - 1); s.bank = 0 }
      levelStart = sides.some((s) => s.charge > 0) ? date : null
    }
    snapshots[date] = {
      level: leveledUp ?? level,
      lit: leveledUp ? sides.length : sides.filter((s) => s.charge >= N).length,
      sides: sides.length,
      charge: leveledUp ? sides.length * N : sides.reduce((a, s) => a + s.charge, 0),
      chargeMax: sides.length * N,
      leveledUp,
    }
  }
  const todayCfg = configFor(history, today)
  if (todayCfg !== cfg) migrate(todayCfg)
  const N = cfg.chargePerSide

  // ---- Streaks ---------------------------------------------------------------------------
  const activeDates = days.filter((d) => (dayStats[d.date]?.done ?? 0) > 0).map((d) => d.date)
  const activeSet = new Set(activeDates)
  let longest = 0
  let run = 0
  let prev: string | null = null
  const streakAt: Record<string, number> = {}
  for (const d of activeDates) {
    run = prev && diffDays(d, prev) === 1 ? run + 1 : 1
    streakAt[d] = run
    longest = Math.max(longest, run)
    prev = d
  }
  const todayCounts = activeSet.has(today)
  let current = 0
  for (let k = todayCounts ? today : addDays(today, -1); activeSet.has(k); k = addDays(k, -1)) current++

  // ---- Quests ----------------------------------------------------------------------------
  const quests: Record<string, QuestState> = {}
  const questXpDay = new Map<string, number>()
  for (const q of input.quests) {
    const st = questProgress(q, dayStats, dayMap, today)
    quests[q.weekStart] = st
    if (st.doneOn) questXpDay.set(st.doneOn, (questXpDay.get(st.doneOn) ?? 0) + XP.quest)
  }

  // ---- XP --------------------------------------------------------------------------------
  const byDay: Record<string, number> = {}
  let total = 0
  for (const d of days) {
    const s = dayStats[d.date]
    let xp = s.done * XP.completion
    if (s.perfect) xp += XP.perfectDay
    for (const id of s.doneIds) xp += Math.round(Math.min(Math.max(0, d.hours[id] ?? 0), XP.maxHoursPerObjective) * XP.perHour)
    if (s.journaled) xp += XP.journal
    if (d.mood !== null || d.energy !== null) xp += XP.mood
    const st = streakAt[d.date]
    if (st) {
      xp += Math.min(XP.streakPerDay * (st - 1), XP.streakCap)
      xp += XP.milestones[st] ?? 0
    }
    if (levelUpDays.has(d.date)) xp += XP.levelUp
    xp += questXpDay.get(d.date) ?? 0
    if (xp) byDay[d.date] = xp
    total += xp
  }
  // Level-ups on config-change days without a record still earn XP.
  for (const [date] of levelUpDays) if (!dayMap.has(date)) { byDay[date] = (byDay[date] ?? 0) + XP.levelUp; total += XP.levelUp }

  // ---- Lifetime & attributes ---------------------------------------------------------------
  const attributes = {} as GameState['attributes']
  for (const a of ['fitness', 'intellect', 'career', 'finance', 'discipline'] as AttributeId[]) {
    attributes[a] = { completions: 0, hours: 0, nodes: 0, next: SKILL_MILESTONES[0] }
  }
  const byKind: GameState['lifetime']['byKind'] = {}
  const byObjective: GameState['lifetime']['byObjective'] = {}
  let completions = 0, hoursTotal = 0, wins = 0, mistakes = 0, journalDays = 0, perfectDays = 0, checkins = 0
  for (const d of days) {
    const s = dayStats[d.date]
    if (s.checkedIn) checkins++
    if (s.journaled) journalDays++
    if (s.perfect) perfectDays++
    wins += d.wins.filter((w) => w.trim()).length
    mistakes += d.mistakes.filter((m) => m.trim()).length
    for (const id of s.doneIds) {
      const o = byId.get(id)!
      const h = Math.max(0, d.hours[id] ?? 0)
      completions++
      hoursTotal += h
      const k = (byKind[o.kind] ??= { count: 0, hours: 0 })
      k.count++; k.hours += h
      const bo = (byObjective[id] ??= { count: 0, hours: 0 })
      bo.count++; bo.hours += h
      attributes[o.attribute].completions++
      attributes[o.attribute].hours += h
    }
  }
  for (const a of Object.values(attributes)) {
    a.nodes = SKILL_MILESTONES.filter((m) => a.completions >= m).length
    a.next = SKILL_MILESTONES[a.nodes] ?? null
  }

  // Perfect week = a Mon–Sun week where all 7 days were perfect.
  let perfectWeeks = 0
  const seenWeeks = new Set<string>()
  for (const d of days) {
    const ws = weekStart(d.date)
    if (seenWeeks.has(ws)) continue
    seenWeeks.add(ws)
    if (addDays(ws, 6) > today) continue
    if (rangeDays(ws, addDays(ws, 6)).every((k) => dayStats[k]?.perfect)) perfectWeeks++
  }

  return {
    today,
    firstDate,
    config: cfg,
    current: {
      level,
      sides,
      chargePerSide: N,
      startDate: levelStart,
      lit: sides.filter((s) => s.charge >= N).length,
      charge: sides.reduce((a, s) => a + s.charge, 0),
      chargeMax: sides.length * N,
    },
    levels,
    snapshots,
    dayStats,
    xp: { total, ...rankFromXp(total), byDay },
    streak: { current, longest, todayCounts },
    attributes,
    lifetime: {
      completions, checkins, hours: Math.round(hoursTotal * 10) / 10, byKind, byObjective,
      wins, mistakes, journalDays, perfectDays, perfectWeeks,
      questsDone: Object.values(quests).filter((q) => q.done).length,
    },
    quests,
  }
}

// ---- Period statistics (used by dashboard + monthly review) ------------------------------

export interface PeriodStats {
  from: string
  to: string
  eligibleDays: number
  expected: number
  done: number
  pct: number
  checkins: number
  perfect: number
}

/** Consistency over a date range. Days with no check-in count as 0 of the daily objectives. */
export function periodStats(g: GameState, objectives: Objective[], from: string, to: string): PeriodStats {
  const start = from < g.firstDate ? g.firstDate : from
  const end = to > g.today ? g.today : to
  let expected = 0, done = 0, checkins = 0, perfect = 0, eligibleDays = 0
  for (const k of rangeDays(start, end)) {
    const s = g.dayStats[k] ?? computeDayStat(k, undefined, objectives)
    eligibleDays++
    expected += s.expected
    done += s.done
    if (s.checkedIn) checkins++
    if (s.perfect) perfect++
  }
  return { from: start, to: end, eligibleDays, expected, done, pct: expected ? Math.round((done / expected) * 100) : 0, checkins, perfect }
}

export interface HabitRate { objective: Objective; done: number; expected: number; rate: number; missed: number }

export function habitRates(g: GameState, objectives: Objective[], from: string, to: string): HabitRate[] {
  const start = from < g.firstDate ? g.firstDate : from
  const end = to > g.today ? g.today : to
  const range = rangeDays(start, end)
  const out: HabitRate[] = []
  for (const o of objectives) {
    const activeDays = range.filter((k) => isActiveOn(o, k))
    if (!activeDays.length) continue
    const done = activeDays.filter((k) => g.dayStats[k]?.doneIds.includes(o.id)).length
    const expected = o.target === 'daily'
      ? activeDays.length
      : Math.max(1, Math.round((o.weeklyTarget * activeDays.length) / 7))
    out.push({ objective: o, done, expected, rate: Math.min(1, done / expected), missed: Math.max(0, expected - done) })
  }
  return out
}
