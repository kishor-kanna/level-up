import { AnimatePresence, motion } from 'framer-motion'
import { Check, Copy, EyeOff, Flame, LogOut, RefreshCw, Share2, Users, WifiOff } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import Polygon from '../components/Polygon'
import { Button, Empty, PageHeader, Segmented } from '../components/ui'
import { useGame } from '../hooks/game'
import {
  cloudConfigured, connect, createParty, inviteLink, joinParty, leaveParty, liveStreak, normalizeCode, renameMe, useCloud,
  type CloudProfile,
} from '../lib/cloud'
import { copyText } from '../lib/download'
import { sfx } from '../lib/sound'
import { publicSummary } from '../lib/summary'
import type { NavProps } from '../nav'

type Sort = 'level' | 'streak' | 'xp'

function joinCodeFromHash(): string {
  const m = location.hash.match(/[?&]join=([A-Za-z0-9-]+)/)
  return m ? normalizeCode(m[1]) : ''
}

export default function Party(_: NavProps) {
  const cloud = useCloud()
  useEffect(() => { void connect() }, [])

  if (!cloudConfigured) {
    return (
      <div className="max-w-3xl">
        <PageHeader title="Party" sub="Level up alongside your friends." />
        <Empty title="Parties aren't switched on yet" body="This copy of the app isn't connected to a party server. Your own progress still works as normal." />
      </div>
    )
  }

  return (
    <div className="max-w-4xl">
      <PageHeader title="Party" sub="See your friends' levels, polygons and streaks. Nothing else is shared."
        right={cloud.offline ? <span className="inline-flex items-center gap-1.5 text-xs text-dim"><WifiOff size={14} /> Offline, showing last sync</span> : undefined} />
      {cloud.status === 'loading' && !cloud.me ? (
        <div className="panel p-8 text-center text-dim text-sm">Connecting…</div>
      ) : cloud.me?.party_code && cloud.party ? (
        <Leaderboard />
      ) : (
        <Onboard error={cloud.status === 'error' ? cloud.error : null} />
      )}
    </div>
  )
}

function PrivacyNote() {
  return (
    <div className="grid sm:grid-cols-2 gap-4 text-sm">
      <div>
        <div className="text-xs text-ion mb-1.5">Your party sees</div>
        <ul className="space-y-1 text-ink/90">
          <li>Your name and level</li>
          <li>Your polygon's shape and charge</li>
          <li>Current and best streak</li>
          <li>Rank and XP</li>
        </ul>
      </div>
      <div>
        <div className="text-xs text-rose mb-1.5 inline-flex items-center gap-1"><EyeOff size={12} /> Never leaves your phone</div>
        <ul className="space-y-1 text-dim">
          <li>Your objectives and what you ticked</li>
          <li>Wins, mistakes and mood</li>
          <li>Hours logged</li>
        </ul>
      </div>
    </div>
  )
}

function Onboard({ error }: { error: string | null }) {
  const { settings, game } = useGame()
  const cloud = useCloud()
  const prefill = joinCodeFromHash()
  const [mode, setMode] = useState<'join' | 'create'>(prefill ? 'join' : 'create')
  const [name, setName] = useState(cloud.me?.username ?? (settings.playerName === 'Player One' ? '' : settings.playerName))
  const [partyName, setPartyName] = useState('')
  const [code, setCode] = useState(prefill)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const go = async () => {
    if (!name.trim()) { setErr('Pick a name your friends will recognise.'); return }
    setBusy(true); setErr(null)
    try {
      if (mode === 'create') await createParty(name, partyName, publicSummary(game))
      else await joinParty(name, code, publicSummary(game))
      sfx.levelUp()
      history.replaceState(null, '', '#/party')
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Something went wrong.')
    } finally { setBusy(false) }
  }

  return (
    <div className="grid lg:grid-cols-[1fr_1fr] gap-5">
      <section className="panel p-5">
        <div className="flex items-center gap-3 mb-5">
          <div className="size-10 rounded-xl bg-ion/10 border border-ion/30 grid place-items-center text-ion"><Users size={20} /></div>
          <div>
            <div className="font-semibold">{prefill ? 'You’ve been invited to a party' : 'Start or join a party'}</div>
            <div className="text-xs text-dim">Parties are private. Only people with the code can see them.</div>
          </div>
        </div>
        <Segmented value={mode} onChange={setMode} options={[{ value: 'create', label: 'Create a party' }, { value: 'join', label: 'Join with code' }]} />
        <div className="space-y-4 mt-5">
          <label className="block">
            <span className="text-xs text-dim">Your name in the party</span>
            <input type="text" value={name} maxLength={24} onChange={(e) => setName(e.target.value)} placeholder="e.g. Kishor"
              className="mt-1 w-full h-11 px-3 rounded-lg border border-seam outline-none focus:border-ion/50 placeholder:text-faint text-base" />
          </label>
          {mode === 'create' ? (
            <label className="block">
              <span className="text-xs text-dim">Party name (optional)</span>
              <input type="text" value={partyName} maxLength={40} onChange={(e) => setPartyName(e.target.value)} placeholder="e.g. Grind Squad"
                className="mt-1 w-full h-11 px-3 rounded-lg border border-seam outline-none focus:border-ion/50 placeholder:text-faint text-base" />
            </label>
          ) : (
            <label className="block">
              <span className="text-xs text-dim">Party code</span>
              <input type="text" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="WOLF-4821" autoCapitalize="characters"
                className="mt-1 w-full h-11 px-3 rounded-lg border border-seam outline-none focus:border-ion/50 placeholder:text-faint text-base tracking-widest tnum" />
            </label>
          )}
          {(err || error) && <p className="text-sm text-rose">{err || error}</p>}
          <Button variant="primary" className="w-full h-11" disabled={busy || (mode === 'join' && !code.trim())} onClick={() => void go()}>
            {busy ? 'Connecting…' : mode === 'create' ? 'Create party' : 'Join party'}
          </Button>
        </div>
      </section>
      <section className="panel p-5">
        <div className="font-semibold mb-4">What's shared</div>
        <PrivacyNote />
        <p className="text-xs text-dim mt-5">Your progress syncs automatically whenever it changes. Your party membership is tied to this device; keep using the installed app.</p>
      </section>
    </div>
  )
}

function sortKey(p: CloudProfile, sort: Sort, today: string): number[] {
  const charge = p.charges.reduce((a, b) => a + Math.min(b, p.charge_per_side), 0) / Math.max(1, p.charges.length * p.charge_per_side)
  if (sort === 'streak') return [liveStreak(p, today), p.best_streak, p.levels_completed]
  if (sort === 'xp') return [p.xp]
  return [p.levels_completed, charge, p.xp]
}

function Leaderboard() {
  const cloud = useCloud()
  const { today } = useGame()
  const [sort, setSort] = useState<Sort>('level')
  const [open, setOpen] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [renaming, setRenaming] = useState(false)
  const [newName, setNewName] = useState(cloud.me?.username ?? '')
  const party = cloud.party!
  const ranked = useMemo(() => [...cloud.members].sort((a, b) => {
    const ka = sortKey(a, sort, today), kb = sortKey(b, sort, today)
    for (let i = 0; i < ka.length; i++) if (ka[i] !== kb[i]) return kb[i] - ka[i]
    return a.username.localeCompare(b.username)
  }), [cloud.members, sort, today])

  const share = async () => {
    const link = inviteLink(party.code)
    const text = `Join my Player One party "${party.name}". Code: ${party.code}\n${link}`
    try {
      if (navigator.share) { await navigator.share({ title: 'Player One party', text }); return }
    } catch { /* cancelled */ }
    if (await copyText(text)) { setCopied(true); sfx.save(); setTimeout(() => setCopied(false), 1800) }
  }

  return (
    <div className="space-y-5">
      <section className="panel p-4 lg:p-5 flex flex-wrap items-center gap-4 justify-between">
        <div className="min-w-0">
          <div className="text-xs text-dim">{cloud.members.length} {cloud.members.length === 1 ? 'member' : 'members'}</div>
          <div className="wide text-xl font-semibold truncate">{party.name}</div>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={async () => { if (await copyText(party.code)) { setCopied(true); sfx.save(); setTimeout(() => setCopied(false), 1500) } }}
            className="h-10 px-3 rounded-lg border border-seam tnum tracking-widest font-semibold text-ion inline-flex items-center gap-2 hover:bg-deck-2" aria-label="Copy party code">
            {party.code} {copied ? <Check size={15} /> : <Copy size={15} className="text-dim" />}
          </button>
          <Button variant="primary" onClick={() => void share()}><Share2 size={16} /> Invite</Button>
        </div>
      </section>

      <div className="flex items-center justify-between gap-3">
        <Segmented value={sort} onChange={setSort} options={[{ value: 'level', label: 'Level' }, { value: 'streak', label: 'Streak' }, { value: 'xp', label: 'XP' }]} />
        <button onClick={() => { sfx.tap(); void connect() }} className="text-xs text-dim hover:text-ink inline-flex items-center gap-1.5" aria-label="Refresh">
          <RefreshCw size={13} /> {cloud.syncedAt ? `Synced ${timeAgo(cloud.syncedAt)}` : 'Refresh'}
        </button>
      </div>

      {cloud.members.length <= 1 && (
        <div className="panel p-4 text-sm text-dim">It's just you so far. Tap <span className="text-ink">Invite</span> to send the code to your friends.</div>
      )}

      <ol className="space-y-2">
        {ranked.map((p, i) => {
          const isMe = p.id === cloud.me?.id
          const streak = liveStreak(p, today)
          const expanded = open === p.id
          return (
            <li key={p.id}>
              <motion.div layout className={`rounded-xl border ${isMe ? 'border-ion/40 bg-ion/[0.05]' : 'border-seam bg-deck/70'}`}>
                <button onClick={() => { sfx.tap(); setOpen(expanded ? null : p.id) }} className="w-full flex items-center gap-3 p-3 text-left" aria-expanded={expanded}>
                  <span className={`w-6 text-center tnum font-semibold ${i === 0 ? 'text-ember' : 'text-faint'}`}>{i + 1}</span>
                  <div className="w-14 shrink-0">
                    <Polygon sides={p.charges.map((c) => ({ label: '', charge: c }))} chargePerSide={p.charge_per_side} level={p.level} size={56} labels={false} center="level" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold truncate">{p.username}{isMe && <span className="ml-2 text-[11px] text-ion border border-ion/30 rounded px-1.5 py-0.5 align-middle">You</span>}</div>
                    <div className="text-xs text-dim truncate">Level {p.level} · <span className="text-flux">Rank {p.rank} {p.rank_title}</span></div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="inline-flex items-center gap-1 tnum font-semibold">
                      {streak}<Flame size={15} className={streak > 0 ? 'text-ember' : 'text-faint'} />
                    </div>
                    <div className="text-[11px] text-faint tnum">{p.xp.toLocaleString()} XP</div>
                  </div>
                </button>
                <AnimatePresence initial={false}>
                  {expanded && (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                      <div className="grid sm:grid-cols-[220px_1fr] gap-4 items-center px-4 pb-4 border-t hairline pt-4">
                        <div className="flex justify-center">
                          <Polygon sides={p.charges.map((c) => ({ label: '', charge: c }))} chargePerSide={p.charge_per_side} level={p.level} size={210} labels={false} />
                        </div>
                        <div className="grid grid-cols-2 gap-4 text-sm">
                          <Mini label="Levels completed" value={p.levels_completed} />
                          <Mini label="Sides lit" value={`${p.charges.filter((c) => c >= p.charge_per_side).length}/${p.sides}`} />
                          <Mini label="Current streak" value={streak} />
                          <Mini label="Best streak" value={p.best_streak} />
                          <Mini label="Rank" value={`${p.rank} ${p.rank_title}`} />
                          <Mini label="Total XP" value={p.xp.toLocaleString()} />
                          <div className="col-span-2 text-xs text-faint">Last update {timeAgo(Date.parse(p.updated_at))}. Objectives stay private.</div>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            </li>
          )
        })}
      </ol>

      <section className="panel p-4 lg:p-5 space-y-4">
        <div className="flex flex-wrap items-center gap-2 justify-between">
          {renaming ? (
            <div className="flex gap-2 flex-1">
              <input type="text" value={newName} maxLength={24} onChange={(e) => setNewName(e.target.value)} className="flex-1 h-10 px-3 rounded-lg border border-seam outline-none focus:border-ion/50" aria-label="Your name" />
              <Button variant="primary" onClick={() => { void renameMe(newName); setRenaming(false) }}>Save</Button>
            </div>
          ) : (
            <span className="text-sm">You appear as <span className="font-semibold">{cloud.me?.username}</span> <button className="text-xs text-ion hover:underline ml-1" onClick={() => setRenaming(true)}>Change</button></span>
          )}
          <Button variant="danger" onClick={() => { if (window.confirm(`Leave ${party.name}? You can rejoin with the code.`)) void leaveParty() }}><LogOut size={15} /> Leave party</Button>
        </div>
        <details>
          <summary className="text-sm text-dim cursor-pointer">What's shared with the party</summary>
          <div className="mt-3"><PrivacyNote /></div>
        </details>
      </section>
    </div>
  )
}

function Mini({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <div className="text-xs text-dim">{label}</div>
      <div className="font-semibold tnum">{value}</div>
    </div>
  )
}

function timeAgo(t: number): string {
  const s = Math.max(0, (Date.now() - t) / 1000)
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)}m ago`
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`
  return `${Math.floor(s / 86400)}d ago`
}
