import { memo } from 'react'
import { useTranslation } from 'react-i18next'
import { TrainingSummary } from '../training/TrainingSummary'
import { segments } from '../charts/lines'
import { QualityFigures } from './Quality'
import type { Quality } from '../services/quality'
import { display, duration, metrics, numeric, stats } from '../services/telemetry'
import { phases, sourceLabel, timeline } from '../services/review'
import type { Session } from '../types'

const utc = (ts: number) => new Date(ts).toISOString().slice(0, 19).replace('T', ' ')

// Isolate the saved data from the live monitor, its controls and any selected
// zoom or hidden curve. The browser can print this offline or save it as PDF.
export const SessionReport = memo(function SessionReport({ session, quality }: {
  session: Session; quality: Quality
}) {
  const { t } = useTranslation()
  const { samples, name, markers, port, started, ended, status, source, details } = session
  const line = timeline(session)
  const sections = phases(line)
  const x = (at: number) => 9 + 592 * at / Math.max(line.end, 1)
  const peak = stats(samples, 'altitude')?.max
  const scale = Math.max(1, peak ?? 0)
  const altitude = segments(samples, 'altitude', (_, i) => x(line.times[i]), v => 88 - 57 * v / scale)
  return <article className="session-report">
    <header className="row between">
      <b className="row"><img width="32" src="/wing.svg" alt="" /> ROBD2 · {t('Session report')}</b>
      <strong>{t(sourceLabel[source])} {port}</strong>
    </header>
    <h1>{name}</h1>
    <p>{utc(started)} — {ended == null ? '—' : utc(ended)} UTC · {t(status === 'complete' ? 'Complete' : 'Interrupted')}</p>
    {status === 'interrupted' && source !== 'emulator' && <p>{t('Recording interrupted. Only committed samples are shown.')}</p>}
    {details && <p>{t('Study')} · {details.study || '—'} · {t('Subject code')} · {details.subject || '—'} · {t('Tags')} · {details.tags || '—'}</p>}
    {details?.plan && <p>{t('Planned program')} · {t('Attached in review')} · #{details.plan.slot} {details.plan.name}</p>}
    {details?.check && <p>{t('Device check')} · {utc(details.check.ts)} UTC · {details.check.readings[0]?.reply}</p>}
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
          <td>{numeric(data?.mean, 2)}</td>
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
    {line.clockReset && <p>{t('Clock reset. Repeated or reversed times use a two-second placeholder. Alignment is disabled.')}</p>}
    {!!altitude.length && <div className="report-plot">
      <h2>{t('Recorded altitude')} · {t('Maximum')} {display(peak, 'altitude')} ft · {duration(line.end / 1000)}</h2>
      <svg viewBox="0 0 610 102" width="100%" role="img" aria-label={t('Altitude profile')}>
        <path d="M9 88H601M9 32H601" fill="none" stroke="#ccd6e4" />
        {altitude.map(({ from, to, path, lastY }, i) => from === to
          ? <circle key={i} cx={from} cy={lastY} r="1.6" fill="#245de9" />
          : <path key={i} d={path} strokeWidth="1.8" stroke="#245de9" fill="none" />)}
        {line.annotations.slice(0, 100).map((a, i, all) => {
          const near = all.slice(0, i).some(b => Math.abs(x(a.at) - x(b.at)) < 18)
          return <g key={i} transform={'translate(' + x(a.at) + ',0)'}>
            <path d="M0 20V89" stroke="#466788" strokeDasharray="3,3" />
            {!near && <text y="15" textAnchor="middle" fill="#204fb0" fontSize="10">{i + 1}</text>}
          </g>
        })}
      </svg>
      {!!markers.length && <p>{t('The chart marks the first 100 annotations. Overlapping numbers are omitted.')}</p>}
    </div>}
    <h2>{t('Phase summary')}</h2>
    <p>{t('A phase starts at a program change, target change, step timer reset or timing break. Idle and simulator modes ignore step changes. Values are means of available samples.')}</p>
    {sections.map((s, i) => <p key={i}><b>#{i + 1} · {duration(s.start / 1000)} – {duration(s.stop / 1000)}</b>
      {' · '}{t('Program')} {s.program} · {s.count} {t('samples')} · SpO₂ {display(s.means.spo2, 'spo2')} % · {display(s.means.pulse, 'pulse')} bpm · O₂ {display(s.means.o2, 'o2')} %</p>)}
    {!!markers.length && <>
      <h2>{t('Markers')} · UTC</h2>
      {line.annotations.map((a, i) => <p key={i}><b>#{i + 1} · {utc(markers[i].ts)}</b>
        {' · '}{a.custom ? a.label : t(a.label)}{a.kind === 'review' && ' · ' + t('Review')}
        {markers[i].timing === 'uncertain' && ' · ' + t('Timing uncertain')}</p>)}
    </>}
    {details?.streams?.map((s, i) => <p key={i}>LSL · {s.name} · {numeric(s.rate, 9, 0)} Hz · {details.streamStats?.[i]?.count ?? '—'} {t('samples')}
      {' · '}{t('Dropped locally')} {details.streamStats?.[i]?.dropped ?? '—'}</p>)}
    <h2>{t('Training review')}</h2>
    <TrainingSummary session={session} />
    {details?.notes && <><h2>{t('Debrief notes')}</h2><p className="note-text">{details.notes}</p></>}
    {details?.version && <p>ROBD2 · {details.version}</p>}
    <footer>{t('Experimental research software for supervised aerospace training. Not for clinical use or as a substitute for the device alarms.')}</footer>
  </article>
})
