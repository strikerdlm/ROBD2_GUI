import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Activity, BookOpen, Cable, Calculator, ChartColumn, ChevronDown, CircleHelp,
  Clock3, Database, FlaskConical, ListTree, Menu, Moon, PanelLeft,
  MonitorPlay, Radio, ScanLine, Settings2, SquareTerminal, Sun, Wrench, X,
} from 'lucide-react'
import type { Monitor, Page } from '../types'
import { clock } from '../services/telemetry'
import { checkUpdates, releaseHome } from '../services/updates'
import { GuideButton } from '../guide/GuideButton'
import { Language } from './Language'
import { Modal } from './UI'

const navigation = [
  ['Workspace', [
    ['monitor', 'Live monitor', Activity],
    ['sessions', 'Sessions', Database],
    ['analytics', 'Analytics', ChartColumn],
  ]],
  ['Training', [
    ['instructor', 'Instructor', MonitorPlay],
    ['programs', 'Programs', ListTree],
    ['calculators', 'Gas calculators', Calculator],
  ]],
  ['Device', [
    ['connection', 'Connection', Cable],
    ['diagnostics', 'Diagnostics', SquareTerminal],
    ['calibration', 'Calibration', ScanLine],
    ['maintenance', 'Maintenance', Wrench],
    ['settings', 'Data & settings', Settings2],
  ]],
] as const

function Clock() {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])
  return <span className="row utc"><Clock3 /> {clock(now)} <span>UTC</span></span>
}

interface LayoutProps {
  monitor: Monitor
  page: Page
  children: ReactNode
  navigate: (page: Page) => void
}

export function Layout({ monitor, page, navigate, children }: LayoutProps) {
  const { t } = useTranslation()
  const [release, setRelease] = useState<string | null>(null)
  useEffect(() => {
    if (localStorage.getItem('updates') !== 'yes') return
    const id = setTimeout(() => { checkUpdates().then(setRelease).catch(() => {}) }, 1000)
    return () => clearTimeout(id)
  }, [])
  const [small, setSmall] = useState(false)
  const [dark, setDark] = useState(() => localStorage.getItem('theme') === 'dark')
  const [help, setHelp] = useState(false)
  const drawer = useRef<HTMLDialogElement>(null)
  const demo = monitor.source === 'demo'
  const source = demo ? t('ROBD2 Simulator') : monitor.port ?? t('Choose source')
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
    localStorage.setItem('theme', dark ? 'dark' : 'light')
  }, [dark])

  const sidebar = <>
    <div className="brand row"><img src="/wing.svg" alt="" /><strong>ROBD<span>2</span></strong>
      <button className="icon mobile" aria-label={t('Close')} onClick={() => drawer.current?.close()}><X /></button>
    </div>
    <nav aria-label={t('Main navigation')}>
      {navigation.map(([section, links]) => <div className="group" key={section}>
        <h2>{t(section)}</h2>
        {links.map(([route, text, Icon]) =>
          <a key={route} href={'#' + route} title={t(text)} aria-label={t(text)}
            aria-current={page === route ? 'page' : undefined} onClick={() => drawer.current?.close()}>
            <Icon /><span>{t(text)}</span>
            {route === 'sessions' && monitor.recording && <i className="dot red" />}
          </a>)}
      </div>)}
    </nav>
    <div className="sidebar-base">
      <button className="row plain" onClick={() => { drawer.current?.close(); setHelp(true) }}
        title={t('Help & safety')} aria-label={t('Help & safety')}><CircleHelp /><span>{t('Help & safety')}</span></button>
      <div className="version">ROBD2 <span>·</span> {t('Experimental')}</div>
    </div>
  </>

  return <div className={small ? 'shell compact' : 'shell'}>
    <a className="skip" href="#content" onClick={e => {
      e.preventDefault()
      document.getElementById('content')?.focus()
    }}>{t('Skip to content')}</a>
    <aside>{sidebar}</aside>
    <dialog ref={drawer} aria-label={t('Main navigation')} className="drawer"
      onClick={e => { if (e.target === e.currentTarget) drawer.current?.close() }}>
      <div>{sidebar}</div>
    </dialog>
    <div className="workspace">
      <header className="topbar row between">
        <div className="row">
          <button className="icon mobile" aria-label={t('Open navigation')} onClick={() => drawer.current?.showModal()}><Menu /></button>
          <button className="icon desktop" aria-label={t('Toggle sidebar')} onClick={() => setSmall(!small)}><PanelLeft /></button>
          <span className="divider" />
          <button className="row plain source" onClick={() => navigate('connection')} title={t('Connection')}>
            {demo ? <FlaskConical /> : <Radio />}
            <span>{source}</span>
            {demo && <b className="badge demo">{t('Demo mode')}</b>}
            <ChevronDown size={15} />
          </button>
        </div>
        <div className="row utilities">
          <Clock />
          <span className="divider" />
          <GuideButton key={page} page={page} />
          <Language />
          <button className="icon" aria-label={t('Dark mode')} aria-pressed={dark} onClick={() => setDark(!dark)}>
            {dark ? <Sun /> : <Moon />}
          </button>
        </div>
      </header>
      <div id="guide-dock" />
      <main id="content" tabIndex={-1}>
        {release && <div className="notice row between" role="status">
          <a href={releaseHome + '/tag/' + release} target="_blank" rel="noreferrer">{t('Update available')} · {release}</a>
          <button className="icon" aria-label={t('Dismiss')} onClick={() => setRelease(null)}><X /></button>
        </div>}
        {children}
      </main>
    </div>
    {help && <Modal guide="safety" title={t('Help & safety')} close={() => setHelp(false)}>
      <div className="notice"><BookOpen />{t('Experimental research software for supervised aerospace training. Not for clinical use or as a substitute for the device alarms.')}</div>
      <p>{t('Choose the simulator for sample data or connect a device from the local recorder. This interface only sends read requests.')}</p>
      <p>{t('The monitor keeps up to 901 readings. Recording starts with the latest sample. Pause view freezes the display only. Use Sessions to review or export a recording.')}</p>
      <p>{t('Times are UTC. Dashes mean unavailable data. Pulse and SpO₂ require Pilot Test mode and a valid probe. Step times and altitude require an active program.')}</p>
      <button className="primary" onClick={() => { setHelp(false); navigate('connection') }}>{t('Connection')}</button>
    </Modal>}
  </div>
}
