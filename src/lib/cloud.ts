// Party (multi-user) layer.
//
// Privacy model: the ONLY data that ever leaves the device is a public progress summary
// (level, per-side polygon charge, streaks, rank/XP). Objective names, check-ins, hours and
// the journal stay in local IndexedDB. Side charges are uploaded without labels.

import { useSyncExternalStore } from 'react'
import { SUPABASE_KEY, SUPABASE_URL } from './cloud-config'
import { db } from './db'
import { diffDays } from './dates'

export interface PublicSummary {
  level: number
  levels_completed: number
  sides: number
  charge_per_side: number
  charges: number[]
  streak: number
  best_streak: number
  last_active: string | null
  rank: number
  rank_title: string
  xp: number
}

export interface CloudProfile extends PublicSummary {
  id: string
  username: string
  party_code: string | null
  updated_at: string
}

export interface Party { code: string; name: string; created_by: string }

export interface Backend {
  init(): Promise<string>
  getMe(): Promise<CloudProfile | null>
  saveMe(row: Partial<CloudProfile> & { username: string }): Promise<CloudProfile>
  updateMe(patch: Partial<CloudProfile>): Promise<CloudProfile>
  createParty(code: string, name: string): Promise<Party>
  joinParty(code: string): Promise<void>
  getParty(code: string): Promise<Party | null>
  members(code: string): Promise<CloudProfile[]>
  subscribe(code: string, onChange: () => void): () => void
}

export type CloudStatus = 'unconfigured' | 'idle' | 'loading' | 'ready' | 'error'

export interface CloudState {
  status: CloudStatus
  me: CloudProfile | null
  party: Party | null
  members: CloudProfile[]
  error: string | null
  syncedAt: number | null
  offline: boolean
}

const MOCK = import.meta.env.VITE_CLOUD === 'mock'
export const cloudConfigured = MOCK || (!!SUPABASE_URL && !!SUPABASE_KEY)

// ---- Supabase backend --------------------------------------------------------------------

async function supabaseBackend(): Promise<Backend> {
  const { createClient } = await import('@supabase/supabase-js')
  const sb = createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, storageKey: 'player-one-auth' },
  })
  let uid = ''
  const fail = (e: { message?: string; code?: string } | null, fallback: string): never => {
    throw new Error(e?.message || fallback)
  }
  return {
    async init() {
      const { data } = await sb.auth.getSession()
      if (data.session) { uid = data.session.user.id; return uid }
      const { data: d2, error } = await sb.auth.signInAnonymously()
      if (error || !d2.user) {
        throw new Error(error?.message?.includes('nonymous')
          ? 'Anonymous sign-ins are turned off in Supabase (Authentication → Sign In / Providers).'
          : error?.message || 'Could not sign in.')
      }
      uid = d2.user.id
      return uid
    },
    async getMe() {
      const { data, error } = await sb.from('profiles').select('*').eq('id', uid).maybeSingle()
      if (error) fail(error, 'Could not load your profile.')
      return data as CloudProfile | null
    },
    async saveMe(row) {
      const { data, error } = await sb.from('profiles').upsert({ ...row, id: uid, updated_at: new Date().toISOString() }).select().single()
      if (error) fail(error, 'Could not save your profile.')
      return data as CloudProfile
    },
    async updateMe(patch) {
      const { data, error } = await sb.from('profiles').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', uid).select().single()
      if (error) fail(error, 'Could not update your profile.')
      return data as CloudProfile
    },
    async createParty(code, name) {
      const { data, error } = await sb.from('parties').insert({ code, name }).select().single()
      if (error) {
        if (error.code === '23505') throw new Error('DUPLICATE')
        fail(error, 'Could not create the party.')
      }
      return data as Party
    },
    async joinParty(code) {
      const { error } = await sb.from('profiles').update({ party_code: code, updated_at: new Date().toISOString() }).eq('id', uid)
      if (error) {
        if (error.code === '23503') throw new Error('No party found with that code.')
        fail(error, 'Could not join the party.')
      }
    },
    async getParty(code) {
      const { data, error } = await sb.from('parties').select('*').eq('code', code).maybeSingle()
      if (error) fail(error, 'Could not load the party.')
      return data as Party | null
    },
    async members(code) {
      const { data, error } = await sb.from('profiles').select('*').eq('party_code', code)
      if (error) fail(error, 'Could not load party members.')
      return (data ?? []) as CloudProfile[]
    },
    subscribe(code, onChange) {
      const ch = sb.channel(`party-${code}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles', filter: `party_code=eq.${code}` }, () => onChange())
        .subscribe()
      return () => { void sb.removeChannel(ch) }
    },
  }
}

// ---- Store -------------------------------------------------------------------------------

let state: CloudState = {
  status: cloudConfigured ? 'idle' : 'unconfigured',
  me: null, party: null, members: [], error: null, syncedAt: null,
  offline: typeof navigator !== 'undefined' ? !navigator.onLine : false,
}
const listeners = new Set<() => void>()
const set = (patch: Partial<CloudState>) => {
  state = { ...state, ...patch }
  listeners.forEach((l) => l())
  if (patch.me !== undefined || patch.party !== undefined || patch.members !== undefined) {
    void db.meta.put({ key: 'cloudCache', value: { me: state.me, party: state.party, members: state.members, syncedAt: state.syncedAt } })
  }
}

export function useCloud(): CloudState {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l) }, () => state)
}

let backendP: Promise<Backend> | null = null
function backend(): Promise<Backend> {
  if (!backendP) {
    backendP = (MOCK ? import('./cloud-mock').then((m) => m.mockBackend()) : supabaseBackend())
      .then(async (b) => { await b.init(); return b })
    backendP.catch(() => { backendP = null })
  }
  return backendP
}

let unsub: (() => void) | null = null
function watch(b: Backend, code: string | null) {
  unsub?.()
  unsub = null
  if (code) unsub = b.subscribe(code, () => void refreshMembers())
}

async function refreshMembers() {
  const b = await backend()
  if (!state.me?.party_code) return
  const members = await b.members(state.me.party_code)
  set({ members, syncedAt: Date.now() })
}

/** Load cached state instantly, then connect if this device has joined before. */
export async function startCloud() {
  if (!cloudConfigured) return
  const cached = (await db.meta.get('cloudCache'))?.value as Partial<CloudState> | undefined
  if (cached?.me) set({ me: cached.me, party: cached.party ?? null, members: cached.members ?? [], syncedAt: cached.syncedAt ?? null, status: 'ready' })
  window.addEventListener('online', () => { set({ offline: false }); void connect() })
  window.addEventListener('offline', () => set({ offline: true }))
  if (cached?.me) void connect()
}

export async function connect() {
  if (!cloudConfigured || state.offline) return
  try {
    if (!state.me) set({ status: 'loading', error: null })
    const b = await backend()
    const me = await b.getMe()
    if (!me) { set({ status: 'ready', me: null, party: null, members: [] }); return }
    const party = me.party_code ? await b.getParty(me.party_code) : null
    const members = me.party_code ? await b.members(me.party_code) : [me]
    set({ status: 'ready', me, party, members, error: null, syncedAt: Date.now() })
    watch(b, me.party_code)
    if (pendingSummary) void pushSummary(pendingSummary)
  } catch (e) {
    set({ status: state.me ? 'ready' : 'error', error: e instanceof Error ? e.message : 'Could not connect.' })
  }
}

const WORDS = ['WOLF', 'HAWK', 'LION', 'BEAR', 'FIRE', 'IRON', 'NOVA', 'APEX', 'BOLT', 'ECHO', 'RUNE', 'SAGE', 'VOLT', 'ONYX', 'JADE', 'ORCA', 'PUMA', 'LYNX', 'KING', 'STAR', 'MOON', 'GOLD', 'NEON', 'FLUX', 'CORE', 'DUSK', 'DAWN', 'BLUE', 'RAZE', 'ZEST', 'RAID', 'TIDE', 'PEAK', 'FROG', 'GRIT', 'HERO', 'MAZE', 'OMEN', 'QUAD', 'WAVE']

function makeCode(): string {
  const r = new Uint32Array(2)
  crypto.getRandomValues(r)
  return `${WORDS[r[0] % WORDS.length]}-${String(r[1] % 10000).padStart(4, '0')}`
}

export function normalizeCode(raw: string): string {
  const s = raw.toUpperCase().replace(/[^A-Z0-9]/g, '')
  return s.length === 8 ? `${s.slice(0, 4)}-${s.slice(4)}` : raw.trim().toUpperCase()
}

async function ensureMe(b: Backend, username: string, summary: PublicSummary): Promise<CloudProfile> {
  const name = username.trim().slice(0, 24) || 'Player'
  return b.saveMe({ ...summary, username: name, party_code: state.me?.party_code ?? null })
}

export async function createParty(username: string, partyName: string, summary: PublicSummary) {
  const b = await backend()
  await ensureMe(b, username, summary)
  let party: Party | null = null
  for (let i = 0; i < 5 && !party; i++) {
    try { party = await b.createParty(makeCode(), partyName.trim().slice(0, 40) || `${username}'s party`) }
    catch (e) { if (!(e instanceof Error && e.message === 'DUPLICATE')) throw e }
  }
  if (!party) throw new Error('Could not create a party code. Try again.')
  await b.joinParty(party.code)
  await connect()
}

export async function joinParty(username: string, rawCode: string, summary: PublicSummary) {
  const code = normalizeCode(rawCode)
  if (!/^[A-Z]{4}-[0-9]{4}$/.test(code)) throw new Error('Codes look like WOLF-4821.')
  const b = await backend()
  await ensureMe(b, username, summary)
  await b.joinParty(code)
  await connect()
}

export async function leaveParty() {
  const b = await backend()
  await b.updateMe({ party_code: null })
  watch(b, null)
  await connect()
}

export async function renameMe(username: string) {
  const b = await backend()
  const me = await b.updateMe({ username: username.trim().slice(0, 24) || 'Player' })
  set({ me, members: state.members.map((m) => (m.id === me.id ? me : m)) })
}

let pendingSummary: PublicSummary | null = null
let lastPushed = ''

export async function pushSummary(summary: PublicSummary) {
  pendingSummary = summary
  if (!state.me || state.offline) return
  const key = JSON.stringify(summary)
  const mine = JSON.stringify(pick(state.me))
  if (key === lastPushed || key === mine) { pendingSummary = null; return }
  try {
    const b = await backend()
    const me = await b.updateMe(summary)
    lastPushed = key
    pendingSummary = null
    set({ me, members: state.members.map((m) => (m.id === me.id ? me : m)), syncedAt: Date.now() })
  } catch { /* stays pending; retried on next change or when back online */ }
}

function pick(p: CloudProfile): PublicSummary {
  return {
    level: p.level, levels_completed: p.levels_completed, sides: p.sides, charge_per_side: p.charge_per_side,
    charges: p.charges, streak: p.streak, best_streak: p.best_streak, last_active: p.last_active,
    rank: p.rank, rank_title: p.rank_title, xp: p.xp,
  }
}

/** A streak only counts if they were active today or yesterday (it may have broken since their last sync). */
export function liveStreak(p: Pick<CloudProfile, 'streak' | 'last_active'>, today: string): number {
  if (!p.last_active) return 0
  return diffDays(today, p.last_active) <= 1 ? p.streak : 0
}

export function inviteLink(code: string): string {
  return `${location.origin}${location.pathname}#/party?join=${code}`
}
