import { useState } from 'react'
import { AchievementIcon } from '../components/Icons'
import Polygon from '../components/Polygon'
import { PageHeader, Segmented, Stat } from '../components/ui'
import { useGame } from '../hooks/game'
import { ACHIEVEMENTS } from '../lib/achievements'
import { fmtShort, fmtShortYear } from '../lib/dates'
import { ATTRIBUTES, SKILL_MILESTONES, SKILL_NODES } from '../lib/defaults'
import { shortName } from '../lib/labels'
import type { NavProps } from '../nav'

type Tab = 'levels' | 'skills' | 'achievements' | 'stats'

export default function Progression(_: NavProps) {
  const [tab, setTab] = useState<Tab>('levels')
  return (
    <div>
      <PageHeader title="Progression" sub="Levels, skills, achievements and lifetime stats." />
      <div className="mb-5 overflow-x-auto scrollbar-none">
        <Segmented value={tab} onChange={setTab} options={[
          { value: 'levels', label: 'Levels' }, { value: 'skills', label: 'Skill tree' },
          { value: 'achievements', label: 'Achievements' }, { value: 'stats', label: 'Stats' },
        ]} />
      </div>
      {tab === 'levels' && <Levels />}
      {tab === 'skills' && <Skills />}
      {tab === 'achievements' && <Achievements />}
      {tab === 'stats' && <Stats />}
    </div>
  )
}

function Levels() {
  const { game, objectives } = useGame()
  const N = game.current.chargePerSide
  const name = (id: string) => objectives.find((o) => o.id === id)
  return (
    <div className="space-y-5">
      <section className="panel p-4 lg:p-6 grid lg:grid-cols-[minmax(0,420px)_1fr] gap-6 items-center">
        <div className="flex justify-center">
          <Polygon sides={game.current.sides.map((s) => ({ label: shortName(name(s.objectiveId)), charge: s.charge }))} chargePerSide={N} level={game.current.level} size={400} />
        </div>
        <div>
          <h2 className="font-semibold">Level {game.current.level}</h2>
          <p className="text-sm text-dim mt-1">
            {game.current.startDate ? `Started ${fmtShortYear(game.current.startDate)}.` : 'Starts with your next completion.'} Each side needs {N} completions of its objective. Extra completions on a full side carry over to the next level (up to {N - 1}).
          </p>
          <ul className="mt-4 divide-y divide-seam">
            {game.current.sides.map((s, i) => (
              <li key={s.objectiveId} className="flex items-center gap-3 py-2.5 text-sm">
                <span className="text-faint tnum w-5">{i + 1}</span>
                <span className="flex-1 truncate">{name(s.objectiveId)?.name ?? 'Removed objective'}</span>
                <span className="inline-flex gap-1">
                  {Array.from({ length: N }, (_, k) => <span key={k} className={`h-1.5 w-4 rounded-full ${s.charge > k ? 'bg-ion' : 'bg-seam'}`} />)}
                </span>
                <span className="tnum text-xs w-14 text-right text-dim">{s.bank ? `+${s.bank} banked` : s.charge >= N ? 'Lit' : `${s.charge}/${N}`}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section>
        <h2 className="wide text-lg font-semibold mb-3">Completed levels</h2>
        {game.levels.length === 0 ? (
          <p className="text-dim text-sm">Light every side of your polygon to complete Level 1. Finished levels are archived here for good.</p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {[...game.levels].reverse().map((l) => (
              <div key={l.level} className="panel p-3 text-center">
                <div className="flex justify-center">
                  <Polygon sides={l.sides.map(() => ({ label: '', charge: N }))} chargePerSide={N} level={l.level} size={110} labels={false} center="level" complete />
                </div>
                <div className="text-sm font-semibold mt-1">Level {l.level}</div>
                <div className="text-xs text-dim">{fmtShort(l.startDate)} – {fmtShort(l.endDate)}</div>
                <div className="text-xs text-faint">{l.days} {l.days === 1 ? 'day' : 'days'}</div>
                <div className="text-[11px] text-faint mt-1 leading-tight">{l.sides.map((s) => shortName(name(s.objectiveId), s.name)).join(' · ')}</div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}

function Skills() {
  const { game } = useGame()
  const max = SKILL_MILESTONES.length
  const pts = ATTRIBUTES.map((a, i) => {
    const ang = -Math.PI / 2 + (i * 2 * Math.PI) / 5
    const v = Math.max(0.06, game.attributes[a.id].nodes / max)
    return { a, x: Math.cos(ang), y: Math.sin(ang), v }
  })
  return (
    <div className="grid lg:grid-cols-[320px_1fr] gap-5">
      <section className="panel p-4 flex flex-col items-center min-w-0">
        <svg viewBox="-140 -130 280 260" className="w-full max-w-[300px]" role="img" aria-label="Attribute levels">
          {[1, 0.66, 0.33].map((k) => <polygon key={k} points={pts.map((p) => `${p.x * 90 * k},${p.y * 90 * k}`).join(' ')} fill="none" stroke="#1a2430" />)}
          {pts.map((p) => <line key={p.a.id} x1={0} y1={0} x2={p.x * 90} y2={p.y * 90} stroke="#1a2430" />)}
          <polygon points={pts.map((p) => `${p.x * 90 * p.v},${p.y * 90 * p.v}`).join(' ')} fill="rgba(140,123,255,0.18)" stroke="#8c7bff" strokeWidth="2" />
          {pts.map((p) => <circle key={p.a.id} cx={p.x * 90 * p.v} cy={p.y * 90 * p.v} r={3.5} fill="#8c7bff" />)}
          {pts.map((p) => (
            <g key={`t${p.a.id}`}>
              <text x={p.x * 115} y={p.y * 112} textAnchor="middle" fontSize="11" fill="#e4ecf2">{p.a.name}</text>
              <text x={p.x * 115} y={p.y * 112 + 13} textAnchor="middle" fontSize="10" fill="#8c7bff" className="tnum">Lv {game.attributes[p.a.id].nodes}</text>
            </g>
          ))}
        </svg>
        <p className="text-xs text-dim text-center mt-2">Each objective feeds one attribute. Change the mapping in Settings.</p>
      </section>
      <section className="space-y-3 min-w-0">
        {ATTRIBUTES.map((a) => {
          const st = game.attributes[a.id]
          return (
            <div key={a.id} className="panel p-4">
              <div className="flex items-baseline justify-between gap-3">
                <div>
                  <span className="font-semibold">{a.name}</span> <span className="text-xs text-dim">{a.blurb}</span>
                </div>
                <span className="text-xs text-dim tnum">{st.completions} done{st.hours ? ` · ${Math.round(st.hours * 10) / 10}h` : ''}</span>
              </div>
              <div className="relative mt-4 mb-1 overflow-x-auto scrollbar-none">
                <div className="flex items-start min-w-[540px]">
                  {SKILL_MILESTONES.map((m, i) => {
                    const on = st.completions >= m
                    const nextNode = i === st.nodes
                    return (
                      <div key={m} className="flex-1 flex flex-col items-center relative">
                        {i > 0 && <div className={`absolute top-[13px] right-1/2 w-full h-0.5 ${on ? 'bg-flux' : 'bg-seam'}`} />}
                        <svg width="28" height="28" viewBox="0 0 28 28" className="relative z-10">
                          <polygon points="14,1 25.3,7.5 25.3,20.5 14,27 2.7,20.5 2.7,7.5" fill={on ? '#8c7bff' : '#0c1117'} stroke={on ? '#b3a8ff' : nextNode ? '#8c7bff' : '#3a4654'} strokeWidth="1.5" strokeDasharray={nextNode && !on ? '3 2' : undefined} />
                        </svg>
                        <div className={`text-[10px] mt-1 text-center leading-tight px-0.5 ${on ? 'text-ink' : 'text-faint'}`}>{SKILL_NODES[a.id][i]}</div>
                        <div className="text-[10px] text-faint tnum">{m}</div>
                      </div>
                    )
                  })}
                </div>
              </div>
              {st.next && <div className="text-xs text-dim mt-2">{st.next - st.completions} more to unlock {SKILL_NODES[a.id][st.nodes]}</div>}
            </div>
          )
        })}
      </section>
    </div>
  )
}

function Achievements() {
  const { achievements } = useGame()
  const got = new Map(achievements.map((a) => [a.id, a.unlockedAt]))
  return (
    <div>
      <p className="text-sm text-dim mb-4">{got.size} of {ACHIEVEMENTS.length} unlocked. Once earned, an achievement is yours for good, even if a streak breaks later.</p>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
        {ACHIEVEMENTS.map((a) => {
          const at = got.get(a.id)
          return (
            <div key={a.id} className={`panel p-4 flex flex-col items-center text-center ${at ? '' : 'opacity-70'}`}>
              <AchievementIcon name={a.icon} tier={a.tier} unlocked={!!at} size={60} />
              <div className={`font-semibold text-sm mt-3 ${at ? '' : 'text-dim'}`}>{a.name}</div>
              <div className="text-xs text-dim mt-1 leading-snug">{a.desc}</div>
              <div className="text-[11px] mt-2 text-faint">{at ? `Unlocked ${new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}` : 'Locked'}</div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function Stats() {
  const { game, objectives } = useGame()
  const L = game.lifetime
  const k = (kind: keyof typeof L.byKind) => L.byKind[kind] ?? { count: 0, hours: 0 }
  return (
    <div className="space-y-5">
      <section className="panel p-5 grid grid-cols-2 sm:grid-cols-4 gap-6">
        <Stat label="Gym sessions" value={k('gym').count} sub={k('gym').hours ? `${Math.round(k('gym').hours)}h logged` : undefined} />
        <Stat label="Hours studied" value={Math.round(k('study').hours * 10) / 10} sub={`${k('study').count} sessions`} />
        <Stat label="Reading sessions" value={k('reading').count} />
        <Stat label="Work sessions" value={k('work').count} sub={k('work').hours ? `${Math.round(k('work').hours)}h logged` : undefined} />
        <Stat label="Levels achieved" value={game.levels.length} accent="ion" />
        <Stat label="Total XP" value={game.xp.total.toLocaleString()} accent="flux" />
        <Stat label="Longest streak" value={game.streak.longest} accent="ember" />
        <Stat label="Perfect days" value={L.perfectDays} sub={`${L.perfectWeeks} perfect weeks`} />
        <Stat label="Check-ins" value={L.checkins} />
        <Stat label="Objectives done" value={L.completions} />
        <Stat label="Wins logged" value={L.wins} />
        <Stat label="Mistakes logged" value={L.mistakes} />
      </section>
      <section className="panel p-5">
        <h2 className="font-semibold mb-3">By objective</h2>
        <ul className="divide-y divide-seam text-sm">
          {objectives.map((o) => {
            const s = L.byObjective[o.id]
            if (!s && o.archivedOn) return null
            return (
              <li key={o.id} className="flex justify-between py-2">
                <span className={o.archivedOn ? 'text-dim' : ''}>{o.name}{o.archivedOn ? ' (removed)' : ''}</span>
                <span className="tnum text-dim">{s?.count ?? 0}×{s?.hours ? ` · ${Math.round(s.hours * 10) / 10}h` : ''}</span>
              </li>
            )
          })}
        </ul>
      </section>
    </div>
  )
}
