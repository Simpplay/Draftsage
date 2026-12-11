// draftsage/src/presentation/settings.js — menú principal de Draftsage, en pestañas.
//
// Cinco pestañas (domain/menu.js TABS): Inicio (qué hacer ahora, actualización, lo básico) · Datos (fuente, Elo, parches, regiones) ·
// Ayudas (estadísticas, picks de draft, maestría, Clash) · Aplicar (Aplicar, destino de las runas, Destello) · Más (actualizaciones,
// idioma, herramientas). Cada función es una fila con título, una línea que dice qué hace y su estado escrito («Activado»): se entiende
// sin leer manuales. Un puntito rojo marca la pestaña (y la fila) que necesita atención: actualización lista, falta sesión, simulación
// activa; uno dorado, una novedad que el usuario aún no ha visto (domain/menu.js: computeAttention).
// No conoce la API ni el LCU: recibe todo lo que necesita por parámetro (ver mainMenu en menus.js).

import { ensureTheme } from './theme.js'
import { openDialog, h, notify } from './ui.js'
import { icon } from './icons.js'
import { getLang, t } from '../shared/i18n.js'
import { EXTRAS_IDS, getExtrasPrefs, setExtrasPref } from '../application/preferences.js'
import { log } from '../shared/logger.js'
import { MAX_PATCH_RANGE, REGIONS, regionCode, toggleRegion, toggleTier } from '../domain/filters.js'
import { MASTERY_WEIGHTS } from '../domain/itero.js'
import { TABS, NEW_FEATURES, computeAttention } from '../domain/menu.js'

const STYLE_ID = 'draftsage-settings-style'
const CSS = `
.ecs{display:flex;flex-direction:column;gap:16px;user-select:none}
.ecs-top{display:flex;align-items:center;gap:8px}
.ecs-brand{flex:1;display:flex;align-items:center;gap:8px;font:bold 13px sans-serif;letter-spacing:.12em;text-transform:uppercase;color:var(--ds-text-hi)}
.ecs-brand .ec-ico{color:var(--ds-gold)}
.ecs-ver{font:11px sans-serif;letter-spacing:.04em;text-transform:none;color:var(--ds-meta);padding:1px 7px;border:1px solid var(--ds-border);border-radius:9px}
.ecs-upd{display:flex;align-items:center;gap:8px;padding:7px 10px;border:1px solid var(--ds-gold);border-radius:6px;font-size:12px;line-height:1.35;color:var(--ds-gold-hi);background:var(--ds-surface)}
.ecs-upd .ec-ico{flex:none}
.ecs-plan{display:flex;align-items:center;gap:6px;padding:3px 11px 3px 8px;border:1px solid var(--ds-border);border-radius:12px;font-size:12px;background:var(--ds-surface);color:var(--ds-meta)}
.ecs-plan[data-plan=premium]{border-color:var(--ds-gold);color:var(--ds-gold-hi);box-shadow:0 0 10px rgba(200,170,110,.35)}
.ecs-plan[data-plan=none]{cursor:pointer}
.ecs-ib{width:28px;height:28px;display:flex;align-items:center;justify-content:center;padding:0;background:var(--ds-surface-2);border:1px solid var(--ds-border);color:var(--ds-meta);cursor:pointer}
.ecs-ib:hover{border-color:var(--ds-gold);color:var(--ds-text-hi)}
.ecs-power{display:flex;align-items:center;gap:14px;width:100%;box-sizing:border-box;padding:12px 16px;background:linear-gradient(90deg,var(--ds-surface),var(--ds-bg));border:1px solid var(--ds-border);color:var(--ds-meta);font:inherit;text-align:left;cursor:pointer;transition:.2s}
.ecs-power:hover{border-color:var(--ds-gold-dim)}
.ecs-power[aria-pressed=true]{border-color:var(--ds-gold);color:var(--ds-text-hi);box-shadow:inset 0 0 18px rgba(200,170,110,.18)}
.ecs-bolt{width:40px;height:40px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:var(--ds-surface-2);color:var(--ds-mute-2);border:1px solid var(--ds-border);transition:.25s}
.ecs-power[aria-pressed=true] .ecs-bolt{color:#1a1408;background:radial-gradient(circle,var(--ds-text-hi),var(--ds-gold));border-color:var(--ds-text-hi);box-shadow:0 0 16px var(--ds-gold)}
.ecs-power-t{flex:1;font:bold 14px sans-serif;letter-spacing:.06em;text-transform:uppercase}
.ecs-switch{width:46px;height:22px;border-radius:11px;background:var(--ds-surface-2);border:1px solid var(--ds-border);position:relative;transition:.25s}
.ecs-switch::after{content:'';position:absolute;top:2px;left:2px;width:16px;height:16px;border-radius:50%;background:var(--ds-mute-2);transition:.25s}
.ecs-power[aria-pressed=true] .ecs-switch{border-color:var(--ds-gold);background:#2a2112}
.ecs-power[aria-pressed=true] .ecs-switch::after{left:26px;background:var(--ds-gold-hi);box-shadow:0 0 8px var(--ds-gold)}
.ecs-cap{display:flex;align-items:center;gap:6px;margin-bottom:8px;font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:var(--ds-meta)}
.ecs-seg{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.ecs-tile{display:flex;flex-direction:column;align-items:center;gap:5px;padding:12px 6px 9px;background:var(--ds-surface);border:1px solid var(--ds-border);color:var(--ds-mute);font:inherit;cursor:pointer;transition:.15s}
.ecs-tile:hover{border-color:var(--ds-gold-dim);color:var(--ds-text)}
.ecs-tile small{font-size:11px;letter-spacing:.06em;text-transform:uppercase}
.ecs-tile[aria-checked=true]{border-color:var(--ds-gold);color:var(--ds-text-hi);background:#17130a;box-shadow:inset 0 0 14px rgba(200,170,110,.22),0 0 10px rgba(200,170,110,.18)}
.ecs-keys{display:flex;gap:14px;justify-content:center}
.ecs-key{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;width:72px;height:66px;padding:0;background:linear-gradient(#2b2f36,#1a1d22);border:1px solid var(--ds-border);border-bottom-width:5px;border-radius:7px;color:var(--ds-mute);font:bold 22px sans-serif;cursor:pointer;transition:.08s}
.ecs-key img{width:26px;height:26px;border-radius:5px;opacity:.5;pointer-events:none}
.ecs-key:hover{border-color:var(--ds-gold-dim);color:var(--ds-text)}
.ecs-key[aria-checked=true]{color:var(--ds-text-hi);border-color:var(--ds-gold);background:linear-gradient(#3b3119,#1f1a0c);box-shadow:0 0 16px rgba(200,170,110,.45)}
.ecs-key[aria-checked=true] img{opacity:1}
.ecs-key:active{border-bottom-width:2px;transform:translateY(3px)}
.ecs-off .ecs-seg,.ecs-off .ecs-keys{opacity:.5}
.ecs-chips{display:flex;gap:6px}
.ecs-chip{flex:1;min-width:0;padding:8px 2px;background:var(--ds-surface);border:1px solid var(--ds-border);color:var(--ds-mute);font:inherit;font-size:11px;letter-spacing:.04em;text-transform:uppercase;cursor:pointer;transition:.15s}
.ecs-chip:hover{border-color:var(--ds-gold-dim);color:var(--ds-text)}
.ecs-chip[aria-pressed=true]{border-color:var(--ds-gold);color:var(--ds-text-hi);background:#17130a;box-shadow:inset 0 0 12px rgba(200,170,110,.22)}
.ecs-chips-t .ecs-chip{padding:8px 0;font-size:10px;letter-spacing:0;text-transform:none;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ecs-chips-t .ecs-chip[data-tier=auto]{flex:0 0 46px;text-transform:uppercase}
.ecs-chips-r{flex-wrap:wrap;margin-top:6px}
.ecs-chips-r .ecs-chip{flex:0 0 calc(20% - 5px);padding:6px 0;font-size:10px}
.ecs-chip[aria-disabled=true]{opacity:.35;cursor:not-allowed}
.ecs-chip[aria-disabled=true]:hover{border-color:var(--ds-border);color:var(--ds-mute)}
.ecs-tabs{display:flex;gap:2px;border-bottom:1px solid var(--ds-border-soft);margin:-4px 0 0}
.ecs-tab{position:relative;flex:1;min-width:0;display:flex;flex-direction:column;align-items:center;gap:3px;padding:8px 2px 7px;background:none;border:0;border-bottom:2px solid transparent;color:var(--ds-mute);font:inherit;font-size:11px;letter-spacing:.04em;cursor:pointer;transition:.15s}
.ecs-tab:hover{color:var(--ds-text)}
.ecs-tab[aria-selected=true]{color:var(--ds-text-hi);border-bottom-color:var(--ds-gold)}
.ecs-tab .ecs-dot{position:absolute;top:5px;left:calc(50% + 8px)}
.ecs-dot{display:inline-block;width:9px;height:9px;border-radius:50%;background:var(--ds-red);box-shadow:0 0 0 2px var(--ds-bg);flex:none;animation:ecs-pulse 2s ease-in-out infinite}
.ecs-dot[data-kind=new]{background:var(--ds-gold-hi)}
@keyframes ecs-pulse{0%,100%{opacity:1}50%{opacity:.45}}
.ecs-new{display:inline-block;margin-left:6px;padding:0 5px;border-radius:7px;background:var(--ds-gold-hi);color:#1a1408;font:bold 9px/14px sans-serif;letter-spacing:.06em;text-transform:uppercase;vertical-align:1px}
.ecs-panel{display:flex;flex-direction:column;gap:12px;min-height:340px}
.ecs-intro{margin:0;font-size:12px;line-height:1.4;color:var(--ds-meta)}
.ecs-h{display:flex;align-items:center;gap:6px;margin:4px 0 -4px;font:bold 11px sans-serif;letter-spacing:.14em;text-transform:uppercase;color:var(--ds-gold)}
.ecs-card{display:flex;flex-direction:column;gap:8px;padding:12px;border:1px solid var(--ds-border);border-radius:6px;background:var(--ds-surface)}
.ecs-card[data-tone=gold]{border-color:var(--ds-gold);background:linear-gradient(90deg,var(--ds-gold-bg),var(--ds-surface));box-shadow:0 0 12px rgba(200,170,110,.2)}
.ecs-card[data-tone=warn]{border-color:var(--ds-amber)}
.ecs-card[data-tone=ok]{border-color:var(--ds-border-soft)}
.ecs-card-t{display:flex;align-items:center;gap:8px;font:bold 13px sans-serif;color:var(--ds-text-hi)}
.ecs-card-t .ec-ico{flex:none;color:var(--ds-gold)}
.ecs-card p{margin:0;font-size:12px;line-height:1.4;color:var(--ds-meta)}
.ecs-btns{display:flex;flex-wrap:wrap;gap:8px}
.ecs-btn{padding:8px 14px;background:var(--ds-surface-2);border:1px solid var(--ds-border);color:var(--ds-text);font:inherit;font-size:12px;cursor:pointer;transition:.15s}
.ecs-btn:hover{border-color:var(--ds-gold);color:var(--ds-text-hi)}
.ecs-btn[data-primary]{background:linear-gradient(#3b3119,#1f1a0c);border-color:var(--ds-gold);color:var(--ds-text-hi);font-weight:bold}
.ecs-btn[disabled]{opacity:.5;cursor:default}
.ecs-row{display:flex;align-items:center;gap:12px;width:100%;box-sizing:border-box;padding:10px 12px;background:var(--ds-surface);border:1px solid var(--ds-border-soft);color:var(--ds-meta);font:inherit;text-align:left;cursor:pointer;transition:.15s}
.ecs-row:hover{border-color:var(--ds-gold-dim)}
.ecs-row-ico{width:34px;height:34px;flex:none;display:flex;align-items:center;justify-content:center;border-radius:50%;background:var(--ds-surface-2);border:1px solid var(--ds-border);color:var(--ds-mute)}
.ecs-row-t{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
.ecs-row-t b{font-size:13px;color:var(--ds-text-hi)}
.ecs-row-t small{font-size:11px;line-height:1.35;color:var(--ds-meta)}
.ecs-state{font-size:10px;letter-spacing:.06em;text-transform:uppercase;color:var(--ds-mute)}
.ecs-row[aria-checked=true]{border-color:var(--ds-gold-dim)}
.ecs-row[aria-checked=true] .ecs-row-ico{color:#1a1408;background:radial-gradient(circle,var(--ds-text-hi),var(--ds-gold));border-color:var(--ds-text-hi)}
.ecs-row[aria-checked=true] .ecs-state{color:var(--ds-gold-hi)}
.ecs-row[aria-checked=true] .ecs-switch{border-color:var(--ds-gold);background:#2a2112}
.ecs-row[aria-checked=true] .ecs-switch::after{left:26px;background:var(--ds-gold-hi);box-shadow:0 0 8px var(--ds-gold)}
.ecs-row > .ec-ico:last-child{flex:none;color:var(--ds-mute-2)}
.ecs-todo{display:flex;flex-direction:column;gap:8px;padding:10px 12px;border:1px solid var(--ds-red);border-radius:6px;background:var(--ds-surface)}
.ecs-todo[data-kind=new]{border-color:var(--ds-gold-dim)}
.ecs-todo[data-kind=sim]{border-color:var(--ds-amber)}
.ecs-todo-t{display:flex;align-items:center;gap:8px;font:bold 13px sans-serif;color:var(--ds-text-hi)}
.ecs-todo p{margin:0;font-size:12px;line-height:1.4;color:var(--ds-meta)}
.ecs-steps{margin:0;padding:0;list-style:none;display:flex;flex-direction:column;gap:6px;counter-reset:s}
.ecs-steps li{display:flex;gap:10px;align-items:flex-start;font-size:12px;line-height:1.4;color:var(--ds-text)}
.ecs-steps li::before{counter-increment:s;content:counter(s);flex:none;width:20px;height:20px;border-radius:50%;background:var(--ds-surface-2);border:1px solid var(--ds-gold-dim);color:var(--ds-gold-hi);font:bold 11px/18px sans-serif;text-align:center}
.ecs-pop{animation:ecs-in .18s ease-out}
@keyframes ecs-in{from{opacity:0;transform:translateY(-4px)}to{opacity:1;transform:none}}
.ecs-desc{margin:0;font-size:11px;line-height:1.4;color:var(--ds-meta);letter-spacing:0;text-transform:none}
.ecs-cap + .ecs-desc{margin:-5px 0 8px}
`

function ensureStyle() {
  ensureTheme()
  if (document.getElementById(STYLE_ID)) return
  const s = document.createElement('style')
  s.id = STYLE_ID
  s.textContent = CSS
  document.head.append(s)
}

const TARGETS = [
  { id: 'own', ico: 'page', label: 'set.own', tip: 'set.ownTip' },
  { id: 'current', ico: 'swap', label: 'set.current', tip: 'set.currentTip' },
]

const TAB_ICON = { home: 'recall', data: 'swap', helpers: 'spark', apply: 'bolt', more: 'gear' }

/**
 * @param {{applier, catalog, filters:{get:()=>object, set:(patch:object)=>object}, getSession:()=>{loggedIn:boolean,email?:string,premium?:boolean}, isSimulating:()=>boolean,
 *          source:{get:()=>string, set:(mode:string)=>string}, overlay:{isEnabled:()=>boolean, setEnabled:(on:boolean)=>void},
 *          bans:{isEnabled:()=>boolean, setEnabled:(on:boolean)=>void}, advisor:{isEnabled:()=>boolean, setEnabled:(on:boolean)=>void},
 *          mastery:{isEnabled:()=>boolean, weight:()=>number, setWeight:(w:number)=>void, off:()=>void},
 *          panelEnabled:()=>boolean,
 *          menu:{seen:()=>string[], markSeen:(ids:string[])=>void},
 *          updates:{mode:()=>('auto'|'packaged'), setMode:(m:string)=>void, build:()=>{version:string, source:string},
 *                   state:()=>{version:string, pending:string|null, needsReinstall:boolean, canCheck:boolean, checking:boolean}, checkNow:()=>Promise<any>, restartNow:()=>void},
 *          actions:{login:Function, logout:Function, simulate:Function, cors:Function, enableApply:()=>Promise<boolean>, enableAdvisor:()=>Promise<boolean>,
 *                   enableMastery:()=>Promise<boolean>, resetPanel:Function, reopen:Function, unsimulate:Function, togglePanel:Function, toggleLanguage:Function}}} deps
 */
export function openSettings({ applier, catalog, filters, source, overlay, bans, advisor, mastery, getSession, isSimulating, panelEnabled, menu, updates, actions }) {
  ensureStyle()
  const box = h('div', { class: 'ecs' })
  const seenAtOpen = menu.seen()   // lo «nuevo» sigue marcado mientras dure esta visita; al abrir otra vez ya no
  let tab = 'home'
  let regionsOpen = false // la lista de regiones se despliega bajo demanda (son 15 y casi nunca se tocan)
  let regionsAnim = false // animar solo al desplegar, no en cada clic (cada clic repinta los ajustes)
  let updMsg = ''         // resultado de «Buscar actualizaciones» (texto corto bajo el botón)
  let handle

  // Cierra los ajustes y ejecuta algo que abre otra ventana (solo hay una ventana a la vez).
  const go = (fn) => { handle.close(); Promise.resolve().then(fn).catch((e) => log.error('ajustes:', e)) }
  // Igual, pero vuelve al menú al terminar (iniciar sesión…): el usuario no se pierde.
  const goBack = (fn) => go(async () => { await (await fn())?.result; actions.reopen() })

  const select = (id, focus = false) => {
    tab = id
    const fresh = NEW_FEATURES.filter((f) => f.tab === id).map((f) => f.id)
    if (fresh.length) menu.markSeen(fresh)
    render()
    if (focus) box.querySelector(`[data-tab=${id}]`)?.focus()
  }

  // ---------- piezas ----------
  const dot = (kind = 'attn') => h('span', { class: 'ecs-dot', 'data-kind': kind, role: 'img', 'aria-label': t(kind === 'new' ? 'tab.new' : 'tab.attn'), title: t(kind === 'new' ? 'tab.new' : 'tab.attn') })
  const badgeNew = () => h('span', { class: 'ecs-new' }, t('tab.new'))
  /** Fila con interruptor: título, qué hace en una línea y su estado escrito. */
  const trow = (act, ico, title, body, on, onclick, { tip, isNew } = {}) => h('button', {
    type: 'button', class: 'ecs-row', role: 'switch', 'aria-checked': String(!!on), 'data-act': act, title: tip ?? body, onclick,
  }, h('span', { class: 'ecs-row-ico' }, icon(ico, 18)),
  h('span', { class: 'ecs-row-t' }, h('b', null, title, isNew && badgeNew()), h('small', null, body)),
  h('span', { class: 'ecs-state' }, t(on ? 'tog.on' : 'tog.off')), h('span', { class: 'ecs-switch' }))
  /** Fila de acción (abre algo o hace algo una vez). */
  const arow = (act, ico, title, body, onclick) => h('button', { type: 'button', class: 'ecs-row', 'data-act': act, title: body, onclick },
    h('span', { class: 'ecs-row-ico' }, icon(ico, 18)), h('span', { class: 'ecs-row-t' }, h('b', null, title), h('small', null, body)), icon('next', 16))
  const btn = (label, onclick, { primary, act, tip, disabled } = {}) => h('button', { type: 'button', class: 'ecs-btn', 'data-primary': primary ? '' : null, 'data-act': act ?? null, title: tip ?? null, disabled: disabled ? '' : null, onclick }, label)
  const desc = (key) => h('p', { class: 'ecs-desc' }, t(key))
  const heading = (ico, key) => h('div', { class: 'ecs-h' }, icon(ico, 14), t(key))

  // ---------- contenido de cada pestaña ----------
  const homeTab = (cur, attn) => {
    const up = updates.state()
    const restartCard = attn.items.some((i) => i.kind === 'update')
    const card = up.needsReinstall
      ? h('div', { class: 'ecs-card', 'data-tone': 'warn', 'data-update-notice': 'reinstall', role: 'status' },
        h('div', { class: 'ecs-card-t' }, icon('warn', 16), t('home.upd.reinstallTitle')), h('p', null, t('home.upd.reinstallBody')))
      : restartCard
        ? h('div', { class: 'ecs-card', 'data-tone': 'gold', 'data-update-notice': 'restart', role: 'status' },
          h('div', { class: 'ecs-card-t' }, icon('refresh', 16), t('home.upd.title', up.pending)), h('p', null, t('home.upd.body')),
          h('div', { class: 'ecs-btns' }, btn(t('home.upd.restart'), () => updates.restartNow(), { primary: true, act: 'update-restart' })))
        : h('div', { class: 'ecs-card', 'data-tone': 'ok', 'data-update-notice': 'none' },
          h('div', { class: 'ecs-card-t' }, icon('check', 16), t('home.upd.ok', cur.version)),
          up.canCheck && h('div', { class: 'ecs-btns' }, btn(t(up.checking ? 'home.upd.checking' : 'home.upd.check'), async () => {
            updMsg = ''
            const r = await updates.checkNow()
            updMsg = !r ? '' : r.status === 'error' ? t('home.upd.err') : !updates.state().pending && r.status !== 'rejected' ? t('home.upd.none') : ''
            render()
          }, { act: 'update-check', disabled: up.checking })),
          updMsg && h('p', { role: 'status', 'data-update-msg': '' }, updMsg))

    const todos = attn.items.filter((i) => i.kind === 'login' || i.kind === 'sim' || i.kind === 'new').map((i) => {
      if (i.kind === 'login') return h('div', { class: 'ecs-todo', 'data-kind': 'login', 'data-todo': 'login' }, h('div', { class: 'ecs-todo-t' }, dot(), t('home.todo.login')), h('p', null, t('home.todo.loginBody')),
        h('div', { class: 'ecs-btns' }, btn(t('home.todo.loginBtn'), () => goBack(actions.login), { primary: true, act: 'todo-login' }), btn(t('home.todo.loginAlt'), () => { source.set('auto'); render() }, { tip: t('home.todo.loginAltTip'), act: 'todo-auto' })))
      if (i.kind === 'sim') return h('div', { class: 'ecs-todo', 'data-kind': 'sim', 'data-todo': 'sim' }, h('div', { class: 'ecs-todo-t' }, dot(), t('home.todo.sim')), h('p', null, t('home.todo.simBody')),
        h('div', { class: 'ecs-btns' }, btn(t('home.todo.simBtn'), () => { actions.unsimulate(); render() }, { primary: true, act: 'todo-unsim' })))
      return h('div', { class: 'ecs-todo', 'data-kind': 'new', 'data-todo': i.id }, h('div', { class: 'ecs-todo-t' }, dot('new'), t('home.todo.new', t('home.new.' + i.feature))), h('p', null, t('home.new.' + i.feature + 'Body')),
        h('div', { class: 'ecs-btns' }, btn(t('home.todo.newBtn'), () => select(NEW_FEATURES.find((f) => f.id === i.feature)?.tab ?? 'home'), { act: 'todo-new' })))
    })
    const allGood = !attn.items.some((i) => i.kind !== 'new') // las novedades no son problemas
    return [
      card,
      ...todos,
      allGood && h('div', { class: 'ecs-card', 'data-tone': 'ok', 'data-todo': 'ok' }, h('div', { class: 'ecs-card-t' }, icon('check', 16), t('home.ok')), h('p', null, t('home.okBody'))),
      heading('eye', 'home.screen'),
      trow('panel', panelEnabled() ? 'eye' : 'eyeOff', t('set.panel'), t('home.panelBody'), panelEnabled(), () => { actions.togglePanel(); render() }, { tip: panelEnabled() ? t('set.panelHide') : t('set.panelShow') }),
      trow('overlay', 'swords', t('set.overlay'), t('home.overlayBody'), overlay.isEnabled(), () => { overlay.setEnabled(!overlay.isEnabled()); window.dispatchEvent(new Event('draftsage:prefs')); render() }, { tip: overlay.isEnabled() ? t('set.overlayOn') : t('set.overlayOff') }),
      heading('page', 'home.how'),
      h('ol', { class: 'ecs-steps' }, ['home.how1', 'home.how2', 'home.how3'].map((k) => h('li', null, t(k)))),
    ]
  }

  const dataTab = (ses) => {
    // Filtros de datos: rango de Elo (clic en los rangos que quieres incluir), rango de parches (solo premium) y regiones.
    const fl = filters.get()
    const eloChip = (id, label, tip, pressed, onclick) => h('button', { type: 'button', class: 'ecs-chip', 'data-tier': id, 'aria-pressed': String(pressed), title: tip, onclick }, label)
    const elo = h('div', null,
      h('div', { class: 'ecs-cap' }, icon('target', 13), t('set.elo')),
      h('div', { class: 'ecs-chips ecs-chips-t', role: 'group' },
        eloChip('auto', t('set.auto'), t('set.eloAutoTip'), fl.tiers.mode === 'auto', () => { filters.set({ tiers: { ...fl.tiers, mode: 'auto' } }); render() }),
        [3, 4, 5, 6, 7].map((n) => eloChip(String(n), t('tier.' + n), t('set.eloTip', t('tier.' + n)),
          fl.tiers.mode === 'range' && n >= fl.tiers.min && n <= fl.tiers.max,
          () => { filters.set({ tiers: toggleTier(fl.tiers, n) }); render() }))))

    // Regiones: «Todas» (por defecto, `regions: null`) o una lista elegida a mano. El botón de la derecha despliega la lista y resume la elección.
    const picked = fl.regions
    const regionSummary = !picked.length ? t('set.regionsPick') : picked.length <= 2 ? picked.map(regionCode).join(' ') : regionCode(picked[0]) + ' +' + (picked.length - 1)
    const regionChip = (id, label, tip, pressed, onclick, extra = {}) => h('button', { type: 'button', class: 'ecs-chip', 'data-region': id, 'aria-pressed': String(pressed), title: tip, onclick, ...extra }, label)
    const regions = h('div', null,
      h('div', { class: 'ecs-cap' }, icon('globe', 13), t('set.regions')),
      h('div', { class: 'ecs-chips', role: 'group' },
        regionChip('all', t('set.regionsAll'), t('set.regionsAllTip'), !picked.length, () => { filters.set({ regions: [] }); render() }),
        regionChip('pick', regionSummary, picked.length ? picked.map(regionCode).join(', ') : t('set.regionsPickTip'), picked.length > 0,
          () => { regionsOpen = !regionsOpen; regionsAnim = regionsOpen; render() }, { 'aria-expanded': String(regionsOpen) })),
      regionsOpen && h('div', { class: 'ecs-chips ecs-chips-r' + (regionsAnim ? ' ecs-pop' : ''), role: 'group' },
        REGIONS.map((r) => regionChip(String(r.id), r.code, t('set.regionTip', r.code), picked.includes(r.id),
          () => { regionsAnim = false; filters.set({ regions: toggleRegion(picked, r.id) }); render() }))))

    const premium = !!ses.premium
    const patchChip = (id, label, tip, pressed, locked, onclick) => h('button', {
      type: 'button', class: 'ecs-chip', 'data-patch': id, 'aria-pressed': String(pressed), 'aria-disabled': locked ? 'true' : null,
      title: locked ? t('set.premiumOnly') : tip, onclick: locked ? null : onclick,
    }, label)
    const auto = fl.patches.mode === 'auto'
    const patches = h('div', null,
      h('div', { class: 'ecs-cap' }, icon('refresh', 13), t('set.patches')),
      h('div', { class: 'ecs-chips', role: 'group' },
        patchChip('auto', t('set.auto'), t('set.patchAutoTip'), auto, false, () => { filters.set({ patches: { ...fl.patches, mode: 'auto' } }); render() }),
        patchChip('0', t('set.patchCurrent'), t('set.patchCurrentTip'), !auto && fl.patches.additions === 0, false, () => { filters.set({ patches: { mode: 'manual', additions: 0 } }); render() }),
        Array.from({ length: MAX_PATCH_RANGE }, (_, i) => i + 1).map((n) => patchChip(String(n), '+' + n, t('set.patchPlusTip', n),
          !auto && fl.patches.additions === n, !premium, () => { filters.set({ patches: { mode: 'manual', additions: n } }); render() }))),
      !premium && desc('set.d.patchesFree'))

    // Fuente de las recomendaciones: Coachless (cuenta), LoLalytics (gratis) o Auto.
    const srcMode = source.get()
    const srcChip = (id, label, tip) => h('button', { type: 'button', class: 'ecs-chip', 'data-source': id, 'aria-pressed': String(srcMode === id), title: tip, onclick: () => { source.set(id); render() } }, label)
    const src = h('div', null,
      h('div', { class: 'ecs-cap' }, icon('swap', 13), t('set.source')),
      h('div', { class: 'ecs-chips', role: 'group' },
        srcChip('coachless', t('set.srcCoachless'), t('set.srcCoachlessTip')),
        srcChip('lolalytics', t('set.srcLola'), t('set.srcLolaTip')),
        srcChip('auto', t('set.srcAuto'), t('set.srcAutoTip'))))
    return [h('p', { class: 'ecs-intro' }, t('set.sec.dataDesc')), src, desc('set.d.source'), elo, desc('set.d.elo'), patches, regions]
  }

  const helpersTab = () => {
    // Consejero de picks: apagarlo es inmediato; encenderlo pasa por el aviso (los datos del draft viajan a iTero).
    const advisorRow = trow('advisor', 'spark', t('set.advisor'), t('helpers.advisorBody'), advisor.isEnabled(),
      () => { if (advisor.isEnabled()) { advisor.setEnabled(false); render() } else go(async () => { await actions.enableAdvisor(); actions.reopen() }) },
      { tip: advisor.isEnabled() ? t('set.advisorOn') : t('set.advisorOff') })
    // Maestría de iTero (envía tu Riot ID a un tercero): apagada por defecto; encenderla pasa por el aviso. El peso es cuánto cuentan tus campeones.
    const mOn = mastery.isEnabled()
    const mW = mastery.weight()
    const mNearest = Object.keys(MASTERY_WEIGHTS).reduce((a, b) => (Math.abs(MASTERY_WEIGHTS[b] - mW) < Math.abs(MASTERY_WEIGHTS[a] - mW) ? b : a))
    const mChip = (id, label, tip, pressed, onclick) => h('button', { type: 'button', class: 'ecs-chip', 'data-mastery': id, 'aria-pressed': String(pressed), title: tip, onclick }, label)
    const masteryRow = h('div', null,
      h('div', { class: 'ecs-cap' }, icon('user', 13), t('set.mastery')),
      h('div', { class: 'ecs-chips', role: 'group' },
        mChip('off', t('set.masteryOff'), t('set.masteryTip'), !mOn, () => { mastery.off(); render() }),
        [['low', 'set.masteryLow'], ['normal', 'set.masteryNormal'], ['high', 'set.masteryHigh']].map(([id, label]) => mChip(id, t(label), t('set.masteryWeightTip', MASTERY_WEIGHTS[id]), mOn && mNearest === id,
          () => { if (mOn) { mastery.setWeight(MASTERY_WEIGHTS[id]); render() } else go(async () => { if (await actions.enableMastery()) mastery.setWeight(MASTERY_WEIGHTS[id]); actions.reopen() }) }))))
    return [
      h('p', { class: 'ecs-intro' }, t('helpers.desc')),
      trow('overlay', 'swords', t('set.overlay'), t('home.overlayBody'), overlay.isEnabled(), () => { overlay.setEnabled(!overlay.isEnabled()); window.dispatchEvent(new Event('draftsage:prefs')); render() }, { tip: overlay.isEnabled() ? t('set.overlayOn') : t('set.overlayOff') }),
      advisorRow,
      masteryRow, desc('set.d.mastery'),
      trow('clash', 'shield', t('set.clash'), t('helpers.clashBody'), bans.isEnabled(), () => { bans.setEnabled(!bans.isEnabled()); window.dispatchEvent(new Event('draftsage:prefs')); render() },
        { tip: bans.isEnabled() ? t('set.clashOn') : t('set.clashOff'), isNew: !seenAtOpen.includes('clash') }),
      heading('target', 'home.extras'),
      ...EXTRAS_IDS.map((id) => trow('x-' + id, 'eye', t('set.x.' + id), t('set.x.' + id + 'Body'), getExtrasPrefs()[id], () => { setExtrasPref(id, !getExtrasPrefs()[id]); window.dispatchEvent(new Event('draftsage:prefs')); render() })),
    ]
  }

  const applyTab = () => {
    const cfg = applier.getSettings()
    const power = h('button', {
      type: 'button', class: 'ecs-power', 'aria-pressed': String(cfg.enabled), 'data-act': 'power',
      title: cfg.enabled ? t('set.applyOn') : t('set.applyOff'),
      onclick: () => {
        if (cfg.enabled) { applier.setEnabled(false); render() } else go(async () => { await actions.enableApply(); actions.reopen() })
      },
    }, h('span', { class: 'ecs-bolt' }, icon('bolt', 20)), h('span', { class: 'ecs-power-t' }, t('set.apply')), h('span', { class: 'ecs-state' }, t(cfg.enabled ? 'tog.on' : 'tog.off')), h('span', { class: 'ecs-switch' }))

    const target = h('div', null,
      h('div', { class: 'ecs-cap' }, icon('page', 13), t('set.runes')),
      h('div', { class: 'ecs-seg', role: 'radiogroup' }, TARGETS.map((x) => h('button', {
        type: 'button', class: 'ecs-tile', role: 'radio', 'aria-checked': String(cfg.target === x.id), 'data-target': x.id, title: t(x.tip),
        onclick: () => { applier.setSettings({ target: x.id }); render() },
      }, icon(x.ico, 24), h('small', null, t(x.label))))))
    const flashIcon = catalog.spell(4).icon
    const keys = h('div', null,
      h('div', { class: 'ecs-cap' }, icon('spark', 13), t('set.flash')),
      h('div', { class: 'ecs-keys', role: 'radiogroup' }, ['d', 'f'].map((k) => h('button', {
        type: 'button', class: 'ecs-key', role: 'radio', 'aria-checked': String(cfg.flashKey === k), 'data-key': k, title: t('set.flashKey', k.toUpperCase()),
        onclick: () => { applier.setSettings({ flashKey: k }); render() },
      }, flashIcon && h('img', { src: flashIcon, alt: '', draggable: 'false' }), k.toUpperCase()))))
    return [h('p', { class: 'ecs-intro' }, t('set.sec.applyDesc')), power, desc('set.d.apply'),
      h('div', { class: cfg.enabled ? '' : 'ecs-off' }, h('div', { class: 'ecs', style: 'gap:16px' }, target, keys)), desc('set.d.shortcuts')]
  }

  const moreTab = (cur) => {
    // Actualizaciones: «Auto» descarga versiones firmadas y pregunta si reiniciar; «Solo incluida» usa únicamente el código del plugin.
    const uMode = updates.mode()
    const uChip = (id, label, tip) => h('button', { type: 'button', class: 'ecs-chip', 'data-updates': id, 'aria-pressed': String(uMode === id), title: tip,
      onclick: () => { updates.setMode(id); notify.success(t('set.updRestart')); render() } }, label)
    const updatesRow = h('div', null,
      h('div', { class: 'ecs-cap' }, icon('refresh', 13), t('set.updates')),
      h('div', { class: 'ecs-chips', role: 'group', title: t('set.updatesTip', cur.version, t(cur.source === 'remote' ? 'set.updSrcRemote' : 'set.updSrcPackaged')) },
        uChip('auto', t('set.updAuto'), t('set.updAutoTip')),
        uChip('packaged', t('set.updPackaged'), t('set.updPackagedTip'))),
      desc('set.d.updates'))
    return [
      updatesRow,
      heading('gear', 'more.tools'),
      arow('simulate', 'target', t('set.simulate'), t('more.simulateBody'), () => go(actions.simulate)),
      isSimulating() && arow('unsimulate', 'close', t('set.exit'), t('set.exitTip'), () => { actions.unsimulate(); render() }),
      arow('cors', 'plug', t('set.conn'), t('more.corsBody'), () => go(actions.cors)),
      arow('lang', 'globe', t('set.lang') + ': ' + getLang().toUpperCase(), t('more.langBody'), () => { actions.toggleLanguage(); relabel() }),
      arow('resetpos', 'refresh', t('set.resetPos'), t('more.resetBody'), () => actions.resetPanel()),
      typeof window.restartClient === 'function' && arow('restart', 'refresh', t('more.restart'), t('more.restartBody'), () => { try { window.restartClient() } catch (e) { log.error('restartClient falló:', e) } }),
    ]
  }

  const build = () => {
    const ses = getSession()
    const cur = updates.build()
    const attn = computeAttention({ update: { ...updates.state(), version: cur.version }, session: ses, sourceMode: source.get(), simulating: isSimulating(), seen: seenAtOpen })

    const plan = ses.loggedIn
      ? h('div', { class: 'ecs-plan', 'data-plan': ses.premium ? 'premium' : 'free', title: ses.email ?? '' }, icon(ses.premium ? 'crown' : 'user', 14), ses.premium ? t('set.premium') : t('set.free'))
      : h('button', { type: 'button', class: 'ecs-plan', 'data-plan': 'none', title: t('set.enterTip'), onclick: () => goBack(actions.login) }, icon('user', 14), t('set.enter'))
    const top = h('div', { class: 'ecs-top' },
      h('div', { class: 'ecs-brand' }, icon('gear', 16), 'Draftsage', h('span', { class: 'ecs-ver', 'data-version': cur.version, title: t('set.updatesTip', cur.version, t(cur.source === 'remote' ? 'set.updSrcRemote' : 'set.updSrcPackaged')) }, 'v' + cur.version)),
      plan,
      ses.loggedIn && h('button', { type: 'button', class: 'ecs-ib', title: t('set.logout'), 'data-act': 'logout', onclick: () => go(actions.logout) }, icon('logout', 15)))

    const newOn = (id) => attn.items.some((i) => i.tab === id && i.kind === 'new')
    const urgentOn = (id) => attn.items.some((i) => (id === 'home' || i.tab === id) && i.kind !== 'new')
    const tabs = h('div', { class: 'ecs-tabs', role: 'tablist', onkeydown: (e) => {
      const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
      if (d) { e.preventDefault(); select(TABS[(TABS.indexOf(tab) + d + TABS.length) % TABS.length], true) }
    } }, TABS.map((id) => h('button', {
      type: 'button', class: 'ecs-tab', role: 'tab', id: 'ecs-tab-' + id, 'data-tab': id, 'aria-selected': String(tab === id), 'aria-controls': 'ecs-panel',
      tabindex: tab === id ? '0' : '-1', onclick: () => select(id),
    }, icon(TAB_ICON[id], 18), h('span', null, t('tab.' + id)), urgentOn(id) ? dot() : newOn(id) ? dot('new') : null)))

    const body = tab === 'data' ? dataTab(ses) : tab === 'helpers' ? helpersTab() : tab === 'apply' ? applyTab() : tab === 'more' ? moreTab(cur) : homeTab(cur, attn)
    return [top, tabs, h('div', { class: 'ecs-panel', id: 'ecs-panel', role: 'tabpanel', 'aria-labelledby': 'ecs-tab-' + tab, 'data-panel': tab }, body.filter(Boolean))]
  }

  const render = () => box.replaceChildren(...build().filter(Boolean))
  // Tras cambiar de idioma también hay que repintar el botón «Listo» (lo crea ui.js al abrir la ventana).
  const relabel = () => { render(); const b = handle.el?.querySelector('.ec-actions .ec-btn'); if (b) b.textContent = t('common.done') }

  handle = openDialog({ id: 'main', width: 420, body: box, actions: [{ id: 'close', label: t('common.done'), variant: 'primary' }] })
  render()
  // Si llega una actualización (o termina una comprobación) con los ajustes abiertos, se ve al momento.
  const onUpdate = () => { if (handle.el?.isConnected) render() }
  window.addEventListener('draftsage:update-state', onUpdate)
  handle.result.then(() => window.removeEventListener('draftsage:update-state', onUpdate))
  catalog.load().then(render).catch(() => {}) // el icono de Destello llega cuando el cliente carga los datos
  return handle
}
