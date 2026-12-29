import { Printer, TriangleAlert } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { cues, displayed, displayUnits, issues, legacyModes, profile } from '../services/programs'
import { duration, numeric } from '../services/telemetry'
import { valueText } from './format'
import { WorksheetStatus } from './Library'
import type { Plan, Readback } from '../types'

export function Worksheet({ plan, scan, identity }: {
  plan: Plan; scan?: Readback | null; identity?: string | null
}) {
  const { t } = useTranslation()
  const { rows, seconds } = profile(plan)
  const u = displayUnits(plan)
  const flags = issues(plan)
  const evidence = scan?.slot === plan.slot ? scan.evidence : null
  const mode = plan.mode ?? 'unknown'
  const unknown = mode === 'unknown' || (mode !== 'HRT' && !legacyModes(identity))
  const warn = [
    ...(plan.example ? [t('Synthetic example. Do not enter this program on an instrument.')] : []),
    ...(unknown ? [t('Check the model, firmware and program type.')] : []),
    ...(plan.name.length > 10 ? [t('The panel supports 11 characters. Use at most 10 for a serial alias.')] : []),
    ...(evidence && (evidence.panel.hold !== u.hold || evidence.panel.rate !== u.rate)
      ? [t('The worksheet units differ from the documented panel settings.')] : []),
    ...(flags.some(f => f.reason !== 'Direct jump') ? [t('Check the mapping, precision and supported limits. No values have been rounded.')] : []),
  ]
  return <section className="card panel stack worksheet">
    <div className="row wrap between">
      <h2>ROBD2 · {t('Panel worksheet')}</h2>
      <button onClick={() => window.print()}><Printer />{t('Print worksheet')}</button>
    </div>
    <div>
      <h3>PROG → {plan.slot} → EDIT · {plan.name} · {mode === 'unknown' ? t('Mode unconfirmed') : mode}</h3>
      <p>{plan.title} {plan.revisionNo ? t('Version') + ' ' + plan.revisionNo : t('Local draft')} · {rows.length} / 98 · {duration(seconds)}</p>
      <WorksheetStatus plan={plan} scan={plan.example ? null : scan} />
    </div>
    {warn.map(s => <div className="notice warn" key={s}><TriangleAlert />{s}</div>)}
    <p>{t('Review only. Confirm global settings, the approved revision and each row with an authorized operator. The 6202-1 saves when you exit the panel editor.')}</p>
    <div className="table-wrap" tabIndex={0} role="region" aria-label={t('Program steps')}>
      <table><thead><tr>
        <th>#</th><th>{t('Type')}</th><th>{t('Target altitude')} (ft)</th><th>{t('Time / rate')}</th>
        <th>{t('Start')}</th><th>{t('Instructor cue')}</th><th>{t('Review')}</th>
      </tr></thead>
        <tbody>{rows.map(r => <tr key={r.i}>
          <td>{r.i + 1}</td><td>{r.mode}</td><td>{numeric(r.altitude, 0)}</td>
          <td>{Number.isInteger(displayed(r, plan)) ? valueText(displayed(r, plan), r.mode, u) : t('Check precision')}</td>
          <td>{Number.isInteger(r.start) ? '' : '≈'}{duration(r.start)}</td>
          <td>{r.cue ? t(cues[r.cue]) : '—'}</td>
          <td>{flags.filter(f => f.index === r.i).map(f => t(f.reason)).join(', ') || '___'}</td>
        </tr>)}
          <tr><td>{rows.length + 1}</td><td>END</td><td colSpan={5}>{t('End of program')}</td></tr>
        </tbody></table>
    </div>
    <p>{t('HLD sets a target immediately. CHG uses a positive rate and starts from 0 ft in step 1. Instructor cues are local.')}<br />
      {t('Checked by')} ____________________ · UTC ____________________</p>
  </section>
}
