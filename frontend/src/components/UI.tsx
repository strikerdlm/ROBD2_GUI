import { useEffect, useRef, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { quietGuide } from '../guide/quiet'
import { GuideButton } from '../guide/GuideButton'
import type { Topic } from '../guide/catalog'
import { AlertTriangle, X } from 'lucide-react'

export function Modal({ title, guide, children, close, large = false }: {
  title: string; guide: Topic; children: ReactNode; close: () => void; large?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const { t } = useTranslation()
  useEffect(() => {
    const dialog = ref.current!
    quietGuide()
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return <dialog ref={ref} aria-label={title} className={large ? 'large' : ''}
    onCancel={e => { e.preventDefault(); close() }}
    onClick={e => { if (e.target === e.currentTarget) close() }}>
    <div className="dialog-body stack">
      <header className="row between"><h2>{title}</h2>
        <div className="row guide-actions">
          <GuideButton topic={guide} />
          <button className="icon" aria-label={t('Close')} onClick={close}><X /></button>
        </div>
      </header>
      {children}
    </div>
  </dialog>
}

export function Heading({ title, description, children }: {
  title: string; description: string; children?: ReactNode
}) {
  return <div className="page-heading row between wrap">
    <div><h1>{title}</h1><p>{description}</p></div>{children}
  </div>
}

const messages: Record<string, string> = {
  profile_import: 'Use a valid ROBD2 profile JSON up to 128 KiB. Check the slot and limits.',
  draft_changed: 'The draft changed in another tab. Reload before editing.',
  read_changed: 'The readback changed or is incomplete. Start a new read.',
  identity_required: 'Check the instrument identity, then read the program again.',
  sensor_mismatch: 'Check the sensor channel, format and units.',
  unsupported_mode: 'This mode is unavailable for the identified firmware.',
  pressure_missing: 'Add the station pressure source and a valid measurement time.',
  task_limit: 'This recording already contains 40 tasks.',
  task_cancelled: 'Task interrupted. The incomplete run was discarded.',
  symptoms_invalid: 'Use up to 20 entries of 80 characters each.',
  bridge_offline: 'Local recorder unavailable. Check that the ROBD2 recorder is running.',
  unknown_port: 'Port unavailable. Refresh the list and try again.',
  link_lost: 'Serial connection lost. Check the cable and reconnect.',
  link_changed: 'The connection changed. Check the data source.',
  connection_failed: 'No complete reply. Check the device, cable and port permissions.',
  port_open_failed: 'Cannot open this port. Close other serial applications and check adapter permissions.',
  requires_idle: 'Configuration reads require an idle ROBD2.',
  invalid_reply: 'Unexpected reply. Verify the selected port and firmware.',
  invalid_clock: 'Invalid device clock. Check the instrument date and time.',
  ERR12: 'ERR12 · The device does not recognize this command.',
  ERR98: 'ERR98 · This query is unavailable while the system is running.',
  already_connected: 'Another device is already connected.',
  already_recording: 'Stop the current recording first.',
  session_changed: 'This session is no longer recording.',
  session_missing: 'Session unavailable.',
  stale: 'Waiting for a fresh sample.',
  storage_error: 'Storage unavailable. Check disk space and access.',
  unsupported_query: 'Only listed read commands are supported.',
  busy: 'Another operation is in progress.',
  backup_failed: 'Backup failed. Check storage and try again.',
  backup_missing: 'Snapshot unavailable. Refresh the list and try again.',
  integrity_failed: 'Storage verification failed. Preserve the data folder and check the most recent backup.',
  service_missing: 'Maintenance entry unavailable. Refresh the page.',
  edit_conflict: 'This review changed in another window. Reopen the session before editing.',
  lab_rescan: 'The stream list has expired. Search for streams again.',
  lab_unavailable: 'Lab streaming is unavailable. Check the network and the LSL installation.',
  popup_blocked: 'Allow pop-ups for the local dashboard to open a shared display.',
  no_signal: 'This channel has no recorded samples.',
  stream_large: 'This overlay exceeds 300,000 samples. Export XDF to review the full stream.',
  clock_reset: 'Timestamps run backwards. Alignment is unavailable for this recording.',
  no_trace: 'This recording has no serial trace.',
  invalid_trace: 'Choose a ROBD2 trace JSON with up to 50,000 frames and 24 MiB.',
  invalid_csv: 'Check the CSV headers, increasing time_s values and altitude_ft column. Limit the file to 100,000 rows and 12 MiB.',
  invalid_program: 'Unrecognized program format. Check the device firmware.',
  invalid_o2: 'Invalid oxygen reading. Check the instrument.',
  invalid_number: 'Invalid numeric reply. Check the instrument.',
  invalid_step: 'Invalid step data. Check the instrument.',
  invalid_request: 'Check the required fields and input limits.',
  update_failed: 'Cannot reach the GitHub releases page. Check the connection and try again later.',
}

export function Problem({ code }: { code: string | null }) {
  const { t } = useTranslation()
  if (!code) return null
  return <div className="notice danger" role="alert"><AlertTriangle />
    {messages[code] ? t(messages[code]) : t('Could not complete the request') + ' · ' + code}
  </div>
}
