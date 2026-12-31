import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Braces, Cable, Download, Network } from 'lucide-react'
import { exportXdf, loadSession, loadTrace } from '../services/api'
import { researchDataset } from '../services/review'
import { download } from '../services/telemetry'
import { exportTrace } from '../services/trace'
import type { Session, Summary } from '../types'
import { Modal, Problem } from './UI'

export function DeviceExports({ session, close }: { session: Session; close: () => void }) {
  const { t } = useTranslation()
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  async function perform(type: 'xdf' | 'trace') {
    setBusy(true)
    setProblem(null)
    try {
      if (type === 'xdf') await exportXdf(session)
      else exportTrace(await loadTrace(session.id))
      close()
    } catch (e) { setBusy(false); setProblem((e as Error).message) }
  }
  return <Modal guide="device-export" title={t('Device exports')} close={() => { if (!busy) close() }}>
    <p>{t('Exports are unencrypted. Choose a secure destination and share only with permission.')}</p>
    <Problem code={problem} />
    <section className="stack">
      <h3 className="row"><Network />XDF</h3>
      <p>{t('All samples, timing, marker text and captured lab streams. Check clock offsets before interpreting alignment.')}</p>
      <button className="primary" disabled={busy} onClick={() => perform('xdf')}><Download />{t('Download XDF')}</button>
    </section>
    <section className="stack">
      <h3 className="row"><Cable />{t('Serial trace')}</h3>
      <p>{t('Command and response bytes can contain equipment identifiers. Open this JSON in the emulator to review parsing offline.')}</p>
      <button disabled={busy} onClick={() => perform('trace')}><Braces />{t('Download trace')}</button>
    </section>
  </Modal>
}

export function ResearchExport({ rows, close }: { rows: Summary[]; close: () => void }) {
  const { t } = useTranslation()
  const [full, setFull] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  async function save() {
    setBusy(true)
    setProblem(null)
    try {
      const sessions: Session[] = []
      for (const row of rows) sessions.push(await loadSession(row))
      download(JSON.stringify(researchDataset(sessions, full)), 'robd2_research_' + Date.now() + '.json', 'application/json')
      close()
    } catch (e) { setProblem((e as Error).message); setBusy(false) }
  }
  return <Modal guide="research" title={t('Research export')} close={() => { if (!busy) close() }}>
    <p>{t('ROBD2 samples, relative time, event types, units, study, subject codes and tags. These may still identify people. Lab streams are available separately in XDF.')}</p>
    <p>{t('Includes marked intervals and task summaries. Full exports also include profile evidence, training conditions, task trials and debrief entries.')}</p>
    <p>{t('Exports are unencrypted. Choose a secure destination and share only with permission.')}</p>
    <ul className="export-list">{rows.map(row => <li key={row.id}>{row.name} · {row.count} {t('samples')}</li>)}</ul>
    <label className="row"><input disabled={busy} type="checkbox" checked={full} onChange={e => setFull(e.target.checked)} />
      {t('Include names, timestamps, raw replies, device details, notes and marker text.')}</label>
    <Problem code={problem} />
    <button className="primary" onClick={save} disabled={busy}><Download />{t('Download JSON')} · {rows.length}</button>
  </Modal>
}
