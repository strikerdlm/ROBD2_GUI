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
  outsidePlan?: boolean
  raw: string
}

export type Metric = 'spo2' | 'pulse' | 'o2' | 'pressure' | 'altitude' | 'target'
export type Source = 'demo' | 'device' | 'emulator'
export type EventKind = 'live' | 'review' | 'cue' | 'response' | 'equipment' | 'observation'
  | 'recognition' | 'prompt' | 'prompted' | 'action' | 'verified' | 'recovery' | 'override' | 'baseline' | 'signal'
export interface Marker {
  ts: number; seq: number; label: string; kind?: EventKind
  pressedAt?: number; receivedAt?: number; sampleAt?: number; timing?: 'press' | 'receipt' | 'uncertain'
}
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
  check?: BenchCheck | null
  readback?: Readback | null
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

export type TimeUnit = 's' | 'min'
export interface Units { hold: TimeUnit; rate: TimeUnit }
export type ProgramMode = 'unknown' | 'HRT' | 'FSHT' | 'OSFT'
export type Cue = 'baseline' | 'task' | 'call' | 'observe' | 'review'
export interface Step { mode: 'HLD' | 'CHG'; altitude: number; value: number; cue?: Cue }
export interface Plan {
  name: string; steps: Step[]; slot: number
  // Old drafts use a single unit for both fields. New drafts store seconds
  // and ft/min regardless of the presentation chosen for the worksheet.
  units: TimeUnit; rateUnits?: TimeUnit; display?: Units
  title?: string; mode?: ProgramMode; revisionNo?: number; example?: boolean
}
export interface UnitEvidence {
  panel: Units; wire: Units; mode: ProgramMode; reference: string; confirmedAt: number
}
export interface Readback {
  id: string; slot: number; name: string; started: number; ts: number
  identity: string | null; steps: Step[]; complete: boolean; frames: SerialFrame[]
  evidence?: UnitEvidence; error?: string; simulated?: boolean
}
export interface Conditions {
  protocol: string; task: string; workload: string; baseline: string; observer: string
  prerequisites: boolean; pilotTest: boolean
  elevation: number | null; pressure: number | null; pressureSource: string; pressureAt: number | null
}
export interface Reflection {
  learner: string; observed: string; decision: string; rehearse: string
  recovery: string; followUp: string; reviewer: string; symptoms: string[]
}
export interface Trial { target: 'left' | 'right'; response: 'left' | 'right' | null; ms: number | null }
export interface TaskRun {
  phase: 'baseline' | 'followup'; version: 'arrows-1'; started: number; ended: number
  input: 'keys' | 'pointer' | 'mixed' | 'none'; trials: Trial[]
}
export interface CapturePlan {
  plan: Plan | null; conditions: Conditions | null
  readback?: Readback | null; capturedAt: number; readChanged?: boolean
}
export interface Review extends Study { revision: number; notes: string; plan: Plan | null; reflection?: Reflection }
export interface SensorBinding {
  stream: number; channel: number; role: 'etco2' | 'respiration' | 'station'
  unit: 'mmHg' | 'kPa' | 'bpm' | 'hPa'
}
export interface StartDetails extends Study {
  selectedPlan?: Plan; conditions?: Conditions; sensors?: SensorBinding[]; readId?: string
}
export interface Details extends Partial<Review> {
  version?: string
  capture?: CapturePlan
  tasks?: TaskRun[]
  sensors?: SensorBinding[]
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
  sensor?: { quality: 'unknown' | 'unit' | 'invalid' | 'valid' | 'stale'; value: number | null; ts: number; accepted?: number }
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
