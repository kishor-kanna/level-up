import { motion } from 'framer-motion'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { ReactNode } from 'react'
import { addDays, relativeLabel } from '../lib/dates'
import { sfx } from '../lib/sound'

export function PageHeader({ title, sub, right }: { title: string; sub?: ReactNode; right?: ReactNode }) {
  return (
    <header className="flex flex-col items-start sm:flex-row sm:items-end justify-between gap-3 sm:gap-4 mb-6">
      <div>
        <h1 className="wide text-2xl lg:text-3xl font-semibold tracking-tight">{title}</h1>
        {sub && <p className="text-dim text-sm mt-1">{sub}</p>}
      </div>
      {right}
    </header>
  )
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex items-center justify-between mb-3">
      <h2 className="text-[15px] font-semibold text-ink">{children}</h2>
      {right}
    </div>
  )
}

export function Stat({ label, value, sub, accent }: { label: string; value: ReactNode; sub?: ReactNode; accent?: 'ion' | 'flux' | 'ember' }) {
  const color = accent === 'ion' ? 'text-ion' : accent === 'flux' ? 'text-flux' : accent === 'ember' ? 'text-ember' : 'text-ink'
  return (
    <div className="min-w-0">
      <div className="text-dim text-xs">{label}</div>
      <div className={`wide tnum text-2xl font-semibold leading-tight mt-0.5 ${color}`}>{value}</div>
      {sub && <div className="text-faint text-xs mt-0.5 truncate">{sub}</div>}
    </div>
  )
}

export function Ring({ pct, size = 56, stroke = 5, label }: { pct: number; size?: number; stroke?: number; label?: ReactNode }) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#1a2430" strokeWidth={stroke} />
        <motion.circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#2ef2e4" strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={c} initial={false} animate={{ strokeDashoffset: c * (1 - Math.min(100, pct) / 100) }} transition={{ duration: 0.6 }} />
      </svg>
      <div className="absolute inset-0 grid place-items-center tnum text-sm font-semibold">{label ?? `${pct}%`}</div>
    </div>
  )
}

export function Bar({ value, max, color = 'bg-ion' }: { value: number; max: number; color?: string }) {
  const w = max ? Math.min(100, (value / max) * 100) : 0
  return (
    <div className="h-1.5 rounded-full bg-seam overflow-hidden">
      <motion.div className={`h-full rounded-full ${color}`} initial={false} animate={{ width: `${w}%` }} transition={{ duration: 0.6 }} />
    </div>
  )
}

export function Button({ children, onClick, variant = 'ghost', className = '', disabled, title }: {
  children: ReactNode; onClick?: () => void; variant?: 'primary' | 'ghost' | 'danger'; className?: string; disabled?: boolean; title?: string
}) {
  const styles = {
    primary: 'bg-ion text-void hover:bg-[#6ff7ee] font-semibold',
    ghost: 'border border-seam text-ink hover:border-faint hover:bg-deck-2',
    danger: 'border border-rose/40 text-rose hover:bg-rose/10',
  }[variant]
  return (
    <button type="button" title={title} disabled={disabled} onClick={onClick}
      className={`inline-flex items-center justify-center gap-2 rounded-lg px-3.5 h-10 text-sm transition-colors disabled:opacity-40 disabled:pointer-events-none ${styles} ${className}`}>
      {children}
    </button>
  )
}

export function DateNav({ date, today, onChange, min }: { date: string; today: string; onChange: (d: string) => void; min?: string }) {
  const canNext = date < today
  const canPrev = !min || date > min
  const go = (d: string) => { sfx.tap(); onChange(d) }
  return (
    <div className="flex items-center gap-1">
      <button aria-label="Previous day" disabled={!canPrev} onClick={() => go(addDays(date, -1))} className="size-10 grid place-items-center rounded-lg border border-seam hover:bg-deck-2 disabled:opacity-30">
        <ChevronLeft size={18} />
      </button>
      <div className="min-w-[9.5rem] text-center">
        <div className="text-sm font-semibold">{relativeLabel(date, today)}</div>
        {date !== today && (
          <button className="text-xs text-ion hover:underline" onClick={() => go(today)}>Back to today</button>
        )}
      </div>
      <button aria-label="Next day" disabled={!canNext} onClick={() => go(addDays(date, 1))} className="size-10 grid place-items-center rounded-lg border border-seam hover:bg-deck-2 disabled:opacity-30">
        <ChevronRight size={18} />
      </button>
    </div>
  )
}

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button role="switch" aria-checked={on} aria-label={label} onClick={() => { sfx.tap(); onChange(!on) }}
      className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${on ? 'bg-ion' : 'bg-seam'}`}>
      <span className={`absolute top-0.5 size-5 rounded-full bg-void transition-all ${on ? 'left-[22px]' : 'left-0.5 bg-dim'}`} />
    </button>
  )
}

export function Segmented<T extends string | number>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="inline-flex rounded-lg border border-seam p-0.5">
      {options.map((o) => (
        <button key={String(o.value)} onClick={() => { sfx.tap(); onChange(o.value) }}
          className={`px-3 h-8 rounded-md text-sm transition-colors ${o.value === value ? 'bg-deck-2 text-ion' : 'text-dim hover:text-ink'}`}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Empty({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <div className="panel p-6 text-center">
      <div className="font-semibold">{title}</div>
      <p className="text-dim text-sm mt-1 max-w-sm mx-auto">{body}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}
