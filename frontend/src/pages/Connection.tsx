import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Cable, FlaskConical, RefreshCw } from 'lucide-react'
import type { Monitor, SerialPort } from '../types'
import { api, bridge } from '../services/api'
import { connect, disconnect, startDemo } from '../services/monitor'
import { numeric } from '../services/telemetry'
import { Heading, Problem } from '../components/UI'

export function Connection({ monitor, goMonitor }: { monitor: Monitor; goMonitor: () => void }) {
  const { t } = useTranslation()
  const [ports, setPorts] = useState<SerialPort[]>([])
  const [selected, setSelected] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const { port, recording, busy, source, age, errors } = monitor
  const demo = source === 'demo'
  const disabled = !!recording || busy
  const stale = port && (age == null || age > 5 || errors > 0)

  async function scan() {
    setLoading(true)
    setProblem(null)
    try {
      const items = await api<SerialPort[]>('ports?details=true')
      setPorts(items)
      setSelected(prev => items.some(p => p.name === prev) ? prev : items.length === 1 ? items[0].name : '')
    } catch (error) {
      setPorts([])
      setSelected('')
      setProblem((error as Error).message)
    }
    finally { setLoading(false) }
  }

  useEffect(() => {
    if (bridge) {
      const timeout = setTimeout(scan, 0)
      return () => clearTimeout(timeout)
    }
  }, [])

  async function change(action: () => void | Promise<void>, redirect = false) {
    setProblem(null)
    try {
      await action()
      // A slow USB adapter can finish opening after the user changed pages.
      if (redirect && location.hash === '#connection') goMonitor()
    } catch (error) { setProblem((error as Error).message) }
  }

  return <>
    <Heading title={t('Connection')} description={t('Select one data source at a time. Switching sources clears the live buffer.')} />
    {recording && <div className="notice">{t('Stop the current recording first.')}</div>}
    <Problem code={problem === monitor.error ? null : problem} />
    <div className="columns" data-guide-topic={demo ? 'demo' : stale ? 'reconnect' : 'connect'}>
      <section className="card panel stack">
        <h2 className="row"><Cable /> {t('Serial device')}</h2>
        <p>RS-232C · 9600 baud · 8N1 · {t('Read only')}</p>
        {port ? <>
          <div className="row between"><b>{port}</b><span>{t('Sample age')} {numeric(age, 1)} s</span></div>
          <p>{t('Consecutive errors')} · {errors}</p>
          <div className="row between wrap">
            <button disabled={disabled} onClick={() => change(disconnect)}>{t('Disconnect')}</button>
            <a href="#diagnostics">{t('Bench check')}</a>
          </div>
        </> : bridge ? <>
          <label>{t('Port')}
            <select value={selected} onChange={e => setSelected(e.target.value)} disabled={busy || loading || !ports.length}>
              {!ports.length && <option value="">{t(loading ? 'Searching…' : 'No serial ports detected')}</option>}
              {ports.length > 1 && <option value="">{t('Select a port')}</option>}
              {ports.map(p => <option key={p.name} value={p.name}>
                {[p.name, p.description, p.usb].filter(Boolean).join(' · ')}
              </option>)}
            </select>
          </label>
          <div className="row wrap">
            <button disabled={loading || busy} onClick={scan}><RefreshCw />{t('Refresh')}</button>
            <button className="primary" disabled={disabled || loading || !selected}
              onClick={() => change(() => connect(selected), true)}>{t('Connect')}</button>
          </div>
          <p>{!loading && !ports.length
            ? t('Check the USB adapter driver in Device Manager, then refresh the port list.')
            : t('Use a null modem cable. Confirm the ROBD2 port before connecting. The first GET RUN ALL reply must be valid.')}</p>
        </> : <>
          <p>{t('This browser preview has no serial access. To use hardware, run the local recorder from the project root after installing the web requirements and building the frontend.')}</p>
          <code>python -m robd2_web</code>
          <p>http://127.0.0.1:8765</p>
        </>}
      </section>
      <section className="card panel stack">
        <h2 className="row"><FlaskConical />{t('ROBD2 Simulator')}</h2>
        <p>{t('Explore the dashboard with synthetic readings every two seconds and ten minutes of example history. No hardware is used.')}</p>
        {demo ? <div className="row wrap">
          <button disabled={disabled} onClick={() => change(disconnect)}>{t('Disconnect')}</button>
          <button onClick={goMonitor} className="primary">{t('Live monitor')}</button>
        </div> : <>
          {port && <p>{t('Disconnect the device to switch to demo mode.')}</p>}
          <button className="primary" disabled={disabled || !!port || !monitor.online}
            onClick={() => change(startDemo, true)}>{t('Start demo')}</button>
        </>}
      </section>
    </div>
    <div className="notice">{t('Times are UTC. Dashes mean unavailable data. Pulse and SpO₂ require Pilot Test mode and a valid probe. Step times and altitude require an active program.')}</div>
  </>
}
