// draftsage/src/domain/menu.js — reglas puras del menú principal: pestañas y qué requiere la atención del usuario.
// Sin DOM, sin DataStore, sin red: recibe el estado ya leído y devuelve qué pestañas y avisos marcar con un puntito.

import { compareVersions } from './update.js'
import { needsLogin } from './sources.js'

/** Pestañas, en el orden en que se ven. `home` resume y sirve de punto de partida. */
export const TABS = Object.freeze(['home', 'data', 'helpers', 'apply', 'more'])

/**
 * Funciones añadidas hace poco: se marcan «nuevo» hasta que el usuario abre su pestaña. Quita una entrada cuando ya no sea novedad.
 * `tab` = pestaña donde vive la función.
 */
export const NEW_FEATURES = Object.freeze([{ id: 'clash', tab: 'helpers' }])

/**
 * ¿Qué necesita atención? Cada aviso: `{ id, tab, kind }`. `kind`:
 *   'update'    hay una versión descargada lista (reiniciar la aplica)
 *   'reinstall' hay una versión que exige reinstalar el plugin
 *   'login'     la fuente elegida necesita cuenta de Coachless y no hay sesión
 *   'sim'       hay una simulación activa (los datos NO son de la partida real)
 *   'new'       función nueva que el usuario aún no ha visto (`feature` = id)
 * @param {{update?:{version:string, pending?:string|null, needsReinstall?:boolean}, session?:{loggedIn:boolean}, sourceMode?:string,
 *          simulating?:boolean, seen?:string[]}} s
 * @returns {{items:{id:string, tab:string, kind:string, feature?:string}[], tabs:Record<string, boolean>, urgent:boolean}}
 */
export function computeAttention({ update, session, sourceMode = 'auto', simulating = false, seen = [] } = {}) {
  const items = []
  if (update?.needsReinstall) items.push({ id: 'reinstall', tab: 'home', kind: 'reinstall' })
  else if (update?.pending && compareVersions(update.pending, update.version) === 1) items.push({ id: 'update', tab: 'home', kind: 'update' })
  if (needsLogin(sourceMode) && !session?.loggedIn) items.push({ id: 'login', tab: 'home', kind: 'login' })
  if (simulating) items.push({ id: 'sim', tab: 'home', kind: 'sim' })
  for (const f of NEW_FEATURES) if (!seen.includes(f.id)) items.push({ id: 'new-' + f.id, tab: f.tab, kind: 'new', feature: f.id })
  const tabs = Object.fromEntries(TABS.map((id) => [id, false]))
  for (const it of items) { tabs[it.tab] = true; tabs.home = true }
  // «urgent» = lo que merece un puntito fuera del menú (en el botón DS): actualización, reinstalar o falta de sesión. Las novedades no.
  return { items, tabs, urgent: items.some((i) => i.kind === 'update' || i.kind === 'reinstall' || i.kind === 'login') }
}

/** Añade ids a la lista de «vistos» sin duplicar y con tope (el DataStore es compartido: no se llena). */
export function markSeen(seen, ids, max = 50) {
  return [...new Set([...(Array.isArray(seen) ? seen : []), ...ids])].filter((x) => typeof x === 'string').slice(-max)
}
