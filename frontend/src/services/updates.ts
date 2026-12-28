import manifest from '../../package.json' with { type: 'json' }
const { version } = manifest
export const currentVersion = version
export const releaseHome = 'https://github.com/strikerdlm/ROBD2_GUI/releases'

function numbers(tag: string) {
  const parts = /^v?(\d{1,6})\.(\d{1,6})\.(\d{1,6})(?:-preview\.(\d{1,6}))?$/.exec(tag)
  if (!parts) return null
  return [+parts[1], +parts[2], +parts[3], parts[4] ? +parts[4] : Infinity]
}

export function newer(candidate: string, installed: string) {
  const next = numbers(candidate), base = numbers(installed)
  if (!next || !base) return false
  for (let i = 0; i < next.length; i++) {
    if (next[i] !== base[i]) return next[i] > base[i]
  }
  return false
}

export async function checkUpdates() {
  try {
    // No credentials, device data or current version in the request.
    const response = await fetch('https://api.github.com/repos/strikerdlm/ROBD2_GUI/releases?per_page=30', {
      referrerPolicy: 'no-referrer', credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(8000),
    })
    if (!response.ok) throw Error()
    const releases: { tag_name: string; draft: boolean; prerelease: boolean }[] = await response.json()
    let latest = version
    for (const item of releases) {
      if (item.draft || (item.prerelease && !version.includes('-preview.'))) continue
      if (typeof item.tag_name === 'string' && newer(item.tag_name, latest)) latest = item.tag_name
    }
    return latest === version ? null : latest
  } catch { throw Error('update_failed') }
}
