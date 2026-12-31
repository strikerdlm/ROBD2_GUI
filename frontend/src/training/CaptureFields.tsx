import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ClipboardCheck, Route } from 'lucide-react'
import { drafts, library, profile, verification } from '../services/programs'
import { conditionLabels } from '../services/capture'
import { duration } from '../services/telemetry'
import type { Monitor } from '../types'

function choices() {
  try {
    const versions = library().map(v => ({ key: v.id, plan: v.plan }))
    const unsaved = drafts().filter(plan => !plan.revisionNo ||
      !versions.some(v => v.plan.slot === plan.slot && v.plan.revisionNo === plan.revisionNo &&
        JSON.stringify(v.plan) === JSON.stringify(plan)))
    return [...versions, ...unsaved.map(plan => ({ key: String(plan.slot), plan }))]
  } catch { return [] }
}

export function CaptureFields({ monitor }: { monitor: Monitor }) {
  const { t } = useTranslation()
  const [plans] = useState(choices)
  const [selection, select] = useState('')
  const [readId, include] = useState('')
  const [measured, measure] = useState(false)
  const [checked, setChecked] = useState(false)
  const plan = plans.find(p => p.key === selection)?.plan
  const program = monitor.samples.at(-1)?.program
  const scan = monitor.readback
  const eligible = !!scan && (!plan || scan.slot === plan.slot)
  const attach = eligible && scan.id === readId
  const result = verification(plan, attach ? scan : null)
  return <>
    <details className="fold" data-guide-topic="snapshot">
      <summary><Route />{t('Profile at start')} · {plan ? '#' + plan.slot + ' ' + plan.name : t('Optional')}</summary>
      <div className="stack">
        <label>{t('Profile revision')}
          <select value={selection} onChange={e => { select(e.target.value); include('') }}>
            <option value="">{t('No planned profile')}</option>
            {plans.map(({ plan: p, key }) => <option key={key} value={key}>
              #{p.slot} · {p.title || p.name} · {p.revisionNo ? 'v' + p.revisionNo : t('Local draft')} · {duration(profile(p).seconds)}
            </option>)}
          </select>
        </label>
        {!plans.length && <p>{t('Create a named draft in Profile Studio to include a plan.')}</p>}
        {plan && <input type="hidden" name="plan" value={JSON.stringify(plan)} />}
        {eligible && <label className="row">
          <input type="checkbox" name="readId" value={scan.id} checked={attach}
            onChange={e => include(e.target.checked ? scan.id : '')} />
          <span>{t('Include idle readback')} · #{scan.slot} {scan.name} · {new Date(scan.ts).toISOString()}
            <br />{scan.identity || t('Unverified')} · {t(scan.complete ? 'Complete' : 'Partial read')}</span>
        </label>}
        {readId && !attach && <p className="notice">{t('Readback changed. Select the new read to include it.')}</p>}
        {plan && <div className="row wrap">
          <span className={'badge' + (result === 'Equivalent steps' ? ' green' : ' demo')}>{t(result)}</span>
          {program === 99 ? t('Simulator tracking') : !!program && program !== plan.slot && t('Current program differs from the plan.')}
        </div>}
        <p>{t('A copy is fixed at recording start. A plan or an earlier read cannot confirm what the device runs.')}</p>
      </div>
    </details>
    <details className="fold" data-guide-topic="conditions">
      <summary><ClipboardCheck />{t('Training conditions')} · {t('Optional')}</summary>
      <div className="stack">
        {(['protocol', 'task', 'workload', 'baseline', 'observer'] as const).map(k =>
          <label key={k}>{t(conditionLabels[k])}
            <input name={k} required={k === 'observer' && checked} maxLength={k === 'observer' ? 40 : k === 'baseline' ? 180 : 80} />
          </label>)}
        <label className="row"><input name="prerequisites" type="checkbox" checked={checked} onChange={e => setChecked(e.target.checked)} />{t('Local prerequisites checked by the verifier')}</label>
        {monitor.source === 'device' && <label className="row"><input name="pilotTest" type="checkbox" />
          {t('PILOT TEST confirmed on the panel at start')}</label>}
        <label>{t('Site elevation')} (m)<input type="number" step="any" min="-500" max="9000" name="elevation" /></label>
        <label>{t('Station pressure')} (hPa)
          <input type="number" name="station" min="250" max="1100" step="any" onChange={e => measure(!!e.target.value)} />
        </label>
        <p>{t('Use measured absolute pressure at the site. Exclude sea-level corrections. No profiles are adjusted.')}</p>
        {measured && <>
          <label>{t('Pressure source')}<input name="pressureSource" required maxLength={80} pattern=".*\S.*" /></label>
          <label>{t('Measured at (local time)')}<input type="datetime-local" name="pressureAt" required /></label>
        </>}
      </div>
    </details>
  </>
}
