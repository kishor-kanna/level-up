import { addDays, fmtShort, monthEnd, monthName, monthStart, parseKey, rangeDays, weekStart } from './dates'
import { AI_PROMPT } from './defaults'
import { habitRates, periodStats, type GameState, type HabitRate, type PeriodStats } from './engine'
import type { DayRecord, Objective } from './types'

export interface WeekStat extends PeriodStats { label: string }

export interface MonthReview {
  mk: string
  title: string
  period: PeriodStats
  days: string[]
  levels: GameState['levels']
  weeks: WeekStat[]
  best: WeekStat | null
  worst: WeekStat | null
  habits: HabitRate[]
  topHabits: HabitRate[]
  missedHabits: HabitRate[]
  hours: number
  wins: number
  mistakes: number
  avgMood: number | null
  avgEnergy: number | null
  xp: number
}

const avg = (xs: number[]) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null)

export function buildReview(g: GameState, objectives: Objective[], days: Map<string, DayRecord>, mk: string): MonthReview {
  const from = monthStart(mk)
  const to = monthEnd(mk)
  const period = periodStats(g, objectives, from, to)
  const dayList = period.from <= period.to ? rangeDays(period.from, period.to) : []
  const weeks: WeekStat[] = []
  for (let ws = weekStart(from); ws <= to; ws = addDays(ws, 7)) {
    const wf = ws < from ? from : ws
    const we = addDays(ws, 6) > to ? to : addDays(ws, 6)
    const p = periodStats(g, objectives, wf, we)
    if (p.eligibleDays <= 0 || p.from > p.to) continue
    weeks.push({ ...p, label: `${fmtShort(p.from)} – ${fmtShort(p.to)}` })
  }
  const ranked = [...weeks].sort((a, b) => b.pct - a.pct)
  const habits = habitRates(g, objectives, from, to)
  const recs = dayList.map((k) => days.get(k)).filter(Boolean) as DayRecord[]
  return {
    mk,
    title: `${monthName(mk)} ${mk.slice(0, 4)}`,
    period,
    days: dayList,
    levels: g.levels.filter((l) => l.endDate >= from && l.endDate <= to),
    weeks,
    best: ranked[0] ?? null,
    worst: ranked.length > 1 ? ranked[ranked.length - 1] : null,
    habits,
    topHabits: [...habits].filter((h) => h.done > 0).sort((a, b) => b.rate - a.rate || b.done - a.done).slice(0, 3),
    missedHabits: [...habits].filter((h) => h.missed > 0).sort((a, b) => a.rate - b.rate || b.missed - a.missed).slice(0, 3),
    hours: Math.round(dayList.reduce((a, k) => a + (g.dayStats[k]?.hours ?? 0), 0) * 10) / 10,
    wins: recs.reduce((a, d) => a + d.wins.filter((w) => w.trim()).length, 0),
    mistakes: recs.reduce((a, d) => a + d.mistakes.filter((w) => w.trim()).length, 0),
    avgMood: avg(recs.map((d) => d.mood).filter((x): x is number => x !== null)),
    avgEnergy: avg(recs.map((d) => d.energy).filter((x): x is number => x !== null)),
    xp: dayList.reduce((a, k) => a + (g.xp.byDay[k] ?? 0), 0),
  }
}

const DOWS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

export function exportMonth(
  r: MonthReview, g: GameState, objectives: Objective[], days: Map<string, DayRecord>,
  format: 'txt' | 'md', includePrompt: boolean,
): string {
  const md = format === 'md'
  const name = (id: string) => objectives.find((o) => o.id === id)?.name ?? 'Removed objective'
  const L: string[] = []
  const h1 = (t: string) => L.push(md ? `# ${t}` : t.toUpperCase(), '')
  const h2 = (t: string) => L.push(md ? `## ${t}` : t.toUpperCase(), '')
  const label = (t: string) => L.push(md ? `**${t}**` : `${t.toUpperCase()}:`)
  const bullet = (t: string) => L.push(md ? `- ${t}` : `* ${t}`)
  const sep = () => L.push('', md ? '---' : '⸻', '')

  if (includePrompt) {
    L.push(md ? '> ' + AI_PROMPT.split('\n').join('\n> ') : AI_PROMPT, '')
    sep()
  }
  h1(`${r.title} – Monthly review`)
  label('Summary'); if (md) L.push('')
  bullet(`Days checked in: ${r.period.checkins} of ${r.period.eligibleDays}`)
  bullet(`Objectives completed: ${r.period.done} of ${r.period.expected} expected`)
  bullet(`Consistency: ${r.period.pct}%`)
  bullet(`Perfect days: ${r.period.perfect}`)
  bullet(`Levels achieved: ${r.levels.length}${r.levels.length ? ` (${r.levels.map((l) => `Level ${l.level} on ${fmtShort(l.endDate)}`).join(', ')})` : ''}`)
  if (r.best) bullet(`Best week: ${r.best.label} (${r.best.pct}%)`)
  if (r.worst) bullet(`Worst week: ${r.worst.label} (${r.worst.pct}%)`)
  if (r.topHabits.length) bullet(`Most consistent: ${r.topHabits.map((h) => `${h.objective.name} ${h.done}/${h.expected}`).join(', ')}`)
  if (r.missedHabits.length) bullet(`Most missed: ${r.missedHabits.map((h) => `${h.objective.name} (missed ${h.missed})`).join(', ')}`)
  if (r.hours) bullet(`Hours logged: ${r.hours}`)
  if (r.avgMood !== null) bullet(`Average mood: ${r.avgMood}/5`)
  if (r.avgEnergy !== null) bullet(`Average energy: ${r.avgEnergy}/5`)
  bullet(`Wins logged: ${r.wins} · Mistakes logged: ${r.mistakes}`)
  bullet(`XP earned: ${r.xp}`)

  for (const k of r.days) {
    sep()
    const d = parseKey(k)
    const dayNum = d.getUTCDate()
    h2(`Day ${dayNum} – ${monthName(r.mk)} ${dayNum} (${DOWS[d.getUTCDay()]})`)
    const rec = days.get(k)
    const s = g.dayStats[k]
    if (!rec || !s?.checkedIn) {
      L.push('No check-in recorded.')
      continue
    }
    label('Completed'); if (md) L.push('')
    if (s.doneIds.length) s.doneIds.forEach((id) => bullet(rec.hours[id] ? `${name(id)} (${rec.hours[id]}h)` : name(id)))
    else bullet('Nothing')
    L.push('')
    label('Missed'); if (md) L.push('')
    if (s.missedIds.length) s.missedIds.forEach((id) => bullet(name(id)))
    else bullet('Nothing – perfect day')
    L.push('')
    if (rec.mood !== null || rec.energy !== null) {
      L.push(`${md ? '**Mood:**' : 'MOOD:'} ${rec.mood ?? '–'}/5   ${md ? '**Energy:**' : 'ENERGY:'} ${rec.energy ?? '–'}/5`, '')
    }
    const wins = rec.wins.filter((w) => w.trim())
    const mistakes = rec.mistakes.filter((w) => w.trim())
    label('Wins'); if (md) L.push('')
    if (wins.length) wins.forEach((w, i) => L.push(`${i + 1}. ${w.trim()}`))
    else L.push('(none written)')
    L.push('')
    label('Mistakes'); if (md) L.push('')
    if (mistakes.length) mistakes.forEach((w, i) => L.push(`${i + 1}. ${w.trim()}`))
    else L.push('(none written)')
    L.push('')
    label('Progression'); if (md) L.push('')
    const snap = g.snapshots[k]
    const today = `${s.done}/${s.expected} objectives today (${s.pct}%)`
    if (!snap) L.push(`No polygon progress. ${today}.`)
    else if (snap.leveledUp) L.push(`Level ${snap.leveledUp} complete – all ${snap.sides} sides lit. Level up! ${today}.`)
    else L.push(`Level ${snap.level} – ${snap.lit}/${snap.sides} sides lit (charge ${snap.charge}/${snap.chargeMax}). ${today}.`)
  }
  return L.join('\n').replace(/\n{3,}/g, '\n\n') + '\n'
}

export function exportJournalEntry(rec: DayRecord, title: string): string {
  const wins = rec.wins.filter((w) => w.trim())
  const mistakes = rec.mistakes.filter((w) => w.trim())
  return [title, '', 'WINS:', ...(wins.length ? wins.map((w, i) => `${i + 1}. ${w}`) : ['(none)']), '', 'MISTAKES:', ...(mistakes.length ? mistakes.map((w, i) => `${i + 1}. ${w}`) : ['(none)'])].join('\n')
}
