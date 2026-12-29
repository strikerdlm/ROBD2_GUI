import { useTranslation } from 'react-i18next'
import { eventIntervals, reports, taskInputs, taskSummary } from '../services/training'
import { clock, numeric } from '../services/telemetry'
import type { Marker, Sample, TaskRun } from '../types'

export function Intervals({ markers, samples }: { markers: Marker[]; samples: Sample[] }) {
  const { t } = useTranslation()
  const values = eventIntervals(markers, samples)
  const show = (v: number | null) => v == null ? '—' : numeric(v / 1000, 3, 0) + ' s'
  return <>
    <dl className="measures">
      <div><dt>{t('First report')}</dt><dd>{t(reports[values.report])}</dd></div>
      <div><dt>{t('Cue to report')}</dt><dd>{show(values.cueToReportMs)}</dd></div>
      <div><dt>{t('Report to action')}</dt><dd>{show(values.reportToActionMs)}</dd></div>
      <div><dt>{t('Action to verification')}</dt><dd>{show(values.actionToVerificationMs)}</dd></div>
    </dl>
    <p>{t('Intervals use the first marked report and the preceding cue. Missing or uncertain intervals stay blank. A cue cannot establish hypoxia onset.')}</p>
  </>
}

export function TaskTable({ tasks }: { tasks?: TaskRun[] }) {
  const { t } = useTranslation()
  if (!tasks?.length) return null
  return <>
    <div className="table-wrap" role="region" tabIndex={0} aria-label={t('Task results')}>
      <table>
        <thead><tr><th>{t('Direction task')}</th><th>UTC</th><th>{t('Input')}</th>
          <th>{t('Correct')}</th><th>{t('Missed')}</th><th>{t('Median correct time')}</th></tr></thead>
        <tbody>{tasks.map((run, i) => {
          const stats = taskSummary(run)
          return <tr key={i}>
            <td>{t(run.phase === 'baseline' ? 'Baseline' : 'Follow-up')}</td>
            <td>{clock(run.started)}</td><td>{t(taskInputs[run.input])}</td>
            <td>{stats.correct} / {stats.total}</td><td>{stats.missed}</td>
            <td>{stats.medianMs == null ? '—' : numeric(stats.medianMs, 1, 0) + ' ms'}</td>
          </tr>
        })}</tbody>
      </table>
    </div>
    <p>{t('Browser timing includes display and input delays. Compare like conditions. This task cannot determine fitness or recovery.')}</p>
  </>
}
