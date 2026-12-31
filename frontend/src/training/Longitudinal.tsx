import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Download, History } from 'lucide-react'
import { Modal, Problem } from '../components/UI'
import { loadSession } from '../services/api'
import { compareContext, historyCsv, sameSeries, summarize, type HistoryRow } from '../services/history'
import { sourceLabel } from '../services/review'
import { reports, taskInputs } from '../services/training'
import { download, numeric } from '../services/telemetry'
import type { Summary } from '../types'

export function Longitudinal({ selection, close }: { selection: Summary[]; close: () => void }) {
  const { t } = useTranslation()
  const [rows] = useState(() => selection.slice().sort((a, b) => a.started - b.started))
  const [progress, setProgress] = useState(0)
  const [history, setHistory] = useState<HistoryRow[]>([])
  const [problem, setProblem] = useState<string | null>(null)
  const [at, select] = useState(0)
  const current = history[at]
  const c = current?.conditions

  useEffect(() => {
    if (!sameSeries(rows)) return
    let cancelled = false
    async function load() {
      const next = []
      for (const row of rows) {
        const session = await loadSession(row)
        if (cancelled) return
        if (!sameSeries([rows[0], session])) throw Error('edit_conflict')
        next.push(summarize(session))
        setProgress(next.length)
      }
      setHistory(next)
    }
    void load().catch(e => { if (!cancelled) setProblem(e.message) })
    return () => { cancelled = true }
  }, [rows])

  function task(value: HistoryRow['baseline']) {
    return value ? value.correct + '/12 · ' + (value.medianMs == null ? '—' : numeric(value.medianMs, 1, 0) + ' ms') : '—'
  }
  return <Modal guide="history" title={t('Training history')} large close={close}>
    <Problem code={problem} />
    {!sameSeries(rows) ? <p className="notice warn">{t('Select at least two sessions with the same subject code, study and source.')}</p> :
      !current ? !problem && <p role="status">{t('Loading…')} {progress} / {rows.length}</p> : <>
        <div className="row wrap between">
          <h3 className="row"><History />{rows[0].details?.subject} · {rows[0].details?.study || '—'} · {t(sourceLabel[rows[0].source])}</h3>
          <button onClick={() => download(historyCsv(history), 'ROBD2_history.csv')}><Download />{t('Export summary CSV')}</button>
        </div>
        <p>{t('Compare each row with the earliest selected session. Check conditions before comparing times. Symptoms may vary. No ranking or readiness score.')}</p>
        <div className="table-wrap history-table" role="region" tabIndex={0} aria-label={t('Training history')}>
          <table>
            <thead><tr><th>UTC</th><th>{t('First report')}</th><th>{t('Cue to report')} (s)</th>
              <th>{t('Report to action')} (s)</th><th>{t('Baseline')}</th><th>{t('Follow-up')}</th>
              <th>{t('Review flags')}</th></tr></thead>
            <tbody>{history.map((row, i) => {
              const flags = compareContext(history[0], row)
              const { report, cueToReportMs, reportToActionMs } = row.timing
              return <tr key={i} className={at === i ? 'chosen' : ''}>
                <td><button aria-pressed={at === i} className="plain link" onClick={() => select(i)}>
                  {i + 1} · {new Date(row.started).toISOString().slice(0, 16).replace('T', ' ')}</button></td>
                <td>{t(reports[report])}</td>
                <td>{cueToReportMs == null ? '—' : numeric(cueToReportMs / 1000, 3, 0)}</td>
                <td>{reportToActionMs == null ? '—' : numeric(reportToActionMs / 1000, 3, 0)}</td>
                <td>{task(row.baseline)}</td><td>{task(row.followup)}</td>
                <td><span className={'badge' + (flags.length ? ' demo' : '')}>{flags.length}</span></td>
              </tr>
            })}</tbody>
          </table>
        </div>
        <p>{t('Open a date to review context. Task values show correct answers and median correct time for the first baseline and first subsequent follow-up.')}</p>
        <section className="stack history-detail">
          <h3>#{at + 1} · {new Date(current.started).toISOString()}</h3>
          <div className="row wrap">{compareContext(history[0], current).map(flag =>
            <span className="badge demo" key={flag}>{t(flag)}</span>)}</div>
          <dl className="study-grid">
            <div><dt>{t('Profile at start')}</dt><dd>{current.plan ? current.plan.name +
              (current.plan.revisionNo ? ' v' + current.plan.revisionNo : '') : '—'}</dd></div>
            <div><dt>{t('Procedure and revision')}</dt><dd>{c?.protocol || '—'}</dd></div>
            <div><dt>{t('Task')} · {t('Workload')}</dt><dd>{c?.task || '—'} · {c?.workload || '—'}</dd></div>
            <div><dt>{t('Baseline observation')}</dt><dd>{c?.baseline || '—'}</dd></div>
            <div><dt>{t('Site elevation')}</dt><dd>{numeric(c?.elevation, 2, 0)} m</dd></div>
            <div><dt>{t('Station pressure')}</dt><dd>{numeric(c?.pressure, 2, 0)} hPa · {c?.pressureSource || '—'}
              {c?.pressureAt ? ' · ' + new Date(c.pressureAt).toISOString() : ''}</dd></div>
            <div><dt>{t('Input')}</dt><dd>{current.baseline ? t(taskInputs[current.baseline.input]) : '—'}
              {' → '}{current.followup ? t(taskInputs[current.followup.input]) : '—'}</dd></div>
            <div><dt>{t('Reported symptoms in order')}</dt><dd>{current.symptoms.join(' → ') || '—'}</dd></div>
          </dl>
        </section>
        <p>{t('Summary CSV excludes codes and free text. Store exports securely.')}</p>
      </>}
  </Modal>
}
