import Dexie, { type Table } from 'dexie'
import { logicalToday } from './dates'
import { EPOCH, defaultObjectives, defaultSettings } from './defaults'
import type { DayRecord, Meta, Objective, PolygonConfig, Settings, UnlockedAchievement, WeeklyQuest } from './types'

class PlayerDB extends Dexie {
  objectives!: Table<Objective, string>
  days!: Table<DayRecord, string>
  settings!: Table<Settings, string>
  achievements!: Table<UnlockedAchievement, string>
  quests!: Table<WeeklyQuest, string>
  meta!: Table<Meta, string>

  constructor() {
    super('player-one')
    this.version(1).stores({
      objectives: 'id, order',
      days: 'date',
      settings: 'id',
      achievements: 'id',
      quests: 'weekStart',
      meta: 'key',
    })
  }
}

export const db = new PlayerDB()

export function emptyDay(date: string): DayRecord {
  return { date, completed: [], hours: {}, wins: ['', '', '', '', ''], mistakes: ['', '', '', '', ''], mood: null, energy: null, updatedAt: Date.now() }
}

export async function ensureSeed(): Promise<void> {
  await db.transaction('rw', db.settings, db.objectives, db.meta, async () => {
    const s = await db.settings.get('main')
    if (s) return
    const settings = defaultSettings()
    await db.settings.put(settings)
    if ((await db.objectives.count()) === 0) await db.objectives.bulkPut(defaultObjectives())
    await db.meta.put({ key: 'firstUse', value: logicalToday(settings.dayStartHour) })
  })
  // Ask the browser not to evict our data under storage pressure.
  try { await navigator.storage?.persist?.() } catch { /* not supported */ }
}

async function mutateDay(date: string, fn: (d: DayRecord) => void): Promise<void> {
  await db.transaction('rw', db.days, async () => {
    const d = (await db.days.get(date)) ?? emptyDay(date)
    fn(d)
    d.updatedAt = Date.now()
    await db.days.put(d)
  })
}

export function toggleObjective(date: string, id: string, on: boolean) {
  return mutateDay(date, (d) => {
    const set = new Set(d.completed)
    if (on) set.add(id)
    else set.delete(id)
    d.completed = [...set]
  })
}

export function setHours(date: string, id: string, hours: number | null) {
  return mutateDay(date, (d) => {
    if (hours === null || Number.isNaN(hours) || hours <= 0) delete d.hours[id]
    else d.hours[id] = Math.min(24, Math.round(hours * 4) / 4)
  })
}

export function setJournalLine(date: string, field: 'wins' | 'mistakes', index: number, text: string) {
  return mutateDay(date, (d) => {
    const arr = [...d[field]]
    while (arr.length < 5) arr.push('')
    arr[index] = text
    d[field] = arr
  })
}

export function setRating(date: string, field: 'mood' | 'energy', value: number | null) {
  return mutateDay(date, (d) => { d[field] = value })
}

export async function updateSettings(patch: Partial<Settings>) {
  await db.settings.update('main', patch)
}

// ---- Objectives ---------------------------------------------------------------------------

export async function addObjective(name: string, today: string): Promise<string> {
  const id = `o_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
  const max = await db.objectives.orderBy('order').last()
  await db.objectives.put({
    id, name: name.trim() || 'New objective', kind: 'custom', attribute: 'discipline',
    target: 'daily', weeklyTarget: 3, trackHours: false, order: (max?.order ?? 0) + 1,
    createdOn: today, archivedOn: null,
  })
  return id
}

export async function updateObjective(id: string, patch: Partial<Objective>) {
  await db.objectives.update(id, patch)
}

/** Removing keeps the objective (archived) so past days and exports stay intact. */
export async function removeObjective(id: string, today: string) {
  await db.transaction('rw', db.objectives, db.days, async () => {
    const o = await db.objectives.get(id)
    if (!o) return
    const used = await db.days.filter((d) => d.completed.includes(id)).count()
    if (!used && o.createdOn >= today) await db.objectives.delete(id)
    else await db.objectives.update(id, { archivedOn: today })
  })
}

export async function restoreObjective(id: string) {
  await db.objectives.update(id, { archivedOn: null })
}

export async function moveObjective(id: string, dir: -1 | 1) {
  await db.transaction('rw', db.objectives, async () => {
    const list = (await db.objectives.orderBy('order').toArray()).filter((o) => !o.archivedOn)
    const i = list.findIndex((o) => o.id === id)
    const j = i + dir
    if (i < 0 || j < 0 || j >= list.length) return
    ;[list[i], list[j]] = [list[j], list[i]]
    await Promise.all(list.map((o, k) => db.objectives.update(o.id, { order: k })))
  })
}

// ---- Polygon config (versioned) ----------------------------------------------------------

export async function setPolygonConfig(today: string, next: Omit<PolygonConfig, 'from'>) {
  await db.transaction('rw', db.settings, db.days, async () => {
    const s = (await db.settings.get('main'))!
    const anyProgress = (await db.days.filter((d) => d.completed.length > 0).count()) > 0
    let history: PolygonConfig[]
    if (!anyProgress) history = [{ from: EPOCH, ...next }]
    else {
      history = s.polygonHistory.filter((c) => c.from < today)
      history.push({ from: today, ...next })
    }
    await db.settings.update('main', { polygonHistory: history })
  })
}

// ---- Weekly quests -----------------------------------------------------------------------

function hash(str: string): number {
  let h = 2166136261
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) }
  return h >>> 0
}

function questCandidates(objectives: Objective[], polygonIds: string[]): Omit<WeeklyQuest, 'weekStart' | 'rerolled'>[] {
  const active = objectives.filter((o) => !o.archivedOn)
  const c: Omit<WeeklyQuest, 'weekStart' | 'rerolled'>[] = []
  for (const o of active) {
    if (o.target === 'daily' && polygonIds.includes(o.id)) c.push({ type: 'objective_count', objectiveId: o.id, target: 5 })
    if (o.target === 'weekly') c.push({ type: 'objective_count', objectiveId: o.id, target: Math.min(7, o.weeklyTarget + 1) })
  }
  c.push({ type: 'perfect_days', objectiveId: null, target: 2 })
  c.push({ type: 'journal_days', objectiveId: null, target: 5 })
  c.push({ type: 'checkin_days', objectiveId: null, target: 7 })
  if (active.some((o) => o.trackHours)) c.push({ type: 'hours', objectiveId: null, target: 10 })
  return c
}

export async function ensureQuest(weekStart: string, objectives: Objective[], polygonIds: string[]) {
  await db.transaction('rw', db.quests, async () => {
    if (await db.quests.get(weekStart)) return
    const c = questCandidates(objectives, polygonIds)
    const pick = c[hash(weekStart) % c.length]
    await db.quests.put({ weekStart, ...pick, rerolled: false })
  })
}

export async function rerollQuest(weekStart: string, objectives: Objective[], polygonIds: string[]) {
  await db.transaction('rw', db.quests, async () => {
    const cur = await db.quests.get(weekStart)
    if (!cur || cur.rerolled) return
    const c = questCandidates(objectives, polygonIds).filter((q) => !(q.type === cur.type && q.objectiveId === cur.objectiveId))
    if (!c.length) return
    const pick = c[hash(weekStart + 'r') % c.length]
    await db.quests.put({ weekStart, ...pick, rerolled: true })
  })
}

// ---- Achievements & meta -----------------------------------------------------------------

export async function unlock(ids: string[]) {
  const now = Date.now()
  await db.transaction('rw', db.achievements, async () => {
    for (const id of ids) if (!(await db.achievements.get(id))) await db.achievements.put({ id, unlockedAt: now })
  })
}

export async function setMeta(key: string, value: unknown) {
  await db.meta.put({ key, value })
}

// ---- Backup / restore --------------------------------------------------------------------

export interface Backup {
  app: 'player-one'
  version: 1
  exportedAt: string
  objectives: Objective[]
  days: DayRecord[]
  settings: Settings[]
  achievements: UnlockedAchievement[]
  quests: WeeklyQuest[]
  meta: Meta[]
}

export async function exportBackup(): Promise<Backup> {
  return {
    app: 'player-one',
    version: 1,
    exportedAt: new Date().toISOString(),
    objectives: await db.objectives.toArray(),
    days: await db.days.toArray(),
    settings: await db.settings.toArray(),
    achievements: await db.achievements.toArray(),
    quests: await db.quests.toArray(),
    meta: await db.meta.toArray(),
  }
}

export async function importBackup(data: unknown): Promise<{ days: number }> {
  const b = data as Backup
  if (!b || b.app !== 'player-one' || !Array.isArray(b.days) || !Array.isArray(b.objectives) || !Array.isArray(b.settings) || !b.settings.length) {
    throw new Error('This file is not a Player One backup.')
  }
  await db.transaction('rw', [db.objectives, db.days, db.settings, db.achievements, db.quests, db.meta], async () => {
    await Promise.all([db.objectives.clear(), db.days.clear(), db.settings.clear(), db.achievements.clear(), db.quests.clear(), db.meta.clear()])
    await db.objectives.bulkPut(b.objectives)
    await db.days.bulkPut(b.days.map((d) => ({ ...emptyDay(d.date), ...d })))
    await db.settings.bulkPut(b.settings)
    await db.achievements.bulkPut(b.achievements ?? [])
    await db.quests.bulkPut(b.quests ?? [])
    await db.meta.bulkPut(b.meta ?? [])
  })
  return { days: b.days.length }
}

export async function resetAll() {
  await db.transaction('rw', [db.objectives, db.days, db.settings, db.achievements, db.quests, db.meta], async () => {
    await Promise.all([db.objectives.clear(), db.days.clear(), db.settings.clear(), db.achievements.clear(), db.quests.clear(), db.meta.clear()])
  })
  await ensureSeed()
}
