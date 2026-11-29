import { ArrowRight, Flame } from 'lucide-react'
import { HabitBars, WeeklyChart } from '../components/Charts'
import Heatmap from '../components/Heatmap'
import Polygon from '../components/Polygon'
import QuestCard from '../components/QuestCard'
import { SectionTitle, Stat } from '../components/ui'
import { useGame } from '../hooks/game'
import { addDays, fmtLong, fmtShort, monthEnd, monthKey, monthStart, weekStart } from '../lib/dates'
import { habitRates, periodStats } from '../lib/engine'
import { shortName } from '../lib/labels'
import type { NavProps } from '../nav'

export default function Dashboard({ go }: NavProps) {
  const { game, objectives, active, settings, today } = useGame()
  const mk = monthKey(today)
  const todayStat = game.dayStats[today]
  const week = periodStats(game, objectives, weekStart(today), addDays(weekStart(today), 6))
  const month = periodStats(game, objectives, monthStart(mk), monthEnd(mk))
  const rates = habitRates(game, active, monthStart(mk), monthEnd(mk))
  const sides = game.current.sides.map((s) => ({ label: shortName(objectives.find((o) => o.id === s.objectiveId)), charge: s.charge }))
  const checkedToday = !!todayStat?.checkedIn
  const hour = new Date().getHours()
  const greet = hour < 5 ? 'Late night' : hour < 12 ? 'Morning' : hour < 18 ? 'Afternoon' : 'Evening'
  const N = game.current.chargePerSide
  const sidesLeft = game.current.sides.filter((s) => s.charge < N)

  return (
    <div className="space-y-5">
      <header className="flex items-end justify-between gap-3">
        <div>
          <p className="text-dim text-sm">{fmtLong(today)}</p>
          <h1 className="wide text-2xl lg:text-3xl font-semibold tracking-tight mt-0.5">{greet}, {settings.playerName}</h1>
        </div>
      </header>

      <div className="grid lg:grid-cols-[1.25fr_1fr] gap-5">
        {/* Hero: current level polygon */}
        <section className="panel relative overflow-hidden p-4 lg:p-6">
          <div className="flex items-center justify-between text-sm">
            <span className="text-dim">Current level</span>
            <button onClick={() => go('progression')} className="text-dim hover:text-ion inline-flex items-center gap-1">
              {game.levels.length} completed <ArrowRight size={14} />
            </button>
          </div>
          <div className="flex justify-center py-2">
            <Polygon sides={sides} chargePerSide={N} level={game.current.level} size={380} />
          </div>
          <div className="text-center text-sm text-dim -mt-1">
            {game.current.lit === sides.length
              ? 'Every side lit.'
              : <>{sidesLeft.length} {sidesLeft.length === 1 ? 'side' : 'sides'} to light · {game.current.chargeMax - game.current.charge} charge to go</>}
          </div>
          <button onClick={() => go('checkin', today)}
            className={`mt-4 w-full h-12 rounded-xl font-semibold inline-flex items-center justify-center gap-2 transition-colors ${checkedToday ? 'border border-seam hover:bg-deck-2' : 'bg-ion text-void hover:bg-[#6ff7ee]'}`}>
            {checkedToday ? `Today: ${todayStat.done} of ${todayStat.expected} done · edit check-in` : 'Check in for today'} <ArrowRight size={16} />
          </button>
        </section>

        <div className="space-y-5">
          {/* Player profile */}
          <section className="panel p-4 lg:p-5">
            <div className="flex items-baseline justify-between">
              <div>
                <div className="text-dim text-xs">Player rank</div>
                <div className="wide text-xl font-semibold"><span className="text-flux tnum">{game.xp.rank}</span> <span className="text-ink">{game.xp.title}</span></div>
              </div>
              <div className="text-right">
                <div className="text-dim text-xs">Total XP</div>
                <div className="wide tnum text-xl font-semibold">{game.xp.total.toLocaleString()}</div>
              </div>
            </div>
            <div className="mt-3 h-2 rounded-full bg-seam overflow-hidden">
              <div className="h-full rounded-full bg-gradient-to-r from-flux/70 to-flux transition-all duration-700" style={{ width: `${(game.xp.into / game.xp.size) * 100}%` }} />
            </div>
            <div className="text-xs text-faint mt-1.5 tnum">{game.xp.size - game.xp.into} XP to rank {game.xp.rank + 1}</div>

            <div className="grid grid-cols-3 gap-4 mt-5 pt-4 border-t hairline">
              <Stat label="Streak" value={<span className="inline-flex items-center gap-1">{game.streak.current}<Flame size={18} className={game.streak.todayCounts ? 'text-ember' : 'text-faint'} /></span>}
                sub={game.streak.todayCounts || game.streak.current === 0 ? `Best ${game.streak.longest}` : 'Check in to keep it'} />
              <Stat label="Levels" value={game.levels.length} sub={`Now on ${game.current.level}`} />
              <Stat label="Completed" value={game.lifetime.completions} sub="All time" />
            </div>
          </section>

          {/* Performance */}
          <section className="panel p-4 lg:p-5">
            <div className="grid grid-cols-3 gap-4">
              <Stat label="Today" value={`${todayStat?.pct ?? 0}%`} accent="ion" sub={`${todayStat?.done ?? 0} done`} />
              <Stat label="This week" value={`${week.pct}%`} sub={`${week.done}/${week.expected}`} />
              <Stat label="This month" value={`${month.pct}%`} sub={`${month.checkins} check-ins`} />
            </div>
          </section>

          <QuestCard />
        </div>
      </div>

      <section className="panel p-4 lg:p-5">
        <SectionTitle right={<span className="text-xs text-dim">{game.lifetime.checkins} check-ins total</span>}>Consistency, last 12 months</SectionTitle>
        <Heatmap game={game} onPick={(d) => go('checkin', d)} />
      </section>

      <div className="grid lg:grid-cols-2 gap-5">
        <section className="panel p-4 lg:p-5">
          <SectionTitle right={<span className="text-xs text-dim">% of objectives done</span>}>Weekly performance</SectionTitle>
          <WeeklyChart game={game} objectives={objectives} />
        </section>
        <section className="panel p-4 lg:p-5">
          <SectionTitle right={<span className="text-xs text-dim">This month</span>}>Habit breakdown</SectionTitle>
          {rates.length ? <HabitBars rates={rates} /> : <p className="text-dim text-sm">Add objectives in Settings to see a breakdown.</p>}
        </section>
      </div>

      {game.levels.length > 0 && (
        <section className="panel p-4 lg:p-5">
          <SectionTitle right={<button className="text-xs text-ion hover:underline" onClick={() => go('progression')}>All levels</button>}>Recent levels</SectionTitle>
          <div className="flex gap-4 overflow-x-auto scrollbar-none">
            {game.levels.slice(-8).reverse().map((l) => (
              <div key={l.level} className="shrink-0 text-center">
                <Polygon sides={l.sides.map(() => ({ label: '', charge: N }))} chargePerSide={N} level={l.level} size={84} labels={false} center="level" complete />
                <div className="text-xs text-dim mt-1">{fmtShort(l.endDate)}</div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
