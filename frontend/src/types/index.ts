export const pages = ['monitor', 'sessions', 'analytics', 'programs', 'calculators',
  'connection', 'diagnostics', 'calibration'] as const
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
export type Source = 'demo' | 'device'
export interface Marker { ts: number; seq: number; label: string }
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
  started: number
  ended: number | null
  count: number
  port: string | null
  status: 'recording' | 'complete' | 'interrupted'
}
export interface Recording extends Summary { markers: Marker[] }
export interface Session extends Recording { samples: Sample[] }

export interface Snapshot {
  link: string | null
  port: string | null
  error: string | null
  errors: number
  age: number | null
  recording: Recording | null
  samples: Sample[]
}
export interface Monitor extends Snapshot {
  source: Source
  online: boolean
  busy: boolean
}
