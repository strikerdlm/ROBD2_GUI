import { unit } from '../services/programs'
import { download, numeric } from '../services/telemetry'
import type { Plan, Readback, Step, Units } from '../types'

export function valueText(n: number, m: Step['mode'], units: Units) {
  return (Number.isInteger(n) ? '' : '≈') + numeric(n, 4, 0) + ' ' + unit(m, units)
}

export function exportPlan(plan: Plan) {
  download(JSON.stringify({ schema: 'robd2.profile/2', plan }, null, 2), 'program-' + plan.slot + '.json', 'application/json')
}

export function exportReadback(read: Readback) {
  download(JSON.stringify({ schema: 'robd2.readback/1', ...read }, null, 2),
    'robd2_readback_' + read.slot + '.json', 'application/json')
}
