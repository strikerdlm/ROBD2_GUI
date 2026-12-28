import { createStore, del, get, set, update, values } from 'idb-keyval'
import type { Details, LabPoint, Marker, Review, SerialFrame, Session, Summary } from '../types'

export const bridge = document.documentElement.hasAttribute('data-bridge')

export async function api<T>(path: string, body?: object, method = body ? 'POST' : 'GET', timeout = 10000): Promise<T> {
  let response
  try {
    response = await fetch('/api/' + path, {
      method,
      headers: { 'X-ROBD2': '1', 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(timeout),
      cache: 'no-store',
    })
  } catch {
    throw Error('bridge_offline')
  }
  const result = await response.json().catch(() => { throw Error('bridge_offline') })
  if (!response.ok) throw Error(typeof result.detail === 'string' ? result.detail : 'invalid_request')
  return result as T
}

const demos = createStore('robd2', 'sessions')
export async function saveDemo(session: Session) {
  try {
    await set(session.id, session, demos)
  } catch {
    throw Error('storage_error')
  }
}

export async function listSessions(): Promise<Summary[]> {
  const saved = await values<Session>(demos).catch(() => { throw Error('storage_error') })
  const hardware = bridge ? await api<Summary[]>('sessions') : []
  const summaries = saved.map(({ id, name, source, started, ended, count, status, port, details }) =>
    ({ id, name, source, started, ended, count, status, port, details }))
  return [...summaries, ...hardware].sort((a, b) => b.started - a.started)
}

export async function deleteSession(row: Summary) {
  if (row.source === 'demo') await del(row.id, demos)
  else await api('sessions/' + row.id, undefined, 'DELETE')
}

export async function loadSession(row: Summary): Promise<Session> {
  if (row.source === 'demo') {
    const session = await get<Session>(row.id, demos)
    if (!session) throw Error('session_missing')
    return session
  }
  const session = await api<Session>('sessions/' + row.id)
  // Freeze the count at the first page, even if acquisition is still running.
  while (session.samples.length < session.count) {
    const last = session.samples.at(-1)
    if (!last) throw Error('session_missing')
    const next = await api<Session>('sessions/' + row.id + '?after=' + last.seq)
    if (!next.samples.length) throw Error('session_missing')
    session.samples.push(...next.samples.slice(0, session.count - session.samples.length))
  }
  return session
}

export async function updateReview(session: Session, review: Review) {
  if (session.source === 'device') {
    return api<Details>('sessions/' + session.id + '/review', review, 'PUT')
  }
  const details = { ...session.details, ...review, revision: review.revision + 1 }
  if (session.source === 'demo' && !session.id.startsWith('example-')) {
    await update<Session>(session.id, current => {
      if (!current) throw Error('session_missing')
      if ((current.details?.revision ?? 0) !== review.revision) throw Error('edit_conflict')
      return { ...current, details }
    }, demos)
  }
  return details
}

export async function annotate(session: Session, marker: Marker) {
  if (session.source === 'device') {
    return api<Marker>('sessions/' + session.id + '/annotations', { label: marker.label, seq: marker.seq })
  }
  if (session.source === 'demo' && !session.id.startsWith('example-')) {
    await update<Session>(session.id, current => {
      if (!current) throw Error('session_missing')
      return { ...current, markers: [...current.markers, marker] }
    }, demos)
  }
  return marker
}

export async function loadTrace(id: string) {
  let cursor = 0
  const frames: SerialFrame[] = []
  while (true) {
    const next = await api<SerialFrame[]>('sessions/' + id + '/trace?after=' + cursor)
    frames.push(...next)
    if (next.length < 1000) return frames
    cursor = next[next.length - 1].n
  }
}

export async function loadSignal(id: string, index: number) {
  let cursor = 0
  const points: LabPoint[] = []
  while (true) {
    const chunks = await api<{ cursor: number; points: LabPoint[] }[]>('sessions/' + id +
      '/streams/' + index + '?after=' + cursor)
    for (const chunk of chunks) {
      if (points.length + chunk.points.length > 300000) throw Error('stream_large')
      points.push(...chunk.points)
      cursor = chunk.cursor
    }
    if (chunks.length < 32) return points
  }
}

export async function exportXdf(session: Session) {
  const res = await fetch('/api/sessions/' + session.id + '/xdf', {
    method: 'POST', headers: { 'X-ROBD2': '1', 'Content-Type': 'application/json' },
    body: JSON.stringify({ consent: true }), cache: 'no-store',
  }).catch(() => { throw Error('bridge_offline') })
  if (!res.ok) throw Error('storage_error')
  const url = URL.createObjectURL(await res.blob())
  const a = document.createElement('a')
  a.href = url
  a.download = 'ROBD2_' + session.started + '.xdf'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}
