// draftsage/src/application/attention.js — ¿qué necesita la atención del usuario ahora? (el puntito del botón DS y del menú)
// Junta el estado real (actualización, sesión, fuente, simulación, novedades vistas) y se lo pasa a la regla pura de domain/menu.js.
import { computeAttention } from '../domain/menu.js'
import { sessionInfo } from './session.js'
import { app } from './app.js'
import { updateCenter } from './update-center.js'
import { getMenuPrefs, getSourcePrefs } from './preferences.js'

export function currentAttention() {
  return computeAttention({
    update: updateCenter.state(),
    session: sessionInfo(),
    sourceMode: getSourcePrefs().mode,
    simulating: app.controller.getState().context?.source === 'manual',
    seen: getMenuPrefs().seen,
  })
}

/** ¿Merece un puntito fuera del menú? (actualización lista, falta sesión). Las novedades solo se marcan dentro del menú. */
export const needsAttention = () => { try { return currentAttention().urgent } catch { return false } }
