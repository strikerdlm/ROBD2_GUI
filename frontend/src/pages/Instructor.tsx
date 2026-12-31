import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { CircleDot, Eye, EyeOff, Flag, Maximize, MonitorUp, X } from 'lucide-react'
import { Heading, Problem } from '../components/UI'
import { InstructorReadings } from '../training/InstructorReadings'
import { TaskDisplay } from '../training/TaskDisplay'
import { Intervals, TaskTable } from '../training/Measures'
import { estimateSteps } from '../services/training'
import { cues, verification } from '../services/programs'
import { mark, saveTask } from '../services/monitor'
import { eventLabel, quickEvents } from '../services/review'
import { quietGuide } from '../guide/quiet'
import { clock, display, duration, metrics } from '../services/telemetry'
import type { Metric, Monitor, Sample, TaskRun } from '../types'

type Shortcut = keyof typeof quickEvents
const shortcuts = Object.keys(quickEvents) as Shortcut[]

function pressTime(stamp: number) {
  return Math.floor(performance.timeOrigin + stamp)
}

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
  const [task, setTask] = useState<{ id: string; phase: TaskRun['phase'] } | null>(null)
  const [trials, setTrials] = useState(0)
  const { recording, source, busy } = monitor
  const capture = recording?.details?.capture
  const plan = capture?.plan
  const samples = recording ? monitor.samples.slice(-recording.count) : []
  const match = active && plan && recording ? recording.count > samples.length
    ? { index: null, reason: 'Start outside live window' }
    : estimateSteps(samples, capture, recording.markers).at(-1) : null
  const cue = match?.index != null ? plan?.steps[match.index].cue : null
  const sample = monitor.samples.at(-1)

  function open(phase?: TaskRun['phase']) {
    const win = window.open('', '_blank', 'popup,width=1050,height=690')
    if (!win) { setError('popup_blocked'); return }
    quietGuide()
    win.opener = null
    win.document.documentElement.className = 'dark'
    document.head.querySelectorAll('link[rel="stylesheet"],style').forEach(s => {
      win.document.head.append(s.cloneNode(true))
    })
    setTask(phase && recording ? { id: recording.id, phase } : null)
    setTrials(0)
    setTarget(win)
    setVisible(false)
    setVitals(false)
    setError(null)
  }
  useEffect(() => {
    if (!target) return
    const close = () => target.close()
    const remove = () => { setTask(null); setTarget(null) }
    window.addEventListener('pagehide', close)
    target.addEventListener('pagehide', remove)
    return () => {
      window.removeEventListener('pagehide', close)
      target.removeEventListener('pagehide', remove)
      close()
    }
  }, [target])

  useEffect(() => {
    if (task && (!active || task.id !== recording?.id)) target?.close()
  }, [task, active, recording?.id, target])

  const disabled = !active || busy || !recording
  async function finish(run?: TaskRun) {
    setTarget(null)
    setTask(null)
    if (!run || !task) { setError('task_cancelled'); return }
    try { await saveTask(task.id, run) }
    catch (e) { setError((e as Error).message) }
  }
  async function add(kind: Shortcut, stamp: number) {
    setError(null)
    try { await mark(t(quickEvents[kind]), kind, pressTime(stamp)) }
    catch (e) { setError((e as Error).message) }
  }
  useEffect(() => {
    if (disabled || !keys) return
    function press(e: KeyboardEvent) {
      if (e.repeat || e.isComposing || e.altKey || e.ctrlKey || e.shiftKey || e.metaKey ||
        document.querySelector('dialog[open]') || (e.target instanceof Element &&
        e.target.closest('textarea,input,select,[contenteditable=true]'))) return
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault()
        void add(shortcuts[(Number(e.key) + 9) % 10], e.timeStamp)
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
    {active && sample?.program === 99 && <span className="badge demo">{t('Simulator tracking')} · 99</span>}
    {sample && <InstructorReadings active={active} samples={recording ? samples : monitor.samples} />}
    {plan && <div className="card panel row wrap between planned-cue">
      <div><b>#{plan.slot} · {plan.name} {plan.revisionNo ? 'v' + plan.revisionNo : ''}</b>
        <p>{t(verification(plan, capture.readback))} · {t('GET RUN ALL has no step number.')}</p></div>
      <div className="row wrap"><span className="badge">{t(match?.reason ?? 'Waiting for a fresh sample.')}
        {match?.index != null && ' ' + (match.index + 1)}</span>
        {cue && <b>{t('Planned cue')} · {t(cues[cue])}</b>}
      </div>
    </div>}
    <section className="card panel stack">
      <div className="row wrap between">
        <h2 className="row"><Flag />{t('Quick markers')}</h2>
        <label className="row"><input type="checkbox" checked={keys} onChange={e => setKeys(e.target.checked)} />
          {t('Keyboard shortcuts')}</label>
      </div>
      <div className="metrics shortcut-grid training-keys">{shortcuts.slice(0, 10).map((kind, i) => {
        const key = keys ? String((i + 1) % 10) : undefined
        return <button key={kind} disabled={disabled} onClick={e => add(kind, e.timeStamp)}
          aria-keyshortcuts={key}>
          {key && <kbd>{key}</kbd>}{t(quickEvents[kind])}
        </button>
      })}</div>
      <div className="row wrap secondary-events">{shortcuts.slice(10).map(kind =>
        <button key={kind} disabled={disabled} onClick={e => add(kind, e.timeStamp)}>
          <Flag />{t(quickEvents[kind])}
        </button>)}</div>
      {recording && <Intervals markers={recording.markers} samples={samples} />}
    </section>
    <div className="columns">
      <section className="card panel stack">
        <div className="row between"><h2>{t('Event timeline')}</h2><b>{recording?.markers.length ?? 0}</b></div>
        <div role="log" className="event-log">
          {!recording?.markers.length && <p>{t('No markers yet.')}</p>}
          {recording?.markers.slice().reverse().map((m, i) => <div className="row between" key={m.ts + '-' + i}>
            <b>+{duration((m.ts - recording.started) / 1000)}</b>
            <span className="grow">{m.kind && m.kind !== 'live' ? t(eventLabel(m)) : m.label}</span>
            {m.timing === 'uncertain' && <span className="badge demo">{t('Timing uncertain')}</span>}
            <time>{clock(m.ts)} UTC</time>
          </div>)}
        </div>
      </section>
      <section className="card panel stack" data-guide-topic={target && !task ? 'display' : undefined}>
        <h2 className="row"><MonitorUp />{t('Shared display')}</h2>
        <p>{t('Move the new window to the second monitor. It opens hidden, excludes names and notes, and closes when you leave this page.')}</p>
        {target && !task && <>
          <label className="row"><input type="checkbox" checked={vitals} onChange={e => setVitals(e.target.checked)} />
            {t('Include pulse and SpO₂ with permission')}</label>
          <p role="status">{t(visible ? 'Sharing readings' : 'Display hidden')}</p>
        </>}
        <div className="row wrap">
          {!target ? <button onClick={() => open()}><MonitorUp />{t('Open display')}</button> : !task && <>
            <button className="primary" onClick={() => setVisible(!visible)}>
              {visible ? <EyeOff /> : <Eye />}{t(visible ? 'Hide display' : 'Share readings')}</button>
            <button onClick={() => setTarget(null)}><X />{t('Close')}</button>
          </>}
        </div>
      </section>
    </div>
    <section className="card panel stack" data-guide-topic={task ? 'task' : undefined}>
      <div className="row wrap between">
        <h2>{t('Task-only display')}</h2><span className="badge">{t('Direction task')} · 12</span>
      </div>
      <p>{t('Use only if authorized. The second window shows arrows without readings, feedback or countdowns. Incomplete runs are discarded.')}</p>
      {task ? <div className="row wrap">
        <b role="status">{t(task.phase === 'baseline' ? 'Baseline' : 'Follow-up')} · {trials} / 12</b>
        <button onClick={() => finish()}>{t('Cancel task')}</button>
      </div> : <div className="row wrap">
        <button disabled={disabled || !!target} onClick={() => open('baseline')}>{t('Open baseline task')}</button>
        <button disabled={disabled || !!target} onClick={() => open('followup')}>{t('Open follow-up task')}</button>
        {!!target && <p>{t('Close the shared display first.')}</p>}
      </div>}
      <TaskTable tasks={recording?.details?.tasks} />
    </section>
    {target && task && active && task.id === recording?.id &&
      <TaskDisplay target={target} phase={task.phase} progress={setTrials} finish={finish} />}
    {target && !task && <PublicDisplay target={target} visible={visible} vitals={vitals}
      sample={active ? sample : undefined} age={monitor.age} demo={source === 'demo'} />}
  </>
}
