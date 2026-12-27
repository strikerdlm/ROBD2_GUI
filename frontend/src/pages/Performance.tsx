import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Heading } from '../components/UI'
import type { Metric, Sample, Source } from '../types'
import { assess } from '../services/quality'
import { QualityPanel } from '../components/Quality'
import { display, metrics, stats } from '../services/telemetry'

const channels = ['spo2', 'pulse', 'o2', 'pressure', 'altitude'] as const

export function Statistics({ samples }: { samples: Sample[] }) {
  const { t } = useTranslation()
  const [selected, setSelected] = useState<Metric>('o2')
  const summary = channels.map(key => ({ key, data: stats(samples, key) }))
  const data = summary.find(row => row.key === selected)?.data
  const { label, unit, color } = metrics[selected]

  return <>
    <section className="card samples">
      <header><h2>{t('Summary statistics')}</h2></header>
      <div className="table-wrap">
        <table>
          <thead><tr>
            {['Signal', 'Valid', 'Minimum', 'Mean', 'Maximum', 'Std. dev.', 'CV'].map(text => <th key={text}>{t(text)}</th>)}
          </tr></thead>
          <tbody>{summary.map(({ key, data }) => <tr key={key}>
            <td><button className="plain link" onClick={() => setSelected(key)}>
              {t(metrics[key].label)} ({metrics[key].unit})</button></td>
            <td>{data?.count ?? 0} / {samples.length}</td>
            <td>{display(data?.min, key)}</td><td>{data?.mean.toFixed(2) ?? '—'}</td>
            <td>{display(data?.max, key)}</td><td>{data?.std.toFixed(2) ?? '—'}</td>
            <td>{data?.cv != null ? data.cv.toFixed(2) + '%' : '—'}</td>
          </tr>)}</tbody>
        </table>
      </div>
    </section>
    <section className="card stack panel">
      <div className="row between wrap">
        <h2>{t('Distribution')}</h2>
        <select className="fit" aria-label={t('Signal')} value={selected} onChange={e => setSelected(e.target.value as Metric)}>
          {channels.map(k => <option key={k} value={k}>{t(metrics[k].label)}</option>)}
        </select>
      </div>
      {data ? <>
        <div className="histogram" role="img" aria-label={t(label) + ' · ' + data.bins.join(', ')}>
          {data.bins.map((count, i) => {
            const step = (data.max - data.min) / data.bins.length
            const range = (data.min + i * step).toFixed(2) + '–' + (data.min + (i + 1) * step).toFixed(2)
            return <span key={i} title={range + ' ' + unit + ' · ' + count}
              style={{ height: count / Math.max(...data.bins) * 100 + '%', background: color }}><b>{count}</b></span>
          })}
        </div>
        <div className="row between"><span>{data.min} {unit}</span><span>{data.max} {unit}</span></div>
        <div className="row wrap between">
          <span>Q1 · {data.q1.toFixed(2)}</span><b>{t('Median')} · {data.median.toFixed(2)} {unit}</b>
          <span>Q3 · {data.q3.toFixed(2)}</span>
        </div>
        <p>{t('Counts per equal-width bin. Statistics exclude missing readings and use the population standard deviation.')}</p>
      </> : <p>{t('No samples yet')}</p>}
    </section>
  </>
}

export function Performance({ samples, source }: { samples: Sample[]; source: Source }) {
  const { t } = useTranslation()
  return <>
    <Heading title={t('Analytics')} description={t('Live buffer') + ' · ' + samples.length + ' ' + t('samples')} />
    <QualityPanel quality={assess(samples)} source={source} />
    <Statistics samples={samples} />
  </>
}
