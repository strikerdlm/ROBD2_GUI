import { lazy, Suspense, useEffect, useState, useSyncExternalStore } from 'react'
import { useTranslation } from 'react-i18next'
import { AlertTriangle, CheckCircle2, Flag, Pause, Square, X } from 'lucide-react'
import './i18n'
import { dismissGuide, quietGuide } from './guide/quiet'
import { LabIndicators, LabPicker, StudyFields } from './components/StudyFields'
import { CaptureFields } from './training/CaptureFields'
import { startDetails } from './services/capture'
import { Settings } from './pages/Settings'
import { Maintenance } from './pages/Maintenance'
import { Instructor } from './pages/Instructor'
import { Layout } from './components/Layout'
import { Modal, Problem } from './components/UI'
import { Dashboard } from './pages/Dashboard'
import { Connection } from './pages/Connection'
import { Diagnostics } from './pages/Diagnostics'
import { Calibration } from './pages/Calibration'
import { GasCalculators } from './pages/GasCalculators'
import { Performance } from './pages/Performance'
import { getMonitor, mark, startRecording, stopRecording, subscribe } from './services/monitor'
import { clock, duration, numeric } from './services/telemetry'
import { pages, type Monitor, type Page } from './types'

const Programs = lazy(() => import('./pages/Programs').then(m => ({ default: m.Programs })))
const Sessions = lazy(() => import('./pages/Logging').then(m => ({ default: m.Sessions })))

function currentPage(): Page {
  return pages.find(page => page === location.hash.slice(1)) ?? 'monitor'
}
function navigate(page: Page) {
  location.hash = page
}

function Indicators({ monitor, active }: { monitor: Monitor; active: boolean }) {
  const { t } = useTranslation()
  const sample = monitor.samples.at(-1)
  const missing = sample?.spo2 == null || sample.pulse == null
  const low = sample?.spo2 != null && sample.spo2 < 90
  const pulse = sample?.pulse != null && (sample.pulse < 40 || sample.pulse > 120)
  const high = (sample?.altitude ?? 0) >= 25000
  const outside = !!sample?.outsidePlan
  const ready = active && !!sample
  useEffect(() => {
    if (ready && (missing || low || pulse || high || outside)) dismissGuide()
  }, [ready, missing, low, pulse, high, outside])
  if (!ready) return null
  const warnings = []
  if (missing) warnings.push(t('Oximeter signal unavailable'))
  if (low) warnings.push(t('Low SpO₂') + ' · ' + numeric(sample.spo2, 12, 0) + '%')
  if (pulse) warnings.push(t('Pulse outside 40–120 bpm') + ' · ' + numeric(sample.pulse, 12, 0) + ' bpm')
  if (high) warnings.push(t('High altitude'))
  if (outside) warnings.push(t('Outside planning limits'))
  const pilot = monitor.recording?.details?.capture?.conditions?.pilotTest
  const plan = monitor.recording?.details?.capture?.plan
  return <>
    {!!warnings.length && <div role="alert" className="notice danger"><AlertTriangle />
      <span><b>{t('Software advisory')}</b> · {warnings.join(' / ')}</span>
    </div>}
    {monitor.source === 'device' && <div className="row wrap advisory">
      <span>{t(pilot ? 'PILOT TEST confirmed at start only' : 'PILOT TEST unconfirmed · verify vitals on the instrument')}</span>
      <span>{t('Always use the independent device alarms.')}</span>
      {plan && !!sample.program && sample.program !== plan.slot &&
        <b className="badge demo">{t('Current program differs from the plan.')}</b>}
    </div>}
  </>
}

function App() {
  const { t } = useTranslation()
  const monitor = useSyncExternalStore(subscribe, getMonitor)
  const { recording, source, samples, port, online, error, busy } = monitor
  const [page, setPage] = useState(currentPage)
  const [frozen, setFrozen] = useState<Monitor | null>(null)
  const [dialog, setDialog] = useState<'record' | 'mark' | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const paused = frozen?.source === source && frozen.link === monitor.link
  const view = paused ? { ...monitor, samples: frozen.samples } : monitor
  const stale = !!port && (monitor.age == null || monitor.age > 5)
  const active = online && !!(port || source === 'demo') && !error && !stale
  const id = source + monitor.link
  const demoRecording = recording?.source === 'demo'

  useEffect(() => {
    if (error || stale) dismissGuide()
    else quietGuide()
  }, [recording?.id, id, online, error, stale])

  useEffect(() => {
    const change = () => {
      setPage(currentPage())
      setProblem(null)
      setFeedback(null)
      setFrozen(null)
      window.scrollTo(0, 0)
      document.getElementById('content')?.focus({ preventScroll: true })
    }
    window.addEventListener('hashchange', change)
    return () => window.removeEventListener('hashchange', change)
  }, [])
  useEffect(() => {
    if (!demoRecording) return
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = true
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [demoRecording])

  async function run(operation: () => Promise<void>, message?: string) {
    setProblem(null)
    setFeedback(null)
    try {
      await operation()
      setDialog(null)
      if (message) setFeedback(message)
    } catch (e) {
      setProblem((e as Error).message)
    }
  }

  function open(mode: 'record' | 'mark' | null) {
    setDialog(mode)
    setProblem(null)
    setFeedback(null)
  }

  const goMonitor = () => navigate('monitor')
  const renderPage = () => {
    switch (page) {
      case 'connection': return <Connection monitor={monitor} goMonitor={goMonitor} />
      case 'diagnostics': return <Diagnostics key={id} monitor={monitor} active={active} />
      case 'calibration': return <Calibration key={id} monitor={monitor} active={active} />
      case 'calculators': return <GasCalculators />
      case 'programs': return <Programs monitor={monitor} />
      case 'instructor': return <Instructor key={id} monitor={monitor} active={active} record={() => open('record')} />
      case 'maintenance': return <Maintenance />
      case 'settings': return <Settings monitor={monitor} />
      case 'sessions': return <Sessions recording={recording} />
      case 'analytics': return <Performance samples={samples} source={source} />
      case 'monitor': return <Dashboard key={id} monitor={view} paused={paused} active={active}
        pause={() => setFrozen(paused ? null : monitor)} record={() => open('record')}
        connect={() => navigate('connection')} />
    }
  }

  return <Layout monitor={monitor} page={page} navigate={navigate}>
    <Problem code={error ?? (stale ? 'stale' : null)} />
    {monitor.backupFailed && <a className="notice danger" href="#settings">{t('Backup failed. Check storage and try again.')}</a>}
    <Indicators monitor={monitor} active={active} />
    {recording && <div className="record-strip row between wrap">
      <div className="row wrap">
        <i className="dot red" /><b>{t(online ? 'Recording' : 'Recording status unknown')}</b>
        <span>{recording.name}</span>
        <strong>{duration(((samples.at(-1)?.ts ?? recording.started) - recording.started) / 1000)}</strong>
        <span>{recording.count} {t('samples')}</span>
      </div>
      <div className="row">
        <button disabled={busy || !active} onClick={() => open('mark')}><Flag />{t('Add marker')} ({recording.markers.length})</button>
        <button disabled={busy} onClick={() => run(stopRecording, 'Recording saved')}><Square fill="currentColor" />{t('Stop & save')}</button>
      </div>
    </div>}
    {recording?.details?.capture?.readChanged && <p className="notice warn">{t('The selected readback changed. Recording continues without it.')}</p>}
    {recording && active && <LabIndicators details={recording.details} />}
    {!dialog && <Problem code={problem} />}
    {feedback && <div className="notice success" role="status"><CheckCircle2 />{t(feedback)}
      {feedback === 'Recording saved' && page !== 'sessions' && <a href="#sessions">{t('View sessions')}</a>}
      <button className="icon" aria-label={t('Dismiss')} onClick={() => setFeedback(null)}><X /></button>
    </div>}
    {paused && <div className="notice"><Pause />{t('View paused at')} {clock(frozen.samples.at(-1)!.ts)} UTC. {active && t('Acquisition continues.')}</div>}
    <Suspense fallback={<p role="status">{t('Loading…')}</p>}>{renderPage()}</Suspense>
    {dialog && <Modal guide={dialog === 'record' ? 'record' : 'marker'}
      title={t(dialog === 'record' ? 'Start recording' : 'Add marker')} close={() => !busy && open(null)}>
      <form className={dialog === 'record' ? 'stack capture-form' : 'stack'}
        onInvalid={e => { const section = (e.target as Element).closest('details'); if (section) section.open = true }}
        onSubmit={e => {
        e.preventDefault()
        const form = new FormData(e.currentTarget)
        const field = (key: string) => String(form.get(key) ?? '').trim()
        const name = field('name')
        if (!name) { setProblem('invalid_request'); return }
        if (dialog === 'record') void run(() => startRecording(name, startDetails(form), form.getAll('streams').map(String)))
        else void run(() => mark(name), 'Marker added')
      }}>
        <Problem code={problem} />
        <label>{t(dialog === 'record' ? 'Session name' : 'Marker label')}
          <input name="name" autoFocus required maxLength={dialog === 'record' ? 80 : 120}
            defaultValue={dialog === 'record' ? (source === 'demo' ? 'Demo' : 'ROBD2') + ' · ' + new Date().toISOString().slice(0, 16).replace('T', ' ') : ''} />
        </label>
        {dialog === 'record' && <>
          <details className="fold"><summary>{t('Study details')} · {t('Optional')}</summary><StudyFields /></details>
          <CaptureFields key={id} monitor={monitor} />
          {source === 'device' && <LabPicker />}
        </>}
        {dialog === 'record' && <p>{source === 'demo'
          ? t('Simulated samples only. Stop and save before leaving this tab to keep the session in this browser.')
          : t('Captures the latest sample and subsequent readings on this computer. Recording continues if the tab closes.')}</p>}
        <p>{t('Use anonymous labels. Avoid personal information.')}</p>
        <div className="row end">
          <button type="button" disabled={busy} onClick={() => open(null)}>{t('Cancel')}</button>
          <button type="submit" disabled={busy || !active} className="primary">{t(dialog === 'record' ? 'Start recording' : 'Add marker')}</button>
        </div>
      </form>
    </Modal>}
  </Layout>
}
export default App
