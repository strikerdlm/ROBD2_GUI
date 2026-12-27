import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Download, ScanLine } from 'lucide-react'
import { Heading, Problem } from '../components/UI'
import { captureReference } from '../services/monitor'
import { clock, csv, download } from '../services/telemetry'
import type { Monitor, Reference } from '../types'

type Point = 'air' | 'oxygen'
type Pair = Partial<Record<Point, Reference>>

function ReferencePlot({ air, oxygen }: { air: Reference; oxygen: Reference }) {
  const low = Math.min(0, Math.floor(air.voltage), Math.floor(oxygen.voltage))
  const high = Math.max(1, Math.ceil(air.voltage), Math.ceil(oxygen.voltage))
  const x = (p: Reference) => 40 + 326 * (p.voltage - low) / (high - low)
  const y = (p: Reference) => 148 - p.o2 * 1.2
  return <svg viewBox="0 0 400 195" aria-hidden="true">
    {[0, 25, 50, 75, 100].map(percent => {
      const row = 148 - percent * 1.2
      return <g key={percent}>
        <text x="33" y={row + 4} textAnchor="end">{percent}%</text>
        <line x1="40" x2="366" y1={row} y2={row} stroke="var(--grid)" />
      </g>
    })}
    <text x="40" y="16">O₂</text>
    <text x="40" y="166" textAnchor="middle">{low}</text>
    <text x="366" y="166" textAnchor="middle">{high}</text>
    <text x="203" y="182" textAnchor="middle">ADC 12 (V)</text>
    <line x1={x(air)} x2={x(oxygen)} y1={y(air)} y2={y(oxygen)} stroke="var(--accent)" strokeWidth="2" />
    {[air, oxygen].map(point =>
      <circle key={point.ts} cx={x(point)} cy={y(point)} r="5" fill="var(--accent)" />)}
  </svg>
}

export function Calibration({ monitor, active }: { monitor: Monitor; active: boolean }) {
  const { t } = useTranslation()
  const key = 'references-' + (monitor.link ?? monitor.source)
  const [pair, setPair] = useState<Pair>(() => JSON.parse(sessionStorage.getItem(key) ?? '{}'))
  const [problem, setProblem] = useState<string | null>(null)
  const { air, oxygen } = pair
  const demo = monitor.source === 'demo'
  function save(next: Pair) {
    sessionStorage.setItem(key, JSON.stringify(next))
    setPair(next)
  }
  async function capture(point: Point) {
    setProblem(null)
    try {
      const value = await captureReference(point === 'oxygen')
      save({ ...pair, [point]: value })
    } catch (e) { setProblem((e as Error).message) }
  }
  function exportPair() {
    download(csv([
      ['source', 'reference', 'timestamp_utc', 'measured_o2_pct', 'adc12_v'],
      ...Object.entries(pair).map(([name, item]) =>
        [monitor.source, name, new Date(item.ts).toISOString(), item.o2, item.voltage]),
    ]), 'references_' + monitor.source + '.csv')
  }

  return <>
    <Heading title={t('Calibration')} description={t('Record O₂ and ADC 12 observations. This does not calibrate the instrument.')}>
      <div className="row">
        <button disabled={(!air && !oxygen) || monitor.busy} onClick={() => save({})}>{t('Clear')}</button>
        <button className="primary" disabled={!air && !oxygen} onClick={exportPair}><Download />{t('Export CSV')}</button>
      </div>
    </Heading>
    <div className="notice">{t(demo
      ? 'Example references only. The simulator uses fixed test values independent of the monitor.'
      : 'Use only with the matching reference established by a qualified operator. References stay in this tab for this connection.')}</div>
    <Problem code={problem} />
    {!active && <a href="#connection">{t('Choose source')}</a>}
    <div className="columns">
      {(['air', 'oxygen'] as const).map(point => {
        const sample = pair[point]
        return <section className="card panel stack" key={point}>
          <h2>{t(point === 'air' ? 'Room air' : 'Pure oxygen')}</h2>
          <div className="result">{sample ? sample.o2.toFixed(2) + '%  ·  ' + sample.voltage.toFixed(3) + ' V' : '—'}</div>
          <p>{sample ? clock(sample.ts) + ' UTC' : t('No reference recorded')}</p>
          <button disabled={!active || monitor.busy} onClick={() => capture(point)}><ScanLine />
            {t(sample ? 'Replace reading' : 'Capture reading')}</button>
        </section>
      })}
    </div>
    {air && oxygen && <section className="card panel stack">
      <h2>{t('Reference comparison')}</h2>
      {air.voltage === oxygen.voltage || oxygen.o2 <= air.o2
        ? <p>{t('Check the references. No valid line can be drawn.')}</p>
        : <div className="reference">
          <ReferencePlot air={air} oxygen={oxygen} />
          <p>{t('Slope')} · {((oxygen.o2 - air.o2) / (oxygen.voltage - air.voltage)).toFixed(3)} %/V</p>
        </div>}
    </section>}
  </>
}
