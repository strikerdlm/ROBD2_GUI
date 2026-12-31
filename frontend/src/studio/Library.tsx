import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Archive, Copy, Download, FileUp, Printer, RotateCcw, Save, Trash2 } from 'lucide-react'
import type { Plan, Readback } from '../types'
import { displayUnits, drafts, forgetVersion, library, loadDraft, parsePlan, profile, verification, type LibraryItem } from '../services/programs'
import { duration } from '../services/telemetry'
import { exportPlan, exportReadback } from './format'
import { Modal, Problem } from '../components/UI'

export function Destination({ plan, initial, apply, close }: {
  plan: Plan; initial: number; apply: (plan: Plan) => void; close: () => void
}) {
  const { t } = useTranslation()
  const [target, setTarget] = useState(() => loadDraft(initial))
  const [problem, setProblem] = useState<string | null>(null)
  const { plan: current, raw, invalid } = target
  const { slot } = current
  const replacing = !!(current.name || current.steps.length)
  function confirm() {
    if (loadDraft(slot).raw !== raw) { setProblem('draft_changed'); return }
    apply({ ...plan, slot, revisionNo: undefined })
  }
  return <Modal guide="versions" title={t('Copy to draft')} close={close}>
    <div className="stack">
      <h3>{plan.name} · {plan.steps.length} {t('steps')} · {duration(profile(plan).seconds)}</h3>
      <p>{plan.title}</p>
      <label>{t('Destination slot')}
        <select value={slot} onChange={e => { setTarget(loadDraft(+e.target.value)); setProblem(null) }}>
          {Array.from({ length: 20 }, (_, i) => <option key={i}>{i + 1}</option>)}
        </select>
      </label>
      <Problem code={invalid ? 'profile_import' : problem} />
      {replacing && <div className="notice warn">{t('Replace the local draft? Saved versions are kept.')} · {current.name}</div>}
      <p>{t('This changes only the browser draft. No program is sent to the instrument.')}</p>
      <div className="row end wrap">
        <button onClick={close}>{t('Cancel')}</button>
        <button className="primary" disabled={invalid || !!problem} onClick={confirm}>
          <Copy />{t(replacing ? 'Replace draft' : 'Create draft')}</button>
      </div>
    </div>
  </Modal>
}

export function Library({ plan, copy, version, open }: {
  plan: Plan; copy: (p: Plan) => void; version: () => void; open: (slot: number) => void
}) {
  const { t } = useTranslation()
  const [filter, setFilter] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<LibraryItem | null>(null)
  const entries: LibraryItem[] = [...drafts().map(p => ({ plan: p, id: String(p.slot), savedAt: 0 })), ...library()]
  const shown = entries.filter(({ plan }) => [plan.name, plan.title, '#' + plan.slot].join(' ')
    .toLocaleLowerCase().includes(filter.trim().toLocaleLowerCase()))

  async function importFile(file: File) {
    setProblem(null)
    try {
      if (file.size > 128 * 1024) throw Error()
      const json = JSON.parse(await file.text())
      if (json.schema && json.schema !== 'robd2.profile/2') throw Error()
      const plan = parsePlan(json.schema ? json.plan : json)
      if (plan.example) throw Error()
      copy(plan)
    } catch { setProblem('profile_import') }
  }
  return <section className="card panel stack">
    <div className="row wrap between">
      <h2 className="row"><Archive />{t('Profile library')}</h2>
      <div className="row wrap">
        <label className="file-select"><FileUp />{t('Import draft')}
          <input type="file" accept=".json" aria-label={t('Import draft')} onChange={e => {
            const file = e.currentTarget.files?.[0]
            e.currentTarget.value = ''
            if (file) void importFile(file)
          }} />
        </label>
        <button disabled={!plan.steps.length} onClick={() => exportPlan(plan)}><Download />{t('Export draft')}</button>
        <button disabled={!plan.steps.length} className="primary" onClick={version}><Save />{t('Save version')} · #{plan.slot}</button>
      </div>
    </div>
    <Problem code={problem} />
    <p>{t('Drafts and versions stay in this browser, outside the encrypted recording store. Use coded titles and export a copy before clearing browser data.')}</p>
    <label>{t('Search profiles')}<input type="search" value={filter} onChange={e => setFilter(e.target.value)} /></label>
    {!shown.length && <p>{t('No profiles found.')}</p>}
    <div className="studio-library">
      {shown.map(({ plan: p, id, savedAt, original }) => <article key={id}>
        <div className="row between wrap">
          <b>#{p.slot} · {p.name}</b>
          <span className="badge">{!savedAt ? t('Local draft') : t('Version') + ' ' + p.revisionNo}</span>
        </div>
        <h3>{p.title || p.name}</h3>
        <p>{p.steps.length} {t('steps')} · {duration(profile(p).seconds)} · {p.mode === 'unknown' ? t('Mode unconfirmed') : p.mode}</p>
        {!!savedAt && <p>{new Date(savedAt).toISOString().slice(0, 19).replace('T', ' ')} UTC</p>}
        {original?.evidence && <details className="fold">
          <summary>{t('Archived readback')}</summary>
          <p>{original.identity} · {new Date(original.ts).toISOString()}</p>
          <p>{t('Panel settings')} · {original.evidence.panel.hold}, ft/{original.evidence.panel.rate}</p>
          <p>{t('Serial readback')} · {original.evidence.wire.hold}, ft/{original.evidence.wire.rate}</p>
          <p>{original.evidence.reference} · {new Date(original.evidence.confirmedAt).toISOString()}</p>
          <p>{t('Local history only. Make a new idle read to verify the current device.')}</p>
          <button onClick={() => exportReadback(original)}><Download />{t('Export readback')}</button>
        </details>}
        <div className="row wrap">
          <button onClick={() => savedAt ? copy(p) : open(p.slot)}>{savedAt ? <RotateCcw /> : <Archive />}{t(savedAt ? 'Restore copy' : 'Open draft')}</button>
          {!savedAt && <button onClick={() => copy(p)}><Copy />{t('Duplicate')}</button>}
          <button className="icon" aria-label={t('Export draft') + ' ' + p.name} onClick={() => exportPlan(p)}><Download /></button>
          {!!savedAt && <button className="icon" aria-label={t('Delete version') + ' ' + p.revisionNo}
            onClick={() => setDeleting({ id, savedAt, plan: p })}><Trash2 /></button>}
        </div>
      </article>)}
    </div>
    {deleting && <Modal guide="versions" title={t('Delete version')} close={() => setDeleting(null)}>
      <p>#{deleting.plan.slot} · {deleting.plan.name} v{deleting.plan.revisionNo}</p>
      <p>{t('Delete this local version and any archived readback? Drafts and saved sessions are kept.')}</p>
      <div className="row wrap end">
        <button onClick={() => setDeleting(null)}>{t('Cancel')}</button>
        <button className="destructive" onClick={() => {
          try { forgetVersion(deleting.id) } catch { setProblem('storage_error') }
          setDeleting(null)
        }}>{t('Delete version')}</button>
      </div>
    </Modal>}
  </section>
}

export function WorksheetButton({ plan, open }: { plan: Plan; open: () => void }) {
  const { t } = useTranslation()
  return <button disabled={!plan.steps.length} onClick={open}><Printer />{t('Worksheet')}</button>
}

export function WorksheetStatus({ plan, scan }: { plan: Plan; scan?: Readback | null }) {
  const { t } = useTranslation()
  const u = displayUnits(plan)
  const other = scan?.slot === plan.slot ? scan : null
  return <>
    <p>{t('Worksheet units')} · HLD {u.hold} · CHG ft/{u.rate} · {t(verification(plan, other))}</p>
    {other && <>
      <p>{t('Readback')} · {other.name} · {new Date(other.ts).toISOString()} · {other.identity || '—'}</p>
      {other.evidence && <p>{t('Panel settings')} · HLD {other.evidence.panel.hold} · CHG ft/{other.evidence.panel.rate}
        {' · '}{t('Serial readback')} · HLD {other.evidence.wire.hold} · CHG ft/{other.evidence.wire.rate}
        {' · '}{other.evidence.reference}</p>}
    </>}
  </>
}
