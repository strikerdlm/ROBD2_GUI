import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, Database, Download, Flag, Printer, RefreshCw, Trash2 } from 'lucide-react'
import { assess } from '../services/quality'
import { QualityPanel } from '../components/Quality'
import { SessionReport } from '../components/SessionReport'
import { deleteSession, listSessions, loadSession } from '../services/api'
import { clock, download, duration, sampleCsv } from '../services/telemetry'
import { Heading, Modal, Problem } from '../components/UI'
import { Samples } from '../components/Samples'
import { Trends, type Group } from '../components/Trends'
import { Statistics } from './Performance'
import type { Recording, Session, Summary } from '../types'

function SessionDetail({ session, back, removed }: { session: Session; back: () => void; removed: () => void }) {
  const [group, setGroup] = useState<Group>('Vital signs')
  const [confirm, setConfirm] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const { t } = useTranslation()
  const { name, source, started, samples, markers, status } = session
  const quality = useMemo(() => assess(samples), [samples])
  function exportRows(rows = samples) {
    download(sampleCsv(rows, source, name, markers), [source, name, started].join('_') + '.csv')
  }
  return <>
    <button className="plain link fit" onClick={back}><ArrowLeft />{t('Sessions')}</button>
    <Heading title={name} description={t(source === 'demo' ? 'Demo mode' : 'Serial device') +
      ' · ' + new Date(started).toISOString().slice(0, 19).replace('T', ' ') + ' UTC · ' + samples.length + ' ' + t('samples')}>
      <div className="row wrap">
        <button onClick={() => setConfirm(true)}><Trash2 />{t('Delete')}</button>
        <button onClick={() => window.print()}><Printer />{t('Print report')}</button>
        <button className="primary" onClick={() => exportRows()}><Download />{t('Export CSV')}</button>
      </div>
    </Heading>
    {confirm && <Modal title={t('Delete recording?')} close={() => !deleting && setConfirm(false)}>
      <Problem code={problem} />
      <p><strong>{name}</strong> · {samples.length} {t('samples')}</p>
      <p>{t('This removes the saved readings and markers. Export a copy first if you need them.')}</p>
      <div className="row end">
        <button disabled={deleting} onClick={() => setConfirm(false)}>{t('Cancel')}</button>
        <button className="destructive" disabled={deleting} onClick={async () => {
          setDeleting(true)
          try {
            await deleteSession(session)
            removed()
          } catch (e) {
            setDeleting(false)
            setProblem((e as Error).message)
          }
        }}>{t('Delete recording')}</button>
      </div>
    </Modal>}
    {status === 'interrupted' && <div className="notice danger">{t('Recording interrupted. Only committed samples are shown.')}</div>}
    <Trends history samples={samples} markers={markers} group={group} setGroup={setGroup} />
    <QualityPanel quality={quality} source={source} />
    <SessionReport session={session} quality={quality} />
    {!!markers.length && <section className="card panel stack">
      <h2 className="row"><Flag />{t('Markers')}</h2>
      {markers.map((m, i) => <p key={i}>{clock(m.ts)} UTC · {m.label}</p>)}
    </section>}
    <Samples samples={samples} markers={markers} onExport={exportRows} />
    <Statistics samples={samples} />
  </>
}

export function Sessions({ recording }: { recording: Recording | null }) {
  const { t } = useTranslation()
  const [rows, setRows] = useState<Summary[]>([])
  const [detail, setDetail] = useState<Session | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [revision, setRevision] = useState(0)
  const [filter, setFilter] = useState('')

  useEffect(() => {
    let cancelled = false
    listSessions().then(list => {
      if (!cancelled) {
        setRows(list.filter(row => row.status !== 'recording'))
        setProblem(null)
      }
    }).catch(e => { if (!cancelled) setProblem(e.message) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [recording?.id, revision])

  async function view(row: Summary) {
    setLoading(true)
    setProblem(null)
    try {
      setDetail(await loadSession(row))
      window.scrollTo(0, 0)
    } catch (e) { setProblem((e as Error).message) }
    finally { setLoading(false) }
  }

  if (detail) return <SessionDetail session={detail} back={() => setDetail(null)} removed={() => {
    setRows(rows.filter(row => row.id !== detail.id))
    setDetail(null)
  }} />
  const filtered = rows.filter(s => s.name.toLowerCase().includes(filter.toLowerCase()))
  return <>
    <Heading title={t('Sessions')} description={t('Device recordings stay on the workstation. Demo recordings stay in this browser.')}>
      <button disabled={loading} onClick={() => { setLoading(true); setRevision(revision + 1) }}><RefreshCw />{t('Refresh')}</button>
    </Heading>
    <Problem code={problem} />
    {rows.length > 0 && <input type="search" aria-label={t('Search sessions')} placeholder={t('Search sessions')}
      value={filter} onChange={e => setFilter(e.target.value)} />}
    {!filtered.length ? <section className="card empty stack">
      <Database size={36} /><h2>{t(loading ? 'Loading…' : filter ? 'No matches' : 'No saved sessions')}</h2>
      <a href="#monitor">{t('Live monitor')}</a>
    </section> : <section className="card table-wrap">
      <table>
        <thead><tr>{['Session name', 'Source', 'Start (UTC)', 'Duration', 'Samples', 'Status'].map(k => <th key={k}>{t(k)}</th>)}</tr></thead>
        <tbody>{filtered.map(s => <tr key={s.id}>
          <td><button className="link plain" disabled={loading} onClick={() => view(s)}>{s.name}</button></td>
          <td>{s.port ?? t('Demo mode')}</td>
          <td>{new Date(s.started).toISOString().slice(0, 19).replace('T', ' ')}</td>
          <td>{duration(((s.ended ?? s.started) - s.started) / 1000)}</td>
          <td>{s.count}</td><td>{t(s.status === 'complete' ? 'Complete' : 'Interrupted')}</td>
        </tr>)}</tbody>
      </table>
    </section>}
  </>
}
