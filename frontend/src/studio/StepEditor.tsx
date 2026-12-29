import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowUpRight, Check, Gauge, MoveRight, Plus, Timer } from 'lucide-react'
import { cues, displayUnits, displayed, factor, planLimit, profile, rateForDuration, unit } from '../services/programs'
import { duration, numeric } from '../services/telemetry'
import type { Plan, Step } from '../types'

interface Props {
  plan: Plan
  index: number
  action: 'edit' | 'add' | 'ramp'
  submit: (steps: Step[]) => void
  cancel?: () => void
  dirty?: (editing: boolean) => void
}

export function StepEditor({ plan, index, action, submit, cancel, dirty }: Props) {
  const { t } = useTranslation()
  const from = plan.steps[index - 1]?.altitude ?? 0
  const ramp = action === 'ramp'
  const original = action === 'edit' ? plan.steps[index] : undefined
  const units = displayUnits(plan)
  const [mode, setMode] = useState<Step['mode']>(original?.mode ?? (ramp ? 'CHG' : 'HLD'))
  const [target, setTarget] = useState(String(original?.altitude ?? (ramp ? plan.steps[index].altitude : from)))
  const [amount, setAmount] = useState(original ? String(displayed(original, plan)) : plan.steps.length ? '' : '1')
  const [cue, setCue] = useState(original?.cue ?? '')
  const [byTime, setByTime] = useState(false)
  const altitude = Number(target)
  const hold = mode === 'HLD'
  const delta = altitude - from
  const multiplier = factor(mode, units)
  const ceiling = (hold ? 3600 : 60000) / multiplier
  const value = byTime ? rateForDuration(delta, +amount, units) : +amount * multiplier
  const fixed = original && original.mode === mode && amount === String(displayed(original, plan)) && !byTime
  const next: Step = { mode, altitude, value: fixed ? original.value : value ?? 0, ...(cue && { cue: cue as Step['cue'] }) }
  const changed = !original || original.mode !== mode || original.altitude !== altitude ||
    original.cue !== next.cue || original.value !== next.value || target === ''
  const problem = !target || !amount ? 'incomplete' :
    !Number.isInteger(altitude) || altitude < 0 || altitude > planLimit ? 'Invalid target altitude' :
    !hold && !delta ? 'Choose a target different from the starting altitude.' :
    byTime && (!value || !Number.isInteger(+amount)) ? 'That duration needs a fractional or unsupported rate. No rounding applied.' :
    !byTime && !fixed && (!Number.isInteger(+amount) || +amount <= 0 || +amount > ceiling) ? 'Invalid step value' : ''
  const steps = plan.steps.slice()
  steps.splice(index, original ? 1 : 0, next)
  const preview = problem ? null : profile({ ...plan, steps })
  const span = preview?.rows[index].span ?? 0
  const format = (n: number) => (Number.isInteger(n) ? '' : '≈') + duration(Math.round(n))

  function switchTo(m: Step['mode'], time: boolean) {
    setMode(m)
    setByTime(time)
    setAmount(!time && original?.mode === m ? String(displayed(original, plan)) : '')
    dirty?.(true)
  }

  return <form className="step-editor stack" noValidate onChange={() => dirty?.(true)} onSubmit={e => {
    e.preventDefault()
    if (!problem && changed) submit(steps)
  }}>
    {ramp && <p className="step-boundary">{numeric(from, 0)} ft → {numeric(altitude, 0)} ft<br />
      {t('The following hold and its instructor cue move together.')}</p>}
    {!ramp && <div className="segments row">
      <button type="button" aria-pressed={hold} onClick={() => { if (!hold) switchTo('HLD', false) }}>
        <MoveRight />{t('Hold')}</button>
      <button type="button" aria-pressed={!hold} onClick={() => { if (hold) switchTo('CHG', false) }}>
        <ArrowUpRight />{t('Change')}</button>
    </div>}
    {!hold && <div className="segments row">
      <button type="button" aria-pressed={!byTime} onClick={() => { if (byTime) switchTo('CHG', false) }}>
        <Gauge />{t('By rate')}</button>
      <button type="button" aria-pressed={byTime} onClick={() => { if (!byTime) switchTo('CHG', true) }}>
        <Timer />{t('By duration')}</button>
    </div>}
    <div className="studio-fields">
      <label>{t('Target altitude')} (ft)
        <input type="number" inputMode="numeric" required min="0" max={planLimit} value={target}
          readOnly={ramp} onChange={e => setTarget(e.target.value)} />
      </label>
      <label>{t(hold || byTime ? 'Duration' : 'Rate')} ({byTime ? 's' : unit(mode, units)})
        <input type="number" inputMode="numeric" required min="1" step="1" max={byTime ? undefined : ceiling}
          autoFocus={ramp || (action === 'add' && !!plan.steps.length)} value={amount} onChange={e => setAmount(e.target.value)} />
      </label>
    </div>
    {!ramp && <label>{t('Instructor cue at start')}
      <select value={cue} onChange={e => setCue(e.target.value)}>
        <option value="">{t('None')}</option>
        {Object.entries(cues).map(([k, label]) => <option key={k} value={k}>{t(label)}</option>)}
      </select>
    </label>}
    <div className="step-preview" role="status">
      {preview ? <>
        {byTime && <b>{numeric(next.value / multiplier, 0)} {unit(mode, units)} · </b>}
        {ramp ? '+ ' : t('Duration') + ' '}{format(span)} · {t('Total time')} {format(preview.seconds)}
        {preview.rows[index].jump && ' · ' + t('Direct jump')}
      </> : problem === 'incomplete' ? t('Enter a value to preview timing.') :
        <span className="step-error">{t(problem)} {problem === 'Invalid step value' && '1–' + numeric(ceiling, 0) + ' ' + unit(mode, units)}</span>}
    </div>
    <div className="row wrap end">
      {cancel && <button type="button" onClick={cancel}>{t('Cancel')}</button>}
      <button className="primary grow" disabled={!!problem || !changed || !plan.name.trim()} type="submit">
        {original ? <Check /> : <Plus />}{t(original ? 'Apply changes' : ramp ? 'Insert change' : 'Add step')}
      </button>
    </div>
  </form>
}
