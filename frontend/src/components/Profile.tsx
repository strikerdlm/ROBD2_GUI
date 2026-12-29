import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { segments } from '../charts/lines'
import { profile } from '../services/programs'
import type { Timeline } from '../services/review'
import { display, duration } from '../services/telemetry'
import type { Plan } from '../types'

export function Profile({ plan, compare, recording, fixed }: {
  plan: Plan; compare?: Plan; recording?: Timeline; fixed?: boolean
}) {
  const { t } = useTranslation()
  const [origin, setOrigin] = useState(0)
  const draft = profile(plan)
  const other = compare && profile(compare)
  const left = Math.min(origin, 0)
  const end = Math.max(1, draft.seconds + origin, other?.seconds ?? 0, (recording?.end ?? 0) / 1000)
  const max = Math.max(1000, ...plan.steps.map(s => s.altitude), ...(compare?.steps.map(s => s.altitude) ?? []),
    recording?.samples.reduce((n, s) => Math.max(n, s.altitude ?? 0), 0) ?? 0)
  const x = (s: number) => 3 + 794 * (s - left) / (end - left)
  const y = (a: number) => 145 - 135 * a / max
  function line(curve: typeof draft, shift: number) {
    return curve.points.map(p => x(p.seconds + shift) + ',' + y(p.altitude)).join(' ')
  }
  const observed = recording && segments(recording.samples, 'altitude', (_, i) => x(recording.times[i] / 1000), y)
  return <div className="plan-view">
    <div className="row wrap between">
      <span className="row"><i className="key-line" />{t(fixed ? 'Profile at start' : 'Local draft')} · {plan.name} · {duration(draft.seconds)}</span>
      {compare && <span className="row"><i className="key-line second" />{t('Readback')} · {compare.name} · {duration(other!.seconds)}</span>}
      {recording && <span className="row"><i className="key-line second" />{t('Recorded altitude')}</span>}
    </div>
    <div className="profile-chart">
      <div><span>{display(max, 'altitude')} ft</span><span>0 ft</span></div>
      <svg viewBox="0 0 800 155" preserveAspectRatio="none" role="img" aria-label={t('Altitude profile')}>
        {[10, 55, 100, 145].map(n => <path d={'M0 ' + n + 'h800'} key={n} stroke="var(--grid)" strokeDasharray="5 5" />)}
        <polyline points={line(draft, origin)} className="draft-line" />
        {other && <polyline points={line(other, 0)} className="observed-line" />}
        {observed?.map((s, i) => s.from === s.to
          ? <circle key={i} cx={s.from} cy={s.lastY} r={3} fill="var(--good)" />
          : <path key={i} d={s.path} className="observed-line" />)}
      </svg>
    </div>
    <div className="row between">
      {[0, .25, .5, .75, 1].map(part => {
        const time = left + (end - left) * part
        return <span key={part}>{time < 0 ? '−' : ''}{duration(Math.abs(time))}</span>
      })}
    </div>
    {recording && <div className="row wrap end-align">
      <label>{t('Draft start relative to recording (s)')}
        <input type="number" min="-86400" max="86400" defaultValue={origin} onChange={e => {
          if (e.target.validity.valid && Number.isFinite(e.target.valueAsNumber)) setOrigin(e.target.valueAsNumber)
        }} onBlur={e => { e.currentTarget.value = String(origin) }} /></label>
      <p className="grow">{t('Adjust the start if recording began mid-program. The overlay is for review only.')}</p>
    </div>}
  </div>
}
