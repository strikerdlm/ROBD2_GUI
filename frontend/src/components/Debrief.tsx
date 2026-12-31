import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ChartNoAxesCombined, ClipboardPenLine, Download, FileText, Save, Waypoints } from 'lucide-react'
import { updateReview } from '../services/api'
import { Audit, TrainingSummary } from '../training/TrainingSummary'
import { estimateSteps } from '../services/training'
import { cues, readDraft } from '../services/programs'
import { keys, patterns, phases, type Timeline } from '../services/review'
import { csv, display, download, duration, metrics, numeric } from '../services/telemetry'
import type { Quality } from '../services/quality'
import type { Session, Plan } from '../types'
import { Modal, Problem } from './UI'
import { StudyFields } from './StudyFields'
import { Profile } from './Profile'

function EditReview({ session, summary, change, close }: {
  session: Session; summary: string; change: (session: Session) => void; close: () => void
}) {
  const { t } = useTranslation()
  const { details } = session
  const drafts = useMemo(() => Array.from({ length: 20 }, (_, i) => readDraft(i + 1))
    .filter(plan => plan.steps.length && plan.name.trim()), [])
  const [plan, setPlan] = useState<Plan | null>(details?.plan ?? null)
  const [notes, setNotes] = useState(details?.notes ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const next = [notes, summary].filter(Boolean).join('\n\n')
  return <Modal guide="review" title={t('Edit review')} close={() => { if (!busy) close() }} large>
    <p>{t('Use coded identifiers. Reports and exports can include these fields.')}</p>
    <Problem code={error} />
    <form className="stack" onSubmit={async e => {
      e.preventDefault()
      const data = new FormData(e.currentTarget)
      const field = (k: string) => String(data.get(k) ?? '').trim()
      setBusy(true)
      try {
        const updated = await updateReview(session, {
          revision: details?.revision ?? 0, study: field('study'), subject: field('subject'),
          tags: field('tags'), plan, notes: notes.trim(),
        })
        change({ ...session, details: updated })
        close()
      } catch (e) { setError((e as Error).message); setBusy(false) }
    }}>
      <StudyFields details={details} />
      <label>{t('Planned program')}
        <select defaultValue={details?.plan ? 'keep' : ''} onChange={e => {
          setPlan(e.target.value === 'keep' ? details!.plan! : drafts.find(d => d.slot === +e.target.value) ?? null)
        }}>
          <option value="">{t('None')}</option>
          {details?.plan && <option value="keep">{t('Keep snapshot')} · {details.plan.name}</option>}
          {drafts.map(d => <option key={d.slot} value={d.slot}>#{d.slot} · {d.name} · {d.steps.length} {t('steps')}</option>)}
        </select>
      </label>
      <p>{t('Attach a copy of a local draft from Programs. Later changes to the draft will not affect this review.')}</p>
      <label>{t('Debrief notes')}
        <textarea maxLength={6000} rows={6} value={notes} onChange={e => setNotes(e.target.value)} />
      </label>
      <div className="row wrap between">
        <button type="button" disabled={next.length > 6000} onClick={() => setNotes(next)}>
          <FileText />{t('Append factual summary')}</button>
        <button disabled={busy} className="primary"><Save />{t('Save review')}</button>
      </div>
    </form>
  </Modal>
}

export function Debrief({ session, line, quality, change }: {
  session: Session; line: Timeline; quality: Quality; change: (s: Session) => void
}) {
  const { t } = useTranslation()
  const [editing, setEditing] = useState(false)
  const [limit, setLimit] = useState(25)
  const { details, samples } = session
  const sections = useMemo(() => phases(line), [line])
  const matches = useMemo(() => details?.capture?.plan ? estimateSteps(samples, details.capture, session.markers) : [],
    [details, samples, session.markers])
  const flags = useMemo(() => patterns(samples), [samples])
  const summary = [
    t('Recorded {{n}} samples in {{phases}} phases with {{markers}} markers.', {
      n: quality.count, phases: sections.length, markers: session.markers.length,
    }),
    t('Pulse and SpO₂ were both present in {{pairs}} samples.', { pairs: quality.paired }),
    t('Timing breaks · {{n}}. Longest run without a complete pair · {{longest}} samples.', {
      n: quality.breaks.length, longest: flags.longest,
    }),
    t('Consecutive device clock repeats · {{repeated}}.', { repeated: flags.repeated }),
  ].join(' ')

  function exportPhases() {
    download(csv([
      ['source', 'phase', 'first_s', 'last_s', 'program', 'target_ft', 'samples', 'paired',
        'mean_altitude_ft', 'mean_o2_pct', 'mean_spo2_pct', 'mean_pulse_bpm', 'mean_pressure_inH2O',
        'estimated_start_step', 'alignment_at_phase_start'],
      ...sections.map((s, i) => [session.source, i + 1, s.start / 1000, s.stop / 1000, s.program, s.target,
        s.count, s.paired, ...keys.map(key => s.means[key]),
        (matches[line.phases[i]]?.index ?? -1) + 1 || null, matches[line.phases[i]]?.reason ?? null]),
    ]), 'robd2_' + session.source + '_phases_' + session.started + '.csv')
  }

  return <>
    <section className="card stack panel debrief">
      <div className="row wrap between">
        <h2 className="row"><ClipboardPenLine />{t('Debrief')}</h2>
        <button onClick={() => setEditing(true)}>{t('Edit review')}</button>
      </div>
      <div className="row wrap context">
        <span>{t('Study')} · {details?.study || '—'}</span>
        <span>{t('Subject code')} · {details?.subject || '—'}</span>
        <span>{t('Tags')} · {details?.tags || '—'}</span>
      </div>
      <p>{summary}</p>
      <TrainingSummary session={session} />
      {!!session.markers.length && <Audit session={session} />}
      {details?.capture?.plan && <>
        <h3 className="row"><ChartNoAxesCombined />{t('Planned and recorded altitude')}</h3>
        <Profile plan={details.capture.plan} recording={line} fixed />
      </>}
      {details?.notes && <div className="note-text">{details.notes}</div>}
      {details?.plan && <>
        <h3 className="row"><ChartNoAxesCombined />{t('Planned and recorded altitude')} · {t('Attached in review')}</h3>
        <Profile plan={details.plan} recording={line} />
      </>}
      {!!details?.streams?.length && <details className="fold">
        <summary>{t('Lab streams')} · {details.streams.length}</summary>
        {details.streams.map((s, i) => {
          const state = details.streamStats?.[i]
          return <p key={i}>{s.name} · {s.type} · {s.channels} {t('channels')} · {numeric(s.rate, 9, 0)} Hz · {state?.count ?? '—'} {t('samples')} · {t('Dropped locally')} {state?.dropped ?? '—'}</p>
        })}
      </details>}
      {details?.check && <details className="fold">
        <summary>{t('Device check')} · {new Date(details.check.ts).toISOString()}</summary>
        {details.check.readings.map(r => <p key={r.command}>{r.command} · {r.reply || r.error || '—'}</p>)}
      </details>}
    </section>
    <section className="card panel stack">
      <div className="row between wrap">
        <h2 className="row"><Waypoints />{t('Phase summary')}</h2>
        <button className="plain link" onClick={exportPhases}><Download />{t('Export phases')}</button>
      </div>
      <p>{t('A phase starts at a program change, target change, step timer reset or timing break. Idle and simulator modes ignore step changes. Values are means of available samples.')}</p>
      {!!matches.length && <p>{t('GET RUN ALL has no step number.')} {t('Estimates at phase start use the frozen readback, target and timers. An interruption or unclear transition suspends matching.')}</p>}
      {line.clockReset && <p>{t('Clock reset. Repeated or reversed times use a two-second placeholder. Alignment is disabled.')}</p>}
      <div className="table-wrap" tabIndex={0} role="region" aria-label={t('Phase summary')}><table>
        <thead><tr>
          <th>#</th><th>{t('First – last')}</th><th>{t('Program')}</th><th>{t('Target')} (ft)</th>
          {!!matches.length && <th>{t('Estimated step')} · {t('Planned cue')}</th>}
          <th>{t('Oximeter pairs')}</th>
          {keys.map(key => <th key={key}>{t(metrics[key].label)} ({metrics[key].unit})</th>)}
        </tr></thead>
        <tbody>{sections.slice(0, limit).map((s, i) => <tr key={i}>
          <td>{i + 1}</td><td>{duration(s.start / 1000)} – {duration(s.stop / 1000)}</td>
          <td>{s.program}</td><td>{display(s.target, 'target')}</td>
          {!!matches.length && <td>{(() => {
            const result = matches[line.phases[i]]
            if (result.index == null) return t(result.reason)
            const cue = details?.capture?.plan?.steps[result.index].cue
            return '≈ ' + (result.index + 1) + (cue ? ' · ' + t(cues[cue]) : '')
          })()}</td>}
          <td>{s.paired} / {s.count}</td>
          {keys.map(key => <td key={key}>{display(s.means[key], key)}</td>)}
        </tr>)}</tbody>
      </table></div>
      {sections.length > limit && <button onClick={() => setLimit(limit + 25)}>{t('Show more')}</button>}
    </section>
    {editing && <EditReview session={session} summary={summary} change={change} close={() => setEditing(false)} />}
  </>
}
