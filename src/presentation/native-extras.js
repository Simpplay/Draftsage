// draftsage/src/presentation/native-extras.js — piezas extra dentro del Champion Select del cliente (docs/REVIEW-2026-12.md §8)
//
// Se añaden sobre elementos NATIVOS ya visibles (tarjetas de jugador, fichas de la cuadrícula); cada pieza se activa por separado en Ajustes:
//   roles      insignia de rol en cada tarjeta: dorada = asignada por el cliente, turquesa = deducida por Draftsage (rivales)
//   rival      marco y etiqueta «VS» en el rival de línea (el rival suele ser DEDUCIDO: el cliente no da el puesto de los enemigos)
//   damage     punto AD / AP / mixto en cada campeón ya elegido (tipo de daño del cliente: tacticalInfo.damageType)
//   balance    barra AD/AP de tu equipo bajo su columna, con aviso si falta un tipo de daño
//   tooltip    al pasar el ratón por una ficha: win rate, pick rate y ventaja contra tu rival (datos ya cargados, sin peticiones nuevas)
//   banhint    en TU turno de ban, marca con rojo los 3 campeones más baneados del meta de tu línea (datos públicos de LoLalytics ya cargados);
//              solo sugiere: nunca banea por ti
//   urgent     en los últimos 10 s del temporizador, si la recomendación sigue sin aplicar, el botón ⚡ pulsa para avisarte (no aplica nada)
//   highlight  marca las fichas que Draftsage sugiere (solo las resalta: nunca oculta ni atenúa ni elige ninguna)
// («unapplied», el punto de «recomendación sin aplicar», vive en native.js junto al botón ⚡.)
// Solo muestra información que el cliente ya enseña o datos públicos: no revela nada oculto ni actúa por el jugador. Sin innerHTML: h().

import { h } from './ui.js'
import { t } from '../shared/i18n.js'
import { roleFromPosition, ROLE_FILL } from '../domain/lobby.js'
import { damageBalance } from '../domain/team-balance.js'

const CSS = `
.summoner-object[data-ds-card]{position:relative}
.ecx.ecx-x{position:absolute;z-index:5;pointer-events:none;display:flex;gap:4px;align-items:center}
.ecx-x-role{left:3px;top:2px;font:700 10px/1 sans-serif;letter-spacing:.08em;padding:2px 5px;border-radius:2px;color:#0a1428;background:var(--ds-gold,#c8aa6e)}
.ecx-x-role[data-src=inferred]{background:var(--ds-teal,#0ac8b9)}
.ecx-x-dmg{left:26px;top:4px;width:11px;height:11px;border-radius:50%;border:1px solid #0a1428}
.ecx-x-dmg[data-k=ad]{background:#e84057}.ecx-x-dmg[data-k=ap]{background:#4a8cff}.ecx-x-dmg[data-k=mix]{background:linear-gradient(90deg,#e84057 50%,#4a8cff 50%)}
.ecx-x-vs{left:50%;top:-9px;transform:translateX(-50%);font:700 10px/1 sans-serif;color:var(--ds-text-hi,#f0e6d2);background:#1e2328;border:1px solid var(--ds-gold,#c8aa6e);padding:1px 6px}
.summoner-object[data-ds-rival]{box-shadow:inset 0 0 0 2px var(--ds-gold,#c8aa6e),0 0 12px rgba(200,170,110,.6)}
.ecx.ecx-x-bal{position:fixed;z-index:2147483000;pointer-events:auto;display:block;font:600 11px/1.3 sans-serif;color:var(--ds-text,#f0e6d2);padding:4px 6px;background:rgba(10,20,40,.72);border:1px solid var(--ds-gold-dim,#785a28)}
.ecx-x-bal .ecx-x-bar{display:flex;height:6px;margin:3px 0 2px;background:#1e2328}
.ecx-x-bal .ecx-x-bar i{display:block;height:100%}
.ecx-x-bal .ecx-x-warn{color:var(--ds-amber,#e0a030)}
.ecx.ecx-x-tip{position:fixed;z-index:2147483200;pointer-events:none;display:block;font:12px/1.35 sans-serif;color:var(--ds-text,#f0e6d2);padding:6px 8px;background:#010a13;border:1px solid var(--ds-gold,#c8aa6e);max-width:230px}
.ecx-x-tip b{color:var(--ds-text-hi,#f0e6d2)}
.grid-champion[data-ds-top] .grid-champion-hitbox{box-shadow:inset 0 0 0 2px var(--ds-teal,#0ac8b9)}
.grid-champion[data-ds-ban] .grid-champion-hitbox{box-shadow:inset 0 0 0 2px #e84057}
.ecx-ap[data-urgent]{animation:ecx-urgent .7s ease-in-out infinite}
@keyframes ecx-urgent{0%,100%{box-shadow:0 0 0 rgba(224,160,48,0)}50%{box-shadow:0 0 12px 3px rgba(224,160,48,.9)}}
.ecx-ap[data-pending]{position:relative}
.ecx-ap[data-pending]::after{content:"";position:absolute;right:-2px;top:-2px;width:8px;height:8px;border-radius:50%;background:var(--ds-amber,#e0a030);border:1px solid #1a1408}
`

const PARTIES = [['your-party', false], ['enemy-party', true]]
const cardChampion = (card) => {
  const p = card.querySelector('.portrait-icon')
  const m = /champion-icons\/(\d+)/.exec(p ? getComputedStyle(p).backgroundImage : '')
  return m ? Number(m[1]) : 0
}

/**
 * @param {{controller:object, catalog:object, overlay:object, topIds:()=>number[], isPending:()=>boolean, getPrefs:()=>Record<string,boolean>, onData:()=>void, root?:Document}} deps
 * @returns {{sync:(live:boolean)=>void, destroy:()=>void}}
 */
export function createExtras({ controller, catalog, overlay, topIds, isPending, getPrefs, onData, root = document }) {
  const style = h('style', { 'data-ecx': 'extras-style' }, CSS)
  const bal = h('div', { class: 'ecx ecx-x-bal', 'data-ecx': 'balance' })
  const tip = h('div', { class: 'ecx ecx-x-tip', 'data-ecx': 'tooltip' })
  let balSig = ''

  function clear() {
    root.querySelectorAll('.ecx-x').forEach((n) => n.remove())
    root.querySelectorAll('[data-ds-card]').forEach((c) => { c.removeAttribute('data-ds-card'); c.removeAttribute('data-ds-rival'); c.removeAttribute('data-ds-sig') })
    root.querySelectorAll('[data-ds-top]').forEach((c) => c.removeAttribute('data-ds-top'))
    root.querySelectorAll('[data-ds-ban]').forEach((c) => c.removeAttribute('data-ds-ban'))
    root.querySelectorAll('.ecx-ap[data-urgent]').forEach((c) => c.removeAttribute('data-urgent'))
    bal.remove(); tip.remove(); style.remove(); balSig = ''
  }

  function paintCards(ctx, prefs) {
    const ov = overlay?.getState?.()?.data
    const rival = ov?.rival ?? ctx.opponentChampionId ?? 0
    const myRole = ctx.role != null && ctx.role !== ROLE_FILL ? ctx.role : null
    const roleOf = new Map((ctx.allies ?? []).map((a) => [a.championId, roleFromPosition(a.position)]))
    const enemyRole = new Map((ctx.enemies ?? []).filter((e) => e.position).map((e) => [e.championId, roleFromPosition(e.position)]))
    const picked = []
    for (const [cls, enemy] of PARTIES) {
      for (const card of root.querySelectorAll(`.summoner-array.${cls} .summoner-object`)) {
        const cid = cardChampion(card)
        if (!enemy && cid) picked.push(cid)
        let role = null; let src = 'assigned'
        if (cid) {
          if (enemy) { role = enemyRole.get(cid) ?? (cid === rival && myRole != null ? myRole : null); src = 'inferred' } else role = roleOf.get(cid) ?? (cid === ctx.championId ? myRole : null)
        }
        const isRival = enemy && !!cid && cid === rival
        const dmg = cid ? catalog.damageOf?.(cid) ?? null : null
        const sig = [cid, role, src, isRival, dmg, prefs.roles, prefs.rival, prefs.damage, catalog.isLoaded?.() ?? true].join('|')
        if (card.dataset.dsSig === sig) continue
        card.dataset.dsSig = sig
        card.dataset.dsCard = ''
        card.querySelectorAll(':scope > .ecx-x').forEach((n) => n.remove())
        if (isRival && prefs.rival) card.dataset.dsRival = ''; else card.removeAttribute('data-ds-rival')
        const kids = []
        if (prefs.roles && role != null && role !== ROLE_FILL) kids.push(h('div', { class: 'ecx ecx-x ecx-x-role', 'data-src': src, 'data-ecx': 'role', title: t(src === 'assigned' ? 'x.roleAssigned' : 'x.roleInferred', t('role.' + role)) }, t('role.s.' + role)))
        if (prefs.damage && dmg) kids.push(h('div', { class: 'ecx ecx-x ecx-x-dmg', 'data-k': dmg, 'data-ecx': 'damage', title: t('x.dmg.' + dmg) }))
        if (isRival && prefs.rival) kids.push(h('div', { class: 'ecx ecx-x ecx-x-vs', 'data-ecx': 'rival', title: t('x.rivalTip') }, 'VS'))
        card.append(...kids)
      }
    }
    return picked
  }

  function paintBalance(picked, prefs) {
    const party = root.querySelector('.summoner-array.your-party')
    const kinds = picked.map((cid) => catalog.damageOf?.(cid) ?? null)
    const b = damageBalance(kinds)
    if (!prefs.balance || !party || !b.known) { bal.remove(); balSig = ''; return }
    const r = party.getBoundingClientRect()
    if (r.width < 1) { bal.remove(); return }
    Object.assign(bal.style, { left: r.left + 8 + 'px', top: r.bottom + 6 + 'px', width: Math.max(120, r.width - 16) + 'px' })
    const sig = JSON.stringify([b.ad, b.ap, b.warn])
    if (sig !== balSig) {
      balSig = sig
      const pct = b.adShare == null ? 50 : b.adShare * 100
      bal.replaceChildren(...[
        h('div', null, t('x.bal', String(b.ad), String(b.ap))),
        h('div', { class: 'ecx-x-bar' }, h('i', { style: `width:${pct}%;background:#e84057` }), h('i', { style: `width:${100 - pct}%;background:#4a8cff` })),
        b.warn ? h('div', { class: 'ecx-x-warn' }, t('x.warn.' + b.warn)) : null].filter(Boolean))
    }
    if (!bal.isConnected) root.body.append(bal)
  }

  function paintTop(prefs) {
    const want = prefs.highlight ? new Set(topIds()) : new Set()
    for (const el of root.querySelectorAll('.grid-champion[data-id]')) {
      const on = want.has(Number(el.getAttribute('data-id')))
      if (on !== el.hasAttribute('data-ds-top')) { if (on) el.setAttribute('data-ds-top', ''); else el.removeAttribute('data-ds-top') }
    }
  }

  // Ban sugerido: los más baneados del meta para tu línea (br de LoLalytics), sin contar los ya baneados. Solo en tu turno de ban.
  const banIds = (ctx, prefs) => {
    if (!prefs.banhint || ctx.myTurn !== 'ban') return new Set()
    const rows = Object.entries(overlay?.getState?.()?.data?.champions ?? {}).filter(([cid, c]) => c.br != null && !(ctx.bans ?? []).includes(Number(cid)))
    return new Set(rows.sort((a, b) => b[1].br - a[1].br).slice(0, 3).map(([cid]) => Number(cid)))
  }
  function paintBans(ctx, prefs) {
    const want = banIds(ctx, prefs)
    for (const el of root.querySelectorAll('.grid-champion[data-id]')) {
      const on = want.has(Number(el.getAttribute('data-id')))
      if (on !== el.hasAttribute('data-ds-ban')) { if (on) el.setAttribute('data-ds-ban', ''); else el.removeAttribute('data-ds-ban') }
    }
  }

  // Segundos que quedan según el temporizador del cliente (null si no se lee).
  function secondsLeft() {
    const el = root.querySelector('.timer-status .timer')
    const n = el ? Number(el.getAttribute('data-time')) : NaN
    return Number.isFinite(n) && n >= 0 && n <= 120 ? n : null
  }
  function paintUrgent(prefs) {
    const btn = root.querySelector('.ecx-ap')
    if (!btn) return
    const s = secondsLeft()
    const on = !!prefs.urgent && isPending() && s != null && s <= 10
    if (on !== btn.hasAttribute('data-urgent')) { if (on) btn.setAttribute('data-urgent', ''); else btn.removeAttribute('data-urgent') }
  }

  // Tooltip de ficha: delegado en <body> (la cuadrícula es virtual y recicla elementos).
  let live = false
  const hideTip = () => tip.remove()
  function onOver(e) {
    const tile = live && getPrefs().tooltip ? e.target?.closest?.('.grid-champion[data-id]') : null
    if (!tile) return hideTip()
    const cid = Number(tile.getAttribute('data-id'))
    const ov = overlay?.getState?.()?.data
    const c = ov?.champions?.[cid]
    if (!cid || !c || c.wr == null) return hideTip()
    const rival = ov.rival
    const lines = [h('b', null, catalog.champion(cid).name + (c.grade ? ' · ' + c.grade : '')),
      h('div', null, t('x.tipWr', String(c.wr), c.pr != null ? String(c.pr) : '–'))]
    if (rival && c.vs) lines.push(h('div', null, t('x.tipVs', catalog.champion(rival).name, String(c.vs.wr), c.vs.edge != null ? (c.vs.edge >= 0 ? '+' : '') + c.vs.edge : '–')))
    if (tile.hasAttribute('data-ds-top')) lines.push(h('div', null, t('x.top')))
    if (tile.hasAttribute('data-ds-ban') && c.br != null) lines.push(h('div', null, t('x.banTip', String(c.br))))
    tip.replaceChildren(...lines)
    const r = tile.getBoundingClientRect()
    Object.assign(tip.style, { left: Math.min(r.right + 8, innerWidth - 240) + 'px', top: Math.max(8, r.top) + 'px' })
    if (!tip.isConnected) root.body.append(tip)
  }
  root.body.addEventListener('mouseover', onOver)
  root.body.addEventListener('mouseleave', hideTip)

  return {
    /** Repinta todas las piezas (idempotente). `isLive` = hay selección en curso con el DOM nativo presente. */
    sync(isLive) {
      live = isLive
      const st = controller.getState()
      const ctx = st.context
      if (!isLive || !ctx || !root.querySelector('.champion-select, .champion-select-main-container')) { if (root.querySelector('.ecx-x,[data-ds-card],[data-ds-top],[data-ds-ban],[data-urgent]') || style.isConnected) clear(); return }
      const prefs = getPrefs()
      if (!style.isConnected) root.head.append(style)
      const picked = paintCards(ctx, prefs) ?? []
      const ids = [...new Set([...picked, ...(ctx.enemies ?? []).map((e) => e.championId)].filter(Boolean))]
      if (catalog.loadDamage && ids.some((id) => !catalog.damageOf(id))) catalog.loadDamage(ids).then((added) => { if (added) onData?.() })
      paintBalance(picked, prefs)
      paintTop(prefs)
      paintBans(ctx, prefs)
      paintUrgent(prefs)
      if (!prefs.tooltip) hideTip()
    },
    destroy() { root.body.removeEventListener('mouseover', onOver); root.body.removeEventListener('mouseleave', hideTip); clear() },
  }
}
