import type { Session, Summary } from '../types/index.ts'
import { assess } from './quality.ts'
import { physical, verification } from './programs.ts'
import { eventIntervals, taskSummary } from './training.ts'
import { csv } from './telemetry.ts'

export function sameSeries(rows: Summary[]) {
  const first = rows[0]
  return rows.length >= 2 && !!first.details?.subject?.trim() && rows.every(row =>
    row.source === first.source && row.details?.subject === first.details?.subject &&
    (row.details?.study ?? '') === (first.details?.study ?? ''))
}

// Keep only the fields needed for comparison so long sessions can be read
// sequentially. The original sample arrays are released after each session.
export function summarize(session: Session) {
  const { details, started, markers, samples } = session
  const { conditions, plan, readback } = details?.capture ?? {}
  const tasks = details?.tasks ?? []
  const baseline = tasks.find(t => t.phase === 'baseline')
  const followup = tasks.find(t => t.phase === 'followup' && (!baseline || t.started >= baseline.ended))
  const { breaks, paired } = assess(samples)
  const flags: string[] = []
  if (session.status !== 'complete') flags.push('Interrupted')
  if (breaks.length) flags.push('Timing break')
  if (markers.some(m => m.kind === 'signal') || paired !== samples.length) flags.push('Check signal quality')
  if (markers.some(m => m.kind === 'override')) flags.push('Manual override')
  if (!plan || verification(plan, readback) !== 'Equivalent steps') flags.push('Profile unverified')
  if (plan && (!samples.some(s => s.program === plan.slot) ||
    samples.some(s => s.outsidePlan || (s.program && s.program !== plan.slot)))) flags.push('Program mismatch')
  if (!conditions?.protocol || !conditions.task || !conditions.workload || !conditions.baseline ||
    conditions.elevation == null || !conditions.pressure || !conditions.pressureAt || !conditions.pressureSource)
    flags.push('Conditions incomplete')
  if (session.source === 'device' && !conditions?.pilotTest) flags.push('PILOT TEST unconfirmed')
  if (tasks.length && (!baseline || !followup || baseline.input !== followup.input ||
    baseline.input === 'mixed' || baseline.input === 'none')) flags.push('Check task inputs and order')
  if (markers.some(m => m.timing === 'uncertain')) flags.push('Timing uncertain')
  return {
    started, conditions, plan, flags, source: session.source, timing: eventIntervals(markers, samples),
    profileKey: plan && JSON.stringify([plan.mode, plan.revisionNo,
      plan.steps.map(s => [s.mode, s.altitude, physical(s, plan), s.cue])]),
    symptoms: details?.reflection?.symptoms ?? [],
    baseline: baseline && { input: baseline.input, ...taskSummary(baseline) },
    followup: followup && { input: followup.input, ...taskSummary(followup) },
  }
}
export type HistoryRow = ReturnType<typeof summarize>

export function compareContext(first: HistoryRow, current: HistoryRow) {
  const a = first.conditions, b = current.conditions
  const changes: string[] = []
  if (first.profileKey !== current.profileKey) changes.push('Profile changed')
  if (a?.protocol !== b?.protocol) changes.push('Procedure changed')
  if (a?.task !== b?.task || a?.workload !== b?.workload) changes.push('Task or workload changed')
  if (a?.elevation !== b?.elevation || a?.pressure !== b?.pressure ||
    a?.pressureSource !== b?.pressureSource) changes.push('Site or pressure changed')
  if (a?.baseline !== b?.baseline) changes.push('Baseline changed')
  if (current.timing.report !== first.timing.report) changes.push('Report type changed')
  if (current.baseline?.input !== first.baseline?.input || current.followup?.input !== first.followup?.input)
    changes.push('Task input changed')
  return [...current.flags, ...changes]
}

export function historyCsv(rows: HistoryRow[]) {
  return csv([
    ['index', 'source', 'days_since_first', 'report_type', 'cue_to_report_ms', 'report_to_action_ms',
      'action_to_verification_ms', 'baseline_correct_of_12', 'baseline_median_ms', 'followup_correct_of_12',
      'followup_median_ms', 'elevation_m', 'station_hpa', 'review_flags'],
    ...rows.map((row, i) => [
      i + 1, row.source, (row.started - rows[0].started) / 86400000, row.timing.report,
      row.timing.cueToReportMs, row.timing.reportToActionMs, row.timing.actionToVerificationMs,
      row.baseline?.correct ?? null, row.baseline?.medianMs ?? null, row.followup?.correct ?? null,
      row.followup?.medianMs ?? null, row.conditions?.elevation ?? null, row.conditions?.pressure ?? null,
      compareContext(rows[0], row).join(' | '),
    ]),
  ])
}
