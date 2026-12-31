import { memo, useCallback, useEffect, useMemo, useState, type PointerEvent } from 'react'
import { useTranslation } from 'react-i18next'
import {
  ArrowLeftRight, ArrowRight, Clock3, Flag, Link2, Mountain, Network, Pause, Plane,
  Play, RadioTower, SkipBack, SkipForward, Unplug, X,
} from 'lucide-react'
import { annotate, loadSession } from '../services/api'
import { example } from '../services/examples'
import { display, duration, numeric } from '../services/telemetry'
import { floorIndex, keys, pointAt, timeline, type Moment, type Timeline } from '../services/review'
import type { Session, Summary } from '../types'
import { Modal, Problem } from './UI'
import { ExternalTrace, ReplayTrace } from './ReplayTrace'
import { LinkedVideo, ReplaySources, type Overlay, type Clip } from './ReplaySources'

const time = (at: number) => duration(at / 1000)
const icons = { gap: Unplug, signal: RadioTower, phase: Mountain, review: Flag, marker: Flag, external: Network }
const pageSize = 60

function Alignment({ name, line, at, align }: {
  name: string; line: Timeline; at: number; align: (at: number) => void
}) {
  const { t } = useTranslation()
  return <label className="grow">{name}
    <select value={at} onChange={e => align(+e.target.value)}>
      <option value={0}>{t('Recording start')}</option>
      {line.annotations.map((m, i) => <option value={m.at} key={i}>
        {time(m.at)} · {m.custom ? m.label : t(m.label)}
      </option>)}
    </select>
  </label>
}

const EventList = memo(function EventList({ events, current, seek }: {
  events: Moment[]; current: number; seek: (n: number) => void
}) {
  const { t } = useTranslation()
  const [page, setPage] = useState(0)
  const start = Math.min(page, Math.floor(Math.max(0, events.length - 1) / pageSize)) * pageSize
  return <section className="card event-log">
    <div className="row between">
      <h3>{t('Event timeline')}</h3><span>{events.length}</span>
    </div>
    <div className="event-list">
      {events.slice(start, start + pageSize).map((event, i) => {
        const Icon = !event.at && event.kind === 'phase' ? Clock3 : icons[event.kind]
        const review = event.kind === 'review'
        return <button key={start + i} className={event.kind} aria-current={current === start + i}
          onClick={() => seek(event.at)}>
          <i><Icon /></i>
          <span>{event.custom ? event.label : t(event.label)}{review && <small> · {t('Review')}</small>}</span>
          <time>{time(event.at)}</time>
        </button>
      })}
    </div>
    {events.length > pageSize && <div className="row between">
      <button disabled={!start} onClick={() => setPage(start / pageSize - 1)}>{t('Previous')}</button>
      <button className="plain link" onClick={() => setPage(Math.floor(Math.max(0, current) / pageSize))}>{t('Current')}</button>
      <button disabled={start + pageSize >= events.length} onClick={() => setPage(start / pageSize + 1)}>{t('Next')}</button>
    </div>}
  </section>
})

function AddMarker({ session, at, change, cancel }: {
  session: Session; at: number; change: (s: Session) => void; cancel: () => void
}) {
  const { t } = useTranslation()
  const [label, setLabel] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const sample = session.samples[at]
  return <Modal guide="annotation" title={t('Add review marker')} close={() => { if (!busy) cancel() }}>
    <p>{t('Saved on the last sample at or before the cursor.')} · #{sample.seq} · {new Date(sample.ts).toISOString()}</p>
    <Problem code={error} />
    <form className="stack" onSubmit={async e => {
      e.preventDefault()
      setBusy(true)
      try {
        const marker = await annotate(session, { seq: sample.seq, ts: sample.ts, label: label.trim(), kind: 'review' })
        change({ ...session, markers: [...session.markers, marker] })
        cancel()
      } catch (e) { setError((e as Error).message); setBusy(false) }
    }}>
      <label>{t('Marker text')}<input required autoFocus maxLength={120} value={label} onChange={e => setLabel(e.target.value)} /></label>
      <button className="primary" disabled={busy || !label.trim()}><Flag />{t('Add marker')}</button>
    </form>
  </Modal>
}

export function Replay({ session, rows, change, line: a }: {
  session: Session; rows: Summary[]; change: (s: Session) => void; line: Timeline
}) {
  const { t } = useTranslation()
  const demo = session.id === 'example-a'
  const [at, setAt] = useState(demo ? 284000 : 0)
  const [running, setRunning] = useState(false)
  const [speed, setSpeed] = useState(4)
  const [mark, setMark] = useState(false)
  const [compare, setCompare] = useState(false)
  const [other, setOther] = useState<Session | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [anchorA, setAnchorA] = useState(0)
  const [anchorB, setAnchorB] = useState(0)
  const [sources, setSources] = useState(false)
  const [video, setVideo] = useState<Clip | null>(null)
  const [flight, setFlight] = useState<Overlay | null>(null)
  const [lab, setLab] = useState<Overlay | null>(null)
  const b = useMemo(() => compare && other ? timeline(other) : null, [compare, other])
  const options = rows.filter(row => row.id !== session.id && row.source === session.source && row.count)
  const shift = anchorA - anchorB
  const { end } = a
  const events = useMemo(() => {
    const list = [...a.events]
    for (const overlay of [flight, lab]) {
      if (overlay) for (const event of overlay.track.events) {
        const at = event.at + overlay.offset
        if (at >= 0 && at <= end) list.push({ ...event, at, kind: 'external', custom: true })
      }
    }
    return list.sort((x, y) => x.at - y.at)
  }, [a, end, flight, lab])
  const stamps = useMemo(() => events.map(e => e.at), [events])
  const current = floorIndex(stamps, at)
  const sample = pointAt(a, at)
  const index = floorIndex(a.times, at)
  const playing = running && at < end

  function toggle() {
    if (at >= end) setAt(0)
    setRunning(!playing)
  }
  const seek = useCallback((value: number) => {
    setRunning(false)
    setAt(Math.min(end, Math.max(0, value)))
  }, [end])
  function drag(e: PointerEvent<HTMLDivElement>) {
    const bounds = e.currentTarget.getBoundingClientRect()
    seek(end * (e.clientX - bounds.left) / bounds.width)
  }
  useEffect(() => {
    if (!playing) return
    let last = performance.now()
    let frame: number
    function tick(now: number) {
      const increment = Math.max(0, now - last) * speed
      last = now
      setAt(value => Math.min(end, value + increment))
      frame = requestAnimationFrame(tick)
    }
    function pause() { if (document.hidden) setRunning(false) }
    frame = requestAnimationFrame(tick)
    document.addEventListener('visibilitychange', pause)
    return () => {
      cancelAnimationFrame(frame)
      document.removeEventListener('visibilitychange', pause)
    }
  }, [end, playing, speed])

  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || document.querySelector('dialog[open]') ||
          (e.target instanceof HTMLElement && e.target.closest('input, textarea, select, .plot, .table-wrap, [contenteditable]'))) return
      if (e.code === 'Space') {
        if (e.target instanceof HTMLElement && e.target.closest('button,summary,a')) return
        e.preventDefault()
        if (e.repeat) return
        if (at >= end) setAt(0)
        setRunning(!playing)
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault()
        const next = e.key === 'ArrowLeft' ? index - (at === a.times[index] ? 1 : 0) : index + 1
        setRunning(false)
        setAt(a.times[next] ?? (next < 0 ? 0 : end))
      }
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [a, index, at, playing, end])

  async function select(id: string) {
    const row = options.find(o => o.id === id)
    setError(null)
    setBusy(true)
    setOther(null)
    try {
      if (!row && !demo) return
      const run = demo ? example(true) : await loadSession(row!)
      const line = timeline(run)
      if (line.clockReset) throw Error('clock_reset')
      setOther(run)
      setAnchorA(demo ? a.annotations[0].at : 0)
      setAnchorB(demo ? line.annotations[0].at : 0)
    } catch (e) { setError((e as Error).message) }
    finally { setBusy(false) }
  }
  const prev = floorIndex(stamps, at - .001)
  const numericLab = useMemo(() => lab?.track.values.some(v => v != null), [lab])
  const position = at * 100 / Math.max(end, 1)
  const topic = sources ? (lab ? 'overlay' : 'sync') : compare ? 'compare-runs' :
    session.source === 'emulator' ? 'emulator' : 'replay'
  return <div className="stack replay" data-guide-topic={topic}>
    <div className="row between wrap">
      <h2 className="row"><Play />{t('Session replay')}</h2>
      <div className="row wrap">
        <button disabled={a.clockReset} aria-expanded={sources} onClick={() => setSources(!sources)}>
          <Link2 />{t('Sync sources')}{(video || lab || flight) && <i className="dot" />}</button>
        <button disabled={busy || a.clockReset || session.source === 'emulator'} aria-expanded={compare}
          onClick={() => { setCompare(!compare); if (demo && !other) void select('') }}>
          <ArrowLeftRight />{t('Compare runs')}</button>
        <button className="primary" disabled={!sample} onClick={() => { setRunning(false); setMark(true) }}>
          <Flag />{t('Add marker')}</button>
      </div>
    </div>
    {a.clockReset && <div className="notice warn">{t('Clock reset. Repeated or reversed times use a two-second placeholder. Alignment is disabled.')}</div>}
    <div className="card panel" hidden={!sources}>
      <ReplaySources {...{ session, video, setVideo, flight, setFlight, lab, setLab }} />
    </div>
    {compare && <section className="card panel stack">
      <div className="row wrap between">
        <h3>{t('Align recordings')}</h3>
        <button className="icon" aria-label={t('Close comparison')} onClick={() => setCompare(false)}><X /></button>
      </div>
      <Problem code={error} />
      {!demo && (!options.length
        ? <p>{t('Save a second recording from the same source to compare.')}</p>
        : <label>{t('Second recording')}
          <select value={other?.id ?? ''} disabled={busy} onChange={e => select(e.target.value)}>
            <option value="">{t(busy ? 'Loading…' : 'Choose a recording')}</option>
            {options.map(row => <option key={row.id} value={row.id}>{row.name} · {new Date(row.started).toISOString()}</option>)}
          </select>
        </label>)}
      {other && b && <>
        <div className="row wrap end-align">
          <Alignment name={'A · ' + session.name} at={anchorA} line={a} align={setAnchorA} />
          <Alignment name={'B · ' + other.name} at={anchorB} line={b} align={setAnchorB} />
          <button onClick={() => seek(anchorA)}>{t('Jump to alignment')}<ArrowRight /></button>
        </div>
        <p>B · {t('Offset (s)')} {shift > 0 ? '+' : ''}{numeric(shift / 1000, 3, 0)} · {t('Dashed lines show B within the time span of A.')}</p>
      </>}
    </section>}
    <div className="review-grid">
      <section className="card replay-chart">
        <header className="row between wrap">
          <h3>{t('Telemetry')}</h3>
          <div className="row">
            <i className="key-line" /> A {b && <><i className="key-line dashed" /> B</>}
            <i className="gap-key" />{t('Missing data')}
          </div>
        </header>
        <div className="plot-frame">
          {keys.map(metric => <ReplayTrace key={metric} {...{ a, b, shift, at, metric }} />)}
          {flight && <ExternalTrace track={flight.track} shift={flight.offset} at={at} end={end} unit="ft" simulator />}
          {lab && numericLab &&
            <ExternalTrace track={lab.track} shift={lab.offset} at={at} end={end} unit={lab.unit} />}
          <div className="scan" aria-hidden="true" onPointerDown={e => {
            e.currentTarget.setPointerCapture(e.pointerId); drag(e)
          }} onPointerMove={e => { if (e.currentTarget.hasPointerCapture(e.pointerId)) drag(e) }}>
            {(end >= 5000 ? [0, .2, .4, .6, .8, 1] : end > 0 ? [0, 1] : [0]).map(fraction =>
              <i key={fraction} style={{ left: fraction * 100 + '%' }}><time>{time(fraction * end)}</time></i>)}
            {events.length <= 120 && events.map((e, i) => {
              if (!e.at || e.kind === 'phase') return null
              const Icon = icons[e.kind]
              return <Icon key={i} style={{ left: (e.at * 100 / Math.max(1, end)) + '%' }} />
            })}
            <div className="play-cursor" style={{ left: position + '%' }} />
            <time className="play-time" style={{ left: 'min(' + position + '%, 100% + var(--right) - 38px)' }}>{time(at)}</time>
          </div>
        </div>
        <div className="row transport">
          <button className="plain icon" aria-label={t('Previous event')} disabled={prev < 0} onClick={() => seek(stamps[prev])}><SkipBack /></button>
          <button className="primary round" disabled={!end} aria-label={t(playing ? 'Pause' : 'Play')} onClick={toggle}>
            {playing ? <Pause /> : <Play />}</button>
          <button className="plain icon" aria-label={t('Next event')} disabled={current >= events.length - 1}
            onClick={() => seek(stamps[current + 1])}><SkipForward /></button>
          <time><b>{time(at)}</b> / {time(end)}</time>
          <input type="range" min="0" max={end} step="any" value={at} disabled={!end}
            aria-label={t('Replay position')} aria-valuetext={time(at)} onChange={e => seek(+e.target.value)} />
          <select aria-label={t('Playback speed')} value={speed} onChange={e => setSpeed(+e.target.value)}>
            {[.5, 1, 2, 4, 8, 16].map(v => <option key={v} value={v}>{numeric(v, 1, 0)}×</option>)}
          </select>
        </div>
      </section>
      <div className="replay-side">
        {video ? <LinkedVideo key={video.file.name} clip={video} at={at} playing={playing} speed={speed} /> :
          <div className="replay-alt">
            <Plane /><span className="row"><Mountain />{t('Simulated altitude')}</span>
            <strong>{display(sample?.altitude, 'altitude')} <small>ft</small></strong>
            <span>{t('Step target')} · {display(sample?.target, 'target')} ft</span>
          </div>}
        <EventList events={events} current={current} seek={seek} />
      </div>
    </div>
    <p className="row wrap shortcuts"><kbd>{t('Space')}</kbd>{t('Play or pause')}<kbd>←</kbd><kbd>→</kbd>
      {t('Step one sample. Drag a trace or select an event to jump in time.')}</p>
    {mark && <AddMarker session={session} at={index} change={change} cancel={() => setMark(false)} />}
  </div>
}
