import { ChevronDown, ChevronLeft, ChevronRight, Clipboard, FileDown, Share2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Button, Empty, PageHeader, SectionTitle, Stat, Toggle } from '../components/ui'
import { useGame } from '../hooks/game'
import { setMeta, updateSettings } from '../lib/db'
import { fmtLong, fmtShort, monthKey } from '../lib/dates'
import { copyText, downloadText, shareText } from '../lib/download'
import { buildReview, exportMonth } from '../lib/review'
import { sfx } from '../lib/sound'
import type { NavProps } from '../nav'

function shiftMonth(mk: string, d: number): string {
  const [y, m] = mk.split('-').map(Number)
  const t = new Date(Date.UTC(y, m - 1 + d, 1))
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}`
}

export default function Review({ go }: NavProps) {
  const { game, objectives, days, today, settings } = useGame()
  const [mk, setMk] = useState(monthKey(today))
  const [flash, setFlash] = useState('')
  const r = useMemo(() => buildReview(game, objectives, days, mk), [game, objectives, days, mk])
  const minMk = monthKey(game.firstDate)
  const maxMk = monthKey(today)
  const nameOf = (id: string) => objectives.find((o) => o.id === id)?.name ?? 'Removed objective'
  const fileBase = `player-one-${mk}`

  const done = (msg: string) => {
    void setMeta('reviewed', true)
    sfx.save()
    setFlash(msg)
    setTimeout(() => setFlash(''), 2200)
  }
  const make = (f: 'txt' | 'md') => exportMonth(r, game, objectives, days, f, settings.includeAiPrompt)

  return (
    <div className="max-w-4xl">
      <PageHeader title="Monthly review" sub="Everything you recorded, in one place, ready to export."
        right={
          <div className="flex items-center gap-1">
            <button aria-label="Previous month" disabled={mk <= minMk} onClick={() => setMk(shiftMonth(mk, -1))} className="size-10 grid place-items-center rounded-lg border border-seam hover:bg-deck-2 disabled:opacity-30"><ChevronLeft size={18} /></button>
            <div className="min-w-[8.5rem] text-center font-semibold">{r.title}</div>
            <button aria-label="Next month" disabled={mk >= maxMk} onClick={() => setMk(shiftMonth(mk, 1))} className="size-10 grid place-items-center rounded-lg border border-seam hover:bg-deck-2 disabled:opacity-30"><ChevronRight size={18} /></button>
          </div>
        } />

      {r.days.length === 0 ? (
        <Empty title="Nothing recorded this month" body="Check in and write your wins and mistakes. This page builds itself from what you save." action={<Button variant="primary" onClick={() => go('checkin', today)}>Check in for today</Button>} />
      ) : (
        <div className="space-y-5">
          <section className="panel p-5 grid grid-cols-2 sm:grid-cols-4 gap-6">
            <Stat label="Consistency" value={`${r.period.pct}%`} accent="ion" sub={`${r.period.done} of ${r.period.expected} expected`} />
            <Stat label="Days checked in" value={`${r.period.checkins}/${r.period.eligibleDays}`} sub={`${r.period.perfect} perfect`} />
            <Stat label="Objectives done" value={r.period.done} sub={r.hours ? `${r.hours}h logged` : undefined} />
            <Stat label="Levels achieved" value={r.levels.length} sub={r.levels.length ? r.levels.map((l) => `L${l.level}`).join(', ') : 'None yet'} />
            <Stat label="Best week" value={r.best ? `${r.best.pct}%` : '–'} sub={r.best?.label} />
            <Stat label="Worst week" value={r.worst ? `${r.worst.pct}%` : '–'} sub={r.worst?.label ?? 'Needs 2+ weeks'} />
            <Stat label="Mood · energy" value={r.avgMood !== null || r.avgEnergy !== null ? `${r.avgMood ?? '–'} · ${r.avgEnergy ?? '–'}` : '–'} sub="Average out of 5" />
            <Stat label="XP earned" value={r.xp} accent="flux" sub={`${r.wins} win${r.wins === 1 ? "" : "s"} · ${r.mistakes} mistake${r.mistakes === 1 ? "" : "s"}`} />
          </section>

          <div className="grid md:grid-cols-2 gap-5">
            <section className="panel p-5">
              <SectionTitle>Most consistent</SectionTitle>
              {r.topHabits.length ? (
                <ol className="space-y-2 text-sm">{r.topHabits.map((h, i) => (
                  <li key={h.objective.id} className="flex justify-between"><span><span className="text-faint tnum mr-2">{i + 1}</span>{h.objective.name}</span><span className="tnum text-ion">{Math.round(h.rate * 100)}%</span></li>
                ))}</ol>
              ) : <p className="text-sm text-dim">Nothing completed yet.</p>}
            </section>
            <section className="panel p-5">
              <SectionTitle>Most missed</SectionTitle>
              {r.missedHabits.length ? (
                <ol className="space-y-2 text-sm">{r.missedHabits.map((h, i) => (
                  <li key={h.objective.id} className="flex justify-between"><span><span className="text-faint tnum mr-2">{i + 1}</span>{h.objective.name}</span><span className="tnum text-rose">missed {h.missed}</span></li>
                ))}</ol>
              ) : <p className="text-sm text-dim">Nothing missed. Impressive.</p>}
            </section>
          </div>

          <section className="panel p-5">
            <SectionTitle>Export this month</SectionTitle>
            <p className="text-sm text-dim mb-4">A clean, chronological document with every checklist, win, mistake and level. Paste it into Claude for a monthly analysis.</p>
            <label className="flex items-center justify-between gap-3 py-2 border-y hairline mb-4">
              <span className="text-sm">Start with an analysis prompt for AI</span>
              <Toggle on={settings.includeAiPrompt} onChange={(v) => void updateSettings({ includeAiPrompt: v })} label="Include AI prompt" />
            </label>
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" onClick={async () => { if (await copyText(make('txt'))) done('Copied to clipboard') }}><Clipboard size={16} /> Copy</Button>
              <Button onClick={() => { downloadText(`${fileBase}.txt`, make('txt')); done('Downloaded .txt') }}><FileDown size={16} /> .txt</Button>
              <Button onClick={() => { downloadText(`${fileBase}.md`, make('md'), 'text/markdown'); done('Downloaded .md') }}><FileDown size={16} /> .md</Button>
              {'share' in navigator && <Button onClick={async () => { if (await shareText(`${fileBase}.txt`, make('txt'))) done('Shared') }}><Share2 size={16} /> Share</Button>}
            </div>
            <div className="text-xs text-ion h-4 mt-2" aria-live="polite">{flash}</div>
          </section>

          <section>
            <h2 className="wide text-lg font-semibold mb-3">Day by day</h2>
            <ul className="space-y-2">
              {[...r.days].reverse().map((k) => {
                const s = game.dayStats[k]
                const rec = days.get(k)
                const snap = game.snapshots[k]
                return (
                  <li key={k}>
                    <details className="panel group">
                      <summary className="list-none cursor-pointer flex items-center gap-3 p-4">
                        <span className="w-24 shrink-0 text-sm"><span className="font-semibold">{fmtShort(k)}</span></span>
                        <span className="flex-1 flex gap-1 flex-wrap">
                          {s?.checkedIn ? [...s.doneIds.map((id) => ({ id, on: true })), ...s.missedIds.map((id) => ({ id, on: false }))].map((x) => (
                            <span key={x.id} title={nameOf(x.id)} className={`h-1.5 w-4 rounded-full ${x.on ? 'bg-ion' : 'bg-seam'}`} />
                          )) : <span className="text-xs text-faint">No check-in</span>}
                        </span>
                        {snap?.leveledUp && <span className="text-xs text-ion">Level up</span>}
                        <span className="tnum text-sm w-11 text-right text-dim">{s?.checkedIn ? `${s.pct}%` : ''}</span>
                        <ChevronDown size={16} className="text-dim transition-transform group-open:rotate-180" />
                      </summary>
                      <div className="px-4 pb-4 grid sm:grid-cols-2 gap-4 text-sm border-t hairline pt-4">
                        <div>
                          <div className="text-xs text-dim mb-1">{fmtLong(k)}</div>
                          <div className="text-xs text-ion mb-1">Completed</div>
                          <div>{s?.doneIds.length ? s.doneIds.map(nameOf).join(', ') : '—'}</div>
                          <div className="text-xs text-rose mt-2 mb-1">Missed</div>
                          <div className="text-dim">{s?.missedIds.length ? s.missedIds.map(nameOf).join(', ') : '—'}</div>
                          {snap && <div className="text-xs text-dim mt-2">{snap.leveledUp ? `Level ${snap.leveledUp} complete` : `Level ${snap.level}: ${snap.lit}/${snap.sides} sides lit`}</div>}
                        </div>
                        <div>
                          <div className="text-xs text-ion mb-1">Wins</div>
                          <ol className="list-decimal list-inside">{rec?.wins.filter((w) => w.trim()).map((w, i) => <li key={i}>{w}</li>) ?? null}</ol>
                          {!rec?.wins.some((w) => w.trim()) && <div className="text-faint">—</div>}
                          <div className="text-xs text-rose mt-2 mb-1">Mistakes</div>
                          <ol className="list-decimal list-inside">{rec?.mistakes.filter((w) => w.trim()).map((w, i) => <li key={i}>{w}</li>) ?? null}</ol>
                          {!rec?.mistakes.some((w) => w.trim()) && <div className="text-faint">—</div>}
                          <button className="text-xs text-ion hover:underline mt-3" onClick={() => go('checkin', k)}>Edit this day</button>
                        </div>
                      </div>
                    </details>
                  </li>
                )
              })}
            </ul>
          </section>
        </div>
      )}
    </div>
  )
}
