#!/usr/bin/env node
// Convierte un volcado de lol_wamp_record_dump (JSON) en fixtures de Champ Select ANONIMIZADOS.
// Uso: node dev/tools/make-fixture.mjs <volcado.json> <escenario> [--name "Nombre real" --tag "TAG"]
// Escribe dev/fixtures/champ-select/<escenario>/{sessions.json, events.json, README.md}.
// Anonimiza: UUID/PUUID, ids de invocador/cuenta, gameName/tagLine, JWT y contraseñas de chat.
// No se distribuye (dev/).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const args = process.argv.slice(2)
const [src, scenario] = args
if (!src || !scenario) {
  console.error('uso: make-fixture.mjs <volcado.json> <escenario> [--name N] [--tag T]')
  process.exit(1)
}
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null }
const realNames = [opt('--name'), opt('--tag')].filter(Boolean)

const dump = JSON.parse(readFileSync(src, 'utf8'))
const entries = (dump.entries || []).filter((e) => e.kind === 'event')

// ── anonimización ───────────────────────────────────────────────────────────
const uuidMap = new Map()
const fakeUuid = (u) => {
  if (!uuidMap.has(u)) uuidMap.set(u, `00000000-0000-4000-8000-${String(uuidMap.size + 1).padStart(12, '0')}`)
  return uuidMap.get(u)
}
const idMap = new Map()
const fakeId = (n) => {
  if (!idMap.has(n)) idMap.set(n, 1000000000000000 + idMap.size + 1)
  return idMap.get(n)
}
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi
const JWT = /eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g
const BIG_ID_KEYS = new Set(['summonerId', 'accountId', 'toSummonerId', 'obfuscatedSummonerId'])
const NAME_KEYS = { gameName: 'Jugador Prueba', summonerName: 'Jugador Prueba', displayName: 'Jugador Prueba', tagLine: 'TEST', playerAlias: '' }

function clean(v, key) {
  if (typeof v === 'string') {
    let s = v.replace(JWT, 'REDACTED').replace(UUID, fakeUuid)
    for (const n of realNames) s = s.split(n).join('Jugador Prueba')
    return s
  }
  if (typeof v === 'number') return BIG_ID_KEYS.has(key) && v > 1e9 ? fakeId(v) : v
  if (Array.isArray(v)) return v.map((x) => clean(x))
  if (v && typeof v === 'object') {
    const o = {}
    for (const [k, x] of Object.entries(v)) {
      if (k === 'jwt' || k === 'multiUserChatPassword' || k === 'chatDetails') { o[k] = 'REDACTED'; continue }
      if (k in NAME_KEYS && typeof x === 'string' && x) { o[k] = NAME_KEYS[k]; continue }
      o[k] = clean(x, k)
    }
    return o
  }
  return v
}

// ── extracción ──────────────────────────────────────────────────────────────
const t0 = entries.length ? entries[0].wallTs ?? entries[0].ts : 0
const rel = (e) => Math.round((e.wallTs ?? e.ts) - t0)
const parse = (p) => { try { return typeof p === 'string' ? JSON.parse(p) : p } catch { return null } }
const data = (e) => { const p = parse(e.payload ?? e.data ?? e.body); return p && 'data' in p ? p.data : p }

const SESSION = '/lol-champ-select/v1/session'
const KEEP = [
  '/lol-gameflow/v1/gameflow-phase', '/lol-lobby/v2/lobby', '/lol-champ-select/v1/summoners/',
  '/lol-champ-select/v1/pickable-champion-ids', '/lol-champ-select/v1/bannable-champion-ids',
  '/lol-perks/v1/currentpage', '/lol-perks/v1/pages',
]
const sessions = []
const events = []
for (const e of entries) {
  const uri = e.uri || ''
  const eventType = (parse(e.payload ?? e.data ?? e.body) || {}).eventType
  if (uri === SESSION) {
    const s = data(e)
    if (!s) continue
    sessions.push({ t: rel(e), eventType, phase: s.timer?.phase ?? null, session: clean(s) })
  } else if (KEEP.some((k) => uri === k || uri.startsWith(k))) {
    events.push({ t: rel(e), uri: clean(uri), eventType, data: clean(data(e)) })
  }
}

// Deja solo las sesiones donde cambia algo (fase, acciones, campeones, hechizos, skin)
const sig = (s) => JSON.stringify([
  s.timer?.phase, s.actions, s.bans,
  (s.myTeam || []).map((p) => [p.championId, p.championPickIntent, p.spell1Id, p.spell2Id, p.selectedSkinId, p.assignedPosition]),
  (s.theirTeam || []).map((p) => [p.championId, p.championPickIntent, p.assignedPosition]),
  s.benchChampions,
])
const uniq = []
let last = ''
for (const x of sessions) {
  const g = sig(x.session)
  if (g !== last) { uniq.push(x); last = g }
}

const out = join(here, '..', 'fixtures', 'champ-select', scenario)
mkdirSync(out, { recursive: true })
writeFileSync(join(out, 'sessions.json'), JSON.stringify(uniq, null, 1) + '\n')
writeFileSync(join(out, 'events.json'), JSON.stringify(events, null, 1) + '\n')
console.log(`${scenario}: ${sessions.length} sesiones (${uniq.length} distintas), ${events.length} eventos → ${resolve(out)}`)
