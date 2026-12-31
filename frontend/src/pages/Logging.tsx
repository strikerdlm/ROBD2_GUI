import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, Braces, Cable, Database, Download, FlaskConical, Printer, RefreshCw, Trash2 } from 'lucide-react'
import { Longitudinal } from '../training/Longitudinal'
import { GuidedDebrief } from '../training/GuidedDebrief'
import { assess } from '../services/quality'
import { QualityPanel } from '../components/Quality'
import { SessionReport } from '../components/SessionReport'
import { bridge, deleteSession, listSessions, loadSession } from '../services/api'
import { download, duration, sampleCsv } from '../services/telemetry'
import { sourceLabel, timeline } from '../services/review'
import { example } from '../services/examples'
import { emulate } from '../services/trace'
import { Heading, Modal, Problem } from '../components/UI'
import { Samples } from '../components/Samples'
import { Replay } from '../components/Replay'
import { Debrief } from '../components/Debrief'
import { DeviceExports, ResearchExport } from '../components/Exports'
import { Trends, type Group } from '../components/Trends'
import { Statistics } from './Performance'
import type { Recording, Session, Summary } from '../types'

type Result = Awaited<ReturnType<typeof emulate>>

function TraceResult({ trace }: { trace: Result }) {
  const { t } = useTranslation()
  return <div className="card panel stack">
    <h2 className="row"><Cable />{t('Emulator')}</h2>
    <p>{trace.count} {t('frames')} · {trace.session?.count ?? 0} {t('samples')} · {trace.failures.length} {t('errors')}</p>
    {!!trace.failures.length && <details className="fold">
      <summary>{t('First 25 parse errors')}</summary>
      {trace.failures.slice(0, 25).map((item, i) =>
        <p key={i}>{new Date(item.ts).toISOString()} · {item.command} · {item.error}</p>)}
    </details>}
  </div>
}

function SessionDetail({ session, rows, trace, change, back, removed, guide }: {
  session: Session; rows: Summary[]; trace: Result | null; change: (s: Session) => void; back: () => void; removed: () => void; guide: () => void
}) {
  const [group, setGroup] = useState<Group>('Vital signs')
  const [confirm, setConfirm] = useState(false)
  const [exportsOpen, setExportsOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const { t } = useTranslation()
  const { name, source, started, samples, markers, status } = session
  const quality = useMemo(() => assess(samples), [samples])
  const line = useMemo(() => timeline(session), [session])
  const temporary = session.id.startsWith('example-') || source === 'emulator'
  function exportRows(rows = samples, rowMarkers = markers) {
    download(sampleCsv(rows, source, name, rowMarkers), [source, name, started].join('_') + '.csv')
  }
  return <>
    <div className="row wrap between detail-heading" data-guide-topic={samples.length ? undefined : 'review'}>
      <div className="row">
        <button className="icon" aria-label={t('Sessions')} title={t('Sessions')} onClick={back}><ArrowLeft /></button>
        <div>
          <h1 className="row wrap">{name}
            <span className={'badge' + (source === 'device' ? '' : ' demo')}>{t(sourceLabel[source])}</span>
          </h1>
          <p>{temporary ? t(source === 'demo' ? 'Synthetic example. Changes last only until you leave this view.' :
            'Offline emulator. No commands are sent. Changes last only until you leave this view.') :
            new Date(started).toISOString().slice(0, 19).replace('T', ' ') + ' UTC · ' + samples.length + ' ' + t('samples')}</p>
        </div>
      </div>
      <div className="row wrap">
        {!temporary && <button onClick={() => setConfirm(true)}><Trash2 />{t('Delete')}</button>}
        <button className="primary" onClick={guide}>{t('Guided debrief')}</button>
        <button onClick={() => window.print()}><Printer />{t('Print report')}</button>
        {source === 'device' && <button onClick={() => setExportsOpen(true)}><Database />{t('Device exports')}</button>}
        <button onClick={() => exportRows()}><Download />{t('Export CSV')}</button>
      </div>
    </div>
    {exportsOpen && <DeviceExports session={session} close={() => setExportsOpen(false)} />}
    {confirm && <Modal guide="sessions" title={t('Delete recording?')} close={() => !deleting && setConfirm(false)}>
      <Problem code={problem} />
      <p><strong>{name}</strong> · {samples.length} {t('samples')}</p>
      <p>{t('This removes the saved readings and markers. Export a copy first if you need them.')}</p>
      {source === 'device' && <p>{t('Lab streams, notes and serial frames are also removed. Encrypted backups keep their own copies until rotated.')}</p>}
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
    {source === 'emulator' && trace && <TraceResult trace={trace} />}
    {status === 'interrupted' && source !== 'emulator' &&
      <div className="notice danger">{t('Recording interrupted. Only committed samples are shown.')}</div>}
    {!!samples.length && <Replay {...{ session, line, rows, change }} />}
    <QualityPanel quality={quality} source={source} />
    <Debrief {...{ session, quality, line, change }} />
    <SessionReport session={session} quality={quality} />
    <details className="fold">
      <summary>{t('Explore trends')}</summary>
      <Trends history samples={samples} markers={markers} group={group} setGroup={setGroup} />
    </details>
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
  const [source, setSource] = useState('')
  const [status, setStatus] = useState('')
  const [selected, setSelected] = useState<string[]>([])
  const [history, setHistory] = useState(false)
  const [guided, setGuided] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [trace, setTrace] = useState<Result | null>(null)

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

  async function view(row: Summary | File, recall = false) {
    setLoading(true)
    setProblem(null)
    setTrace(null)
    try {
      if (row instanceof File) {
        const result = await emulate(row)
        setTrace(result)
        setDetail(result.session)
      } else {
        const saved = await loadSession(row)
        setGuided(recall)
        setDetail(saved)
      }
      window.scrollTo(0, 0)
    } catch (e) { setProblem((e as Error).message) }
    finally { setLoading(false) }
  }
  function back() {
    setTrace(null)
    setDetail(null)
    window.scrollTo(0, 0)
  }

  function change(s: Session) {
    setDetail(s)
    setRows(rows.map(row => row.id === s.id ? { ...row, details: s.details } : row))
  }
  if (detail && guided) return <GuidedDebrief session={detail} close={() => setGuided(false)} change={change} />
  if (detail) return <SessionDetail session={detail} rows={rows} trace={trace} back={back}
    change={change} guide={() => setGuided(true)}
    removed={() => {
      setRows(rows.filter(row => row.id !== detail.id))
      setSelected(selected.filter(id => id !== detail.id))
      back()
    }} />
  const filtered = rows.filter(s => (!source || s.source === source) && (!status || s.status === status) &&
    [s.name, s.details?.study, s.details?.subject, s.details?.tags, s.port].join(' ')
      .toLocaleLowerCase().includes(filter.trim().toLocaleLowerCase()))
  const chosen = rows.filter(row => selected.includes(row.id))
  return <>
    <Heading title={t('Sessions')} description={t('Device recordings stay on the workstation. Demo recordings stay in this browser.')}>
      <div className="row wrap">
        <button disabled={loading} onClick={() => { setLoading(true); setRevision(revision + 1) }}>
          <RefreshCw />{t('Refresh')}</button>
        {bridge && <label className="file-select"><Cable />{t('Open trace')}
          <input aria-label={t('Open trace')} type="file" accept=".json" disabled={loading} onChange={e => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (file) void view(file)
          }} />
        </label>}
        <button className="primary" disabled={loading} onClick={() => { setTrace(null); setDetail(example()); window.scrollTo(0, 0) }}>
          <FlaskConical />{t('Explore replay')}</button>
      </div>
    </Heading>
    <Problem code={problem} />
    {trace && <TraceResult trace={trace} />}
    {!!rows.length && <section className="row wrap end-align filters">
      <label className="grow">{t('Search sessions')}<input type="search" placeholder={t('Name, study, code, tag or port')}
        value={filter} onChange={e => setFilter(e.target.value)} /></label>
      <label>{t('Source')}<select value={source} onChange={e => setSource(e.target.value)}>
        <option value="">{t('All sources')}</option>
        <option value="device">{t('Serial device')}</option>
        <option value="demo">{t('Demo mode')}</option>
      </select></label>
      <label>{t('Status')}<select value={status} onChange={e => setStatus(e.target.value)}>
        <option value="">{t('All statuses')}</option>
        <option value="complete">{t('Complete')}</option>
        <option value="interrupted">{t('Interrupted')}</option>
      </select></label>
      <button disabled={chosen.length < 2 || loading} onClick={() => setHistory(true)}>
        {t('Training history')} · {chosen.length}</button>
      <button disabled={!chosen.length || loading} onClick={() => setExporting(true)}>
        <Braces />{t('Research export')} · {chosen.length}</button>
    </section>}
    {history && <Longitudinal selection={chosen} close={() => setHistory(false)} />}
    {exporting && <ResearchExport rows={chosen} close={() => setExporting(false)} />}
    {!filtered.length ? <section className="card empty stack">
      <Database size={36} /><h2>{t(loading ? 'Loading…' : rows.length ? 'No matches' : 'No saved sessions')}</h2>
      <a href="#monitor">{t('Live monitor')}</a>
    </section> : <section className="card table-wrap">
      <table>
        <thead><tr>
          <th><input type="checkbox" aria-label={t('Select visible sessions')}
            checked={filtered.every(row => selected.includes(row.id))}
            onChange={e => setSelected(e.target.checked
              ? [...new Set([...selected, ...filtered.map(s => s.id)])] : selected.filter(id => !filtered.some(s => s.id === id)))} /></th>
          {['Session name', 'Study', 'Subject code', 'Source', 'Start (UTC)', 'Duration', 'Samples', 'Status', 'Review'].map(k => <th key={k}>{t(k)}</th>)}
        </tr></thead>
        <tbody>{filtered.map(s => <tr key={s.id}>
          <td><input type="checkbox" aria-label={t('Select session') + ' ' + s.name} checked={selected.includes(s.id)}
            onChange={e => setSelected(e.target.checked ? [...selected, s.id] : selected.filter(id => id !== s.id))} /></td>
          <td><button className="link plain" disabled={loading} onClick={() => view(s)}>{s.name}</button>
            {s.details?.tags && <p>{s.details.tags}</p>}</td>
          <td>{s.details?.study || '—'}</td><td>{s.details?.subject || '—'}</td>
          <td>{s.port ?? t(sourceLabel[s.source])}</td>
          <td>{new Date(s.started).toISOString().slice(0, 19).replace('T', ' ')}</td>
          <td>{duration(((s.ended ?? s.started) - s.started) / 1000)}</td>
          <td>{s.count}</td><td>{t(s.status === 'complete' ? 'Complete' : 'Interrupted')}</td>
          <td><button className="plain link" disabled={loading} onClick={() => view(s, true)}>{t('Guided debrief')}</button></td>
        </tr>)}</tbody>
      </table>
    </section>}
  </>
}
