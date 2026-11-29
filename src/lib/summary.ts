import type { PublicSummary } from './cloud'
import type { GameState } from './engine'

/** The only data shared with a party. Deliberately excludes objective names, journal and hours. */
export function publicSummary(g: GameState): PublicSummary {
  const active = Object.values(g.dayStats).filter((s) => s.done > 0).map((s) => s.date).sort()
  return {
    level: g.current.level,
    levels_completed: g.levels.length,
    sides: g.current.sides.length,
    charge_per_side: g.current.chargePerSide,
    charges: g.current.sides.map((s) => s.charge),
    streak: g.streak.current,
    best_streak: g.streak.longest,
    last_active: active[active.length - 1] ?? null,
    rank: g.xp.rank,
    rank_title: g.xp.title,
    xp: g.xp.total,
  }
}
