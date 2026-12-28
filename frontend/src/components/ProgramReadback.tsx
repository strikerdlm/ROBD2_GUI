import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Cable, Download } from 'lucide-react'
import type { Monitor, Plan, Step } from '../types'
import { api } from '../services/api'
import { download, numeric } from '../services/telemetry'
import { difference } from '../services/programs'
import { Profile } from './Profile'
import { Problem } from './UI'

export function ProgramReadback({ monitor, draft }: { monitor: Monitor; draft: Plan }) {
  const { t } = useTranslation()
  const { link, busy, recording, port, online, samples, error, age } = monitor
  const [plan, setPlan] = useState<Plan>()
  const [units, setUnits] = useState<Plan['units'] | ''>('')
  const [step, setStep] = useState<number | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const token = useRef(0)
  useEffect(() => () => { token.current++ }, [])
  const allowed = !!port && online && !error && !recording && samples.at(-1)?.program === 0 && (age ?? Infinity) <= 5
  const changed = plan ? difference(draft, plan) : []

  async function read() {
    if (!allowed || !units) return
    const run = ++token.current
    const slot = draft.slot
    setStep(0)
    setPlan(undefined)
    setProblem(null)
    try {
      const { name } = await api<{ name: string }>('program', { slot, step: 0, link })
      const steps: Step[] = []
      for (let i = 1; i <= 98 && token.current === run; i++) {
        setStep(i)
        const result = await api<Step | { mode: 'END' }>('program', { slot, step: i, link })
        if (result.mode === 'END') break
        steps.push(result)
      }
      if (token.current === run) setPlan({ slot, name, steps, units })
    } catch (e) { if (token.current === run) setProblem((e as Error).message) }
    finally { if (token.current === run) setStep(null) }
  }

  return <section className="card panel stack">
    <h2 className="row"><Cable />{t('Device program comparison')}</h2>
    <p>{t('Read names and steps from an idle instrument. Confirm the time units for this firmware on the panel. No program is uploaded or run.')}</p>
    {!allowed && <p>{t('Requires a fresh idle connection with recording stopped.')}</p>}
    <div className="row wrap end-align">
      <label className="grow">{t('Device time units')}
        <select disabled={step !== null} value={units} onChange={e => {
          setUnits(e.target.value as typeof units)
          setPlan(undefined)
        }}>
          <option value="">{t('Confirm units')}</option>
          <option value="min">{t('Minutes and ft/min')}</option>
          <option value="s">{t('Seconds and ft/s')}</option>
        </select>
      </label>
      {step == null ? <button disabled={!allowed || !units || busy} onClick={read}>
        {t('Read program')} {draft.slot}</button>
        : <button onClick={() => { token.current++; setStep(null) }}>{t('Cancel')} · {step} / 98</button>}
    </div>
    <Problem code={problem} />
    {!!draft.steps.length || plan ? <Profile plan={draft} compare={plan} /> : null}
    {plan && <>
      <div className="row between wrap">
        <p>{t('Name')} · {t(plan.name === draft.name ? 'Match' : 'Different')} · {t('Different steps')} · {changed.length}</p>
        <button onClick={() => download(JSON.stringify(plan, null, 2), 'robd2_readback_' + draft.slot + '.json', 'application/json')}>
          <Download />{t('Export readback')}</button>
      </div>
      <div className="table-wrap" role="region" tabIndex={0} aria-label={t('Device program comparison')}><table>
        <thead><tr><th>#</th><th>{t('Local draft')}</th><th>{t('Readback')}</th><th>{t('Result')}</th></tr></thead>
        <tbody>{Array.from({ length: Math.max(plan.steps.length, draft.steps.length) }, (_, index) =>
          <tr key={index}>
            <td>{index + 1}</td>{[draft, plan].map(({ steps, units }, i) => {
              const item = steps[index]
              return <td key={i}>{item
                ? [item.mode, numeric(item.altitude, 6, 0) + ' ft', numeric(item.value, 6, 0) + (item.mode === 'HLD' ? ' ' : ' ft/') + units].join(' · ') : '—'}</td>
            })}
            <td>{t(changed.includes(index + 1) ? 'Different' : 'Match')}</td>
          </tr>)}</tbody>
      </table></div>
    </>}
  </section>
}
