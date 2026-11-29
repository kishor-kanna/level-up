import { describe, expect, it } from 'vitest'
import { addDays } from './dates'
import { defaultObjectives, defaultSettings } from './defaults'
import { computeGame, periodStats, rankFromXp } from './engine'
import { buildReview, exportMonth } from './review'
import type { DayRecord, Settings } from './types'

const POLY = ['gym', 'work', 'study', 'reading', 'projects', 'sleep']
const day = (date: string, completed: string[], extra: Partial<DayRecord> = {}): DayRecord => ({
  date, completed, hours: {}, wins: ['', '', '', '', ''], mistakes: ['', '', '', '', ''], mood: null, energy: null, updatedAt: 0, ...extra,
})
const run = (days: DayRecord[], today: string, settings: Settings = defaultSettings()) =>
  computeGame({ days, objectives: defaultObjectives(), settings, quests: [], today, firstUse: days[0]?.date ?? today })

describe('polygon charge bars', () => {
  it('fills sides progressively and levels up once all sides reach the charge', () => {
    const d0 = '2026-11-01'
    const g1 = run([day(d0, POLY)], d0)
    expect(g1.current.level).toBe(1)
    expect(g1.current.charge).toBe(6)
    expect(g1.current.lit).toBe(0)
    const days = [0, 1, 2].map((i) => day(addDays(d0, i), POLY))
    const g = run(days, addDays(d0, 2))
    expect(g.levels).toHaveLength(1)
    expect(g.levels[0]).toMatchObject({ level: 1, startDate: d0, endDate: addDays(d0, 2), days: 3 })
    expect(g.current.level).toBe(2)
    expect(g.current.charge).toBe(0)
  })

  it('banks overflow (capped at N-1) and never levels up twice in a day', () => {
    const d0 = '2026-11-01'
    // After level 1, gym is done 6 more times: 3 fill the side, 3 overflow → bank caps at N-1 = 2
    const days = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => day(addDays(d0, i), i < 3 ? POLY : ['gym']))
    const g = run(days, addDays(d0, 8))
    expect(g.levels).toHaveLength(1)
    const gym = g.current.sides.find((s) => s.objectiveId === 'gym')!
    expect(gym.charge).toBe(3) // level 2: gym already full again by its own completions
    expect(gym.bank).toBe(2)
    expect(Object.values(g.snapshots).filter((s) => s.leveledUp).length).toBe(1)
  })

  it('carry-over pre-charges the next level', () => {
    const d0 = '2026-11-01'
    const days = [day(d0, ['gym']), day(addDays(d0, 1), ['gym']), day(addDays(d0, 2), ['gym']), day(addDays(d0, 3), ['gym'])]
    for (let i = 4; i < 7; i++) days.push(day(addDays(d0, i), POLY.filter((p) => p !== 'gym')))
    const g = run(days, addDays(d0, 6))
    expect(g.levels).toHaveLength(1)
    expect(g.current.sides.find((s) => s.objectiveId === 'gym')!.charge).toBe(1)
  })

  it('is deterministic: editing a past day recomputes levels and missed days change nothing', () => {
    const d0 = '2026-11-01'
    const days = [day(d0, POLY), day(addDays(d0, 5), POLY), day(addDays(d0, 9), POLY)]
    expect(run(days, addDays(d0, 12)).levels).toHaveLength(1)
    days[1] = day(addDays(d0, 5), ['gym'])
    expect(run(days, addDays(d0, 12)).levels).toHaveLength(0)
  })

  it('applies versioned polygon configs from their date only', () => {
    const d0 = '2026-11-01'
    const s = defaultSettings()
    s.polygonHistory.push({ from: addDays(d0, 1), sides: 5, chargePerSide: 1, objectiveIds: ['gym', 'work', 'study', 'reading', 'nutrition'] })
    const g = run([day(d0, POLY), day(addDays(d0, 1), ['nutrition'])], addDays(d0, 1), s)
    // after migration: gym/work/study/reading carry charge 1 (=N), nutrition gets 1 → all lit → level up on day 2
    expect(g.levels).toHaveLength(1)
    expect(g.levels[0].endDate).toBe(addDays(d0, 1))
    expect(g.current.sides).toHaveLength(5)
  })
})

describe('streaks, xp, stats', () => {
  it('strict streak, today still open', () => {
    const d0 = '2026-11-01'
    const days = [day(d0, ['gym']), day(addDays(d0, 1), ['gym']), day(addDays(d0, 3), ['gym']), day(addDays(d0, 4), ['gym'])]
    const g = run(days, addDays(d0, 5))
    expect(g.streak.current).toBe(2)
    expect(g.streak.longest).toBe(2)
    expect(run(days, addDays(d0, 6)).streak.current).toBe(0)
  })

  it('xp ranks and perfect day bonus', () => {
    expect(rankFromXp(0)).toMatchObject({ rank: 1, into: 0, size: 100 })
    expect(rankFromXp(250)).toMatchObject({ rank: 3, into: 0 })
    const all = defaultObjectives().map((o) => o.id)
    const g = run([day('2026-11-01', all)], '2026-11-01')
    expect(g.dayStats['2026-11-01'].perfect).toBe(true)
    expect(g.xp.total).toBe(9 * 10 + 25)
  })

  it('weekly objectives only count toward expected when done', () => {
    const objs = defaultObjectives()
    objs.find((o) => o.id === 'reading')!.target = 'weekly'
    const g = computeGame({ days: [day('2026-11-01', ['gym'])], objectives: objs, settings: defaultSettings(), quests: [], today: '2026-11-01', firstUse: '2026-11-01' })
    expect(g.dayStats['2026-11-01'].expected).toBe(8)
  })

  it('period stats count missed days as zero and monthly export contains saved text', () => {
    const days = [day('2026-11-01', ['gym', 'study'], { wins: ['Went to the gym', '', '', '', ''], mistakes: ['Scrolled 2h', '', '', '', ''], mood: 4 })]
    const g = run(days, '2026-11-03')
    const p = periodStats(g, defaultObjectives(), '2026-11-01', '2026-11-30')
    expect(p.eligibleDays).toBe(3)
    expect(p.expected).toBe(27)
    expect(p.done).toBe(2)
    const map = new Map(days.map((d) => [d.date, d]))
    const r = buildReview(g, defaultObjectives(), map, '2026-11')
    const txt = exportMonth(r, g, defaultObjectives(), map, 'txt', false)
    expect(txt).toContain('NOVEMBER 2026 – MONTHLY REVIEW')
    expect(txt).toContain('1. Went to the gym')
    expect(txt).toContain('1. Scrolled 2h')
    expect(txt).toContain('Level 1 – 0/6 sides lit (charge 2/18)')
    expect(txt).toContain('No check-in recorded.')
  })
})
