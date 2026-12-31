import { lessons, topics, type GuideArea, type GuideLanguage, type Topic } from './catalog.ts'

export const areas: Record<GuideArea, string> = {
  workstation: 'Recorder and basics',
  monitor: 'Live monitor',
  connection: 'Connection',
  diagnostics: 'Diagnostics',
  calibration: 'Calibration',
  maintenance: 'Maintenance',
  settings: 'Data & settings',
  analytics: 'Analytics',
  calculators: 'Gas calculators',
  programs: 'Profile Studio',
  instructor: 'Instructor',
  sessions: 'Sessions',
}

export function initialTopic(page?: GuideArea, requested?: string): Topic {
  return topics.find(id => id === requested) ?? topics.find(id => lessons[id].page === page) ?? 'launcher'
}

// Also find features by the abbreviations printed on the instrument and exports.
const keywords: Partial<Record<Topic, string>> = {
  monitor: 'SpO₂ pulse pulso O₂ Pilot Test',
  connect: 'RS232 RS-232 USB COM',
  design: 'profile studio perfiles',
  steps: 'HLD CHG END',
  physiology: 'PaCO₂ PaO₂ SpO₂',
  mapping: 'LSL CO₂ EtCO₂',
  streams: 'LSL',
  'device-export': 'XDF JSON LSL',
  task: 'baseline follow-up',
  reports: '5 6 7 8 9 0',
  shortcuts: '1 2 3 4',
  backup: 'SQLCipher',
}

function fold(value: string) {
  return value.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
    .replaceAll('₂', '2').replace(/[^a-z0-9]+/g, ' ').trim()
}

// Keep the screen that opened the guide at the front even while exploring other topics.
export function browse(current: Topic, language: GuideLanguage, query: string, label: (s: string) => string) {
  const words = fold(query).split(' ')
  const here = lessons[current].page
  return [here, ...(Object.keys(areas) as GuideArea[]).filter(area => area !== here)].map(area => ({
    area,
    ids: topics.filter(id => {
      const lesson = lessons[id]
      if (lesson.page !== area) return false
      const haystack = fold([label(areas[area]), ...lesson[language], keywords[id]].join(' '))
      return words.every(word => haystack.includes(word))
    }),
  })).filter(group => group.ids.length)
}

export function timeLabel(seconds: number) {
  return Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0')
}

export const locales = { en: 'en-US', es: 'es-CO' } as const
export const speeds = [0.75, 0.9, 1, 1.15, 1.25, 1.5]

export function preference(name: 'volume' | 'speed') {
  const raw = localStorage.getItem('guide-' + name)
  const value = Number(raw)
  if (name === 'speed') return speeds.includes(value) ? value : 1
  return raw && value >= 0 && value <= 1 ? value : 0.75
}
