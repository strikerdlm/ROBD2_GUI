import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ArchiveRestore, CheckCheck, ExternalLink, HardDrive, LockKeyhole, RefreshCw, ShieldCheck } from 'lucide-react'
import { api, bridge } from '../services/api'
import { numeric } from '../services/telemetry'
import { checkUpdates, currentVersion, releaseHome } from '../services/updates'
import { Heading, Modal, Problem } from '../components/UI'
import type { Monitor } from '../types'

interface Backup { id: string; ts: number; bytes: number }
interface Status {
  protection: 'DPAPI' | 'local'
  cipher: string
  pending: boolean
  failed: boolean
  backups: Backup[]
}

function Backups({ monitor }: { monitor: Monitor }) {
  const { t } = useTranslation()
  const [status, setStatus] = useState<Status | null>(null)
  const [busy, setBusy] = useState(false)
  const [chosen, setChosen] = useState<Backup | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<{ count: number } | { sessions: number; maintenance: number } | null>(null)
  const refresh = useCallback(async () => {
    try { setStatus(await api<Status>('storage')) }
    catch (e) { setError((e as Error).message) }
  }, [])
  useEffect(() => {
    const id = setTimeout(refresh, 0)
    return () => clearTimeout(id)
  }, [refresh])
  useEffect(() => {
    if (!status?.pending) return
    const id = setTimeout(refresh, 800)
    return () => clearTimeout(id)
  }, [status, refresh])

  async function command(name: 'backup' | 'restore' | 'check') {
    setBusy(true)
    setResult(null)
    setError(null)
    try {
      const data = await api<{ sessions: number; maintenance: number; count: number }>(
        'storage/' + name, name === 'restore' ? { id: chosen!.id } : {}, 'POST', 120000)
      if (name !== 'backup') setResult(data)
      await refresh()
    } catch (e) { setError((e as Error).message) }
    finally { setBusy(false); setChosen(null) }
  }

  const blocked = busy || !!monitor.recording
  return <section className="card stack panel">
    <div className="row between wrap"><h2 className="row"><LockKeyhole />{t('Encrypted recordings')}</h2>
      {status && <span className="badge green">SQLCipher · {status.cipher}</span>}
    </div>
    <p>{t(status?.protection === 'DPAPI'
      ? 'The Windows account protects the key. Recovery requires the original profile and key file.'
      : 'Keep the private key file with your protected OS account. Backups require that file.')}</p>
    <p>{t('The last five encrypted snapshots stay on this computer. Device sessions trigger backup when they end. Deleted records can remain in older snapshots.')}</p>
    <div className="row wrap">
      <button disabled={blocked} onClick={() => command('check')}><ShieldCheck />{t('Verify storage')}</button>
      <button className="primary" disabled={blocked || status?.pending} onClick={() => command('backup')}><HardDrive />{t('Back up now')}</button>
      <button className="icon" aria-label={t('Refresh')} disabled={busy} onClick={() => { setError(null); void refresh() }}><RefreshCw /></button>
    </div>
    <Problem code={error || (status?.failed ? 'backup_failed' : null)} />
    {result && <div className="notice success" role="status"><CheckCheck />{'count' in result
      ? t('Integrity and test write verified') + ' · ' + result.count + ' ' + t('sessions')
      : t('Restored') + ' · ' + t('Sessions') + ' ' + result.sessions + ' · ' + t('Maintenance') + ' ' + result.maintenance}</div>}
    {status?.pending && <p role="status">{t('Verifying backup…')}</p>}
    {status?.backups.map(item => <div className="row wrap between snapshot" key={item.id}>
      <div><b>{new Date(item.ts).toISOString().slice(0, 19).replace('T', ' ')} UTC</b>
        <p>{numeric(item.bytes / 1048576, 2)} MiB · {item.id}</p></div>
      <button disabled={blocked || !!monitor.port || status.pending} onClick={() => setChosen(item)}>
        <ArchiveRestore />{t('Recover')}</button>
    </div>)}
    {!status?.backups.length && <p>{t('No snapshots yet.')}</p>}
    {monitor.port && <p>{t('Disconnect the instrument before recovery.')}</p>}
    {chosen && <Modal guide="restore" title={t('Recover missing records?')} close={() => !busy && setChosen(null)}>
      <b>{new Date(chosen.ts).toISOString()}</b>
      <p>{t('This restores missing sessions and maintenance entries, including deleted ones. Existing records stay unchanged.')}</p>
      <div className="row end"><button disabled={busy} onClick={() => setChosen(null)}>{t('Cancel')}</button>
        <button className="primary" disabled={blocked || !!monitor.port} onClick={() => command('restore')}>{t('Recover')}</button>
      </div>
    </Modal>}
  </section>
}

export function Settings({ monitor }: { monitor: Monitor }) {
  const { t } = useTranslation()
  const [enabled, setEnabled] = useState(() => localStorage.getItem('updates') === 'yes')
  const [release, setRelease] = useState<string | null>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function check() {
    setBusy(true)
    setError(null)
    setRelease(undefined)
    try { setRelease(await checkUpdates()) }
    catch (e) { setError((e as Error).message) }
    finally { setBusy(false) }
  }
  return <>
    <Heading title={t('Data & settings')} description={t('Device data stays on this computer. Protect downloaded files separately.')} />
    <div className="columns">
      {bridge && <Backups monitor={monitor} />}
      <div className="stack">
        <section className="card panel stack">
          <h2>ROBD2 · {currentVersion}</h2>
          <p>{t('Update checks contact GitHub and include preview releases for this build. No recordings are sent. Updates are installed manually.')}</p>
          <label className="row"><input type="checkbox" checked={enabled} onChange={e => {
            setEnabled(e.target.checked)
            localStorage.setItem('updates', e.target.checked ? 'yes' : 'no')
          }} />{t('Check for updates when I open the dashboard')}</label>
          <div className="row wrap between">
            <button disabled={busy} onClick={check}><RefreshCw />{t(busy ? 'Checking…' : 'Check for updates')}</button>
            <a className="row" href={releaseHome} target="_blank" rel="noreferrer">{t('GitHub releases')}<ExternalLink /></a>
          </div>
          <Problem code={error} />
          {release !== undefined && <p role="status">{release ? t('Update available') + ' · ' + release : t('No newer release found.')}</p>}
        </section>
        <section className="card panel stack">
          <h2>{t('Privacy')}</h2>
          <p>{t('Demo recordings and local program drafts use unencrypted browser storage. Keep participant information out of these fields.')}</p>
          <p>{t('Video and flight log files stay in this browser tab. Leaving the session releases them. Shared displays hide names and notes.')}</p>
        </section>
      </div>
    </div>
  </>
}
