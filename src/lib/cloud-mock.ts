// In-browser fake backend used ONLY in test builds (VITE_CLOUD=mock). Never shipped to production.
import type { Backend, CloudProfile, Party } from './cloud'

const KEY = 'player-one-mock-cloud'
interface Store { me: CloudProfile | null; parties: Party[]; others: CloudProfile[] }
const load = (): Store => JSON.parse(localStorage.getItem(KEY) ?? 'null') ?? { me: null, parties: [], others: [] }
const save = (s: Store) => localStorage.setItem(KEY, JSON.stringify(s))
const now = () => new Date().toISOString()

function friend(id: string, username: string, code: string, level: number, charges: number[], streak: number, xp: number, daysAgo: number): CloudProfile {
  const d = new Date(Date.now() - daysAgo * 864e5).toISOString().slice(0, 10)
  return { id, username, party_code: code, level, levels_completed: level - 1, sides: charges.length, charge_per_side: 3, charges, streak, best_streak: streak + 4, last_active: d, rank: Math.max(1, Math.round(xp / 400)), rank_title: 'Operative', xp, updated_at: now() }
}

export function mockBackend(): Backend {
  return {
    async init() { return 'me' },
    async getMe() { return load().me },
    async saveMe(row) {
      const s = load()
      s.me = { ...(s.me ?? {}), ...row, id: 'me', updated_at: now() } as CloudProfile
      save(s); return s.me
    },
    async updateMe(patch) {
      const s = load()
      if (!s.me) throw new Error('No profile')
      s.me = { ...s.me, ...patch, updated_at: now() }
      save(s); return s.me
    },
    async createParty(code, name) {
      const s = load()
      const p = { code, name, created_by: 'me' }
      s.parties.push(p)
      s.others.push(
        friend('f1', 'Arjun', code, 9, [3, 2, 3, 1, 3, 2], 14, 5200, 0),
        friend('f2', 'Maya', code, 4, [1, 1, 0, 2, 1], 3, 1900, 1),
        friend('f3', 'Leo', code, 6, [2, 3, 3, 3, 0, 1], 22, 3100, 4),
      )
      save(s); return p
    },
    async joinParty(code) {
      const s = load()
      if (!s.parties.some((p) => p.code === code)) throw new Error('No party found with that code.')
      s.me!.party_code = code; save(s)
    },
    async getParty(code) { return load().parties.find((p) => p.code === code) ?? null },
    async members(code) {
      const s = load()
      return [...(s.me?.party_code === code ? [s.me] : []), ...s.others.filter((o) => o.party_code === code)]
    },
    subscribe() { return () => {} },
  }
}
