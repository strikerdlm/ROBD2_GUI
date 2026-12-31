import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Cable, CircleDot, Database, Download, FlaskConical, Mountain, Pause, Plane, Play, Timer } from 'lucide-react'
import { MetricCard, type Sensor } from '../components/MetricCard'
import { Samples } from '../components/Samples'
import { Trends, type Group } from '../components/Trends'
import type { Monitor, Sample } from '../types'
import { display, download, duration, sampleCsv } from '../services/telemetry'
import { startDemo } from '../services/monitor'

function Altitude({ sample, select }: { sample: Sample; select: () => void }) {
  const { t } = useTranslation()
  return <button className="card altitude" onClick={select} title={t('Altitude profile')}>
    <span className="row"><Mountain />{t('Simulated altitude')}</span>
    <strong>{display(sample.altitude, 'altitude')} <small>ft</small></strong>
    <svg className="route" viewBox="0 0 340 160" preserveAspectRatio="none" aria-hidden="true">
      <path d="M-5 148C122 154 134 71 245 47" fill="none" stroke="white" strokeWidth="1.5" strokeDasharray="5 5" opacity=".8" />
    </svg>
    <Plane className="plane" aria-hidden="true" fill="white" strokeWidth={1.2} />
    <span className="altitude-stats">
      <span>{t('Target altitude')}<b>{display(sample.target, 'target')} <small>ft</small></b></span>
      <span>{sample.program === 99 ? t('Simulator tracking') : t('Step remaining')}
        <b>{sample.program === 99 ? '#99' : duration(sample.remaining)}</b></span>
    </span>
  </button>
}

interface Props {
  monitor: Monitor
  paused: boolean
  pause: () => void
  record: () => void
  connect: () => void
  active: boolean
}

export function Dashboard({ monitor, paused, pause, record, connect, active }: Props) {
  const { t } = useTranslation()
  const [group, setGroup] = useState<Group>('Vital signs')
  const { samples, source, recording } = monitor
  const latest = samples.at(-1)
  if (!latest) return <>
    <h1>{t('Live monitor')}</h1>
    <section className="card welcome stack" data-guide-topic="connect">
      <h2>{t('Choose a data source')}</h2>
      <p>{t('Connect an ROBD2 for read-only monitoring or explore ten minutes of simulated data.')}</p>
      <div className="row wrap">
        <button onClick={connect}><Cable />{t('Connection')}</button>
        <button className="primary" disabled={!monitor.online || monitor.busy} onClick={startDemo}>
          <FlaskConical />{t('Start demo')}
        </button>
      </div>
    </section>
    <p>{t('Experimental research software for supervised aerospace training. Not for clinical use or as a substitute for the device alarms.')}</p>
  </>
  const state = !active ? 'Last reading' : paused ? 'Paused' : 'Streaming'
  const exportRows = (rows: Sample[], markers = recording?.markers) => download(sampleCsv(rows, source, '', markers),
    'robd2_' + source + '_' + rows[0].ts + '.csv')
  return <>
    <div className="page-heading row between wrap" data-guide-topic={!active ? 'reconnect' : paused ? 'trends' : 'monitor'}>
      <div>
        <div className="row wrap">
          <h1>{t('Live monitor')}</h1>
          <span className={'badge ' + (active && !paused ? 'green' : '')}><i className="dot" />{t(state)}</span>
        </div>
        <div className="row meta wrap">
          <span>{t(latest.program === 99 ? 'Simulator tracking' : 'Program')} {latest.program ? String(latest.program).padStart(2, '0') : '—'}</span>
          <i /> <span className="row"><Timer /> {t('2 s interval')}</span>
          <i /> <span className="row"><Database /> {samples.length} {t('samples')}</span>
          {source === 'device' && active && !recording && <><i /><a href="#diagnostics">{t('Bench check')}</a></>}
        </div>
      </div>
      <div className="row actions wrap">
        <button onClick={pause} disabled={!active && !paused}>
          {paused ? <Play /> : <Pause />} {t(paused ? 'Resume' : 'Pause view')}
        </button>
        <button onClick={() => exportRows(samples)}><Download />{t('Export CSV')}</button>
        {!recording && <button className="primary" disabled={!active || paused || monitor.busy}
          onClick={record}><CircleDot />{t('Start recording')}</button>}
      </div>
    </div>
    <div className="metrics">
      {(['spo2', 'pulse', 'o2', 'pressure'] as Sensor[]).map(sensor =>
        <MetricCard sensor={sensor} samples={samples} key={sensor} onClick={() =>
          setGroup(sensor === 'spo2' || sensor === 'pulse' ? 'Vital signs' : 'Breathing loop')} />)}
    </div>
    <div className="main-grid">
      <Trends samples={samples} group={group} setGroup={setGroup} markers={recording?.markers} paused={paused} />
      <Altitude sample={latest} select={() => setGroup('Altitude profile')} />
    </div>
    <Samples samples={samples} markers={recording?.markers} onExport={exportRows} />
  </>
}
