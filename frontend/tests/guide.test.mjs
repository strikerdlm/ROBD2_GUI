import assert from 'node:assert/strict'
import test from 'node:test'
import { readdirSync, readFileSync } from 'node:fs'
import { pages } from '../src/types/index.ts'
import { lessons, topics } from '../src/guide/catalog.ts'
import { areas, browse, initialTopic, locales, preference, timeLabel } from '../src/guide/navigation.ts'
import { tracks } from '../src/guide/tracks.ts'
import { es } from '../src/i18n/translations.ts'
import { studio } from '../src/i18n/studio.ts'
import { workstation } from '../src/i18n/workstation.ts'
import { guide } from '../src/i18n/guide.ts'

test('every screen has an opening lesson, a Spanish label and complete written instructions', () => {
  const messages = { ...es, ...workstation, ...studio, ...guide }
  assert.deepEqual(Object.keys(areas).sort(), [...pages, 'workstation'].sort())
  for (const [page, title] of Object.entries(areas)) {
    assert.ok(messages[title], title)
    assert.equal(lessons[initialTopic(page)].page, page)
  }
  assert.equal(initialTopic('programs', 'versions'), 'versions')
  assert.equal(initialTopic('monitor', '../../api/state'), 'monitor')
  assert.equal(initialTopic('sessions', 'constructor'), 'sessions')
  for (const id of topics) {
    assert.match(id, /^[a-z]+(-[a-z]+)*$/)
    const { en, es, page } = lessons[id]
    assert.ok(areas[page])
    for (const lines of [en, es]) {
      assert.equal(lines.length, 4)
      assert.ok(lines.every(line => line.trim() === line && line.length > 5 && !line.includes('{{')), id)
    }
    assert.notDeepEqual(en, es)
  }
})

test('search keeps the current section first, matches accents and technical aliases, and never drops a lesson', () => {
  const ids = (query, lang = 'es') => browse('design', lang, query, text => text).flatMap(group => group.ids)
  const all = ids('')
  assert.equal(all[0], 'design')
  assert.deepEqual(all.sort(), topics.slice().sort())
  assert.ok(ids('codigo    sesion').includes('record'))
  assert.ok(ids('PRESIÓN').includes('conditions'))
  assert.ok(ids('spO₂').includes('monitor'))
  assert.ok(ids('spo2').includes('monitor'))
  assert.ok(ids('LSL').includes('streams'))
  assert.ok(ids('study tags', 'en').includes('record'))
  assert.ok(ids('XDF', 'en').includes('device-export'))
  assert.deepEqual(ids('nonexistentxyz'), [])
})

test('the bundle includes a seekable local MP3 for each advertised recording and no private sources', () => {
  assert.deepEqual(Object.keys(tracks.en).sort(), topics.slice().sort())
  assert.deepEqual(topics.filter(id => !tracks.es[id]), ['conditions', 'schedule', 'recovery'])
  assert.deepEqual(readdirSync('public/guide').sort(), Object.values(locales).sort())
  for (const [lang, locale] of Object.entries(locales)) {
    const directory = 'public/guide/' + locale
    const ids = Object.keys(tracks[lang])
    assert.deepEqual(readdirSync(directory).sort(), ids.map(id => id + '.mp3').sort())
    for (const id of ids) {
      assert.ok(lessons[id])
      const path = directory + '/' + id + '.mp3'
      const [second, third, duration] = tracks[lang][id]
      assert.ok(second > 0 && second < third && third < duration, path)
      // The local export is MPEG-1 Layer III, mono, 32 kHz with a Xing seek table.
      const data = readFileSync(path)
      assert.equal(data.readUInt16BE(0), 0xfffb, path)
      assert.equal(data[2] & 12, 8, path)
      assert.equal(data[3] >> 6, 3, path)
      assert.equal(data.toString('ascii', 21, 25), 'Xing', path)
      assert.equal(data.readUInt32BE(33), data.length, path)
      const seconds = data.readUInt32BE(29) * 1152 / 32000
      assert.ok(Math.abs(seconds - duration) < 0.1, path)
    }
  }
})

test('safe playback defaults allow a silent volume and reject corrupt settings', () => {
  const remembered = new Map()
  globalThis.localStorage = { getItem: key => remembered.get(key) ?? null }
  try {
    assert.equal(preference('speed'), 1)
    assert.equal(preference('volume'), 0.75)
    remembered.set('guide-speed', '1.25')
    remembered.set('guide-volume', '0')
    assert.equal(preference('speed'), 1.25)
    assert.equal(preference('volume'), 0)
    remembered.set('guide-speed', 'Infinity')
    remembered.set('guide-volume', '-1')
    assert.equal(preference('speed'), 1)
    assert.equal(preference('volume'), 0.75)
    assert.equal(timeLabel(66.73), '1:06')
  } finally {
    delete globalThis.localStorage
  }
})
