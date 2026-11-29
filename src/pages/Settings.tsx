import { ArrowDown, ArrowUp, Download, Music, Plus, RotateCcw, Trash2, Upload, Volume2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Button, PageHeader, Segmented, Toggle } from '../components/ui'
import { useGame } from '../hooks/game'
import {
  addObjective, exportBackup, importBackup, moveObjective, removeObjective, resetAll, restoreObjective,
  setPolygonConfig, updateObjective, updateSettings,
} from '../lib/db'
import { ATTRIBUTES } from '../lib/defaults'
import { downloadText } from '../lib/download'
import { XP } from '../lib/engine'
import { sfx } from '../lib/sound'
import type { AttributeId, Objective } from '../lib/types'
import type { NavProps } from '../nav'

function Block({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  return (
    <section className="panel p-4 lg:p-5">
      <h2 className="font-semibold">{title}</h2>
      {sub && <p className="text-sm text-dim mt-0.5">{sub}</p>}
      <div className="mt-4">{children}</div>
    </section>
  )
}

export default function Settings(_: NavProps) {
  return (
    <div className="max-w-3xl space-y-5">
      <PageHeader title="Settings" sub="Everything is stored only on this device." />
      <PlayerBlock />
      <PolygonBlock />
      <ObjectivesBlock />
      <SoundBlock />
      <DataBlock />
      <InstallBlock />
      <HowBlock />
    </div>
  )
}

function PlayerBlock() {
  const { settings } = useGame()
  const [name, setName] = useState(settings.playerName)
  return (
    <Block title="Player">
      <div className="grid sm:grid-cols-2 gap-4">
        <label className="block">
          <span className="text-xs text-dim">Player name</span>
          <input type="text" value={name} onChange={(e) => setName(e.target.value)} onBlur={() => void updateSettings({ playerName: name.trim() || 'Player One' })}
            className="mt-1 w-full h-10 px-3 rounded-lg border border-seam outline-none focus:border-ion/50" />
        </label>
        <label className="block">
          <span className="text-xs text-dim">New day starts at</span>
          <select value={settings.dayStartHour} onChange={(e) => void updateSettings({ dayStartHour: Number(e.target.value) })}
            className="mt-1 w-full h-10 px-3 rounded-lg border border-seam bg-deck">
            {[0, 1, 2, 3, 4, 5, 6].map((h) => <option key={h} value={h}>{h === 0 ? 'Midnight' : `${h}:00 am`}</option>)}
          </select>
        </label>
      </div>
      <p className="text-xs text-dim mt-2">Check-ins before this time count toward the previous day.</p>
    </Block>
  )
}

function PolygonBlock() {
  const { game, active, today } = useGame()
  const cur = game.config
  const [sides, setSides] = useState(cur.sides)
  const [charge, setCharge] = useState(cur.chargePerSide)
  const [slots, setSlots] = useState<string[]>(cur.objectiveIds)
  const [msg, setMsg] = useState('')

  useEffect(() => { setSides(cur.sides); setCharge(cur.chargePerSide); setSlots(cur.objectiveIds) }, [cur])

  const resized = Array.from({ length: sides }, (_, i) => slots[i] ?? active.find((o) => !slots.includes(o.id))?.id ?? '')
  const dupes = new Set(resized.filter((id, i) => resized.indexOf(id) !== i))
  const changed = sides !== cur.sides || charge !== cur.chargePerSide || resized.join() !== cur.objectiveIds.join()
  const valid = resized.every((id) => id && active.some((o) => o.id === id)) && dupes.size === 0

  const save = async () => {
    await setPolygonConfig(today, { sides, chargePerSide: charge, objectiveIds: resized })
    sfx.sideLit()
    setMsg('Saved. Sides that kept their objective keep their charge.')
    setTimeout(() => setMsg(''), 3000)
  }

  return (
    <Block title="Progression polygon" sub="Choose the shape, how much charge each side needs, and which objective powers each side.">
      <div className="flex flex-wrap items-center gap-6">
        <div>
          <div className="text-xs text-dim mb-1">Sides</div>
          <Segmented value={sides} onChange={setSides} options={[{ value: 5, label: 'Pentagon' }, { value: 6, label: 'Hexagon' }]} />
        </div>
        <div>
          <div className="text-xs text-dim mb-1">Completions per side</div>
          <div className="flex items-center gap-2">
            <button className="size-8 rounded-md border border-seam" onClick={() => setCharge(Math.max(1, charge - 1))} aria-label="Fewer">−</button>
            <span className="tnum w-6 text-center font-semibold">{charge}</span>
            <button className="size-8 rounded-md border border-seam" onClick={() => setCharge(Math.min(7, charge + 1))} aria-label="More">+</button>
          </div>
        </div>
        <div className="text-xs text-dim">A level takes at least {charge} {charge === 1 ? 'day' : 'days'} and {sides * charge} completions.</div>
      </div>
      <ol className="mt-4 grid sm:grid-cols-2 gap-2">
        {resized.map((id, i) => (
          <li key={i} className="flex items-center gap-2">
            <span className="text-faint tnum w-12 text-xs">Side {i + 1}</span>
            <select value={id} onChange={(e) => setSlots(resized.map((x, k) => (k === i ? e.target.value : x)))}
              className={`flex-1 h-10 px-2 rounded-lg border bg-deck ${dupes.has(id) ? 'border-rose/60' : 'border-seam'}`}>
              {!id && <option value="">Choose…</option>}
              {active.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
            </select>
          </li>
        ))}
      </ol>
      {dupes.size > 0 && <p className="text-xs text-rose mt-2">Each side needs a different objective.</p>}
      <div className="flex items-center gap-3 mt-4">
        <Button variant="primary" disabled={!changed || !valid} onClick={() => void save()}>Save polygon</Button>
        <span className="text-xs text-dim">{msg || 'Changes apply from today. Past levels stay as they were.'}</span>
      </div>
    </Block>
  )
}

function ObjectivesBlock() {
  const { objectives, active, today, game } = useGame()
  const [newName, setNewName] = useState('')
  const [err, setErr] = useState('')
  const archived = objectives.filter((o) => o.archivedOn)
  const add = async () => {
    if (!newName.trim()) return
    await addObjective(newName, today)
    setNewName('')
    sfx.charge(3)
  }
  const remove = async (o: Objective) => {
    if (game.config.objectiveIds.includes(o.id)) {
      setErr(`"${o.name}" powers a polygon side. Swap it out of the polygon first.`)
      setTimeout(() => setErr(''), 4000)
      return
    }
    await removeObjective(o.id, today)
    sfx.untick()
  }
  return (
    <Block title="Objectives" sub="Removed objectives stay in your history and exports.">
      <ul className="space-y-2">
        {active.map((o, i) => <ObjectiveRow key={o.id} o={o} first={i === 0} last={i === active.length - 1} inPolygon={game.config.objectiveIds.includes(o.id)} onRemove={() => void remove(o)} />)}
      </ul>
      {err && <p className="text-xs text-rose mt-2">{err}</p>}
      <div className="flex gap-2 mt-3">
        <input type="text" value={newName} onChange={(e) => setNewName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void add()} placeholder="New objective, e.g. Meditation"
          className="flex-1 h-10 px-3 rounded-lg border border-seam outline-none focus:border-ion/50 placeholder:text-faint" />
        <Button onClick={() => void add()} disabled={!newName.trim()}><Plus size={16} /> Add</Button>
      </div>
      {archived.length > 0 && (
        <details className="mt-4">
          <summary className="text-sm text-dim cursor-pointer">Removed ({archived.length})</summary>
          <ul className="mt-2 space-y-1">
            {archived.map((o) => (
              <li key={o.id} className="flex items-center justify-between text-sm py-1">
                <span className="text-dim">{o.name}</span>
                <button className="text-xs text-ion inline-flex items-center gap-1" onClick={() => void restoreObjective(o.id)}><RotateCcw size={12} /> Restore</button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </Block>
  )
}

function ObjectiveRow({ o, first, last, inPolygon, onRemove }: { o: Objective; first: boolean; last: boolean; inPolygon: boolean; onRemove: () => void }) {
  const [name, setName] = useState(o.name)
  const [open, setOpen] = useState(false)
  useEffect(() => setName(o.name), [o.name])
  return (
    <li className="rounded-xl border border-seam bg-deck/60">
      <div className="flex items-center gap-2 p-2 pl-3">
        <input type="text" value={name} onChange={(e) => setName(e.target.value)} onBlur={() => name.trim() && name !== o.name && void updateObjective(o.id, { name: name.trim() })}
          className="flex-1 min-w-0 h-9 outline-none" aria-label="Objective name" />
        {inPolygon && <span className="text-[11px] text-ion border border-ion/30 rounded px-1.5 py-0.5 shrink-0">Polygon</span>}
        <button onClick={() => setOpen(!open)} className="text-xs text-dim hover:text-ink px-2 h-8 shrink-0">{open ? 'Done' : 'Edit'}</button>
        <button disabled={first} onClick={() => void moveObjective(o.id, -1)} className="size-8 grid place-items-center text-dim hover:text-ink disabled:opacity-20" aria-label="Move up"><ArrowUp size={15} /></button>
        <button disabled={last} onClick={() => void moveObjective(o.id, 1)} className="size-8 grid place-items-center text-dim hover:text-ink disabled:opacity-20" aria-label="Move down"><ArrowDown size={15} /></button>
      </div>
      {open && (
        <div className="grid sm:grid-cols-2 gap-3 px-3 pb-3 text-sm">
          <label className="flex items-center justify-between gap-2">
            <span className="text-dim">Target</span>
            <span className="flex items-center gap-2">
              <select value={o.target} onChange={(e) => void updateObjective(o.id, { target: e.target.value as 'daily' | 'weekly' })} className="h-9 px-2 rounded-lg border border-seam bg-deck">
                <option value="daily">Every day</option>
                <option value="weekly">Times per week</option>
              </select>
              {o.target === 'weekly' && (
                <input type="number" min={1} max={7} value={o.weeklyTarget} onChange={(e) => void updateObjective(o.id, { weeklyTarget: Math.max(1, Math.min(7, Number(e.target.value) || 1)) })}
                  className="w-14 h-9 rounded-lg border border-seam text-center" aria-label="Times per week" />
              )}
            </span>
          </label>
          <label className="flex items-center justify-between gap-2">
            <span className="text-dim">Attribute</span>
            <select value={o.attribute} onChange={(e) => void updateObjective(o.id, { attribute: e.target.value as AttributeId })} className="h-9 px-2 rounded-lg border border-seam bg-deck">
              {ATTRIBUTES.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </label>
          <div className="flex items-center justify-between gap-2">
            <span className="text-dim">Log hours</span>
            <Toggle on={o.trackHours} onChange={(v) => void updateObjective(o.id, { trackHours: v })} label="Log hours" />
          </div>
          <div className="flex justify-end">
            <Button variant="danger" onClick={onRemove}><Trash2 size={14} /> Remove</Button>
          </div>
        </div>
      )}
    </li>
  )
}

function SoundBlock() {
  const { settings } = useGame()
  const musicOn = settings.musicOn ?? true
  return (
    <Block title="Sound and music">
      <div className="flex items-center justify-between">
        <span className="text-sm">8-bit soundtrack</span>
        <Toggle on={musicOn} onChange={(v) => void updateSettings({ musicOn: v })} label="Background music" />
      </div>
      <div className={`flex items-center gap-3 mt-4 mb-6 ${musicOn ? '' : 'opacity-40 pointer-events-none'}`}>
        <Music size={16} className="text-dim" />
        <input type="range" min={0} max={1} step={0.05} value={settings.musicVolume ?? 0.5} onChange={(e) => void updateSettings({ musicVolume: Number(e.target.value) })} className="flex-1 accent-[#2ef2e4]" aria-label="Music volume" />
      </div>
      <div className="flex items-center justify-between">
        <span className="text-sm">Sound effects</span>
        <Toggle on={settings.soundOn} onChange={(v) => void updateSettings({ soundOn: v })} label="Sound effects" />
      </div>
      <div className={`flex items-center gap-3 mt-4 ${settings.soundOn ? '' : 'opacity-40 pointer-events-none'}`}>
        <Volume2 size={16} className="text-dim" />
        <input type="range" min={0} max={1} step={0.05} value={settings.volume} onChange={(e) => void updateSettings({ volume: Number(e.target.value) })} className="flex-1 accent-[#2ef2e4]" aria-label="Volume" />
        <Button onClick={() => sfx.levelUp()}>Test</Button>
      </div>
    </Block>
  )
}

function DataBlock() {
  const fileRef = useRef<HTMLInputElement>(null)
  const [msg, setMsg] = useState('')
  const [confirm, setConfirm] = useState('')
  const backup = async () => {
    const data = await exportBackup()
    downloadText(`player-one-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(data, null, 2), 'application/json')
    setMsg('Backup downloaded. Keep it somewhere safe, like iCloud Drive.')
  }
  const restore = async (f: File) => {
    try {
      const data = JSON.parse(await f.text())
      if (!window.confirm('Restoring replaces everything currently in the app with the backup. Continue?')) return
      const r = await importBackup(data)
      setMsg(`Restored ${r.days} days from backup.`)
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Could not read that file.')
    }
  }
  return (
    <Block title="Backup and restore" sub="Your data never leaves this device. Back up regularly: clearing Safari data or deleting the app erases it.">
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => void backup()}><Download size={16} /> Download backup (.json)</Button>
        <Button onClick={() => fileRef.current?.click()}><Upload size={16} /> Restore from backup</Button>
        <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void restore(f); e.target.value = '' }} />
      </div>
      {msg && <p className="text-xs text-ion mt-2">{msg}</p>}
      <div className="mt-5 pt-4 border-t hairline">
        <div className="text-sm text-rose">Erase all data</div>
        <p className="text-xs text-dim mt-0.5">Type ERASE to confirm. This cannot be undone.</p>
        <div className="flex gap-2 mt-2">
          <input type="text" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="ERASE" className="w-32 h-10 px-3 rounded-lg border border-seam outline-none placeholder:text-faint" />
          <Button variant="danger" disabled={confirm !== 'ERASE'} onClick={() => { void resetAll(); setConfirm(''); setMsg('All data erased.') }}>Erase</Button>
        </div>
      </div>
    </Block>
  )
}

function InstallBlock() {
  const standalone = typeof window !== 'undefined' && (window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone)
  return (
    <Block title="Install on your phone" sub={standalone ? 'Running as an installed app.' : 'Install it so it opens full screen and works offline.'}>
      <ul className="text-sm space-y-2 text-dim">
        <li><span className="text-ink">iPhone:</span> open this page in Safari, tap Share, then Add to Home Screen.</li>
        <li><span className="text-ink">Android:</span> open in Chrome, tap the menu, then Install app.</li>
        <li>On iPhone, the home-screen app keeps its own data separate from Safari. Do your check-ins in the installed app.</li>
        <li>No sound on iPhone? Check the silent switch on the side of the phone. iOS mutes web audio when it's on.</li>
      </ul>
    </Block>
  )
}

function HowBlock() {
  return (
    <Block title="How progression works">
      <ul className="text-sm text-dim space-y-2 leading-relaxed">
        <li><span className="text-ink">Levels (polygon).</span> Each side is tied to one objective and needs a set number of completions. Light every side to level up, once per day at most. Extra completions on a full side carry over. Missed days never remove progress.</li>
        <li><span className="text-ink">Player rank (XP).</span> A separate system. +{XP.completion} per objective, +{XP.perfectDay} for a perfect day, +{XP.perHour} per logged hour, +{XP.journal} for journaling, +{XP.mood} for rating your day, a streak bonus of up to +{XP.streakCap} a day, +{XP.levelUp} per level and +{XP.quest} per weekly quest.</li>
        <li><span className="text-ink">Streak.</span> Consecutive days with at least one objective done. Missing a day resets it, but your history and best streak stay.</li>
        <li><span className="text-ink">Editing the past.</span> Change any previous day and every level, stat and streak is recalculated from your records.</li>
      </ul>
    </Block>
  )
}
