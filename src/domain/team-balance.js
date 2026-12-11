// draftsage/src/domain/team-balance.js — equilibrio de daño de una composición (reglas puras; ver docs/REVIEW-2026-12.md §8)
//
// Cada campeón trae del cliente `tacticalInfo.damageType`: 'kPhysical' | 'kMagic' | 'kMixed'. De ahí sale el reparto AD/AP del equipo y los
// avisos de composición. Es información que el cliente ya muestra por campeón: aquí solo se suma. Un tipo desconocido no cuenta (nunca se inventa).

/** 'kPhysical' | 'kMagic' | 'kMixed' (u otro texto) → 'ad' | 'ap' | 'mix' | null */
export function damageKind(raw) {
  const s = String(raw ?? '').toLowerCase()
  if (s.includes('physical')) return 'ad'
  if (s.includes('magic')) return 'ap'
  if (s.includes('mixed')) return 'mix'
  return null
}

/**
 * @param {Array<'ad'|'ap'|'mix'|null>} kinds un tipo por campeón ya elegido
 * @returns {{ad:number, ap:number, known:number, adShare:number|null, warn:'noAp'|'noAd'|'heavyAd'|'heavyAp'|null}}
 *   `mix` reparte medio punto a cada lado. Con menos de 3 campeones conocidos no se avisa de nada (es pronto).
 */
export function damageBalance(kinds) {
  let ad = 0, ap = 0, known = 0
  for (const k of kinds ?? []) {
    if (k === 'ad') { ad += 1; known++ } else if (k === 'ap') { ap += 1; known++ } else if (k === 'mix') { ad += 0.5; ap += 0.5; known++ }
  }
  const total = ad + ap
  const adShare = total > 0 ? ad / total : null
  let warn = null
  if (known >= 3) {
    if (ap === 0) warn = 'noAp'
    else if (ad === 0) warn = 'noAd'
    else if (adShare >= 0.8) warn = 'heavyAd'
    else if (adShare <= 0.2) warn = 'heavyAp'
  }
  return { ad, ap, known, adShare, warn }
}
