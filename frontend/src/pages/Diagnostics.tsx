import { TraceConsole } from '../components/BenchTools'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Send, SquareTerminal } from 'lucide-react'
import { Heading, Problem } from '../components/UI'
import { DeviceCheck } from '../components/DeviceCheck'
import { query } from '../services/monitor'
import { clock } from '../services/telemetry'
import type { Monitor } from '../types'

const commands = [
  'GET RUN ALL', 'GET INFO', 'GET STATUS', 'GET O2 STATUS', 'GET RUN ALT', 'GET RUN FINALALT',
  'GET RUN O2CONC', 'GET RUN BLPRESS', 'GET RUN ELTIME', 'GET RUN REMTIME',
  'GET RUN SPO2', 'GET RUN PULSE', 'GET MASKFLOW', 'GET O2FAILFLOW',
  ...Array.from({ length: 16 }, (_, i) => 'GET ADC ' + (i + 1)),
  ...Array.from({ length: 10 }, (_, i) => 'GET MFC ' + i),
]

export function Diagnostics({ monitor, active }: { monitor: Monitor; active: boolean }) {
  const { t } = useTranslation()
  const [selected, setSelected] = useState(commands[0])
  const [entries, setEntries] = useState<{ command: string; reply: string; time: number }[]>([])
  const [problem, setProblem] = useState<string | null>(null)
  const requiresIdle = monitor.source === 'device' && !!monitor.port &&
    ['GET MASKFLOW', 'GET O2FAILFLOW'].includes(selected) && monitor.samples.at(-1)?.program !== 0

  async function read() {
    setProblem(null)
    try {
      const reply = await query(selected)
      setEntries(list => [{ time: Date.now(), command: selected, reply }, ...list.slice(0, 49)])
    } catch (e) { setProblem((e as Error).message) }
  }

  return <>
    <Heading title={t('Diagnostics')} description={t('Read-only requests share the same serial connection as the monitor.')} />
    <DeviceCheck active={active} monitor={monitor} />
    {monitor.source === 'device' && <TraceConsole monitor={monitor} />}
    <Problem code={problem} />
    <section className="card stack panel">
      <div className="row wrap end-align">
        <label className="grow">{t('Status command')}
          <select value={selected} onChange={e => setSelected(e.target.value)}>
            {commands.map(c => <option key={c}>{c}</option>)}
          </select>
        </label>
        <button disabled={!active || monitor.busy || requiresIdle} onClick={read}><Send />{t('Send query')}</button>
      </div>
      {requiresIdle && <p>{t('Configuration reads require an idle ROBD2.')}</p>}
      {monitor.source === 'demo' && <p>{t('Simulated responses only. A dash marks commands unavailable in the simulator.')}</p>}
      {!active && <a href="#connection">{t('Choose source')}</a>}
    </section>
    <section className="card stack panel">
      <div className="row between"><h2 className="row"><SquareTerminal />{t('Query history')}</h2>
        <button disabled={!entries.length} onClick={() => setEntries([])}>{t('Clear')}</button></div>
      {!entries.length && <p>{t('No queries yet')}</p>}
      {entries.map((entry, i) => <div className="log" key={i}>
        <div className="row between"><b>{entry.command}</b>{clock(entry.time)} UTC</div>
        <code>{entry.reply}</code>
      </div>)}
    </section>
  </>
}
