import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowRight, ChevronLeft, ChevronRight, Download, Flag } from 'lucide-react'
import type { Marker, Sample } from '../types'
import { clock, display, duration, metrics } from '../services/telemetry'
import { eventLabel, quickEvents } from '../services/review'
import { Modal } from './UI'

type Props = { samples: Sample[]; markers?: Marker[]; onExport: (rows: Sample[], markers: Marker[]) => void }

function Rows({ samples, markers = [], full = false }: Omit<Props, 'onExport'> & { full?: boolean }) {
  const { t } = useTranslation()
  return <div className={full ? "table-wrap" : "table-wrap recent"} tabIndex={0} role="region"
    aria-label={t(full ? 'Sample snapshot' : 'Recent samples')}>
    <table>
      <thead><tr>
        <th>{t('Time')} (UTC)</th>
        {(['spo2', 'pulse', 'o2', 'pressure', 'altitude'] as const).map(key =>
          <th key={key}>{t(metrics[key].label)} <span>({metrics[key].unit})</span></th>)}
        <th>{t('Program')}</th>
        {full && <>
          <th>{t('Target')} (ft)</th><th>{t('Elapsed')}</th><th>{t('Remaining')}</th>
          <th>{t('Device time')}</th><th>{t('Markers')}</th>
        </>}
      </tr></thead>
      <tbody>
        {samples.map(s => {
          const notes = markers.filter(m => m.seq === s.seq).map(m =>
            m.kind && m.kind in quickEvents ? t(eventLabel(m)) : m.label).join(', ')
          return <tr key={s.seq}>
            <td>{clock(s.ts)} {notes && <Flag size={14} aria-label={notes} />}</td>
            <td>{display(s.spo2, 'spo2')}</td><td>{display(s.pulse, 'pulse')}</td>
            <td>{display(s.o2, 'o2')}</td><td>{display(s.pressure, 'pressure')}</td>
            <td>{display(s.altitude, 'altitude')}</td><td>{s.program ? String(s.program).padStart(2, '0') : '—'}</td>
            {full && <><td>{display(s.target, 'target')}</td><td>{duration(s.elapsed)}</td>
              <td>{duration(s.remaining)}</td><td>{s.deviceTime}</td><td>{notes || '—'}</td></>}
          </tr>
        })}
      </tbody>
    </table>
  </div>
}

export function Samples({ samples, markers, onExport }: Props) {
  const { t } = useTranslation()
  const [snapshot, setSnapshot] = useState<{ rows: Sample[]; markers: Marker[] } | null>(null)
  const [page, setPage] = useState(0)
  const pages = Math.ceil((snapshot?.rows.length ?? 0) / 25)
  return <section className="card samples">
    <header className="row between">
      <h2>{t('Recent samples')}</h2>
      <button className="plain link" disabled={!samples.length} onClick={() => {
        setPage(0)
        setSnapshot({ rows: [...samples].reverse(), markers: [...(markers ?? [])] })
      }}>{t('View all')} <ArrowRight size={16} /></button>
    </header>
    <Rows samples={samples.slice(-5).reverse()} markers={markers} />
    {snapshot && <Modal guide="samples" large title={t('Sample snapshot')} close={() => setSnapshot(null)}>
      <div className="row wrap between">
        <p>{snapshot.rows.length} {t('samples')} · {t('Newest first')}</p>
        <button onClick={() => onExport([...snapshot.rows].reverse(), snapshot.markers)}><Download />{t('Export CSV')}</button>
      </div>
      <Rows key={page} samples={snapshot.rows.slice(page * 25, page * 25 + 25)} markers={snapshot.markers} full />
      <div className="row pagination">
        <button className="icon" aria-label={t('Previous page')} disabled={!page} onClick={() => setPage(page - 1)}><ChevronLeft /></button>
        <span role="status" aria-atomic="true">
          {page + 1} / {pages} · {page * 25 + 1}–{Math.min(snapshot.rows.length, (page + 1) * 25)}
        </span>
        <button className="icon" aria-label={t('Next page')} disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}><ChevronRight /></button>
      </div>
    </Modal>}
  </section>
}
