import { ValidationSteps } from './BenchTools'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ClipboardCheck, Download, ScanLine } from 'lucide-react'
import type { BenchCheck, Monitor } from '../types'
import { checkReport, interpretation } from '../services/check'
import { checkDevice } from '../services/monitor'
import { download, numeric } from '../services/telemetry'
import { Problem } from './UI'

const labels = {
  'GET INFO': 'Instrument identity',
  'GET STATUS': 'Device status',
  'GET O2 STATUS': 'O₂ source pressure',
}

export function DeviceCheck({ monitor, active }: { monitor: Monitor; active: boolean }) {
  const { t } = useTranslation()
  const [check, setCheck] = useState<BenchCheck | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [checking, setChecking] = useState(false)
  async function run() {
    setProblem(null)
    setCheck(null)
    setChecking(true)
    try { setCheck(await checkDevice()) }
    catch (e) { setProblem((e as Error).message) }
    finally { setChecking(false) }
  }

  return <section className="card stack panel device-check" aria-busy={checking}>
    <div className="row between wrap">
      <h2 className="row"><ClipboardCheck />{t('Bench check')}</h2>
      <button className="primary" disabled={!active || monitor.busy || !!monitor.recording} onClick={run}>
        <ScanLine />{t(checking ? 'Checking…' : 'Run check')}
      </button>
    </div>
    <p>{t('Read the identity, system status and O₂ supply flag once. Confirm the current state on the instrument.')}</p>
    {monitor.recording && <p>{t('Stop the current recording first.')}</p>}
    <Problem code={problem === monitor.error ? null : problem} />
    {check && active && check.port === monitor.port && <>
      <div className="row between wrap">
        <b className={'badge' + (check.port ? '' : ' demo')}>{check.port ?? t('Demo mode')}</b>
        <span>{t('Snapshot')} · {new Date(check.ts).toISOString().slice(0, 19).replace('T', ' ')} UTC</span>
      </div>
      <div className="status-grid" role="status">
        {check.readings.map(reading => {
          const { label, tone } = interpretation(reading)
          const { command, elapsedMs, reply, error } = reading
          return <div key={command}>
            <span>{t(labels[command])}</span>
            <strong className={tone}>{tone === 'identity' ? label : t(label)}</strong>
            <small>{command}{tone !== 'identity' && ' → ' + (reply ?? error ?? '—')}</small>
            {elapsedMs != null && <small>{t('Round trip')} · {numeric(elapsedMs, 2, 0)} ms</small>}
          </div>
        })}
      </div>
      <div className="row between wrap">
        <p>{check.port ? t('The JSON file may include the instrument serial number.') : t('Simulated responses only.')}</p>
        <button onClick={() => download(checkReport(check), 'robd2_check_' +
          (check.port ?? 'demo') + '_' + check.ts + '.json', 'application/json')}>
          <Download />{t('Export check')}
        </button>
      </div>
      {check.port && !monitor.recording && <ValidationSteps key={check.ts} check={check} monitor={monitor} />}
    </>}
  </section>
}
