import { useTranslation } from 'react-i18next'
import { Download, Flag } from 'lucide-react'
import { conditionLabels, sensorNames } from '../services/capture'
import { verification } from '../services/programs'
import { markerCsv } from '../services/training'
import { eventLabel } from '../services/review'
import { download, numeric } from '../services/telemetry'
import type { Session } from '../types'
import { Intervals, TaskTable } from './Measures'

function Stamp({ ts }: { ts?: number }) {
  return ts ? <time>{new Date(ts).toISOString().slice(11, 23)}</time> : <>—</>
}

export function Audit({ session }: { session: Session }) {
  const { t } = useTranslation()
  return <details className="fold">
    <summary><Flag />{t('Event timing')} · UTC</summary>
    <p>{t('Review notes are retrospective. Uncertain times include stale samples or conflicting clocks.')}</p>
    <div className="table-wrap" role="region" tabIndex={0} aria-label={t('Event timing')}>
      <table>
        <thead><tr><th>{t('Event')}</th><th>{t('Key or button')}</th><th>{t('Receipt')}</th>
          <th>{t('Linked sample')}</th><th>{t('Time basis')}</th></tr></thead>
        <tbody>{session.markers.map((m, i) => <tr key={i}>
          <td>{!m.kind || m.kind === 'live' || m.kind === 'review' ? m.label : t(eventLabel(m))}</td>
          <td><Stamp ts={m.pressedAt} /></td><td><Stamp ts={m.receivedAt} /></td><td><Stamp ts={m.sampleAt} /> · #{m.seq}</td>
          <td>{t(m.kind === 'review' ? 'Review' : m.timing === 'press' ? 'Key or button' :
            m.timing === 'receipt' ? 'Receipt' : m.timing === 'uncertain' ? 'Timing uncertain' : 'Unavailable')}</td>
        </tr>)}</tbody>
      </table>
    </div>
    <button onClick={() => download(markerCsv(session), 'ROBD2_events_' + session.started + '.csv')}>
      <Download />{t('Export event times')}</button>
  </details>
}

export function TrainingSummary({ session }: { session: Session }) {
  const { t } = useTranslation()
  const { details, samples, markers } = session
  const { conditions: c, plan, readback: read } = details?.capture ?? {}
  const r = details?.reflection
  const mismatched = plan && samples.some(s => s.program !== 0 && s.program !== plan.slot)
  return <>
    {details?.capture?.readChanged && <p>{t('The selected readback changed and was omitted.')}</p>}
    {(plan || read) && <div className="stack snapshot-block">
      <div className="row wrap between"><h3>{t('Profile at start')}</h3>
        <span className="badge">{t(verification(plan, read))}</span></div>
      {plan && <p>#{plan.slot} · {plan.name} {plan.revisionNo ? 'v' + plan.revisionNo : ''} · {plan.title} · {plan.steps.length} {t('steps')}</p>}
      {mismatched && <p className="notice warn">{t('Recorded program differs from the plan.')}</p>}
      {read && <>
        <p>{t('Readback')} · #{read.slot} {read.name} · {read.identity || t('Unverified')} · {new Date(read.ts).toISOString()} · {t(read.complete ? 'Complete' : 'Partial read')}</p>
        {read.evidence && <p>{t('Panel settings')} · {read.evidence.panel.hold}, ft/{read.evidence.panel.rate}
          {' · '}{t('Serial readback')} · {read.evidence.wire.hold}, ft/{read.evidence.wire.rate}
          {' · '}{read.evidence.mode === 'unknown' ? t('Mode unconfirmed') : read.evidence.mode}
          {' · '}{read.evidence.reference} · {new Date(read.evidence.confirmedAt).toISOString()}</p>}
      </>}
    </div>}
    {c && <>
      <h3>{t('Training conditions')}</h3>
      <dl className="study-grid">
        {(['protocol', 'task', 'workload', 'baseline', 'observer'] as const).map(k =>
          <div key={k}><dt>{t(conditionLabels[k])}</dt><dd>{c[k] || '—'}</dd></div>)}
        <div><dt>{t('Local prerequisites')}</dt><dd>{t(c.prerequisites ? 'Checked' : 'Unverified')}</dd></div>
        <div><dt>{t('Site elevation')}</dt><dd>{numeric(c.elevation, 2, 0)} m</dd></div>
        <div><dt>{t('Station pressure')}</dt><dd>{numeric(c.pressure, 2, 0)} hPa</dd></div>
        {!!c.pressureAt && <div><dt>{t('Pressure source')}</dt><dd>{c.pressureSource} · {new Date(c.pressureAt).toISOString()}</dd></div>}
      </dl>
    </>}
    {session.source === 'device' && <p>{t(c?.pilotTest ? 'PILOT TEST confirmed at start only' : 'PILOT TEST unconfirmed · verify vitals on the instrument')}</p>}
    {samples.some(s => s.outsidePlan) && <p className="notice warn">{t('Recorded altitude or target exceeds the planning limit. Review the raw frames.')}</p>}
    {details?.sensors?.map(b => {
      const s = details.streamStats?.[b.stream]
      const channel = s?.labels?.[b.channel]
      const ok = s?.sensor?.quality === 'valid'
      return <p key={b.stream}>{t(sensorNames[b.role])} · {b.unit} · {details.streams?.[b.stream].name}
        {' · '}{t('Channel')} {b.channel + 1} · {channel?.name} {channel?.unit}
        {' · '}{t(ok ? 'Last value passed format checks' : 'Review channel quality')}
        {s?.sensor?.accepted != null && <> · {t('Passed format checks')} {s.sensor.accepted} / {s.count}</>}</p>
    })}
    {!!markers.length && <Intervals markers={markers} samples={samples} />}
    <TaskTable tasks={details?.tasks} />
    {r && <div className="stack reflection">
      <h3>{t('Guided debrief')}</h3>
      <dl className="study-grid">
        {([
          ['learner', t('Learner account')], ['symptoms', t('Reported symptoms in order')],
          ['decision', t('Decision and alternatives')], ['observed', t('Instructor observations')],
          ['rehearse', t('Next practice')], ['recovery', t('Recovery review')],
          ['followUp', t('Follow-up')], ['reviewer', t('Reviewer code')],
        ] as const).map(([k, title]) => <div key={k}><dt>{title}</dt>
          <dd>{(k === 'symptoms' ? r.symptoms.join(' → ') : r[k]) || '—'}</dd></div>)}
      </dl>
      <p>{t('Cognitive effects can persist after SpO₂ and pulse return to baseline. Follow the local procedure for qualified review. No automatic clearance.')}</p>
    </div>}
    <p>{t('Check gaps and probe problems. Movement, perfusion, skin temperature and pigmentation may affect oximetry. Reported symptoms can overlap with hyperventilation.')}</p>
  </>
}
