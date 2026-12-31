import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowRight, Download, RefreshCw, ShieldCheck, Terminal } from 'lucide-react'
import type { BenchCheck, Monitor, SerialFrame } from '../types'
import { api } from '../services/api'
import { decode, exportTrace } from '../services/trace'
import { clock, download, metrics, numeric } from '../services/telemetry'
import { assess } from '../services/quality'
import { checkReport } from '../services/check'
import { QualityFigures } from './Quality'
import { Problem } from './UI'

export function TraceConsole({ monitor }: { monitor: Monitor }) {
  const { t } = useTranslation()
  const [rows, setRows] = useState<SerialFrame[]>([])
  const [error, setError] = useState<string | null>(null)
  async function read() {
    setError(null)
    try { setRows(await api<SerialFrame[]>('trace?link=' + monitor.link)) }
    catch (e) { setError((e as Error).message) }
  }
  return <section className="card panel stack">
    <div className="row wrap between">
      <h2 className="row"><Terminal />{t('Serial trace')}</h2>
      <div className="row wrap">
        <button onClick={read} disabled={!monitor.link}><RefreshCw />{t('Read buffer')}</button>
        <button disabled={!rows.length} onClick={() => exportTrace(rows)}><Download />{t('Export trace')}</button>
      </div>
    </div>
    <p>{t('Snapshot of the last 500 exchanges, including failed replies. Exports may contain serial numbers and sensitive data. Open a trace under Sessions to emulate it offline.')}</p>
    <Problem code={error} />
    {!!rows.length && <div className="table-wrap trace-table" data-guide-topic="buffer" role="region" tabIndex={0} aria-label={t('Serial trace')}><table>
      <thead><tr><th>UTC</th><th>{t('Command')}</th><th>ms</th><th>{t('Reply')}</th><th>{t('Result')}</th></tr></thead>
      <tbody>{rows.slice().reverse().map(f => <tr key={f.n}>
        <td>{clock(f.ts)}</td><td>{f.command}</td><td>{numeric(f.elapsedMs, 2, 0)}</td>
        <td><code>{decode(f.responseHex) || '—'}</code></td><td>{f.error ?? 'OK'}</td>
      </tr>)}</tbody>
    </table></div>}
  </section>
}

function instrumentData(monitor: Monitor, frames: SerialFrame[]) {
  const samples = monitor.samples.slice(-30)
  const quality = assess(samples)
  const channels = Object.entries(metrics).map(([key, metric]) => ({
    key, label: metric.label, unit: metric.unit,
    populated: samples.filter(s => s[key as keyof typeof metrics] != null).length,
  }))
  const roundTrips = frames.filter(f => f.poll && f.ts >= samples[0]?.ts)
  return {
    measured: Date.now(), channels, quality,
    faults: roundTrips.filter(f => !!f.error).length,
    slowest: roundTrips.length ? Math.max(...roundTrips.map(f => f.elapsedMs)) : null,
  }
}

export function ValidationSteps({ check, monitor }: { check: BenchCheck; monitor: Monitor }) {
  const { t } = useTranslation()
  const [seen, setSeen] = useState(false)
  const [data, setData] = useState<ReturnType<typeof instrumentData>>()
  const [verified, setVerified] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function advance() {
    setBusy(true)
    setError(null)
    try {
      if (!data) {
        const frames = await api<SerialFrame[]>('trace?link=' + monitor.link)
        setData(instrumentData(monitor, frames))
      } else {
        const result = await api<{ integrity: boolean }>('storage/check', {}, 'POST', 120000)
        setVerified(result.integrity)
      }
    } catch (e) { setError((e as Error).message) }
    finally { setBusy(false) }
  }
  function report() {
    if (!data) return
    const { quality, ...details } = data
    download(JSON.stringify({
      schema: 'robd2.bench/1', ...JSON.parse(checkReport(check)), ...details,
      count: quality.count, longestMs: quality.longest, paired: quality.paired,
      timingBreaks: quality.breaks.length, storageVerified: verified,
    }, null, 2), 'robd2_bench_' + check.ts + '.json', 'application/json')
  }
  return <div className="stack bench-wizard" data-guide-topic="validation">
    <div className="row wrap between">
      <h3>{t('Hardware validation')}</h3>
      <span className="badge">{verified ? t('Checks recorded') : (data ? 3 : seen ? 2 : 1) + ' / 3'}</span>
    </div>
    <p>{t('Use a supervised bench with no participant connected. These observations cannot certify readiness.')}</p>
    <label className="row"><input type="checkbox" checked={seen} disabled={!!data || busy}
      onChange={e => setSeen(e.target.checked)} />{t('I compared the identity, firmware and status flags with the instrument.')}</label>
    {data && <>
      <QualityFigures quality={data.quality} />
      <div className="channel-list">{data.channels.map(item =>
        <div className="row between" key={item.key}>
          <span>{t(item.label)}</span><b>{item.populated} / {data.quality.count}</b>
        </div>)}</div>
      <p>{t('Slowest poll')} · {numeric(data.slowest, 2, 0)} ms · {t('Poll errors')} · {data.faults}</p>
      <p>{t('Counts cover up to 30 recent samples. Availability depends on mode and probe. Check values and units against the instrument.')}</p>
    </>}
    <Problem code={error} />
    {verified ? <div className="row wrap between">
      <span className="row"><ShieldCheck />{t('Integrity and test write verified')}</span>
      <button onClick={report}><Download />{t('Export validation')}</button>
    </div> : <button className="fit" disabled={!seen || busy || !!monitor.recording ||
      (!data && monitor.samples.length < 2)} onClick={advance}>
      {t(data ? 'Verify storage' : monitor.samples.length < 2 ? 'Waiting for a second sample' : 'Review channels')}<ArrowRight />
    </button>}
  </div>
}
