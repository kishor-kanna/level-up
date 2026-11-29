import { Check, Dices, Swords } from 'lucide-react'
import { useGame } from '../hooks/game'
import { rerollQuest } from '../lib/db'
import { addDays, diffDays, weekStart } from '../lib/dates'
import { XP } from '../lib/engine'
import type { Objective, WeeklyQuest } from '../lib/types'
import { sfx } from '../lib/sound'
import { Bar } from './ui'

export function questText(q: WeeklyQuest, objectives: Objective[]): string {
  const o = objectives.find((x) => x.id === q.objectiveId)
  switch (q.type) {
    case 'objective_count': return `Complete ${o?.name ?? 'an objective'} ${q.target} times`
    case 'perfect_days': return `Have ${q.target} perfect days`
    case 'journal_days': return `Write your journal on ${q.target} days`
    case 'checkin_days': return `Check in all ${q.target} days`
    case 'hours': return `Log ${q.target} hours of tracked work`
  }
}

export default function QuestCard() {
  const { game, today, objectives, active } = useGame()
  const ws = weekStart(today)
  const st = game.quests[ws]
  if (!st) return null
  const left = diffDays(addDays(ws, 6), today)
  return (
    <div className={`panel p-4 ${st.done ? 'border-ion/40' : ''}`}>
      <div className="flex items-start gap-3">
        <div className={`size-9 rounded-lg grid place-items-center shrink-0 ${st.done ? 'bg-ion text-void' : 'bg-deck-2 text-flux border border-seam'}`}>
          {st.done ? <Check size={18} /> : <Swords size={17} />}
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-xs text-dim">Weekly quest · {st.done ? 'cleared' : left === 0 ? 'last day' : `${left + 1} days left`}</div>
          <div className="font-semibold leading-snug mt-0.5">{questText(st.quest, objectives)}</div>
          <div className="flex items-center gap-3 mt-2.5">
            <div className="flex-1"><Bar value={st.progress} max={st.quest.target} color={st.done ? 'bg-ion' : 'bg-flux'} /></div>
            <span className="tnum text-xs text-dim">{Math.min(st.progress, st.quest.target)}/{st.quest.target}</span>
          </div>
          <div className="flex items-center justify-between mt-2 text-xs">
            <span className="text-flux">+{XP.quest} XP</span>
            {!st.done && !st.quest.rerolled && (
              <button className="inline-flex items-center gap-1 text-dim hover:text-ink" onClick={() => { sfx.tap(); void rerollQuest(ws, active, game.config.objectiveIds) }}>
                <Dices size={13} /> Swap quest (once a week)
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
