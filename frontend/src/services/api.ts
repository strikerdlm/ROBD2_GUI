import { createStore, del, get, set, values } from 'idb-keyval'
import type { Session, Summary } from '../types'

export const bridge = document.documentElement.hasAttribute('data-bridge')

export async function api<T>(path: string, body?: object, method = body ? 'POST' : 'GET'): Promise<T> {
  let response
  try {
    response = await fetch('/api/' + path, {
      method,
      headers: { 'X-ROBD2': '1', 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(6000),
      cache: 'no-store',
    })
  } catch {
    throw Error('bridge_offline')
  }
  const result = await response.json()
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
  return [...saved, ...hardware].sort((a, b) => b.started - a.started)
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
