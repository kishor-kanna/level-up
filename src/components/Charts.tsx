import { Bar as RBar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { addDays, fmtShort, weekStart } from '../lib/dates'
import { periodStats, type GameState, type HabitRate } from '../lib/engine'
import type { Objective } from '../lib/types'
import { shortName } from '../lib/labels'
import { Bar } from './ui'

export function WeeklyChart({ game, objectives, weeks = 8 }: { game: GameState; objectives: Objective[]; weeks?: number }) {
  const thisWeek = weekStart(game.today)
  const data = Array.from({ length: weeks }, (_, i) => {
    const ws = addDays(thisWeek, -(weeks - 1 - i) * 7)
    const p = periodStats(game, objectives, ws, addDays(ws, 6))
    return { label: fmtShort(ws), pct: p.eligibleDays > 0 && p.from <= p.to ? p.pct : 0, done: p.done, expected: p.expected, current: ws === thisWeek }
  })
  return (
    <div className="h-44 -ml-2">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: 0 }} barCategoryGap="28%">
          <XAxis dataKey="label" tick={{ fill: '#7a8796', fontSize: 10 }} axisLine={false} tickLine={false} interval={0} />
          <YAxis domain={[0, 100]} ticks={[0, 50, 100]} tick={{ fill: '#3a4654', fontSize: 10 }} axisLine={false} tickLine={false} width={40} tickFormatter={(v) => `${v}%`} />
          <Tooltip cursor={{ fill: 'rgba(46,242,228,0.06)' }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null
              const d = payload[0].payload as (typeof data)[number]
              return (
                <div className="panel px-3 py-2 text-xs">
                  <div className="text-dim">Week of {d.label}</div>
                  <div className="font-semibold tnum">{d.pct}% · {d.done}/{d.expected}</div>
                </div>
              )
            }} />
          <RBar dataKey="pct" radius={[4, 4, 0, 0]} fill="#2ef2e4" fillOpacity={0.85} isAnimationActive={false}
            shape={(props: unknown) => {
              const p = props as { x: number; y: number; width: number; height: number; payload: { current: boolean } }
              return <rect x={p.x} y={p.y} width={p.width} height={Math.max(0, p.height)} rx={4} fill={p.payload.current ? '#2ef2e4' : 'rgba(46,242,228,0.45)'} />
            }} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

export function HabitBars({ rates }: { rates: HabitRate[] }) {
  const sorted = [...rates].sort((a, b) => b.rate - a.rate)
  return (
    <ul className="space-y-2.5">
      {sorted.map((h) => (
        <li key={h.objective.id} className="grid grid-cols-[6.5rem_1fr_3.5rem] items-center gap-3 text-sm">
          <span className="truncate text-dim">{shortName(h.objective)}</span>
          <Bar value={h.done} max={h.expected} color={h.rate >= 0.999 ? 'bg-ion' : 'bg-ion/60'} />
          <span className="tnum text-right text-xs text-dim">{h.done}/{h.expected}</span>
        </li>
      ))}
    </ul>
  )
}
