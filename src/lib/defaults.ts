import type { AttributeId, Objective, ObjectiveKind, Settings } from './types'

export const EPOCH = '2000-01-01'

interface Seed { id: string; name: string; kind: ObjectiveKind; attribute: AttributeId; trackHours?: boolean }

const SEEDS: Seed[] = [
  { id: 'gym', name: 'Gym / Exercise', kind: 'gym', attribute: 'fitness', trackHours: true },
  { id: 'work', name: 'Part-time work', kind: 'work', attribute: 'career', trackHours: true },
  { id: 'study', name: 'Studying', kind: 'study', attribute: 'intellect', trackHours: true },
  { id: 'reading', name: 'Reading', kind: 'reading', attribute: 'intellect' },
  { id: 'projects', name: 'Personal projects', kind: 'projects', attribute: 'career' },
  { id: 'sleep', name: 'Sleep schedule', kind: 'sleep', attribute: 'discipline' },
  { id: 'nutrition', name: 'Nutrition', kind: 'nutrition', attribute: 'fitness' },
  { id: 'scrolling', name: 'No unnecessary scrolling', kind: 'scrolling', attribute: 'discipline' },
  { id: 'finance', name: 'Financial discipline', kind: 'finance', attribute: 'finance' },
]

export function defaultObjectives(): Objective[] {
  return SEEDS.map((s, i) => ({
    id: s.id,
    name: s.name,
    kind: s.kind,
    attribute: s.attribute,
    target: 'daily',
    weeklyTarget: 3,
    trackHours: !!s.trackHours,
    order: i,
    createdOn: EPOCH,
    archivedOn: null,
  }))
}

export function defaultSettings(): Settings {
  return {
    id: 'main',
    playerName: 'Player One',
    soundOn: true,
    volume: 0.6,
    dayStartHour: 4,
    polygonHistory: [
      { from: EPOCH, sides: 6, chargePerSide: 3, objectiveIds: ['gym', 'work', 'study', 'reading', 'projects', 'sleep'] },
    ],
    celebratedLevels: 0,
    includeAiPrompt: true,
    musicOn: true,
    musicVolume: 0.5,
    createdAt: Date.now(),
  }
}

export const ATTRIBUTES: { id: AttributeId; name: string; blurb: string }[] = [
  { id: 'fitness', name: 'Fitness', blurb: 'Body, training and fuel' },
  { id: 'intellect', name: 'Intellect', blurb: 'Study and reading' },
  { id: 'career', name: 'Career', blurb: 'Work and building things' },
  { id: 'finance', name: 'Finance', blurb: 'Money habits' },
  { id: 'discipline', name: 'Discipline', blurb: 'Sleep, focus, self-control' },
]

/** Completions needed to unlock each node of an attribute's skill track. */
export const SKILL_MILESTONES = [1, 5, 10, 25, 50, 100, 200, 365, 500]

export const SKILL_NODES: Record<AttributeId, string[]> = {
  fitness: ['First rep', 'Warmed up', 'Conditioned', 'Iron habit', 'Endurance', 'Athlete', 'Relentless', 'Year of iron', 'Titan'],
  intellect: ['Curious', 'Note taker', 'Focused mind', 'Scholar', 'Deep reader', 'Polymath', 'Sage', 'Year of study', 'Oracle'],
  career: ['Clocked in', 'Reliable', 'Builder', 'Professional', 'Shipper', 'Operator', 'Architect', 'Year of output', 'Founder'],
  finance: ['First save', 'Budgeter', 'Tracker', 'Frugal', 'Investor', 'Strategist', 'Wealth builder', 'Year of control', 'Treasurer'],
  discipline: ['First stand', 'Steady', 'Unshaken', 'Composed', 'Monk mode', 'Ironwill', 'Unbreakable', 'Year of will', 'Stoic'],
}

export const AI_PROMPT = `You are reviewing one month of my personal productivity journal.
Each day lists the objectives I completed and missed, my wins, my mistakes, and my mood/energy (1–5).
Please:
1. Identify recurring patterns in my wins and mistakes (including which weekdays are strongest/weakest).
2. Point out habits that are slipping and any correlation with mood, energy or sleep.
3. Name the 3 changes that would most improve next month, as concrete actions.
4. Call out anything I should be proud of.
Be direct and specific; quote my own entries where useful.`
