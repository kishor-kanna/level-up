import { BookOpen, Clock, Crown, Dumbbell, Flag, Flame, Hexagon, PenLine, ScrollText, Shield, Star, Swords, Trophy, type LucideIcon } from 'lucide-react'

const MAP: Record<string, LucideIcon> = {
  flag: Flag, pen: PenLine, hex: Hexagon, star: Star, flame: Flame, sword: Swords, scroll: ScrollText,
  crown: Crown, trophy: Trophy, clock: Clock, shield: Shield, dumbbell: Dumbbell, book: BookOpen,
}

const TIER = { bronze: '#d39a6a', silver: '#c3cfdb', gold: '#ffb547' }

export function AchievementIcon({ name, tier, unlocked, size = 56 }: { name: string; tier: 'bronze' | 'silver' | 'gold'; unlocked: boolean; size?: number }) {
  const Icon = MAP[name] ?? Star
  const c = unlocked ? TIER[tier] : '#3a4654'
  const pts = Array.from({ length: 6 }, (_, i) => {
    const a = -Math.PI / 2 + (i * Math.PI) / 3
    return `${50 + Math.cos(a) * 46},${50 + Math.sin(a) * 46}`
  }).join(' ')
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" width={size} height={size} className="absolute inset-0" style={unlocked ? { filter: `drop-shadow(0 0 8px ${c}55)` } : undefined}>
        <polygon points={pts} fill={unlocked ? `${c}1f` : '#0c1117'} stroke={c} strokeWidth={unlocked ? 3 : 2} strokeDasharray={unlocked ? undefined : '4 4'} />
      </svg>
      <div className="absolute inset-0 grid place-items-center" style={{ color: c }}>
        <Icon size={size * 0.38} strokeWidth={1.8} />
      </div>
    </div>
  )
}
