import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import { useGame } from '../hooks/game'
import { ACHIEVEMENTS, type AchievementDef } from '../lib/achievements'
import { ensureQuest, unlock, updateSettings } from '../lib/db'
import { fmtShort, weekStart } from '../lib/dates'
import type { LevelRecord } from '../lib/engine'
import { XP } from '../lib/engine'
import { shortName } from '../lib/labels'
import { configureSound, haptic, sfx } from '../lib/sound'
import { setMusicVolume, startMusic, stopMusic } from '../lib/music'
import { cloudConfigured, pushSummary } from '../lib/cloud'
import { publicSummary } from '../lib/summary'
import { AchievementIcon } from './Icons'
import Polygon from './Polygon'

/** Global side-effects: sound config, weekly quest, achievement unlocks, level-up celebration. */
export default function Effects() {
  const { settings, game, achievements, objectives, active, reviewed, today } = useGame()
  const [toasts, setToasts] = useState<AchievementDef[]>([])
  const [levelUp, setLevelUp] = useState<LevelRecord | null>(null)
  const busy = useRef(false)
  const celebrated = useRef(settings.celebratedLevels)
  celebrated.current = Math.max(celebrated.current, settings.celebratedLevels)

  useEffect(() => { configureSound(settings.soundOn, settings.volume) }, [settings.soundOn, settings.volume])

  // Background music: browsers only allow audio after a tap, so start on the first interaction.
  const musicOn = settings.musicOn ?? true
  useEffect(() => { setMusicVolume(settings.musicVolume ?? 0.5) }, [settings.musicVolume])
  useEffect(() => {
    if (!musicOn) { stopMusic(); return }
    const kick = () => { if (document.visibilityState === 'visible') startMusic() }
    const vis = () => (document.visibilityState === 'visible' ? kick() : stopMusic())
    window.addEventListener('pointerdown', kick)
    window.addEventListener('keydown', kick)
    document.addEventListener('visibilitychange', vis)
    kick()
    return () => {
      window.removeEventListener('pointerdown', kick)
      window.removeEventListener('keydown', kick)
      document.removeEventListener('visibilitychange', vis)
    }
  }, [musicOn])

  // Party sync: share only the public summary, a moment after it changes.
  const summaryKey = cloudConfigured ? JSON.stringify(publicSummary(game)) : ''
  useEffect(() => {
    if (!summaryKey) return
    const t = setTimeout(() => void pushSummary(JSON.parse(summaryKey)), 1500)
    return () => clearTimeout(t)
  }, [summaryKey])

  useEffect(() => {
    void ensureQuest(weekStart(today), active, game.config.objectiveIds)
  }, [today, active, game.config.objectiveIds])

  // Achievements are permanent once unlocked.
  useEffect(() => {
    const have = new Set(achievements.map((a) => a.id))
    const fresh = ACHIEVEMENTS.filter((a) => !have.has(a.id) && a.check(game, { reviewed }))
    if (!fresh.length || busy.current) return
    busy.current = true
    void unlock(fresh.map((a) => a.id)).finally(() => { busy.current = false })
    setToasts((t) => [...t, ...fresh.slice(0, 3)])
    if (!levelUp) setTimeout(() => sfx.achievement(), 300)
  }, [game, achievements, reviewed, levelUp])

  // Level-up: celebrate once per newly completed level.
  useEffect(() => {
    const done = game.levels.length
    if (done > celebrated.current && !levelUp) {
      setLevelUp(game.levels[done - 1])
    } else if (done < celebrated.current) {
      celebrated.current = done
      void updateSettings({ celebratedLevels: done })
    }
  }, [game.levels, settings.celebratedLevels, levelUp])

  useEffect(() => {
    if (!toasts.length) return
    const t = setTimeout(() => setToasts((x) => x.slice(1)), 3800)
    return () => clearTimeout(t)
  }, [toasts])

  const closeLevelUp = () => {
    celebrated.current = game.levels.length
    void updateSettings({ celebratedLevels: game.levels.length })
    setLevelUp(null)
  }

  return (
    <>
      <AnimatePresence>
        {levelUp && <LevelUpOverlay key={levelUp.level} rec={levelUp} chargePerSide={game.config.chargePerSide} nameOf={(id) => shortName(objectives.find((o) => o.id === id))} onClose={closeLevelUp} />}
      </AnimatePresence>
      <div className="fixed z-40 left-1/2 -translate-x-1/2 top-[calc(env(safe-area-inset-top)+62px)] lg:top-6 lg:left-auto lg:right-6 lg:translate-x-0 flex flex-col gap-2 w-[min(92vw,360px)] pointer-events-none">
        <AnimatePresence>
          {toasts.slice(0, 1).map((a) => (
            <motion.div key={a.id} initial={{ opacity: 0, y: -16, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -10 }}
              className="panel flex items-center gap-3 px-4 py-3 shadow-[0_10px_40px_rgba(0,0,0,0.6)] pointer-events-auto" role="status">
              <AchievementIcon name={a.icon} tier={a.tier} unlocked size={40} />
              <div className="min-w-0">
                <div className="text-xs text-ember">Achievement unlocked</div>
                <div className="font-semibold truncate">{a.name}</div>
                <div className="text-xs text-dim truncate">{a.desc}</div>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </>
  )
}

function LevelUpOverlay({ rec, chargePerSide, nameOf, onClose }: { rec: LevelRecord; chargePerSide: number; nameOf: (id: string) => string; onClose: () => void }) {
  const reduce = useReducedMotion()
  const closeRef = useRef(onClose)
  closeRef.current = onClose
  useEffect(() => {
    sfx.levelUp()
    haptic(40)
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closeRef.current() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  const sides = rec.sides.map((s) => ({ label: nameOf(s.objectiveId), charge: chargePerSide }))

  return (
    <motion.div className="fixed inset-0 z-50 grid place-items-center bg-void/85 backdrop-blur-md px-6" role="dialog" aria-modal="true" aria-label={`Level ${rec.level} complete`}
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <div className="relative flex flex-col items-center text-center" onClick={(e) => e.stopPropagation()}>
        {!reduce && [0, 1, 2].map((i) => (
          <motion.div key={i} className="absolute top-[150px] left-1/2 size-[260px] -ml-[130px] -mt-[130px] rounded-full border border-ion/50"
            initial={{ scale: 0.4, opacity: 0.9 }} animate={{ scale: 2.6, opacity: 0 }} transition={{ duration: 1.8, delay: 0.25 + i * 0.35, ease: 'easeOut' }} />
        ))}
        {!reduce && Array.from({ length: 14 }, (_, i) => {
          const a = (i / 14) * Math.PI * 2
          return (
            <motion.div key={`p${i}`} className="absolute top-[150px] left-1/2 size-1.5 bg-ion rounded-[2px] shadow-[0_0_10px_#2ef2e4]"
              initial={{ x: 0, y: 0, opacity: 1 }} animate={{ x: Math.cos(a) * 220, y: Math.sin(a) * 220, opacity: 0, rotate: 180 }}
              transition={{ duration: 1.4, delay: 0.3, ease: 'easeOut' }} />
          )
        })}
        <motion.div initial={{ scale: 0.6, opacity: 0, rotate: -30 }} animate={{ scale: 1, opacity: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 120, damping: 14 }}>
          <Polygon sides={sides} chargePerSide={chargePerSide} level={rec.level} size={300} labels={false} center="full" complete subtitle="Complete" />
        </motion.div>
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.6 }}>
          <div className="text-ion text-sm mt-2">Level {rec.level} complete</div>
          <div className="wide text-5xl font-bold mt-1 tracking-tight">Level up</div>
          <p className="text-dim mt-3 text-sm">
            {rec.days === 1 ? 'Done in a single day' : `${rec.days} days`} · {fmtShort(rec.startDate)} – {fmtShort(rec.endDate)} · <span className="text-flux">+{XP.levelUp} XP</span>
          </p>
          <p className="text-dim text-sm mt-1">Level {rec.level + 1} starts now. Leftover charge carries over.</p>
          <button onClick={onClose} autoFocus className="mt-7 h-11 px-8 rounded-lg bg-ion text-void font-semibold hover:bg-[#6ff7ee]">Continue</button>
        </motion.div>
      </div>
    </motion.div>
  )
}
