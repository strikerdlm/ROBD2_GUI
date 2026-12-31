import { valueText, exportPlan } from '../studio/format'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Archive, ArrowDown, ArrowDownRight, ArrowUp, ArrowUpRight, BookOpen, Check, ChevronRight, Copy,
  Download, Flag, FlaskConical, GitCompareArrows, LockKeyhole, MoveRight, Pencil, Plus, Redo2, Route,
  Save, Settings2, Trash2, TriangleAlert, Undo2, X,
} from 'lucide-react'
import { Modal, Problem } from '../components/UI'
import { ProgramReadback } from '../components/ProgramReadback'
import {
  cues, displayUnits, displayed, examplePlan, issues, legacyModes, loadDraft, profile,
  saveVersion, stepLimit,
} from '../services/programs'
import { download, duration, numeric } from '../services/telemetry'
import { ProfileChart } from '../studio/ProfileChart'
import { ModeSelect, UnitFields } from '../studio/Fields'
import { StepEditor } from '../studio/StepEditor'
import { Destination, Library, WorksheetButton } from '../studio/Library'
import { Worksheet } from '../studio/Worksheet'
import type { Monitor, Plan, Step } from '../types'

type Tab = 'design' | 'compare' | 'library' | 'worksheet'
type Dialog = 'add' | 'ramp' | 'rename' | 'guide' | 'reset' | null
interface State { plan: Plan; at: number }

function SlotForm({ plan, identity, save, dirty }: {
  plan: Plan; identity?: string | null; save: (p: Plan) => void; dirty?: (changed: boolean) => void
}) {
  const { t } = useTranslation()
  const [name, setName] = useState(plan.name)
  const [title, setTitle] = useState(plan.title ?? '')
  const [mode, setMode] = useState(plan.mode ?? 'unknown')
  return <form className="stack" onChange={() => dirty?.(true)} onSubmit={e => {
    e.preventDefault()
    save({ ...plan, mode, title: title.trim(), name: name.trim() })
  }}>
    <label>{t('Program name')} · {t('Serial alias')}
      <input maxLength={10} required value={name} onChange={e => setName(e.target.value)} />
    </label>
    {name.length > 10 && <p className="step-error">{t('The panel supports 11 characters. Use at most 10 for a serial alias.')}</p>}
    <label>{t('Local title')}<input maxLength={80} value={title} onChange={e => setTitle(e.target.value)} /></label>
    <ModeSelect value={mode} change={setMode} identity={identity} />
    <p>{legacyModes(identity) ? t('Confirm legacy modes on the panel. Readback does not include program type.') :
      t('Only HRT is offered without a confirmed legacy model. Check the panel and firmware.')}</p>
    <button className="primary" disabled={!name.trim() || name.length > 10 || (mode !== 'HRT' && mode !== 'unknown' && !legacyModes(identity))}>
      <Save />{t('Save name')}</button>
  </form>
}

function Guide() {
  const { t } = useTranslation()
  return <div className="stack">
    <div><h3>{t('Local draft')}</h3><p>{t('Use a short alias and a longer local title. Select a step on the chart or table to edit it. Add step inserts after the selection.')}</p></div>
    <div><h3>HLD · CHG · END</h3><p>{t('HLD sets a target immediately. CHG uses a positive rate and starts from 0 ft in step 1. Instructor cues are local.')}</p>
      <p>{t('Two holds with different targets create a direct jump. Insert a change to preview a ramp. The graph shows planned targets, not measured gas delivery.')}</p></div>
    <div><h3>{t('Display units')}</h3><p>{t('Display units can change independently. Setup Altitude applies to all programs. Readback units require a separate bench check.')}</p></div>
    <div><h3>{t('Profile library')}</h3><p>{t('Save versions before editing. When recording, choose a local draft or version to freeze with the session. A later debrief cannot replace it.')}</p></div>
    <p>{t('Review only. Confirm global settings, the approved revision and each row with an authorized operator. The 6202-1 saves when you exit the panel editor.')}</p>
  </div>
}

function Studio({ monitor, slot, example, leave }: {
  monitor: Monitor; slot: number; example: boolean; leave: (slot: number, example?: boolean) => void
}) {
  const { t } = useTranslation()
  const [initial] = useState(() => example ? { plan: examplePlan(), invalid: false, raw: null } : loadDraft(slot))
  const stored = useRef(initial.raw)
  const [invalid, setInvalid] = useState(initial.invalid)
  const [{ plan, at }, setState] = useState<State>({ plan: initial.plan, at: example ? 3 : 0 })
  const [tab, setTab] = useState<Tab>('design')
  const [dialog, setDialog] = useState<Dialog>(null)
  const [copy, setCopy] = useState<Plan | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [dirty, setDirty] = useState(false)
  const [formKey, setFormKey] = useState(0)
  const before = useRef<State[]>([])
  const after = useRef<State[]>([])
  const inspector = useRef<HTMLElement>(null)
  const viewport = useRef<HTMLDivElement>(null)
  const identity = monitor.port ? monitor.check?.readings.find(r => r.command === 'GET INFO')?.reply : undefined
  const units = displayUnits(plan)
  const { rows, seconds } = profile(plan)
  const current = rows[at]
  const flags = issues(plan)
  const full = rows.length >= stepLimit
  const ready = !!plan.name.trim()
  const empty = !rows.length
  const modeWarning = plan.mode && !['unknown', 'HRT'].includes(plan.mode) && !legacyModes(identity)

  function clearForm() {
    setDirty(false)
    setDialog(null)
    setError(null)
    setMessage(null)
    setFormKey(n => n + 1)
  }
  function discard() {
    if (!dirty) return true
    if (!window.confirm(t('Discard unapplied step or name edits?'))) return false
    clearForm()
    return true
  }
  function write(next: State, versioned = false) {
    try {
      if (!example) {
        // Check the original bytes before saving a version or replacing an unreadable draft.
        const key = 'program-' + slot
        if (localStorage.getItem(key) !== stored.current) throw Error('draft_changed')
        if (versioned) next = { ...next, plan: saveVersion(next.plan) }
        const raw = JSON.stringify(next.plan)
        localStorage.setItem(key, raw)
        stored.current = raw
      }
    } catch (err) {
      setMessage(null)
      setError((err as Error).message === 'draft_changed' ? 'draft_changed' : 'storage_error')
      return false
    }
    clearForm()
    setState(next)
    return true
  }
  function commit(next: Plan, index = at, versioned = false) {
    if (!write({ plan: { ...next, revisionNo: undefined }, at: index }, versioned)) return
    if (versioned) setMessage('Version saved')
    before.current = [...before.current.slice(-79), { plan, at }]
    after.current = []
  }
  function history(redo: boolean) {
    const source = redo ? after : before, target = redo ? before : after
    const next = source.current.at(-1)
    if (next && discard() && write(next)) {
      source.current.pop()
      target.current.push({ plan, at })
    }
  }
  function save(steps: Step[], index: number) {
    commit({ ...plan, steps }, Math.max(0, Math.min(steps.length - 1, index)))
  }
  function transform(what: 'up' | 'down' | 'duplicate' | 'delete') {
    if (!discard()) return
    const steps = [...plan.steps]
    const index = at + (what === 'up' ? -1 : what === 'delete' ? 0 : 1)
    if (what === 'duplicate') steps.splice(index, 0, { ...steps[at], cue: undefined })
    else if (what === 'delete') steps.splice(at, 1)
    else steps.splice(index, 0, steps.splice(at, 1)[0])
    save(steps, index)
  }
  function select(index: number) {
    if (index !== at && !discard()) return
    setState({ plan, at: index })
    setTab('design')
    if (matchMedia('(max-width: 950px)').matches)
      requestAnimationFrame(() => inspector.current?.scrollIntoView({ block: 'center' }))
  }
  function version() {
    if (discard()) commit(plan, at, true)
  }
  useEffect(() => {
    const list = viewport.current
    const row = list?.querySelector<HTMLElement>('[aria-current]')
    if (row && list) {
      const top = row.getBoundingClientRect().top - list.getBoundingClientRect().top
      if (top < 33 || top + row.offsetHeight > list.clientHeight) list.scrollTop += top - 45
    }
  }, [at, tab, plan])
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (tab !== 'design' || dialog || copy || document.querySelector('dialog[open]') ||
        !(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z' ||
        (e.target instanceof Element && e.target.closest('input,select,textarea,[contenteditable=true]'))) return
      e.preventDefault()
      history(e.shiftKey)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  function changeTab(next: Tab) {
    if (next === tab || !discard()) return
    setMessage(null)
    setTab(next)
  }
  const small = (title: string, icon: React.ReactNode, run: () => void, disabled = false) =>
    <button className="icon" aria-label={t(title)} title={t(title)} onClick={run} disabled={disabled}>{icon}</button>
  const help = small('Quick guide', <BookOpen />, () => setDialog('guide'))
  const action = (what: Dialog) => { if (discard()) setDialog(what) }

  return <div className="studio stack" data-guide-topic={tab === 'library' ? 'versions' : tab}>
    <div className="row wrap between studio-heading">
      <div>
        <div className="row"><h1>{t('Profile Studio')}</h1>{help}</div>
        <p>{t('Edit a local draft and compare it with the instrument. No settings are changed.')}</p>
      </div>
      <div className="segments row studio-tabs">
        <button aria-pressed={tab === 'design'} onClick={() => changeTab('design')}><Route />{t('Design')}</button>
        <button aria-pressed={tab === 'compare'} onClick={() => changeTab('compare')}><GitCompareArrows />{t('Compare')}</button>
        {!example && <button aria-pressed={tab === 'library'} onClick={() => changeTab('library')}><Archive />{t('Library')}</button>}
      </div>
    </div>
    <div className="row between wrap studio-bar">
      <div className="row wrap">
        {example ? <span className="badge demo"><FlaskConical />{t('Synthetic example')} · #3</span> :
          <label className="row">{t('Program')}
            <select className="studio-slot" value={slot} onChange={e => { if (discard()) leave(+e.target.value) }}>
              {Array.from({ length: 20 }, (_, i) => <option key={i}>{i + 1}</option>)}
            </select>
          </label>}
        {ready && <>
          <b>{plan.name}</b>
          {plan.title && <span className="studio-title" title={plan.title}>{plan.title}</span>}
          <span className="badge">{!plan.mode || plan.mode === 'unknown' ? t('Mode unconfirmed') : plan.mode}</span>
          {plan.revisionNo && <span className="badge">{t('Version')} {plan.revisionNo}</span>}
          {!example && small('Program settings', <Pencil />, () => action('rename'))}
        </>}
      </div>
      <div className="row wrap">
        {example ? <button onClick={() => { if (discard()) leave(slot) }}><X />{t('Leave example')}</button> :
          tab !== 'library' && !empty && <>
            {small('Export draft', <Download />, () => exportPlan(plan))}
            <button onClick={version}><Save />{t('Save version')}</button>
          </>}
        {!empty && (tab === 'worksheet' ? <button onClick={() => changeTab('design')}>{t('Back to design')}</button> :
          <WorksheetButton plan={plan} open={() => changeTab('worksheet')} />)}
      </div>
    </div>
    {example && <p className="notice warn">{t('Synthetic example. Do not enter this program on an instrument.')}</p>}
    {modeWarning && <p className="notice warn">{t('Check the model, firmware and program type.')}</p>}
    <Problem code={error} />
    {message && <p role="status" className="notice success"><Check />{t(message)}</p>}
    {invalid && <div className="notice warn wrap">
      {t('The original draft uses unsupported values. Export it before replacing this slot.')}
      <button onClick={() => download(initial.raw ?? '', 'original-' + slot + '.json', 'application/json')}>
        <Download />{t('Export original')}</button>
      <button onClick={() => setDialog('reset')}>{t('Clear draft')}</button>
    </div>}
    {tab === 'design' && !invalid && <div className="studio-layout">
      <div className="stack">
        {empty ? <section className="studio-empty card">
          <div><span className="badge"><Route />{t('Local draft')}</span>
            <h2>{t('Build a profile')}</h2>
            <p>{t('Start with a name, then add holds and changes. You can also import a draft or try a temporary example.')}</p>
            <div className="row wrap">
              <button className="primary" onClick={() => { if (discard()) leave(slot, true) }}><FlaskConical />{t('Explore example')}</button>
              <button onClick={() => changeTab('library')}><Archive />{t('Open library')}</button>
            </div>
          </div>
        </section> : <ProfileChart plan={plan} selected={at} select={select} />}
        <section className="card studio-table">
          <header className="row wrap between">
            <div className="row"><h2>{t('Program steps')}</h2><span>{rows.length} / 98</span></div>
            <div className="row">
              {small('Undo', <Undo2 />, () => history(false), !before.current.length)}
              {small('Redo', <Redo2 />, () => history(true), !after.current.length)}
              {!empty && <button className="primary" disabled={full} onClick={() => action('add')}><Plus />{t('Add step')}</button>}
            </div>
          </header>
          <div className="studio-rows" ref={viewport}>
            <div className="studio-row labels">
              <span>#</span><span>{t('Type')}</span><span>{t('Target')}</span><span>{t('Time / rate')}</span>
              <span className="row-start">{t('Start')}</span><span className="row-cue">{t('Instructor cue')}</span>
            </div>
            {rows.map(r => {
              const reasons = flags.filter(f => f.index === r.i)
              return <button className="studio-row" onClick={() => select(r.i)} key={r.i} aria-current={r.i === at || undefined}>
                <span>{String(r.i + 1).padStart(2, '0')}</span>
                <b className={'step-code ' + r.mode}>{r.mode === 'HLD' ? <MoveRight /> :
                  r.from > r.altitude ? <ArrowDownRight /> : <ArrowUpRight />}{r.mode}</b>
                <span>{numeric(r.altitude, 0)} ft {reasons.length > 0 &&
                  <TriangleAlert className="step-warn" aria-label={reasons.map(f => t(f.reason)).join(', ')} />}</span>
                <span>{valueText(displayed(r, plan), r.mode, units)}</span>
                <span className="row-start">{Number.isInteger(r.start) ? '' : '≈'}{duration(r.start)}</span>
                <span className="row-cue">{r.cue ? <><Flag />{t(cues[r.cue])}</> : '—'}</span>
                <ChevronRight />
              </button>
            })}
            <div className="studio-row locked"><span>{String(rows.length + 1).padStart(2, '0')}</span>
              <b>END</b><span><LockKeyhole />{t('End of program')} · {duration(seconds)}</span></div>
          </div>
        </section>
        {!!flags.length && <div className="row wrap">{flags.map(f =>
          <button className="plain step-warn" key={f.index + f.reason} onClick={() => select(f.index)}>
            <TriangleAlert />#{f.index + 1} · {t(f.reason)}
          </button>)}</div>}
      </div>
      <div className="stack">
        <section ref={inspector} className="card panel stack studio-editor">
          {!ready ? <>
            <h2>{t('New program')}</h2>
            <SlotForm key={formKey} identity={identity} plan={plan} save={p => commit(p)} dirty={setDirty} />
          </> : <>
            <div className="row between">
              <h2>{t('Step')} {String(at + 1).padStart(2, '0')}</h2>
              {!empty && <div className="row">
                {small('Move up', <ArrowUp />, () => transform('up'), at === 0)}
                {small('Move down', <ArrowDown />, () => transform('down'), at === rows.length - 1)}
                {small('Duplicate', <Copy />, () => transform('duplicate'), full)}
                {small('Remove step', <Trash2 />, () => transform('delete'))}
              </div>}
            </div>
            <StepEditor key={at + '-' + formKey} plan={plan} index={at} action={empty ? 'add' : 'edit'}
              submit={s => save(s, at)} dirty={setDirty} />
            {dirty && <button className="plain link" onClick={clearForm}>{t('Discard edits')}</button>}
            {current?.jump && <div className="studio-jump">
              <h3 className="row"><TriangleAlert />{t('Direct jump')} · {numeric(current.altitude, 0)} ft</h3>
              <p>{t('At {{time}}, the target changes from {{from}} ft without a ramp.',
                { time: duration(current.start), from: numeric(current.from, 0) })}</p>
              <button disabled={full} onClick={() => action('ramp')}><Plus />{t('Insert change')}</button>
            </div>}
          </>}
        </section>
        <section className="card panel stack">
          <div className="row between"><h2>{t('Display units')}</h2><Settings2 /></div>
          <UnitFields value={units} change={u => { if (discard()) commit({ ...plan, display: u }) }} />
          <p>{t('Conversions preserve timing. Confirm both global settings on the panel.')}</p>
        </section>
      </div>
    </div>}
    {tab === 'compare' && <ProgramReadback key={monitor.link || monitor.source} draft={plan} monitor={monitor}
      edit={select} copy={p => { if (example) { commit(p, 0); setTab('design') } else setCopy(p) }} />}
    {tab === 'library' && <Library plan={plan} copy={setCopy} version={version}
      open={n => n === slot ? changeTab('design') : leave(n)} />}
    {tab === 'worksheet' && <Worksheet plan={plan} scan={monitor.readback} identity={identity} />}
    {copy && <Destination plan={copy} initial={slot} close={() => setCopy(null)} apply={p => {
      if (loadDraft(p.slot).invalid) { setCopy(null); setError('profile_import'); return }
      if (p.slot === slot) commit(p, 0)
      else {
        try { localStorage.setItem('program-' + p.slot, JSON.stringify(p)) }
        catch { setCopy(null); setError('storage_error'); return }
        leave(p.slot)
      }
      setCopy(null)
      setTab('design')
    }} />}
    {dialog && <Modal guide={dialog === 'ramp' ? 'jump' : dialog === 'add' ? 'steps' : dialog === 'reset' ? 'exchange' : 'design'}
      title={t(dialog === 'guide' ? 'Quick guide' : dialog === 'rename' ? 'Program settings' :
      dialog === 'reset' ? 'Clear draft' : dialog === 'add' ? 'Add step' : 'Insert change')} close={() => setDialog(null)}>
      <Problem code={error} />
      {dialog === 'guide' ? <Guide /> : dialog === 'rename' ?
        <SlotForm identity={identity} plan={plan} save={p => commit(p)} /> : dialog === 'reset' ?
          <div className="stack"><p>{t('Clear this browser draft? This cannot be undone.')}</p>
            <button className="destructive" onClick={() => { if (write({ plan, at: 0 })) setInvalid(false) }}>{t('Clear draft')}</button>
          </div> :
          <StepEditor plan={plan} index={dialog === 'add' ? at + 1 : at} action={dialog}
            submit={s => save(s, dialog === 'add' ? at + 1 : at)} cancel={() => setDialog(null)} />}
    </Modal>}
  </div>
}

export function Programs({ monitor }: { monitor: Monitor }) {
  const [slot, setSlot] = useState(1)
  const [example, setExample] = useState(false)
  return <Studio key={slot + '-' + example} slot={slot} example={example} monitor={monitor}
    leave={(n, demo = false) => { setSlot(n); setExample(demo) }} />
}
