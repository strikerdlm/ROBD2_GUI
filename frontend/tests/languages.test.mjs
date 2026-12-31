import assert from 'node:assert/strict'
import test from 'node:test'
import { readdirSync, readFileSync } from 'node:fs'
import ts from 'typescript'
import { es } from '../src/i18n/translations.ts'
import { guide } from '../src/i18n/guide.ts'
import { studio } from '../src/i18n/studio.ts'
import { conditionLabels, sensorNames } from '../src/services/capture.ts'
import { reports, taskInputs } from '../src/services/training.ts'
import { cues, modes } from '../src/services/programs.ts'
import { workstation } from '../src/i18n/workstation.ts'
import { quickEvents, sourceLabel } from '../src/services/review.ts'
import { csv, display, metrics, numeric, signalValue } from '../src/services/telemetry.ts'

test('language switching changes displayed measurements while CSV and tiny external signals keep their meaning', () => {
  globalThis.document = { documentElement: { lang: 'es' } }
  try {
    assert.equal(display(12500, 'altitude'), '12.500')
    assert.equal(numeric(0.794, 3), '0,794')
    assert.equal(signalValue(17.25), '17,25')
    assert.equal(signalValue(0.0000000025), '2,5E-9')
    assert.equal(signalValue(null), '—')
    assert.equal(csv([[12500, 17.25, 0.794]]), '12500,17.25,0.794\r\n')
    document.documentElement.lang = 'en'
    assert.equal(display(12500, 'altitude'), '12,500')
    assert.equal(signalValue(17.25), '17.25')
    assert.equal(numeric(0.794, 3), '0.794')
  } finally {
    delete globalThis.document
  }
})

test('Spanish covers literal messages, system errors, shared labels and interpolation fields', () => {
  const messages = { ...es, ...workstation, ...studio, ...guide }
  const keys = new Set([...Object.values(quickEvents), ...Object.values(sourceLabel),
    ...Object.values(cues), ...Object.values(modes), ...Object.values(reports), ...Object.values(taskInputs),
    ...Object.values(conditionLabels), ...Object.values(sensorNames),
    'Undo', 'Redo', 'Move up', 'Move down', 'Remove step', 'Version saved', 'Direct jump',
    'Zero-length change', 'Fractional panel value', 'Outside planning limits', 'Invalid target altitude',
    'Choose a target different from the starting altitude.', 'Invalid step value',
    'That duration needs a fractional or unsupported rate. No rounding applied.',
    'Equivalent steps', 'Profile unverified', 'Timing break', 'Idle', 'Program ended', 'Program mismatch',
    'Missing step data', 'Start or transition missed', 'Timer mismatch', 'Ambiguous target', 'Step mismatch',
    'Check signal quality', 'Conditions incomplete', 'PILOT TEST unconfirmed', 'Check task inputs and order',
    'Profile changed', 'Procedure changed', 'Task or workload changed', 'Site or pressure changed',
    'Baseline changed', 'Report type changed', 'Task input changed',
    ...Object.values(metrics).map(m => m.label),
    'Data & settings', 'Maintenance', 'Instructor', 'Training', 'Recording begins', 'Phase change',
    'Oximeter data missing', 'Oximeter data resumes', 'Clock repeated or reversed', 'Sequence break',
    'Long interval', 'Inspection', 'Calibration record', 'Sensor observation', 'Service'])
  function collect(n) {
    if (ts.isStringLiteral(n)) keys.add(n.text)
    else if (ts.isConditionalExpression(n)) { collect(n.whenTrue); collect(n.whenFalse) }
  }
  function inspect(n) {
    if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === 't')
      collect(n.arguments[0])
    if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.name.text === 'messages') {
      for (const property of n.initializer.properties) collect(property.initializer)
    }
    ts.forEachChild(n, inspect)
  }
  for (const path of readdirSync('src', { recursive: true }).filter(p => p.endsWith('.tsx'))) {
    inspect(ts.createSourceFile(path, readFileSync('src/' + path, 'utf8'), ts.ScriptTarget.Latest))
  }
  assert.ok(keys.size > 500)
  assert.deepEqual([...keys].filter(key => !messages[key]), [])
  const fields = text => text.match(/\{\{\w+\}\}/g)?.sort() ?? []
  for (const [en, translated] of Object.entries(messages)) {
    assert.deepEqual(fields(en), fields(translated), en)
  }
})
