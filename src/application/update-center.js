// draftsage/src/application/update-center.js — qué sabe la aplicación sobre actualizaciones y cómo se las cuenta al usuario.
//
// El LOADER (loader.js, fijo en el equipo) descarga y verifica; este módulo, que sí se actualiza solo, decide la experiencia:
//   · estado (`pending` = versión ya descargada que se aplica al recargar el cliente; `needsReinstall`),
//   · «buscar ahora» (solo si el loader lo ofrece: `draftsage.checkUpdates`),
//   · cuándo preguntar «¿reiniciar ya?»: una vez por versión y sesión, nunca durante una selección de campeón o una partida,
//   · recargar el cliente (la misma recarga que el usuario hacía a mano con F5).
// Todo entra por parámetro para probarlo sin navegador.
import { compareVersions } from '../domain/update.js'

const RETRY_MS = 5000

/**
 * @param {{getBuild:()=>{version:string, source?:string, pending?:string|null, needsReinstall?:boolean, remoteEnabled?:boolean, mode?:string},
 *          getCheck?:()=>(undefined|(()=>Promise<{status:string, reason?:string, version?:string}>)), reload:()=>void, busy:()=>boolean,
 *          ask:(info:{version:string})=>Promise<'restart'|'later'>, schedule?:(fn:Function, ms:number)=>any, emit?:()=>void}} deps
 */
export function createUpdateCenter({ getBuild, getCheck = () => undefined, reload, busy, ask, schedule = (fn, ms) => setTimeout(fn, ms), emit = () => {} }) {
  let checking = false
  let last = null          // resultado de la última comprobación a petición
  let asked = null         // versión por la que ya se preguntó en esta sesión
  let waiting = false      // hay una pregunta pendiente esperando a que el usuario no esté en selección/partida

  const state = () => {
    const b = getBuild() ?? { version: '?' }
    const pending = b.pending && compareVersions(b.pending, b.version) === 1 ? b.pending : null
    return {
      version: b.version, source: b.source ?? 'packaged', pending, needsReinstall: !!b.needsReinstall,
      canCheck: typeof getCheck() === 'function', checking, last, enabled: b.remoteEnabled !== false && b.mode !== 'packaged',
    }
  }

  /** Pregunta «¿reiniciar ya?» si toca. Seguro llamarlo muchas veces. */
  function maybeAsk() {
    const s = state()
    if (!s.pending || asked === s.pending || waiting) return
    if (busy()) { waiting = true; schedule(() => { waiting = false; maybeAsk() }, RETRY_MS); return }
    asked = s.pending
    emit()
    ask({ version: s.pending }).then((choice) => { if (choice === 'restart') restartNow() }).catch(() => {})
  }

  function restartNow() { try { reload() } catch {} }

  async function checkNow() {
    const check = getCheck()
    if (typeof check !== 'function' || checking) return last
    checking = true; emit()
    try { last = await check() } catch { last = { status: 'error', reason: 'red' } }
    checking = false
    emit()
    maybeAsk()
    return last
  }

  return { state, maybeAsk, restartNow, checkNow, onLoaderEvent: () => { emit(); maybeAsk() } }
}

// ---------- instancia de la aplicación ----------
// `ask` (la pregunta al usuario) y `busy` (¿está en una selección o partida?) los pone bootstrap: la capa de aplicación no importa interfaz.
let hooks = { ask: async () => 'later', busy: () => false }
export const bindUpdateCenter = (h) => { hooks = { ...hooks, ...h } }

export const updateCenter = createUpdateCenter({
  getBuild: () => window.draftsage?.build?.() ?? { version: '?', remoteEnabled: false },
  getCheck: () => window.draftsage?.checkUpdates,
  // La misma recarga que hacía a mano con F5: la versión descargada se aplica al arrancar el plugin. No se usa restartClient (cerraría el lobby).
  reload: () => window.location.reload(),
  busy: () => hooks.busy(),
  ask: (info) => hooks.ask(info),
  emit: () => window.dispatchEvent(new Event('draftsage:update-state')),
})
