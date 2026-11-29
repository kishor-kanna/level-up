import { AnimatePresence, motion } from 'framer-motion'
import { BarChart3, CalendarCheck, Hexagon, LayoutGrid, Music, NotebookPen, Settings as Cog, Users, Volume2, VolumeX } from 'lucide-react'
import { useEffect, useState } from 'react'
import Effects from './components/Effects'
import { GameProvider, useGame } from './hooks/game'
import { updateSettings } from './lib/db'
import { sfx } from './lib/sound'
import type { Page } from './nav'
import CheckIn from './pages/CheckIn'
import Dashboard from './pages/Dashboard'
import Journal from './pages/Journal'
import Party from './pages/Party'
import Progression from './pages/Progression'
import Review from './pages/Review'
import Settings from './pages/Settings'

const NAV: { id: Page; label: string; icon: typeof Hexagon }[] = [
  { id: 'dashboard', label: 'Home', icon: LayoutGrid },
  { id: 'checkin', label: 'Check-in', icon: CalendarCheck },
  { id: 'journal', label: 'Journal', icon: NotebookPen },
  { id: 'progression', label: 'Progress', icon: Hexagon },
  { id: 'review', label: 'Review', icon: BarChart3 },
  { id: 'party', label: 'Party', icon: Users },
  { id: 'settings', label: 'Settings', icon: Cog },
]

function readHash(): Page {
  const h = location.hash.replace(/^#\/?/, '').split('?')[0] as Page
  return NAV.some((n) => n.id === h) ? h : 'dashboard'
}

function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <polygon points="16,2 28.1,9 28.1,23 16,30 3.9,23 3.9,9" fill="none" stroke="#2ef2e4" strokeWidth="2.2" />
      <polygon points="16,9 22,12.5 22,19.5 16,23 10,19.5 10,12.5" fill="#2ef2e4" opacity="0.85" />
    </svg>
  )
}

function Shell() {
  const { settings, today, game } = useGame()
  const [page, setPage] = useState<Page>(readHash)
  const [date, setDate] = useState(today)

  useEffect(() => {
    const on = () => setPage(readHash())
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])

  // When the day rolls over, follow it.
  useEffect(() => { setDate(today) }, [today])

  const go = (p: Page, d?: string) => {
    if (d) setDate(d)
    if (p !== page) sfx.tap()
    location.hash = `/${p}`
    setPage(p)
    window.scrollTo({ top: 0 })
  }
  const props = { go, date, setDate }
  const muteBtn = (
    <button onClick={() => void updateSettings({ soundOn: !settings.soundOn })} aria-label={settings.soundOn ? 'Mute sounds' : 'Unmute sounds'}
      className="size-10 grid place-items-center rounded-lg text-dim hover:text-ink hover:bg-deck-2">
      {settings.soundOn ? <Volume2 size={18} /> : <VolumeX size={18} />}
    </button>
  )

  const musicOn = settings.musicOn ?? true
  const musicBtn = (
    <button onClick={() => void updateSettings({ musicOn: !musicOn })} aria-label={musicOn ? 'Turn music off' : 'Turn music on'} title={musicOn ? 'Music on' : 'Music off'}
      className={`relative size-10 grid place-items-center rounded-lg hover:bg-deck-2 ${musicOn ? 'text-ion' : 'text-dim'}`}>
      <Music size={17} />
      {!musicOn && <span className="absolute w-5 h-0.5 bg-dim rotate-45 rounded" />}
    </button>
  )

  return (
    <div className="min-h-dvh lg:flex">
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex flex-col w-60 shrink-0 h-dvh sticky top-0 border-r hairline px-4 py-6 bg-void/60 backdrop-blur">
        <div className="flex items-center gap-2.5 px-2">
          <Logo />
          <span className="wide font-semibold tracking-tight">Player One</span>
        </div>
        <nav className="mt-8 space-y-1">
          {NAV.map((n) => {
            const on = page === n.id
            return (
              <button key={n.id} onClick={() => go(n.id)}
                className={`relative w-full flex items-center gap-3 h-10 px-3 rounded-lg text-sm transition-colors ${on ? 'text-ink bg-deck-2' : 'text-dim hover:text-ink'}`}>
                {on && <motion.span layoutId="navmark" className="absolute left-0 top-2 bottom-2 w-0.5 rounded bg-ion" />}
                <n.icon size={17} className={on ? 'text-ion' : ''} />
                {n.id === 'dashboard' ? 'Dashboard' : n.id === 'progression' ? 'Progression' : n.id === 'review' ? 'Monthly review' : n.id === 'party' ? 'Party' : n.label}
              </button>
            )
          })}
        </nav>
        <div className="mt-auto px-2">
          <div className="text-xs text-dim">Level {game.current.level} · Rank {game.xp.rank}</div>
          <div className="h-1 rounded-full bg-seam mt-2 overflow-hidden">
            <div className="h-full bg-ion rounded-full" style={{ width: `${(game.current.charge / Math.max(1, game.current.chargeMax)) * 100}%` }} />
          </div>
          <div className="flex items-center justify-between mt-3">
            <span className="text-xs text-faint">Saved on this device</span>
            <span className="flex">{musicBtn}{muteBtn}</span>
          </div>
        </div>
      </aside>

      {/* Mobile top bar */}
      <div className="lg:hidden sticky top-0 z-30 flex items-center justify-between px-4 pt-[env(safe-area-inset-top)] h-[calc(52px+env(safe-area-inset-top))] bg-void/80 backdrop-blur border-b hairline">
        <button className="flex items-center gap-2" onClick={() => go('dashboard')}>
          <Logo size={24} />
          <span className="wide font-semibold text-sm">Player One</span>
        </button>
        <div className="flex items-center">
          {musicBtn}
          {muteBtn}
          <button onClick={() => go('party')} aria-label="Party" className={`size-10 grid place-items-center rounded-lg hover:bg-deck-2 ${page === 'party' ? 'text-ion' : 'text-dim'}`}><Users size={18} /></button>
          <button onClick={() => go('settings')} aria-label="Settings" className={`size-10 grid place-items-center rounded-lg hover:bg-deck-2 ${page === 'settings' ? 'text-ion' : 'text-dim'}`}><Cog size={18} /></button>
        </div>
      </div>

      <main className="flex-1 min-w-0 px-4 pt-5 lg:px-10 lg:pt-10 pb-nav">
        <div className="max-w-6xl mx-auto">
          <AnimatePresence mode="wait">
            <motion.div key={page} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
              {page === 'dashboard' && <Dashboard {...props} />}
              {page === 'checkin' && <CheckIn {...props} />}
              {page === 'journal' && <Journal {...props} />}
              {page === 'progression' && <Progression {...props} />}
              {page === 'review' && <Review {...props} />}
              {page === 'party' && <Party {...props} />}
              {page === 'settings' && <Settings {...props} />}
            </motion.div>
          </AnimatePresence>
        </div>
      </main>

      {/* Mobile bottom nav */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-void/90 backdrop-blur border-t hairline pb-[env(safe-area-inset-bottom)]">
        <div className="grid grid-cols-5">
          {NAV.filter((n) => n.id !== 'settings' && n.id !== 'party').map((n) => {
            const on = page === n.id
            return (
              <button key={n.id} onClick={() => go(n.id)} className={`relative flex flex-col items-center justify-center gap-1 h-16 text-[11px] ${on ? 'text-ion' : 'text-dim'}`}>
                {on && <motion.span layoutId="tabmark" className="absolute top-0 h-0.5 w-8 rounded bg-ion" />}
                <n.icon size={21} strokeWidth={on ? 2.2 : 1.8} />
                {n.label}
              </button>
            )
          })}
        </div>
      </nav>

      <Effects />
    </div>
  )
}

export default function App() {
  return (
    <GameProvider fallback={<div className="min-h-dvh grid place-items-center"><Logo size={44} /></div>}>
      <Shell />
    </GameProvider>
  )
}
