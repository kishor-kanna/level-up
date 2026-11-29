import { defaultObjectives } from './defaults'
import type { Objective } from './types'

const SHORT: Record<string, string> = {
  gym: 'Gym', work: 'Work', study: 'Study', reading: 'Reading', projects: 'Projects',
  sleep: 'Sleep', nutrition: 'Nutrition', scrolling: 'Focus', finance: 'Finance',
}
const SEED_NAMES = new Map(defaultObjectives().map((o) => [o.id, o.name]))

export function shortName(o: Pick<Objective, 'id' | 'name' | 'kind'> | undefined, fallback = '—'): string {
  if (!o) return fallback
  if (SEED_NAMES.get(o.id) === o.name && SHORT[o.kind]) return SHORT[o.kind]
  const n = o.name.split(/[/(]/)[0].trim()
  return n.length > 11 ? n.slice(0, 10) + '…' : n
}
