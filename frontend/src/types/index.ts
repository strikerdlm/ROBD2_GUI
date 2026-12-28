export const pages = ['monitor', 'sessions', 'analytics', 'programs', 'calculators',
  'connection', 'diagnostics', 'calibration', 'instructor', 'maintenance', 'settings'] as const
export type Page = (typeof pages)[number]

export interface Sample {
  seq: number
  ts: number // UTC epoch milliseconds at acquisition
  deviceTime: string // Device clock, timezone unspecified
  program: number
  altitude: number | null
  target: number | null
  o2: number
  pressure: number // Breathing loop pressure, in H₂O
  elapsed: number | null
  remaining: number | null
  spo2: number | null
  pulse: number | null
  raw: string
}

export type Metric = 'spo2' | 'pulse' | 'o2' | 'pressure' | 'altitude' | 'target'
export type Source = 'demo' | 'device' | 'emulator'
export type EventKind = 'live' | 'review' | 'cue' | 'response' | 'equipment' | 'observation'
export interface Marker { ts: number; seq: number; label: string; kind?: EventKind }
export interface Reference { ts: number; voltage: number; o2: number }
export interface SerialPort { name: string; description: string | null; usb: string | null }
export interface CheckReading {
  command: 'GET INFO' | 'GET STATUS' | 'GET O2 STATUS'
  reply: string | null
  error: string | null
  elapsedMs: number | null
}
export interface BenchCheck { ts: number; port: string | null; readings: CheckReading[] }
export interface Summary {
  id: string
  source: Source
  name: string
  details?: Details
  started: number
  ended: number | null
  count: number
  port: string | null
  status: 'recording' | 'complete' | 'interrupted'
}
export interface Recording extends Summary { markers: Marker[] }
export interface Session extends Recording { samples: Sample[] }

export interface Snapshot {
  language?: 'en' | 'es' | null
  backupFailed?: boolean
  link: string | null
  port: string | null
  error: string | null
  errors: number
  age: number | null
  recording: Recording | null
  samples: Sample[]
}
export interface Monitor extends Snapshot {
  source: 'demo' | 'device'
  online: boolean
  busy: boolean
}

export interface Study {
  study: string
  subject: string
  tags: string
}

export interface Step { mode: 'HLD' | 'CHG'; altitude: number; value: number }
export interface Plan { name: string; steps: Step[]; units: 's' | 'min'; slot: number }
export interface Review extends Study { revision: number; notes: string; plan: Plan | null }
export interface Details extends Partial<Review> {
  version?: string
  check?: BenchCheck | null
  streams?: LabStream[]
  streamStats?: LabStatus[]
}
export interface LabStream {
  name: string
  type: string
  channels: number
  rate: number
  text: boolean
}
export interface LabStatus {
  state: 'opening' | 'receiving' | 'unavailable' | 'quiet'
  count: number
  dropped: number
  correction: number | null
  labels?: { name: string; unit: string }[]
}
export type LabPoint = [number, (string | number | null)[], number, number]
export interface SerialFrame {
  n: number
  poll: boolean
  command: string
  responseHex: string
  elapsedMs: number
  ts: number
  seq?: number
  error?: string
}
export interface ServiceRecord {
  id: string
  equipment: string
  date: string
  due: string | null
  note: string
  action: 'calibration' | 'service' | 'inspection' | 'sensor'
  readings?: Partial<Record<'air' | 'oxygen', Reference>>
}
