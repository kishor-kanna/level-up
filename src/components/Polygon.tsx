import { motion, useReducedMotion } from 'framer-motion'
import { useId } from 'react'

export interface PolySide { label: string; charge: number }

interface Props {
  sides: PolySide[]
  chargePerSide: number
  level?: number
  size?: number
  labels?: boolean
  center?: 'full' | 'level' | 'none'
  complete?: boolean
  /** Index of a side to briefly pulse (e.g. just charged). */
  pulse?: number | null
  subtitle?: string
}

const R = 100

function vertex(i: number, n: number, r = R): [number, number] {
  const a = -Math.PI / 2 + (i * 2 * Math.PI) / n
  return [Math.cos(a) * r, Math.sin(a) * r]
}

function lerp(a: [number, number], b: [number, number], t: number): [number, number] {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
}

export default function Polygon({ sides, chargePerSide: N, level, size = 320, labels = true, center = 'full', complete, pulse, subtitle }: Props) {
  const uid = useId().replace(/:/g, '')
  const reduce = useReducedMotion()
  const n = Math.max(3, sides.length)
  const verts = Array.from({ length: n }, (_, i) => vertex(i, n))
  const lit = sides.map((s) => s.charge >= N)
  const allLit = complete ?? (sides.length > 0 && lit.every(Boolean))
  const totalCharge = sides.reduce((a, s) => a + Math.min(s.charge, N), 0)
  const pad = labels ? 46 : 14
  const vb = `${-R - pad} ${-R - pad} ${(R + pad) * 2} ${(R + pad) * 2}`
  const outline = verts.map((v) => v.join(',')).join(' ')
  const breathe = allLit && !reduce && size >= 150

  return (
    <svg viewBox={vb} width={size} height={size} className="block max-w-full h-auto overflow-visible" role="img"
      aria-label={`Level ${level ?? ''}: ${lit.filter(Boolean).length} of ${n} sides lit, ${totalCharge} of ${n * N} charge`}>
      <defs>
        <filter id={`g${uid}`} filterUnits="userSpaceOnUse" x={-R - 60} y={-R - 60} width={(R + 60) * 2} height={(R + 60) * 2}>
          <feGaussianBlur stdDeviation="3.2" result="b" />
          <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
        <filter id={`G${uid}`} filterUnits="userSpaceOnUse" x={-R - 60} y={-R - 60} width={(R + 60) * 2} height={(R + 60) * 2}>
          <feGaussianBlur stdDeviation="9" />
        </filter>
        <radialGradient id={`w${uid}`} cx="0" cy="0" r={R} gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#2ef2e4" stopOpacity="0.02" />
          <stop offset="1" stopColor="#2ef2e4" stopOpacity="0.32" />
        </radialGradient>
      </defs>

      {/* ambient ring */}
      <g className={reduce ? '' : 'spin-slow'}>
        <circle r={R + 16} fill="none" stroke="#1a2430" strokeWidth="0.8" strokeDasharray="1 5" />
        {Array.from({ length: 24 }, (_, i) => {
          const [x, y] = vertex(i, 24, R + 16)
          return <circle key={i} cx={x} cy={y} r={i % 6 === 0 ? 1.4 : 0.6} fill={i % 6 === 0 ? '#3a4654' : '#1a2430'} />
        })}
      </g>

      {/* radar grid */}
      {[0.33, 0.66].map((k) => (
        <polygon key={k} points={verts.map((v) => lerp([0, 0], v, k).join(',')).join(' ')} fill="none" stroke="#141c25" strokeWidth="0.8" />
      ))}
      {verts.map((v, i) => <line key={i} x1={0} y1={0} x2={v[0]} y2={v[1]} stroke="#141c25" strokeWidth="0.8" />)}

      {/* wedges: interior illumination proportional to each side's charge */}
      {sides.map((s, i) => {
        const a = verts[i], b = verts[(i + 1) % n]
        const t = Math.min(s.charge, N) / N
        return (
          <motion.polygon key={`w${i}`} points={`0,0 ${a.join(',')} ${b.join(',')}`} fill={`url(#w${uid})`}
            initial={false} animate={{ opacity: lit[i] ? 1 : t * 0.45 }} transition={{ duration: 0.6 }} />
        )
      })}

      {/* complete glow */}
      <motion.polygon points={outline} fill="none" stroke="#2ef2e4" strokeWidth="10" filter={`url(#G${uid})`}
        initial={false} animate={{ opacity: breathe ? [0.35, 0.8, 0.35] : allLit ? 0.45 : 0 }}
        transition={breathe ? { duration: 2.4, repeat: Infinity, ease: 'easeInOut' } : { duration: 0.4 }} />

      {/* side tracks + segments */}
      {sides.map((s, i) => {
        const a = verts[i], b = verts[(i + 1) % n]
        const gap = 0.035
        return (
          <g key={`s${i}`}>
            <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="#18212b" strokeWidth="7" strokeLinecap="round" />
            {Array.from({ length: N }, (_, k) => {
              const p = lerp(a, b, k / N + gap)
              const q = lerp(a, b, (k + 1) / N - gap)
              const on = s.charge > k
              return (
                <g key={k}>
                  <line x1={p[0]} y1={p[1]} x2={q[0]} y2={q[1]} stroke="#24303d" strokeWidth="3" strokeLinecap="round" />
                  <motion.line x1={p[0]} y1={p[1]} x2={q[0]} y2={q[1]}
                    stroke={lit[i] ? '#7ffcf3' : '#2ef2e4'} strokeWidth={lit[i] ? 4.2 : 3.4} strokeLinecap="round"
                    filter={lit[i] ? `url(#g${uid})` : undefined}
                    initial={false}
                    animate={{ pathLength: on ? 1 : 0, opacity: on ? 1 : 0 }}
                    transition={{ duration: reduce ? 0 : 0.45, delay: reduce ? 0 : 0.05 * k, ease: [0.2, 0.8, 0.2, 1] }} />
                </g>
              )
            })}
            {pulse === i && !reduce && (
              <motion.line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="#2ef2e4" strokeWidth="14" strokeLinecap="round"
                filter={`url(#G${uid})`} initial={{ opacity: 0.9 }} animate={{ opacity: 0 }} transition={{ duration: 0.9 }} />
            )}
          </g>
        )
      })}

      {/* vertices */}
      {verts.map((v, i) => {
        const on = lit[i] && lit[(i - 1 + n) % n]
        return (
          <motion.rect key={`v${i}`} x={v[0] - 3.2} y={v[1] - 3.2} width="6.4" height="6.4" rx="1"
            transform={`rotate(45 ${v[0]} ${v[1]})`}
            initial={false} animate={{ fill: on ? '#e9fffd' : '#0c1117', stroke: on ? '#2ef2e4' : '#3a4654' }}
            strokeWidth="1.2" filter={on ? `url(#g${uid})` : undefined} />
        )
      })}

      {/* labels */}
      {labels && sides.map((s, i) => {
        const a = verts[i], b = verts[(i + 1) % n]
        const m = lerp(a, b, 0.5)
        const len = Math.hypot(m[0], m[1])
        const off = 22
        const x = m[0] + (m[0] / len) * off
        const y = m[1] + (m[1] / len) * off
        return (
          <g key={`l${i}`}>
            <text x={x} y={y - 3} textAnchor="middle" fontSize="9.5" fill={lit[i] ? '#e4ecf2' : '#7a8796'} style={{ fontStretch: '90%' }} fontWeight={lit[i] ? 600 : 500}>{s.label}</text>
            <text x={x} y={y + 8} textAnchor="middle" fontSize="8" fill={lit[i] ? '#2ef2e4' : '#3a4654'} className="tnum" style={{ fontStretch: '80%' }}>
              {Math.min(s.charge, N)}/{N}
            </text>
          </g>
        )
      })}

      {/* center */}
      {center !== 'none' && level !== undefined && (
        <g>
          {center === 'full' && <text y={-26} textAnchor="middle" fontSize="9" fill="#7a8796" letterSpacing="1.5" style={{ fontStretch: '110%' }}>Level</text>}
          <motion.text key={level} y={center === 'full' ? 14 : 10} textAnchor="middle" fontSize={center === 'full' ? 46 : 34} fontWeight="700"
            fill={allLit ? '#e9fffd' : '#e4ecf2'} style={{ fontStretch: '125%' }} className="tnum"
            initial={{ opacity: 0, scale: 0.7 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.5 }}>
            {level}
          </motion.text>
          {center === 'full' && (
            <text y={34} textAnchor="middle" fontSize="8.5" fill="#7a8796" className="tnum" style={{ fontStretch: '85%' }}>
              {subtitle ?? `${totalCharge} / ${n * N} charge`}
            </text>
          )}
        </g>
      )}
    </svg>
  )
}
