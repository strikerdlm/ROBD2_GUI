import { memo } from 'react'
import { useTranslation } from 'react-i18next'
import { segments } from '../charts/lines'
import { QualityFigures } from './Quality'
import type { Quality } from '../services/quality'
import { display, metrics, stats } from '../services/telemetry'
import type { Session } from '../types'

const utc = (ts: number) => new Date(ts).toISOString().slice(0, 19).replace('T', ' ')

// Isolate the saved data from the live monitor, its controls and any selected
// zoom or hidden curve. The browser can print this offline or save it as PDF.
export const SessionReport = memo(function SessionReport({ session, quality }: {
  session: Session; quality: Quality
}) {
  const { t } = useTranslation()
  const { samples, name, markers, port, started, ended, status, source } = session
  return <article className="session-report">
    <header className="row between">
      <b className="row"><img width="32" src="/wing.svg" alt="" /> ROBD2 · {t('Session report')}</b>
      <strong>{t(source === 'demo' ? 'Demo mode' : 'Serial device')} {port}</strong>
    </header>
    <h1>{name}</h1>
    <p>{utc(started)} — {ended == null ? '—' : utc(ended)} UTC · {t(status === 'complete' ? 'Complete' : 'Interrupted')}</p>
    {status === 'interrupted' && <p>{t('Recording interrupted. Only committed samples are shown.')}</p>}
    <h2>{t('Acquisition quality')}</h2>
    <QualityFigures quality={quality} />
    <p>{t('Breaks flag intervals over 3.5 s, sequence jumps or repeated or reversed timestamps. Pairs have both pulse and SpO₂ readings.')}</p>
    <h2>{t('Summary statistics')}</h2>
    <table>
      <thead><tr>
        {['Signal', 'Valid', 'Minimum', 'Mean', 'Maximum', 'Trends'].map(k => <th key={k}>{t(k)}</th>)}
      </tr></thead>
      <tbody>{(['spo2', 'pulse', 'o2', 'pressure', 'altitude', 'target'] as const).map(key => {
        const data = stats(samples, key)
        const { label, unit, color } = metrics[key]
        const lines = data && segments(samples, key,
          (_, i) => 2 + 130 * i / Math.max(1, samples.length - 1),
          v => data.max === data.min ? 15 : 28 - 26 * (v - data.min) / (data.max - data.min))
        return <tr key={key}>
          <td>{t(label)} ({unit})</td>
          <td>{data?.count ?? 0}</td>
          <td>{display(data?.min, key)}</td>
          <td>{data?.mean.toFixed(2) ?? '—'}</td>
          <td>{display(data?.max, key)}</td>
          <td>{lines ? <svg viewBox="0 0 134 30" width="134" height="30" aria-hidden="true">
            {lines.map(({ from, to, path, lastY }, i) => from === to
              ? <circle key={i} cx={from} cy={lastY} r="1.6" fill={color} />
              : <path key={i} d={path} strokeWidth="1.5" stroke={color} fill="none" />)}
          </svg> : '—'}</td>
        </tr>
      })}</tbody>
    </table>
    <p>{t('Traces follow acquisition order. Each signal uses its own range. Missing readings are excluded from statistics.')}</p>
    {!!markers.length && <>
      <h2>{t('Markers')} · UTC</h2>
      {markers.map((m, i) => <p key={i}><b>{utc(m.ts)}</b> · {m.label}</p>)}
    </>}
    <footer>{t('Experimental research software for supervised aerospace training. Not for clinical use or as a substitute for the device alarms.')}</footer>
  </article>
})
