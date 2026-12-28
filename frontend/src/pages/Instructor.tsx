import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { CircleDot, Eye, EyeOff, Flag, Maximize, MonitorUp, X } from 'lucide-react'
import { Heading, Problem } from '../components/UI'
import { mark } from '../services/monitor'
import { eventLabel, quickEvents } from '../services/review'
import { clock, display, duration, metrics } from '../services/telemetry'
import type { Metric, Monitor, Sample } from '../types'

type Shortcut = keyof typeof quickEvents
const shortcuts = Object.keys(quickEvents) as Shortcut[]

function labelWindow(win: Window, title: string, language: string) {
  win.document.title = 'ROBD2 · ' + title
  win.document.documentElement.lang = language
}

function PublicDisplay({ target, sample, age, demo, visible, vitals }: {
  target: Window; sample?: Sample; age: number | null; demo: boolean; visible: boolean; vitals: boolean
}) {
  const { t, i18n } = useTranslation()
  const panel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    labelWindow(target, t('Shared display'), i18n.language)
  }, [target, t, i18n.language])
  useEffect(() => {
    // The presenter window may keep running after the dashboard is throttled.
    const node = panel.current
    if (!node) return
    node.classList.remove('expired')
    const id = target.setTimeout(() => node.classList.add('expired'), Math.max(0, 5 - (age ?? 0)) * 1000)
    return () => target.clearTimeout(id)
  }, [target, sample, age])
  const keys: Metric[] = ['altitude', 'target', 'o2', 'pressure']
  if (vitals) keys.push('spo2', 'pulse')
  return createPortal(<div className="audience" ref={panel}>
    <div className="row between">
      <h2>ROBD2 · {t(demo ? 'Demo mode' : 'Serial device')}</h2>
      <button className="icon" aria-label={t('Full screen')} onClick={() => {
        if (target.document.fullscreenElement) void target.document.exitFullscreen()
        else void target.document.documentElement.requestFullscreen().catch(() => {})
      }}><Maximize /></button>
    </div>
    {visible && sample && <div className="public-metrics">
      {keys.map(key => <div key={key}>
        <p>{t(metrics[key].label)}</p>
        <strong>{display(sample[key], key)} <small>{metrics[key].unit}</small></strong>
      </div>)}
    </div>}
    <h1 className={visible && sample ? 'only-expired' : ''}>{t(visible ? 'Waiting for a fresh sample.' : 'Display hidden')}</h1>
    <p>{t('Experimental display. Always use the instrument alarms.')}</p>
  </div>, target.document.body)
}

export function Instructor({ monitor, active, record }: {
  monitor: Monitor; active: boolean; record: () => void
}) {
  const { t } = useTranslation()
  const [target, setTarget] = useState<Window | null>(null)
  const [visible, setVisible] = useState(false)
  const [vitals, setVitals] = useState(false)
  const [keys, setKeys] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const { recording, source, busy } = monitor
  const sample = monitor.samples.at(-1)

  function open() {
    const win = window.open('', '_blank', 'popup,width=1050,height=690')
    if (!win) { setError('popup_blocked'); return }
    win.opener = null
    win.document.documentElement.className = 'dark'
    document.head.querySelectorAll('link[rel="stylesheet"],style').forEach(s => {
      win.document.head.append(s.cloneNode(true))
    })
    setTarget(win)
    setVisible(false)
    setVitals(false)
    setError(null)
  }
  useEffect(() => {
    if (!target) return
    const close = () => target.close()
    const remove = () => setTarget(null)
    window.addEventListener('pagehide', close)
    target.addEventListener('pagehide', remove)
    return () => {
      window.removeEventListener('pagehide', close)
      target.removeEventListener('pagehide', remove)
      close()
    }
  }, [target])

  const disabled = !active || busy || !recording
  async function add(kind: Shortcut) {
    setError(null)
    try { await mark(t(quickEvents[kind]), kind) }
    catch (e) { setError((e as Error).message) }
  }
  useEffect(() => {
    if (disabled || !keys) return
    function press(e: KeyboardEvent) {
      if (e.repeat || e.isComposing || e.altKey || e.ctrlKey || e.shiftKey || e.metaKey ||
        document.querySelector('dialog[open]') || (e.target instanceof Element &&
        e.target.closest('textarea,input,select,[contenteditable=true]'))) return
      if (/^[1-4]$/.test(e.key)) {
        e.preventDefault()
        void add(shortcuts[Number(e.key) - 1])
      }
    }
    window.addEventListener('keydown', press)
    return () => window.removeEventListener('keydown', press)
  })

  return <>
    <Heading title={t('Instructor')} description={t('Mark observations as they happen. Shortcuts work only here during recording.')}>
      {!recording && <button className="primary" disabled={busy || !active} onClick={record}>
        <CircleDot />{t('Start recording')}</button>}
    </Heading>
    <Problem code={error} />
    {!active && <a href="#connection">{t('Choose source')}</a>}
    <section className="card panel stack">
      <div className="row wrap between">
        <h2 className="row"><Flag />{t('Quick markers')}</h2>
        <label className="row"><input type="checkbox" checked={keys} onChange={e => setKeys(e.target.checked)} />
          {t('Keyboard shortcuts')}</label>
      </div>
      <div className="metrics shortcut-grid">{shortcuts.map((kind, i) =>
        <button key={kind} disabled={disabled} onClick={() => add(kind)}
          aria-keyshortcuts={keys ? String(i + 1) : undefined}>
          {keys && <kbd>{i + 1}</kbd>}{t(quickEvents[kind])}
        </button>)}</div>
    </section>
    <div className="columns">
      <section className="card panel stack">
        <div className="row between"><h2>{t('Event timeline')}</h2><b>{recording?.markers.length ?? 0}</b></div>
        <div role="log" className="event-log">
          {!recording?.markers.length && <p>{t('No markers yet.')}</p>}
          {recording?.markers.slice().reverse().map((m, i) => <div className="row between" key={m.ts + '-' + i}>
            <b>+{duration((m.ts - recording.started) / 1000)}</b>
            <span className="grow">{m.kind && m.kind !== 'live' ? t(eventLabel(m)) : m.label}</span>
            <time>{clock(m.ts)} UTC</time>
          </div>)}
        </div>
      </section>
      <section className="card panel stack">
        <h2 className="row"><MonitorUp />{t('Shared display')}</h2>
        <p>{t('Move the new window to the second monitor. It opens hidden, excludes names and notes, and closes when you leave this page.')}</p>
        {target && <>
          <label className="row"><input type="checkbox" checked={vitals} onChange={e => setVitals(e.target.checked)} />
            {t('Include pulse and SpO₂ with permission')}</label>
          <p role="status">{t(visible ? 'Sharing readings' : 'Display hidden')}</p>
        </>}
        <div className="row wrap">
          {!target ? <button onClick={open}><MonitorUp />{t('Open display')}</button> : <>
            <button className="primary" onClick={() => setVisible(!visible)}>
              {visible ? <EyeOff /> : <Eye />}{t(visible ? 'Hide display' : 'Share readings')}</button>
            <button onClick={() => setTarget(null)}><X />{t('Close')}</button>
          </>}
        </div>
      </section>
    </div>
    {target && <PublicDisplay target={target} visible={visible} vitals={vitals}
      sample={active ? sample : undefined} age={monitor.age} demo={source === 'demo'} />}
  </>
}
