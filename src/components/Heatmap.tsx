import { useEffect, useMemo, useRef, useState } from 'react'
import { addDays, fmtLong, monthName, weekStart } from '../lib/dates'
import type { GameState } from '../lib/engine'

const CELL = 12
const GAP = 3

function shade(pct: number, checked: boolean): string {
  if (!checked) return '#10161d'
  if (pct === 0) return '#16202a'
  if (pct < 34) return 'rgba(46,242,228,0.22)'
  if (pct < 67) return 'rgba(46,242,228,0.45)'
  if (pct < 100) return 'rgba(46,242,228,0.72)'
  return '#2ef2e4'
}

export default function Heatmap({ game, onPick }: { game: GameState; onPick?: (date: string) => void }) {
  const [sel, setSel] = useState<string | null>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const weeks = useMemo(() => {
    const end = weekStart(game.today)
    const start = addDays(end, -52 * 7)
    const out: string[][] = []
    for (let w = start; w <= end; w = addDays(w, 7)) out.push(Array.from({ length: 7 }, (_, i) => addDays(w, i)))
    return out
  }, [game.today])

  useEffect(() => {
    if (scroller.current) scroller.current.scrollLeft = scroller.current.scrollWidth
  }, [weeks])

  const width = weeks.length * (CELL + GAP)
  const height = 7 * (CELL + GAP) + 16
  const s = sel ? game.dayStats[sel] : null

  return (
    <div>
      <div ref={scroller} className="overflow-x-auto scrollbar-none -mx-1 px-1">
        <svg width={width} height={height} role="img" aria-label="Daily consistency over the last year">
          {weeks.map((wk, x) => {
            const first = wk[0]
            const newMonth = (k: number) => k > 0 && weeks[k][0].slice(5, 7) !== weeks[k - 1][0].slice(5, 7)
            const showMonth = newMonth(x) || (x === 0 && ![1, 2, 3].some(newMonth))
            return (
              <g key={first} transform={`translate(${x * (CELL + GAP)},0)`}>
                {showMonth && x < weeks.length - 2 && (
                  <text y={10} fontSize="10" fill="#7a8796" style={{ fontStretch: '85%' }}>{monthName(first.slice(0, 7)).slice(0, 3)}</text>
                )}
                {wk.map((d, y) => {
                  if (d > game.today) return null
                  const st = game.dayStats[d]
                  const isSel = d === sel
                  return (
                    <rect key={d} x={0} y={16 + y * (CELL + GAP)} width={CELL} height={CELL} rx={3}
                      fill={shade(st?.pct ?? 0, !!st?.checkedIn)}
                      stroke={isSel ? '#e4ecf2' : d === game.today ? '#3a4654' : 'none'} strokeWidth={isSel ? 1.5 : 1}
                      className="cursor-pointer"
                      onClick={() => setSel(isSel ? null : d)}
                      onMouseEnter={() => setSel(d)}>
                      <title>{`${fmtLong(d)}: ${st?.checkedIn ? `${st.pct}% (${st.done}/${st.expected})` : 'no check-in'}`}</title>
                    </rect>
                  )
                })}
              </g>
            )
          })}
        </svg>
      </div>
      <div className="flex items-center justify-between mt-2 text-xs text-dim min-h-5 gap-3">
        <div className="truncate">
          {sel ? (
            <>
              <span className="text-ink">{fmtLong(sel)}</span>{' '}
              {s?.checkedIn ? <>— {s.pct}% · {s.done} of {s.expected} done</> : '— no check-in'}
              {onPick && <button className="ml-2 text-ion hover:underline" onClick={() => onPick(sel)}>Open</button>}
            </>
          ) : 'Tap a day to see it'}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <span>Less</span>
          {[0, 20, 50, 80, 100].map((p, i) => <span key={p} className="size-2.5 rounded-[3px]" style={{ background: shade(p, i > 0) }} />)}
          <span>More</span>
        </div>
      </div>
    </div>
  )
}
