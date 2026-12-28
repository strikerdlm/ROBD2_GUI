import assert from 'node:assert/strict'
import test from 'node:test'
import { readdirSync, readFileSync } from 'node:fs'
import ts from 'typescript'
import { es } from '../src/i18n/translations.ts'
import { workstation } from '../src/i18n/workstation.ts'
import { quickEvents, sourceLabel } from '../src/services/review.ts'
import { metrics } from '../src/services/telemetry.ts'

test('Spanish covers literal messages, system errors, shared labels and interpolation fields', () => {
  const messages = { ...es, ...workstation }
  const keys = new Set([...Object.values(quickEvents), ...Object.values(sourceLabel),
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
  assert.ok(keys.size > 260)
  assert.deepEqual([...keys].filter(key => !messages[key]), [])
  const fields = text => text.match(/\{\{\w+\}\}/g)?.sort() ?? []
  for (const [en, translated] of Object.entries(messages)) {
    assert.deepEqual(fields(en), fields(translated), en)
  }
})
