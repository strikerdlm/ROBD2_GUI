import { Activity, Download } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { breakCsv, type Quality } from '../services/quality'
import { download, numeric } from '../services/telemetry'
import type { Source } from '../types'

export function QualityFigures({ quality }: { quality: Quality }) {
  const { t } = useTranslation()
  const { breaks, longest, paired, count } = quality
  return <dl className="figures">
    <div><dt>{t('Samples')}</dt><dd>{count}</dd></div>
    <div><dt>{t('Timing breaks')}</dt><dd className={breaks.length ? 'attention' : ''}>{count > 1 ? breaks.length : '—'}</dd></div>
    <div><dt>{t('Longest interval')}</dt><dd>{longest == null ? '—' : numeric(longest / 1000, 3, 0) + ' s'}</dd></div>
    <div><dt>{t('Oximeter pairs')}</dt><dd>{paired} / {count}</dd></div>
  </dl>
}

export function QualityPanel({ quality, source }: { quality: Quality; source: Source }) {
  const { t } = useTranslation()
  const { breaks } = quality
  if (!quality.count) return null
  return <section className="card panel stack quality">
    <div className="row between wrap">
      <h2 className="row"><Activity />{t('Acquisition quality')}</h2>
      {!!breaks.length && <button className="plain link" onClick={() =>
        download(breakCsv(quality, source), 'robd2_' + source + '_intervals_' + breaks[0].before.ts + '.csv')}>
        <Download />{t('Export breaks')}</button>}
    </div>
    <QualityFigures quality={quality} />
    <p>{t('Breaks flag intervals over 3.5 s, sequence jumps or repeated or reversed timestamps. Pairs have both pulse and SpO₂ readings.')}</p>
    {!!breaks.length && <details>
      <summary>{t('Review timing breaks')}</summary>
      <div className="table-wrap" tabIndex={0} role="region" aria-label={t('Review timing breaks')}>
        <table>
          <thead><tr>
            {['Sequence', 'Start (UTC)', 'Interval', 'Reason'].map(label => <th key={label}>{t(label)}</th>)}
          </tr></thead>
          <tbody>{breaks.slice(0, 10).map(({ before, after, reason }) => <tr key={before.seq}>
            <td>{before.seq} → {after.seq}</td>
            <td>{new Date(before.ts).toISOString().slice(0, 23).replace('T', ' ')}</td>
            <td>{numeric((after.ts - before.ts) / 1000, 3, 0)} s</td>
            <td>{t(reason)}</td>
          </tr>)}</tbody>
        </table>
      </div>
      {breaks.length > 10 && <p>{t('First 10 shown. Export breaks for the full list.')}</p>}
    </details>}
  </section>
}
