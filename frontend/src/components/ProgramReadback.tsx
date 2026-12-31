import { valueText, exportReadback } from '../studio/format'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Archive, Cable, Copy, Download, FileCheck2, Pencil, TriangleAlert } from 'lucide-react'
import type { Monitor, Plan, ProgramMode, Readback, Step } from '../types'
import { api } from '../services/api'
import { checkDevice, rememberReadback } from '../services/monitor'
import { numeric } from '../services/telemetry'
import { alignSteps, displayed, displayUnits, examplePlan, hardwarePlan, saveVersion, verification } from '../services/programs'
import { ModeSelect, ReadUnits } from '../studio/Fields'
import { Profile } from './Profile'
import { Modal, Problem } from './UI'

function exampleRead(kind: string, known: boolean): Readback {
  const plan = examplePlan()
  const steps = plan.steps.map(({ mode, altitude, value }) => ({ mode, altitude, value: mode === 'HLD' ? value / 60 : value }))
  if (kind === 'changed') steps[3].value = 1
  if (kind === 'partial') steps.splice(3)
  return {
    id: 'example', identity: 'DEMO03', simulated: true, slot: 3, name: plan.name, steps, frames: [],
    started: 0, ts: 0, complete: kind !== 'partial',
    evidence: known ? { mode: 'HRT', reference: 'DEMO03', confirmedAt: 0,
      wire: { hold: 'min', rate: 'min' }, panel: { hold: 's', rate: 'min' } } : undefined,
  }
}

function ConfirmUnits({ scan, link, done }: { scan: Readback; link: string; done: (s: Readback) => void }) {
  const { t } = useTranslation()
  const [mode, setMode] = useState<ProgramMode>('unknown')
  const [problem, setProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  return <form className="stack" onSubmit={async e => {
    e.preventDefault()
    const data = new FormData(e.currentTarget)
    const pair = (name: string) => ({ hold: data.get(name + 'HLD'), rate: data.get(name + 'CHG') })
    setProblem(null)
    setBusy(true)
    try {
      done(await api<Readback>('studio/units', { link, id: scan.id, mode, panel: pair('panel'),
        wire: pair('wire'), reference: data.get('reference'), confirmed: true }))
    } catch (e) { setProblem((e as Error).message) }
    finally { setBusy(false) }
  }}>
    <h3>{t('Document units')}</h3>
    <ReadUnits label={t('Panel settings')} name="panel" />
    <ReadUnits label={t('Serial readback')} name="wire" />
    <ModeSelect identity={scan.identity} value={mode} change={setMode} />
    <label>{t('Bench reference or procedure ID')}<input name="reference" required maxLength={80} pattern=".*\S.*" /></label>
    <label className="row"><input type="checkbox" required />
      {t('I checked the panel and serial units against a known program on this firmware without a participant.')}</label>
    <Problem code={problem} />
    <button disabled={busy} className="primary"><FileCheck2 />{t('Save confirmation')}</button>
  </form>
}

function Cell({ s, i, text }: { s?: Step; i: number | null; text: string }) {
  if (i == null || !s) return <td>—</td>
  return <td><b>{String(i + 1).padStart(2, '0')} · {s.mode}</b><br />{numeric(s.altitude, 4, 0)} ft · {text}</td>
}

function Comparison({ draft, scan, edit, copy }: {
  draft: Plan; scan: Readback; edit: (i: number) => void; copy: (p: Plan) => void
}) {
  const { t } = useTranslation()
  const read = hardwarePlan(scan)
  const [saving, setSaving] = useState(false)
  const [version, setVersion] = useState<number>()
  const [failure, setFailure] = useState(false)
  const verified = verification(draft, scan)
  const pairs = read ? alignSteps(draft, read) : Array.from({ length: Math.max(draft.steps.length, scan.steps.length) },
    (_, i) => ({ left: draft.steps[i] ? i : null, right: scan.steps[i] ? i : null, equal: false }))
  const count = pairs.filter(r => !r.equal).length
  const wire = scan.evidence?.wire
  const status = !scan.complete ? t('Incomplete read. Missing steps are unknown.') :
    !scan.steps.length ? t('Empty slot') : !scan.evidence ? t('Confirm the serial units separately before comparing step values.') :
      !read ? t('Check the mapping, precision and supported limits. No values have been rounded.') :
        t('Only device fields are compared. Instructor cues stay local.')
  return <section className="card panel stack studio-comparison">
    <div className="row wrap between"><h2>{t('Draft and readback')}</h2>
      <span className={'badge' + (verified === 'Equivalent steps' ? ' green' : ' demo')}>{t(verified)}</span>
    </div>
    <p>{status}</p>
    {read && <>
      <div className="row wrap">
        <span>{t('Name')} · {t(read.name === draft.name ? 'Match' : 'Different')}</span>
        <span>{t('Different steps')} · {count}</span>
        <span>{t('Program type')} · {read.mode === 'unknown' ? t('Unverified') : read.mode}</span>
      </div>
      <Profile plan={draft} compare={read} />
    </>}
    {!!pairs.length && <div className="table-wrap" role="region" tabIndex={0} aria-label={t('Device program comparison')}>
      <table>
        <thead><tr><th>{t('Local draft')}</th><th>{t('Serial readback')} · {scan.name}</th><th>{t('Result')}</th><th /></tr></thead>
        <tbody>{pairs.map(({ left, right, equal }, i) => {
          const a = left != null ? draft.steps[left] : undefined, b = right != null ? scan.steps[right] : undefined
          return <tr key={i} className={read && !equal ? 'different' : ''}>
            <Cell s={a} i={left} text={a ? valueText(displayed(a, draft), a.mode, displayUnits(draft)) : ''} />
            <Cell s={b} i={right} text={b && wire ? valueText(b.value, b.mode, wire) : b ? String(b.value) + ' ?' : ''} />
            <td>{!read ? t('Unverified') : t(equal ? 'Match' : !a ? 'Readback only' : !b ? 'Draft only' : 'Different')}</td>
            <td>{left != null && <button className="icon" aria-label={t('Edit step') + ' ' + (left + 1)}
              onClick={() => edit(left)}><Pencil /></button>}</td>
          </tr>
        })}</tbody>
      </table>
    </div>}
    <div className="row wrap">
      {read && <button onClick={() => copy(read)}><Copy />{t('Copy to draft')}</button>}
      {read && !scan.simulated && <button onClick={() => setSaving(true)} disabled={!!version}>
        <Archive />{t('Archive readback')}</button>}
      {!scan.simulated && <button onClick={() => exportReadback(scan)}><Download />{t('Export readback')}</button>}
    </div>
    {version && <p className="notice success" role="status">{t('Version saved')} · #{scan.slot} v{version}</p>}
    {saving && read && <Modal guide="archive" title={t('Archive readback')} close={() => setSaving(false)}>
      <p>{t('Save an unencrypted copy of the instrument ID, settings and original replies in this browser? The draft stays unchanged.')}</p>
      <p>{scan.identity} · {scan.name} · {new Date(scan.ts).toISOString()}</p>
      <Problem code={failure ? 'storage_error' : null} />
      <div className="row wrap end">
        <button onClick={() => setSaving(false)}>{t('Cancel')}</button>
        <button className="primary" onClick={() => {
          try {
            const saved = saveVersion(read, scan)
            setVersion(saved.revisionNo)
            setSaving(false)
          } catch { setFailure(true) }
        }}>{t('Save version')}</button>
      </div>
    </Modal>}
    {!scan.simulated && <p>{t('The export includes instrument identity and raw replies. Protect the file.')}</p>}
  </section>
}

export function ProgramReadback({ monitor, draft, edit, copy }: {
  monitor: Monitor; draft: Plan; edit: (i: number) => void; copy: (p: Plan) => void
}) {
  const { t } = useTranslation()
  const { link, busy, recording, port, online, samples, error, age } = monitor
  const [step, setStep] = useState<number | null>(null)
  const [fixture, setFixture] = useState('original')
  const [known, setKnown] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const ticket = useRef(0)
  useEffect(() => () => { ticket.current++ }, [])
  const allowed = !!port && online && !error && !recording && samples.at(-1)?.program === 0 && (age ?? Infinity) <= 5
  const scan = monitor.readback
  const current = draft.example ? exampleRead(fixture, known) : scan?.slot === draft.slot ? scan : null
  const identity = monitor.check?.readings.find(r => r.command === 'GET INFO')?.reply
  async function read() {
    if (!allowed || !link || step !== null) return
    const id = ++ticket.current
    setProblem(null)
    setStep(0)
    try {
      if (!identity) await checkDevice()
      let previous: string | undefined
      for (let n = 0; n <= 98 && ticket.current === id; n++) {
        setStep(n)
        const next = await api<Readback>('studio/read', { link, slot: draft.slot, step: n, id: previous })
        if (ticket.current !== id) return
        rememberReadback(link, next)
        if (next.complete) break
        previous = next.id
      }
    } catch (e) { if (ticket.current === id) setProblem((e as Error).message) }
    finally { if (ticket.current === id) setStep(null) }
  }

  return <div className="studio-layout">
    <div className="stack">
      {current ? <Comparison key={current.id} draft={draft} scan={current} edit={edit} copy={copy} /> :
        <section className="card panel stack">
          <h2>{t('Device program comparison')}</h2>
          <p>{t('Only the selected slot is read. Confirm both panel settings and serial units against a known reference.')}</p>
          {!!draft.steps.length && <Profile plan={draft} />}
          {!allowed && <div className="notice warn"><TriangleAlert />{t('Requires a fresh idle connection with recording stopped.')}</div>}
        </section>}
    </div>
    <section className="card panel stack">
      <h2 className="row"><Cable />{t(draft.example ? 'Simulated readback' : 'Read from instrument')}</h2>
      <Problem code={problem} />
      {draft.example ? <>
        <label>{t('Example case')}<select value={fixture} onChange={e => setFixture(e.target.value)}>
          <option value="original">{t('Original sample')}</option>
          <option value="changed">{t('One hold changed')}</option>
          <option value="partial">{t('Incomplete read')}</option>
        </select></label>
        <label>{t('Serial readback')}<select value={known ? 'known' : ''} onChange={e => setKnown(!!e.target.value)}>
          <option value="">{t('Unverified')}</option>
          <option value="known">{t('Example mapping')} · min + ft/min</option>
        </select></label>
        <p>{t('This temporary example has no device link.')}</p>
      </> : <>
        <p>{t('Read names and steps from an idle instrument. Confirm the time units for this firmware on the panel. No program is uploaded or run.')}</p>
        <p>{t('Identity')} · {current ? current.identity || '—' : identity || '—'}</p>
        {step === null ? <button className="primary" disabled={!allowed || busy} onClick={read}>
          <Cable />{t('Read program')} {draft.slot}</button> :
          <button onClick={() => { ticket.current++; setStep(null) }}>{t('Cancel')} · {step} / 98</button>}
        {current && <p>{new Date(current.ts).toISOString()} · {current.steps.length} {t('steps')}</p>}
        {current?.evidence && <>
          <p>{t('Panel settings')} · {current.evidence.panel.hold} / ft/{current.evidence.panel.rate}<br />
            {t('Serial readback')} · {current.evidence.wire.hold} / ft/{current.evidence.wire.rate}</p>
          <p>{current.evidence.reference} · {new Date(current.evidence.confirmedAt).toISOString()}</p>
        </>}
        {current?.complete && !!current.steps.length && step === null && allowed && (current.identity && current.identity === identity ?
          <ConfirmUnits key={current.id} scan={current} link={link!} done={s => rememberReadback(link!, s)} /> :
          <Problem code="identity_required" />)}
      </>}
    </section>
  </div>
}
