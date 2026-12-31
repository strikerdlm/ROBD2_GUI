import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Eye, EyeOff, Save } from 'lucide-react'
import { Modal, Problem } from '../components/UI'
import { updateReview } from '../services/api'
import { timeline } from '../services/review'
import { duration } from '../services/telemetry'
import type { Session, Reflection } from '../types'
import { Intervals, TaskTable } from './Measures'

function Evidence({ session }: { session: Session }) {
  const { t } = useTranslation()
  const line = useMemo(() => timeline(session), [session])
  return <section className="stack evidence">
    <h3>{t('Recorded timeline')}</h3>
    <ol className="reveal-list">
      {line.events.map((m, i) => <li key={i}>
        <time>+{duration(m.at / 1000)}</time>
        <span>{m.custom ? m.label : t(m.label)} {m.number ?? ''}</span>
      </li>)}
    </ol>
    {line.clockReset && <p>{t('Clock reset. Repeated or reversed times use a two-second placeholder. Alignment is disabled.')}</p>}
    <Intervals markers={session.markers} samples={session.samples} />
    <TaskTable tasks={session.details?.tasks} />
  </section>
}

const empty: Reflection = {
  learner: '', observed: '', symptoms: [], decision: '', rehearse: '', recovery: '', followUp: '', reviewer: '',
}

export function GuidedDebrief({ session, close, change }: {
  session: Session; close: () => void; change: (s: Session) => void
}) {
  const { t } = useTranslation()
  const { details } = session
  const initial = details?.reflection ?? empty
  const [draft, update] = useState(initial)
  const [symptoms, edit] = useState(initial.symptoms.join('\n'))
  const [reveal, toggle] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const dirty = draft !== initial || symptoms !== initial.symptoms.join('\n')

  function field(k: Exclude<keyof Reflection, 'symptoms' | 'reviewer'>, title: string, max: number) {
    return <label>{title}
      <textarea value={draft[k]} rows={k === 'learner' ? 4 : 3} maxLength={max}
        onChange={e => update({ ...draft, [k]: e.target.value })} />
    </label>
  }
  function leave() {
    if (!busy && (!dirty || window.confirm(t('Discard unsaved debrief notes?')))) close()
  }
  async function save() {
    const entries = symptoms.split('\n').map(s => s.trim()).filter(Boolean)
    if (entries.length > 20 || entries.some(s => s.length > 80)) { setError('symptoms_invalid'); return }
    setError(null)
    setBusy(true)
    try {
      const result = await updateReview(session, {
        revision: details?.revision ?? 0, study: details?.study ?? '', subject: details?.subject ?? '',
        tags: details?.tags ?? '', notes: details?.notes ?? '', plan: details?.plan ?? null,
        reflection: { ...draft, symptoms: entries },
      })
      change({ ...session, details: result })
      close()
    } catch (e) { setError((e as Error).message); setBusy(false) }
  }
  return <Modal guide={reveal ? 'recovery' : 'guided'} title={t('Guided debrief')} large close={leave}>
    <div className={'guided' + (reveal ? ' revealed' : '')}>
      <section className="stack">
        <h3>{t('Recall the sequence')}</h3>
        <p>{t('Listen before revealing the timeline. Use coded entries only. Reports and full exports include this review.')}</p>
        {field('learner', t('What did you notice and do, in your own words?'), 800)}
        <label>{t('Reported symptoms in order, one per line')}
          <textarea value={symptoms} rows={3} maxLength={1620} onChange={e => edit(e.target.value)} />
        </label>
        <h3>{t('Reconstruct and reflect')}</h3>
        {field('decision', t('What guided your decision? What else could you have done?'), 500)}
        <button onClick={() => toggle(!reveal)} aria-expanded={reveal}>
          {reveal ? <EyeOff /> : <Eye />}{t(reveal ? 'Hide timeline' : 'Reveal timeline')}</button>
        {reveal && <>
          {field('observed', t('Instructor observations and missed callouts'), 800)}
          <h3>{t('Plan the next practice')}</h3>
          {field('rehearse', t('What will you practise next?'), 500)}
          <h3>{t('Recovery review')}</h3>
          <p>{t('Cognitive effects can persist after SpO₂ and pulse return to baseline. Follow the local procedure for qualified review. No automatic clearance.')}</p>
          {field('recovery', t('Symptoms and repeat-task observations'), 800)}
          {field('followUp', t('Follow-up under the local procedure'), 500)}
          <label>{t('Reviewer code')}<input maxLength={40} value={draft.reviewer}
            onChange={e => update({ ...draft, reviewer: e.target.value })} /></label>
        </>}
      </section>
      {reveal && <Evidence session={session} />}
    </div>
    <Problem code={error} />
    <div className="row wrap end">
      <button disabled={busy} onClick={leave}>{t('Cancel')}</button>
      <button disabled={!dirty || busy} className="primary" onClick={save}><Save />{t('Save debrief')}</button>
    </div>
  </Modal>
}
