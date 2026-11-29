import type { GameState } from './engine'

export interface AchievementDef {
  id: string
  name: string
  desc: string
  icon: string
  tier: 'bronze' | 'silver' | 'gold'
  check: (g: GameState, ctx: { reviewed: boolean }) => boolean
}

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first_checkin', name: 'First check-in', desc: 'Complete your first objective.', icon: 'flag', tier: 'bronze', check: (g) => g.lifetime.completions >= 1 },
  { id: 'first_journal', name: 'Honest log', desc: 'Write your first wins or mistakes.', icon: 'pen', tier: 'bronze', check: (g) => g.lifetime.journalDays >= 1 },
  { id: 'first_level', name: 'First level up', desc: 'Light every side of a polygon.', icon: 'hex', tier: 'bronze', check: (g) => g.levels.length >= 1 },
  { id: 'perfect_day', name: 'Flawless', desc: 'Complete every daily objective in one day.', icon: 'star', tier: 'bronze', check: (g) => g.lifetime.perfectDays >= 1 },
  { id: 'streak_7', name: '7-day consistency', desc: 'Keep a 7-day streak.', icon: 'flame', tier: 'bronze', check: (g) => g.streak.longest >= 7 },
  { id: 'first_quest', name: 'Quest cleared', desc: 'Finish a weekly quest.', icon: 'sword', tier: 'bronze', check: (g) => g.lifetime.questsDone >= 1 },
  { id: 'first_review', name: 'First monthly review', desc: 'Export a monthly review.', icon: 'scroll', tier: 'bronze', check: (_g, c) => c.reviewed },
  { id: 'level_5', name: 'Level 5', desc: 'Complete 5 polygons.', icon: 'hex', tier: 'silver', check: (g) => g.levels.length >= 5 },
  { id: 'streak_30', name: '30-day consistency', desc: 'Keep a 30-day streak.', icon: 'flame', tier: 'silver', check: (g) => g.streak.longest >= 30 },
  { id: 'perfect_week', name: 'Perfect week', desc: 'Every daily objective, every day, Monday to Sunday.', icon: 'crown', tier: 'silver', check: (g) => g.lifetime.perfectWeeks >= 1 },
  { id: 'journal_30', name: 'Chronicler', desc: 'Journal on 30 different days.', icon: 'pen', tier: 'silver', check: (g) => g.lifetime.journalDays >= 30 },
  { id: 'wins_100', name: '100 wins', desc: 'Log 100 wins.', icon: 'trophy', tier: 'silver', check: (g) => g.lifetime.wins >= 100 },
  { id: 'hours_100', name: 'Hundred hours', desc: 'Log 100 hours of tracked work.', icon: 'clock', tier: 'silver', check: (g) => g.lifetime.hours >= 100 },
  { id: 'rank_10', name: 'Vanguard', desc: 'Reach player rank 10.', icon: 'shield', tier: 'silver', check: (g) => g.xp.rank >= 10 },
  { id: 'gym_100', name: '100 gym sessions', desc: 'Train 100 times.', icon: 'dumbbell', tier: 'gold', check: (g) => (g.lifetime.byKind.gym?.count ?? 0) >= 100 },
  { id: 'study_100', name: '100 study sessions', desc: 'Study 100 times.', icon: 'book', tier: 'gold', check: (g) => (g.lifetime.byKind.study?.count ?? 0) >= 100 },
  { id: 'level_10', name: 'Level 10', desc: 'Complete 10 polygons.', icon: 'hex', tier: 'gold', check: (g) => g.levels.length >= 10 },
  { id: 'streak_100', name: 'Centurion', desc: 'Keep a 100-day streak.', icon: 'flame', tier: 'gold', check: (g) => g.streak.longest >= 100 },
  { id: 'level_25', name: 'Level 25', desc: 'Complete 25 polygons.', icon: 'hex', tier: 'gold', check: (g) => g.levels.length >= 25 },
]
