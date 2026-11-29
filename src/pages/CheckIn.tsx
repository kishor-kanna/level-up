import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight, Check, Hexagon } from 'lucide-react'
import { useState } from 'react'
import Polygon from '../components/Polygon'
import { DateNav, PageHeader, Ring, SectionTitle } from '../components/ui'
import { useGame } from '../hooks/game'
import { setHours, setRating, toggleObjective } from '../lib/db'
import { addDays, rangeDays, weekStart } from '../lib/dates'
import { computeDayStat, isActiveOn } from '../lib/engine'
import { shortName } from '../lib/labels'
import { haptic, sfx } from '../lib/sound'
import type { Objective } from '../lib/types'
import type { NavProps } from '../nav'

export default function CheckIn({ date, setDate, go }: NavProps) {
  const { game, objectives, days, today } = useGame()
  const [pulse, setPulse] = useState<number | null>(null)
  const rec = days.get(date)
  const list = objectives.filter((o) => isActiveOn(o, date))
  const stat = game.dayStats[date] ?? computeDayStat(date, rec, objectives)
  const done = new Set(rec?.completed ?? [])
  const cfg = game.config
  const N = game.current.chargePerSide
  const sides = game.current.sides.map((s) => ({ label: shortName(objectives.find((o) => o.id === s.objectiveId)), charge: s.charge }))
  const ws = weekStart(date)
  const weekCount = (id: string) => rangeDays(ws, addDays(ws, 6)).filter((k) => days.get(k)?.completed.includes(id)).length

  const toggle = (o: Objective) => {
    const on = !done.has(o.id)
    void toggleObjective(date, o.id, on)
    haptic(on ? 12 : 6)
    const idx = cfg.objectiveIds.indexOf(o.id)
    if (!on) { sfx.untick(); return }
    if (idx >= 0) {
      const side = game.current.sides[idx]
      if (date === today && side && side.charge + 1 === N) sfx.sideLit()
      else sfx.charge(side ? side.charge : 0)
      setPulse(idx)
      setTimeout(() => setPulse(null), 900)
    } else sfx.charge(2)
  }

  return (
    <div className="max-w-3xl">
      <PageHeader title="Check-in" sub="Tick what you did. Everything saves instantly." right={<DateNav date={date} today={today} onChange={setDate} />} />

      <section className="panel p-4 flex items-center gap-4 lg:gap-6 mb-5">
        <div className="w-[136px] sm:w-[170px] shrink-0">
          <Polygon sides={sides} chargePerSide={N} level={game.current.level} size={170} labels={false} center="level" pulse={pulse} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-3">
            <Ring pct={stat.pct} size={58} />
            <div>
              <div className="font-semibold">{stat.done} of {stat.expected} done</div>
              <div className="text-xs text-dim">{stat.perfect ? 'Perfect day.' : stat.done === 0 ? 'Nothing ticked yet' : `${stat.missedIds.length} daily objectives left`}</div>
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5 mt-3" aria-label="Day summary">
            {list.filter((o) => o.target === 'daily' || done.has(o.id)).map((o) => (
              <span key={o.id} title={o.name} className={`h-1.5 w-5 rounded-full transition-colors ${done.has(o.id) ? 'bg-ion' : 'bg-seam'}`} />
            ))}
          </div>
          <div className="text-xs text-dim mt-3">
            Level {game.current.level} · {game.current.lit}/{sides.length} sides lit · <span className="text-flux">+{game.xp.byDay[date] ?? 0} XP</span> {date === today ? 'today' : 'this day'}
          </div>
        </div>
      </section>

      {list.length === 0 ? (
        <div className="panel p-6 text-center text-dim">No objectives were active on this day. Add some in Settings.</div>
      ) : (
        <ul className="space-y-2">
          {list.map((o) => {
            const on = done.has(o.id)
            const sideIdx = cfg.objectiveIds.indexOf(o.id)
            const side = sideIdx >= 0 ? game.current.sides[sideIdx] : null
            return (
              <li key={o.id}>
                <div className={`rounded-xl border transition-colors ${on ? 'border-ion/35 bg-ion/[0.06]' : 'border-seam bg-deck/70'}`}>
                  <button onClick={() => toggle(o)} aria-pressed={on}
                    className="w-full flex items-center gap-4 px-4 min-h-16 text-left">
                    <span className={`size-7 shrink-0 rounded-lg border-2 grid place-items-center transition-colors ${on ? 'bg-ion border-ion' : 'border-faint'}`}>
                      <AnimatePresence>
                        {on && (
                          <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 25 }}>
                            <Check size={18} strokeWidth={3} className="text-void" />
                          </motion.span>
                        )}
                      </AnimatePresence>
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className={`block font-medium truncate ${on ? 'text-ink' : 'text-ink/90'}`}>{o.name}</span>
                      <span className="flex items-center gap-2 text-xs text-dim mt-0.5">
                        {side && (
                          <span className="inline-flex items-center gap-1 text-ion/80">
                            <Hexagon size={11} /> Side {sideIdx + 1}
                            <span className="inline-flex gap-0.5 ml-0.5">
                              {Array.from({ length: N }, (_, k) => <span key={k} className={`h-1 w-2.5 rounded-full ${side.charge > k ? 'bg-ion' : 'bg-seam'}`} />)}
                            </span>
                          </span>
                        )}
                        {o.target === 'weekly' && <span>{weekCount(o.id)}/{o.weeklyTarget} this week</span>}
                        {!side && o.target === 'daily' && <span>Daily</span>}
                      </span>
                    </span>
                  </button>
                  {on && o.trackHours && (
                    <HoursInput key={`${date}-${o.id}`} value={rec?.hours[o.id]} onChange={(h) => void setHours(date, o.id, h)} />
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}

      <section className="mt-6">
        <SectionTitle>How was the day?</SectionTitle>
        <div className="panel p-4 space-y-4">
          <RatingRow label="Mood" value={rec?.mood ?? null} onChange={(v) => void setRating(date, 'mood', v)} />
          <RatingRow label="Energy" value={rec?.energy ?? null} onChange={(v) => void setRating(date, 'energy', v)} />
        </div>
      </section>

      <button onClick={() => go('journal', date)} className="mt-6 w-full h-12 rounded-xl border border-seam hover:bg-deck-2 font-semibold inline-flex items-center justify-center gap-2">
        Write wins and mistakes <ArrowRight size={16} />
      </button>
    </div>
  )
}

function HoursInput({ value, onChange }: { value: number | undefined; onChange: (h: number | null) => void }) {
  const [text, setText] = useState(value ? String(value) : '')
  const commit = (t: string) => onChange(t.trim() === '' ? null : Number(t))
  const step = (d: number) => {
    const n = Math.max(0, Math.min(24, (Number(text) || 0) + d))
    setText(n ? String(n) : '')
    onChange(n || null)
    sfx.tap()
  }
  return (
    <div className="flex items-center gap-2 px-4 pb-3 pl-[60px] text-sm">
      <span className="text-dim">Hours (optional)</span>
      <button className="size-8 rounded-md border border-seam" onClick={() => step(-0.5)} aria-label="Less">−</button>
      <input inputMode="decimal" type="number" min={0} max={24} step={0.25} value={text} placeholder="0"
        onChange={(e) => { setText(e.target.value); commit(e.target.value) }}
        className="w-16 h-8 rounded-md border border-seam text-center tnum" aria-label="Hours" />
      <button className="size-8 rounded-md border border-seam" onClick={() => step(0.5)} aria-label="More">+</button>
    </div>
  )
}

function RatingRow({ label, value, onChange }: { label: string; value: number | null; onChange: (v: number | null) => void }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-sm text-dim w-16">{label}</span>
      <div className="flex gap-1.5">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} onClick={() => { sfx.tap(); onChange(value === n ? null : n) }} aria-pressed={value === n} aria-label={`${label} ${n}`}
            className={`size-11 rounded-lg border tnum font-semibold transition-colors ${value !== null && n <= value ? 'border-ion/50 bg-ion/10 text-ion' : 'border-seam text-dim hover:text-ink'}`}>
            {n}
          </button>
        ))}
      </div>
    </div>
  )
}
