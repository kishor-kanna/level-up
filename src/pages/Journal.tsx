import { Copy, Search } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { DateNav, PageHeader, Segmented } from '../components/ui'
import { useGame } from '../hooks/game'
import { setJournalLine } from '../lib/db'
import { fmtLong, fmtShortYear } from '../lib/dates'
import { hasJournal } from '../lib/engine'
import { exportJournalEntry } from '../lib/review'
import { sfx } from '../lib/sound'
import type { DayRecord } from '../lib/types'
import type { NavProps } from '../nav'

export default function Journal({ date, setDate }: NavProps) {
  const { days, today } = useGame()
  const rec = days.get(date)
  return (
    <div className="max-w-3xl">
      <PageHeader title="Journal" sub="Five wins, five mistakes. Saves as you type." right={<DateNav date={date} today={today} onChange={setDate} />} />
      <Editor key={date} date={date} initial={rec} />
      <History onOpen={(d) => { setDate(d); window.scrollTo({ top: 0, behavior: 'smooth' }) }} current={date} />
    </div>
  )
}

type Field = 'wins' | 'mistakes'

function Editor({ date, initial }: { date: string; initial: DayRecord | undefined }) {
  const pad = (a?: string[]) => [...(a ?? []), '', '', '', '', ''].slice(0, 5)
  const [vals, setVals] = useState<Record<Field, string[]>>({ wins: pad(initial?.wins), mistakes: pad(initial?.mistakes) })
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved'>('idle')
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>())
  const pending = useRef(new Map<string, () => Promise<void>>())

  const flush = (key: string) => {
    const t = timers.current.get(key)
    if (t) clearTimeout(t)
    timers.current.delete(key)
    const job = pending.current.get(key)
    pending.current.delete(key)
    if (job) void job().then(() => setStatus('saved'))
  }

  useEffect(() => {
    const flushAll = () => [...pending.current.keys()].forEach(flush)
    window.addEventListener('pagehide', flushAll)
    document.addEventListener('visibilitychange', flushAll)
    return () => {
      flushAll()
      window.removeEventListener('pagehide', flushAll)
      document.removeEventListener('visibilitychange', flushAll)
    }
  }, [])

  const change = (field: Field, i: number, text: string) => {
    setVals((v) => ({ ...v, [field]: v[field].map((x, k) => (k === i ? text : x)) }))
    setStatus('saving')
    const key = `${field}${i}`
    pending.current.set(key, () => setJournalLine(date, field, i, text))
    const t = timers.current.get(key)
    if (t) clearTimeout(t)
    timers.current.set(key, setTimeout(() => flush(key), 350))
  }

  const block = (field: Field, title: string, hint: string[], color: string) => (
    <section className="panel p-4 lg:p-5">
      <div className="flex items-baseline justify-between mb-3">
        <h2 className="font-semibold">{title}</h2>
        <span className="text-xs text-dim tnum">{vals[field].filter((x) => x.trim()).length}/5</span>
      </div>
      <ol className="space-y-1">
        {vals[field].map((v, i) => (
          <li key={i} className="flex items-start gap-3 border-b hairline last:border-0">
            <span className={`tnum text-sm w-4 pt-3 shrink-0 ${v.trim() ? color : 'text-faint'}`}>{i + 1}</span>
            <textarea rows={1} value={v} placeholder={hint[i]}
              onChange={(e) => change(field, i, e.target.value)}
              onBlur={() => flush(`${field}${i}`)}
              onInput={(e) => { const t = e.currentTarget; t.style.height = 'auto'; t.style.height = `${t.scrollHeight}px` }}
              ref={(t) => { if (t) { t.style.height = 'auto'; t.style.height = `${t.scrollHeight}px` } }}
              className="flex-1 resize-none py-2.5 outline-none placeholder:text-faint leading-relaxed" aria-label={`${title} ${i + 1}`} />
          </li>
        ))}
      </ol>
    </section>
  )

  return (
    <div className="space-y-4">
      <div className="grid md:grid-cols-2 gap-4">
        {block('wins', 'Wins', ['Went to the gym despite feeling lazy', 'Finished an assignment', 'Avoided procrastination', 'Learned something new', 'Something you did well'], 'text-ion')}
        {block('mistakes', 'Mistakes', ['Wasted two hours scrolling', 'Delayed studying', 'Slept too late', 'Avoided a difficult task', 'Something to do better'], 'text-rose')}
      </div>
      <div className="text-xs text-dim h-4" aria-live="polite">
        {status === 'saving' ? 'Saving…' : status === 'saved' ? `Saved to this device · ${fmtLong(date)}` : 'All fields are optional.'}
      </div>
    </div>
  )
}

function History({ onOpen, current }: { onOpen: (d: string) => void; current: string }) {
  const { days } = useGame()
  const [order, setOrder] = useState<'new' | 'old'>('new')
  const [q, setQ] = useState('')
  const [copied, setCopied] = useState<string | null>(null)
  const entries = useMemo(() => {
    const list = [...days.values()].filter(hasJournal)
    const needle = q.trim().toLowerCase()
    const filtered = needle ? list.filter((d) => [...d.wins, ...d.mistakes].some((x) => x.toLowerCase().includes(needle))) : list
    return filtered.sort((a, b) => (order === 'new' ? (a.date < b.date ? 1 : -1) : a.date < b.date ? -1 : 1))
  }, [days, order, q])

  const copy = async (d: DayRecord) => {
    try {
      await navigator.clipboard.writeText(exportJournalEntry(d, fmtShortYear(d.date)))
      setCopied(d.date); sfx.save()
      setTimeout(() => setCopied(null), 1500)
    } catch { /* clipboard blocked */ }
  }

  return (
    <section className="mt-10">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <h2 className="wide text-lg font-semibold">Past entries</h2>
        <div className="flex items-center gap-2">
          <label className="flex items-center gap-2 h-9 px-3 rounded-lg border border-seam text-sm">
            <Search size={14} className="text-dim" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" className="w-28 outline-none placeholder:text-faint" type="text" />
          </label>
          <Segmented value={order} onChange={setOrder} options={[{ value: 'new', label: 'Newest' }, { value: 'old', label: 'Oldest' }]} />
        </div>
      </div>
      {entries.length === 0 ? (
        <p className="text-dim text-sm">{q ? 'No entries match that search.' : 'Your entries will show up here once you write your first win or mistake.'}</p>
      ) : (
        <ul className="space-y-3">
          {entries.map((d) => (
            <li key={d.date} className={`panel p-4 ${d.date === current ? 'border-ion/30' : ''}`}>
              <div className="flex items-center justify-between gap-2 mb-2">
                <button className="font-semibold hover:text-ion text-left" onClick={() => onOpen(d.date)}>{fmtLong(d.date)} <span className="text-dim font-normal text-sm">{d.date.slice(0, 4)}</span></button>
                <button onClick={() => void copy(d)} className="text-xs text-dim hover:text-ink inline-flex items-center gap-1"><Copy size={13} />{copied === d.date ? 'Copied' : 'Copy'}</button>
              </div>
              <div className="grid sm:grid-cols-2 gap-x-6 gap-y-2 text-sm">
                <EntryList items={d.wins} color="text-ion" label="Wins" />
                <EntryList items={d.mistakes} color="text-rose" label="Mistakes" />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function EntryList({ items, color, label }: { items: string[]; color: string; label: string }) {
  const xs = items.filter((x) => x.trim())
  return (
    <div>
      <div className={`text-xs mb-1 ${color}`}>{label}</div>
      {xs.length ? (
        <ol className="space-y-0.5 text-ink/90">{xs.map((x, i) => <li key={i} className="flex gap-2"><span className="text-faint tnum">{i + 1}.</span><span className="whitespace-pre-wrap break-words">{x}</span></li>)}</ol>
      ) : <div className="text-faint">—</div>}
    </div>
  )
}
