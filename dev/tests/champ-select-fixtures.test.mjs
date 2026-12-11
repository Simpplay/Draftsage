// Pruebas con sesiones REALES de Champion Select grabadas el 2026-12-10 (dev/fixtures/champ-select/*, anonimizadas).
// Fijan lo que el cliente 16.24 hace de verdad (docs/REVIEW-2026-12.md §3): rivales sin assignedPosition, session.bans vacío en Tournament Draft,
// Blind Pick con rivales ocultos, ARAM sin puestos y los hovers/bans que llegan por `actions`.
import './_setup.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const { parseDraftActions, allBans } = await import('../../src/domain/draft-actions.js')
const { createChampSelectProvider } = await import('../../src/infrastructure/lcu/champ-select-provider.js')

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'fixtures', 'champ-select')
const load = (name) => JSON.parse(readFileSync(join(dir, name, 'sessions.json'), 'utf8')).map((x) => x.session).filter((s) => s.myTeam?.length)
const A = load('a-tournament-draft')
const B = load('b-tournament-flex')
const C = load('c-blind-pick')
const D = load('d-aram-solo')

const picks = (s) => s.actions.flat().filter((a) => a.type === 'pick')
const find = (list, fn) => { const s = list.find(fn); assert.ok(s, 'el fixture debería contener esa sesión'); return s }

// Proveedor con un LCU simulado que sirve UNA sesión grabada.
async function contextOf(session, { mode = 'CLASSIC', queueId = 3130 } = {}) {
  const lcuGet = async (path) => {
    if (path === '/lol-gameflow/v1/gameflow-phase') return 'ChampSelect'
    if (path === '/lol-champ-select/v1/session') return session
    if (path === '/lol-gameflow/v1/session') return { gameData: { queue: { gameMode: mode, id: queueId } } }
    return null // ranked-stats: sin rango
  }
  const p = createChampSelectProvider({ lcuGet, rankTimeoutMs: 50 })
  return p.getCurrentContext()
}

test('fixtures: toda sesión grabada se interpreta sin lanzar y con forma coherente', () => {
  for (const s of [...A, ...B, ...C, ...D]) {
    const d = parseDraftActions(s)
    assert.ok(Array.isArray(allBans(s)))
    assert.ok(['ban1', 'pick1', 'ban2', 'pick2', 'done', null].includes(d.phase))
  }
})

test('Tournament Draft: el ban completado NO está en session.bans, solo en actions (allBans lo recupera)', () => {
  const s = find(A, (x) => x.actions.flat().some((a) => a.type === 'ban' && a.completed && a.championId === 412))
  assert.deepEqual(s.bans.myTeamBans, [], 'el cliente 16.24 deja bans vacío en Tournament Draft')
  assert.deepEqual(allBans(s), [412])
  assert.deepEqual(parseDraftActions(s).bans.ally, [412])
})

test('Tournament Draft: un hover de pick sin completar no cuenta como pick; el turno es mío', () => {
  const s = find(A, (x) => picks(x).some((a) => !a.completed && a.championId === 267 && a.isInProgress))
  const d = parseDraftActions(s)
  assert.deepEqual(d.picks.ally, [])
  assert.equal(d.turn.type, 'pick')
  assert.equal(d.turn.isAlly, true)
  assert.equal(d.phase, 'pick1')
})

test('Tournament Draft: myTurn solo cuando me toca a mí (ban en curso)', async () => {
  const s = find(A, (x) => x.actions.flat().some((a) => a.type === 'ban' && a.isInProgress && a.actorCellId === x.localPlayerCellId))
  assert.equal((await contextOf(s)).myTurn, 'ban')
  const hover = find(A, (x) => picks(x).some((a) => !a.completed && a.championId === 267 && a.isInProgress))
  assert.equal((await contextOf(hover)).myTurn, 'pick')
  assert.equal((await contextOf(find(D, (x) => x.timer.phase === 'BAN_PICK'), { mode: 'ARAM', queueId: 3220 })).myTurn, 'pick') // en ARAM elegir carta también es un pick mío
})

test('Tournament Draft: contexto — hover, rol por assignedPosition, rivales revelados SIN posición', async () => {
  const s = find(A, (x) => picks(x).some((a) => !a.completed && a.championId === 267 && a.isInProgress))
  const ctx = await contextOf(s)
  assert.equal(ctx.championId, 267, 'el campeón en hover sale de actions (myTeam.championId sigue en 0)')
  assert.equal(ctx.role, 4, 'utility → Support')
  assert.equal(ctx.mode, 'CLASSIC')
  assert.equal(ctx.enemies.length, 5)
  assert.ok(ctx.enemies.every((e) => e.position === ''), 'theirTeam[].assignedPosition llega siempre vacío')
  assert.equal(ctx.opponentChampionId, undefined, 'sin posición del rival no hay rival de línea directo: lo deduce application/')
  assert.deepEqual(ctx.allies.map((a) => a.position).sort(), ['bottom', 'jungle', 'middle', 'top'])
  assert.deepEqual(ctx.bans, [412])
})

test('Tournament Draft: tras declarar, el campeón sale de myTeam.championId', async () => {
  const s = find(A, (x) => x.myTeam[0].championId === 432 && x.timer.phase === 'FINALIZATION')
  const ctx = await contextOf(s)
  assert.equal(ctx.championId, 432)
  assert.equal(ctx.role, 4)
})

test('Tournament Draft con flex: los aliados traen puesto aunque el campeón no sea típico de él; los rivales no', async () => {
  const s = find(B, (x) => picks(x).some((a) => !a.completed && a.championId === 555))
  const ctx = await contextOf(s)
  assert.equal(ctx.championId, 555)
  assert.equal(ctx.role, 4)
  assert.deepEqual(ctx.allies.map((a) => a.championId + ':' + a.position).sort(), ['147:top', '43:middle', '50:bottom', '80:jungle'])
  assert.ok(ctx.enemies.every((e) => e.position === ''))
  assert.deepEqual(ctx.bans, [238])
})

test('Blind Pick: picks simultáneos, una sola acción, rivales ocultos (championId 0) → enemies vacío', async () => {
  const s = find(C, (x) => picks(x).some((a) => a.championId === 267 && !a.completed))
  assert.equal(picks(s).length, 1)
  assert.equal(s.hasSimultaneousPicks, true)
  const ctx = await contextOf(s, { queueId: 3100 })
  assert.equal(ctx.championId, 267)
  assert.deepEqual(ctx.enemies, [])
  assert.equal(ctx.allies.length, 4)
  assert.deepEqual(ctx.bans, [])
})

test('ARAM All Random: sin puestos → rol «cualquiera» (5), sin campeón hasta elegir carta, modo ARAM', async () => {
  const s = find(D, (x) => x.timer.phase === 'BAN_PICK')
  assert.equal(s.myTeam[0].assignedPosition, '')
  assert.equal(s.benchEnabled, true)
  const ctx = await contextOf(s, { mode: 'ARAM', queueId: 3220 })
  assert.equal(ctx.role, 5)
  assert.equal(ctx.championId, 0)
  assert.equal(ctx.mode, 'ARAM')
  assert.deepEqual(ctx.enemies, [])
})
