// Menú principal: qué requiere atención (domain/menu.js) y cuándo se pregunta «¿reiniciar ya?» (application/update-center.js).
import './_setup.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { NEW_FEATURES, TABS, computeAttention, markSeen } from '../../src/domain/menu.js'
import { createUpdateCenter } from '../../src/application/update-center.js'
import { getMenuPrefs, setMenuPrefs } from '../../src/application/preferences.js'

const base = { update: { version: '1.0.0', pending: null, needsReinstall: false }, session: { loggedIn: true }, sourceMode: 'auto', simulating: false, seen: NEW_FEATURES.map((f) => f.id) }

test('atención: sin nada pendiente no se marca ninguna pestaña', () => {
  const a = computeAttention(base)
  assert.deepEqual(a.items, []); assert.equal(a.urgent, false)
  assert.ok(TABS.every((t) => a.tabs[t] === false))
})

test('atención: actualización lista marca Inicio y es urgente; una versión no mayor no cuenta', () => {
  let a = computeAttention({ ...base, update: { version: '1.0.0', pending: '1.0.1' } })
  assert.deepEqual(a.items.map((i) => i.kind), ['update']); assert.equal(a.tabs.home, true); assert.equal(a.urgent, true)
  a = computeAttention({ ...base, update: { version: '1.0.1', pending: '1.0.1' } })
  assert.deepEqual(a.items, [])
  a = computeAttention({ ...base, update: { version: '1.0.0', pending: '1.0.1', needsReinstall: true } })
  assert.deepEqual(a.items.map((i) => i.kind), ['reinstall'])        // reinstalar manda sobre «reiniciar»
})

test('atención: falta sesión solo cuando la fuente elegida la exige', () => {
  assert.deepEqual(computeAttention({ ...base, session: { loggedIn: false }, sourceMode: 'coachless' }).items.map((i) => i.kind), ['login'])
  assert.deepEqual(computeAttention({ ...base, session: { loggedIn: false }, sourceMode: 'auto' }).items, [])
  assert.deepEqual(computeAttention({ ...base, session: { loggedIn: false }, sourceMode: 'lolalytics' }).items, [])
})

test('atención: la simulación avisa pero no es urgente fuera del menú', () => {
  const a = computeAttention({ ...base, simulating: true })
  assert.deepEqual(a.items.map((i) => i.kind), ['sim']); assert.equal(a.urgent, false)
})

test('atención: las novedades marcan su pestaña (y Inicio) hasta que se ven; no son urgentes', () => {
  const a = computeAttention({ ...base, seen: [] })
  assert.ok(a.items.every((i) => i.kind === 'new')); assert.equal(a.urgent, false)
  for (const f of NEW_FEATURES) assert.equal(a.tabs[f.tab], true)
  assert.equal(a.tabs.home, true)
})

test('markSeen: sin duplicados, con tope y tolera basura', () => {
  assert.deepEqual(markSeen(['a'], ['a', 'b']), ['a', 'b'])
  assert.deepEqual(markSeen(null, ['x']), ['x'])
  assert.equal(markSeen(Array.from({ length: 60 }, (_, i) => 'k' + i), ['z']).length, 50)
  assert.deepEqual(markSeen([], [1, 'ok']), ['ok'])
})

test('menú: lo visto se guarda solo como ids y se sanea', () => {
  DataStore.remove('draftsage/menu')
  assert.deepEqual(getMenuPrefs(), { seen: [] })
  setMenuPrefs({ seen: ['clash', 5, null] })
  assert.deepEqual(getMenuPrefs(), { seen: ['clash'] })
  DataStore.set('draftsage/menu', 'corrupto')
  assert.deepEqual(getMenuPrefs(), { seen: [] })
})

// ---------- centro de actualizaciones ----------
function center({ build = { version: '1.0.0', pending: null }, check, busy = false, choice = 'later' } = {}) {
  const t = { build: { ...build }, asked: [], reloads: 0, timers: [], emits: 0, busy, check }
  const c = createUpdateCenter({
    getBuild: () => t.build, getCheck: () => t.check, reload: () => { t.reloads++ }, busy: () => t.busy,
    ask: async (i) => { t.asked.push(i.version); return choice }, schedule: (fn, ms) => t.timers.push({ fn, ms }), emit: () => { t.emits++ },
  })
  return { t, c }
}
const flush = () => new Promise((r) => setImmediate(r))

test('centro: pregunta una sola vez por versión y reinicia si el usuario acepta', async () => {
  const { t, c } = center({ build: { version: '1.0.0', pending: '1.0.1' }, choice: 'restart' })
  c.maybeAsk(); c.maybeAsk(); await flush()
  assert.deepEqual(t.asked, ['1.0.1']); assert.equal(t.reloads, 1)
})

test('centro: «más tarde» no vuelve a preguntar la misma versión (el puntito sigue en el botón)', async () => {
  const { t, c } = center({ build: { version: '1.0.0', pending: '1.0.1' }, choice: 'later' })
  c.maybeAsk(); await flush(); c.onLoaderEvent(); await flush()
  assert.deepEqual(t.asked, ['1.0.1']); assert.equal(t.reloads, 0); assert.equal(c.state().pending, '1.0.1')
  t.build.pending = '1.0.2'; c.onLoaderEvent(); await flush()          // otra versión sí
  assert.deepEqual(t.asked, ['1.0.1', '1.0.2'])
})

test('centro: en selección o partida espera y pregunta cuando termina', async () => {
  const { t, c } = center({ build: { version: '1.0.0', pending: '1.0.1' }, busy: true })
  c.maybeAsk(); c.maybeAsk(); await flush()
  assert.deepEqual(t.asked, []); assert.equal(t.timers.length, 1)      // un solo reintento programado, no uno por llamada
  t.timers[0].fn(); await flush()
  assert.deepEqual(t.asked, []); assert.equal(t.timers.length, 2)      // sigue ocupado: reintenta
  t.busy = false; t.timers[1].fn(); await flush()
  assert.deepEqual(t.asked, ['1.0.1'])
})

test('centro: sin versión pendiente (o no mayor que la actual) no pregunta nada', async () => {
  for (const build of [{ version: '1.0.0', pending: null }, { version: '1.0.1', pending: '1.0.1' }, { version: '1.0.2', pending: '1.0.1' }]) {
    const { t, c } = center({ build }); c.maybeAsk(); await flush(); assert.deepEqual(t.asked, [])
  }
})

test('centro: buscar a petición solo existe si el loader lo ofrece, no se solapa y pregunta si encuentra algo', async () => {
  let { t, c } = center({ build: { version: '1.0.0', pending: null } })
  assert.equal(c.state().canCheck, false); assert.equal(await c.checkNow(), null)
  ;({ t, c } = center({ check: async () => { t.build.pending = '1.0.3'; return { status: 'downloaded', version: '1.0.3' } } }))
  const [a, b] = await Promise.all([c.checkNow(), c.checkNow()])
  assert.equal(a.status, 'downloaded'); assert.equal(b?.status ?? 'downloaded', 'downloaded')
  await flush(); assert.deepEqual(t.asked, ['1.0.3']); assert.equal(c.state().checking, false)
  ;({ t, c } = center({ check: async () => { throw new Error('x') } }))
  assert.deepEqual(await c.checkNow(), { status: 'error', reason: 'red' })
})

test('centro: recargar el cliente nunca lanza', () => {
  const c = createUpdateCenter({ getBuild: () => ({ version: '1.0.0' }), reload: () => { throw new Error('no') }, busy: () => false, ask: async () => 'later' })
  c.restartNow()
})
