// dev/tests/ui/menu.test.cjs — Playwright: menú en pestañas, puntos de atención y aviso «¿reiniciar ya?» de las actualizaciones.
// Mismo harness que ui.test.cjs. La versión descargada se simula (build().pending + evento draftsage:update), igual que lo hace el loader.
// Uso:  node dev/tests/ui/menu.test.cjs [carpeta-para-capturas]      (NODE_PATH = «npm root -g»)
const path = require('node:path'), os = require('node:os')
const root = path.resolve(__dirname, '..', '..', '..')
const shots = process.argv[2] || os.tmpdir()
const { chromium } = require('playwright')
const { spawn } = require('node:child_process')
;(async () => {
const srv = spawn('python3', ['-m', 'http.server', '8768', '--bind', '127.0.0.1'], { cwd: root, stdio: 'ignore' })
await new Promise((r) => setTimeout(r, 800))
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, locale: 'es-ES' })
const errors = []
page.on('pageerror', (e) => errors.push(String(e)))
let pass = 0, fail = 0
const ok = (c, msg) => { c ? pass++ : (fail++, console.log('FALLA:', msg)); if (c) console.log('ok  ', msg) }
const URL = 'http://127.0.0.1:8768/dev/tests/ui/harness.html'
const boot = async (pre) => {
  await page.goto(URL)
  await page.evaluate(() => { window.DataStore.set('draftsage/updates', { mode: 'packaged' }) }) // el arnés prueba el código local; los avisos se simulan
  if (pre) await page.evaluate(pre)
  await page.evaluate(() => window.__start())
  await page.waitForSelector('.ecp-fab', { timeout: 15000 })
}
const downloaded = (v) => page.evaluate((v) => {
  window.__pending = v
  window.draftsage.build = () => ({ version: '1.0.0', source: 'packaged', mode: 'auto', remoteEnabled: true, pending: window.__pending, needsReinstall: false })
  window.dispatchEvent(new CustomEvent('draftsage:update', { detail: { kind: 'downloaded', version: v } }))
}, v)
const champSelect = (on) => page.evaluate((on) => {
  if (!on) { window.__lcu.phase = 'None'; window.__lcu.session = null; return }
  window.__lcu.phase = 'ChampSelect'
  const p = (cellId, championId, pos, puuid) => ({ cellId, championId, assignedPosition: pos, puuid })
  window.__lcu.session = { localPlayerCellId: 3, actions: [], myTeam: [p(0, 10, 'top', 'a'), p(1, 11, 'jungle', 'b'), p(2, 103, 'middle', 'c'), p(3, 145, 'bottom', 'd'), p(4, 412, 'utility', 'e')], theirTeam: [p(5, 238, 'middle'), p(6, 222, 'bottom')] }
}, on)
const attn = () => page.getAttribute('.ecp-fab', 'data-attn')
try {
  // ---------- 1) nada que avisar ----------
  await boot()
  await page.waitForTimeout(400)
  ok((await attn()) === '0', 'sin novedades urgentes el botón DS no lleva puntito')
  await page.click('.ecp-fab'); await page.waitForSelector('.ecs')
  ok((await page.$('[data-todo=ok]')) !== null && (await page.$('[data-update-notice=none]')) !== null, 'Inicio: «Todo en orden» y «está al día»')
  ok((await page.$('[data-act=update-check]')) === null, 'sin loader con búsqueda a petición no hay botón «Buscar actualizaciones»')
  ok((await page.$$('.ecs-tab [data-kind=attn]')).length === 0, 'ninguna pestaña con puntito rojo')
  // novedad: Clash aún no visto → punto dorado en Ayudas e Inicio, con tarjeta que lleva a la pestaña
  ok((await page.$('.ecs-tab[data-tab=helpers] [data-kind=new]')) !== null && (await page.$('[data-todo=new-clash]')) !== null, 'novedad sin ver: punto dorado en Ayudas y aviso en Inicio')
  await page.screenshot({ path: shots + '/menu-home.png' })
  await page.click('[data-act=todo-new]')
  ok((await page.getAttribute('[data-tab=helpers]', 'aria-selected')) === 'true' && (await page.$('[data-act=clash] .ecs-new')) !== null, '«Verlo» abre Ayudas y la fila de Clash lleva la etiqueta «Nuevo»')
  await page.screenshot({ path: shots + '/menu-helpers.png' })
  ok((await page.evaluate(() => window.DataStore.get('draftsage/menu').seen)).includes('clash'), 'abrir la pestaña marca la novedad como vista')
  await page.click('.ec-actions .ec-btn'); await page.waitForSelector('.ec-modal', { state: 'detached' })
  await page.click('.ecp-fab'); await page.waitForSelector('.ecs')
  ok((await page.$('.ecs-tab [data-kind=new]')) === null && (await page.$('[data-todo=ok]')) !== null, 'al volver a abrir el menú la novedad ya no aparece')
  // teclado: flechas cambian de pestaña
  await page.focus('[data-tab=home]'); await page.keyboard.press('ArrowRight')
  ok((await page.getAttribute('[data-tab=data]', 'aria-selected')) === 'true', 'flecha derecha pasa a la pestaña siguiente')
  await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowLeft')
  ok((await page.getAttribute('[data-tab=more]', 'aria-selected')) === 'true', 'las pestañas dan la vuelta con las flechas')
  await page.click('.ec-actions .ec-btn'); await page.waitForSelector('.ec-modal', { state: 'detached' })

  // ---------- 2) actualización descargada: pregunta, «más tarde» deja puntito, «reiniciar» recarga ----------
  await downloaded('9.9.9')
  await page.waitForSelector('#update-prompt, .ec-modal', { timeout: 5000 })
  const msg = await page.textContent('.ec-modal')
  ok(/9\.9\.9/.test(msg) && /Reiniciar/.test(msg), 'aparece la pregunta de reinicio con la versión: ' + msg.trim().slice(0, 80))
  await page.screenshot({ path: shots + '/menu-update-prompt.png' })
  await page.click('.ec-modal .ec-btn:not(.ec-primary)'); await page.waitForSelector('.ec-modal', { state: 'detached' })
  await page.waitForTimeout(300)
  ok((await attn()) === '1' && ((await page.getAttribute('.ecp-fab', 'title')) ?? '').includes('atención'), '«Más tarde»: el botón DS lleva puntito y lo explica en el tooltip')
  await downloaded('9.9.9'); await page.waitForTimeout(300)
  ok((await page.$('.ec-modal')) === null, 'no se vuelve a preguntar por la misma versión')
  await page.click('.ecp-fab'); await page.waitForSelector('.ecs')
  ok((await page.$('.ecs-tab[data-tab=home] [data-kind=attn]')) !== null && (await page.$('[data-update-notice=restart]')) !== null, 'Inicio: pestaña con puntito rojo y tarjeta de actualización')
  ok(/9\.9\.9/.test(await page.textContent('[data-update-notice=restart]')), 'la tarjeta dice qué versión hay')
  await page.screenshot({ path: shots + '/menu-update-card.png' })
  const before = await page.evaluate(() => performance.timeOrigin)
  await Promise.all([page.waitForEvent('load'), page.click('[data-act=update-restart]')])
  const after = await page.evaluate(() => performance.timeOrigin)
  ok(after !== before, '«Reiniciar ahora» recarga el cliente (la misma recarga que F5)')

  // ---------- 3) en una selección no interrumpe: espera a que termine ----------
  await boot()
  await champSelect(true)
  await page.waitForFunction(() => window.draftsage.state().status !== 'idle', null, { timeout: 15000 })
  await downloaded('9.9.8')
  await page.waitForTimeout(800)
  ok((await page.$('.ec-modal')) === null && (await page.evaluate(() => window.__toasts?.some((m) => /9\.9\.8/.test(m)))), 'en plena selección: no se abre ninguna ventana, solo un aviso breve')
  await champSelect(false)
  await page.waitForSelector('.ec-modal', { timeout: 12000 })
  ok(/9\.9\.8/.test(await page.textContent('.ec-modal')), 'al terminar la selección se pregunta')
  await page.click('.ec-modal .ec-btn:not(.ec-primary)')

  // ---------- 4) buscar a petición (loader nuevo) ----------
  await boot(() => { window.__calls = 0 })
  await page.evaluate(() => { window.draftsage.checkUpdates = async () => { window.__calls++; await new Promise((r) => setTimeout(r, 150)); return { status: 'skip', reason: 'same', version: '1.0.0' } } })
  await page.click('.ecp-fab'); await page.waitForSelector('.ecs')
  await page.click('[data-act=update-check]')
  await page.waitForSelector('[data-update-msg]')
  ok((await page.textContent('[data-update-msg]')).includes('última versión') && (await page.evaluate(() => window.__calls)) === 1, '«Buscar actualizaciones»: «Ya tienes la última versión»')
  await page.evaluate(() => { window.draftsage.checkUpdates = async () => ({ status: 'error', reason: 'red' }) })
  await page.click('[data-act=update-check]'); await page.waitForSelector('[data-update-msg]')
  ok((await page.textContent('[data-update-msg]')).includes('No se pudo'), 'sin red: mensaje claro')
  await page.evaluate(() => { window.draftsage.checkUpdates = async () => { window.__pending = '9.9.7'; window.draftsage.build = () => ({ version: '1.0.0', source: 'packaged', mode: 'auto', remoteEnabled: true, pending: '9.9.7' }); return { status: 'downloaded', version: '9.9.7' } } })
  await page.click('[data-act=update-check]')
  await page.waitForSelector('[data-update-notice=restart]', { timeout: 5000 })
  ok(true, 'si encuentra una versión, Inicio pasa a ofrecer «Reiniciar ahora»')

  // ---------- 5) falta sesión con Coachless, y simulación ----------
  await boot(() => window.DataStore.set('draftsage/source', { mode: 'coachless' }))
  await page.waitForTimeout(400)
  ok((await attn()) === '1', 'fuente Coachless sin sesión: puntito en el botón DS')
  await page.click('.ecp-fab'); await page.waitForSelector('.ecs')
  ok((await page.$('[data-todo=login]')) !== null && (await page.$('[data-act=todo-login]')) !== null, 'Inicio explica que falta iniciar sesión y ofrece el botón')
  await page.screenshot({ path: shots + '/menu-login.png' })
  await page.click('[data-act=todo-auto]')
  ok((await page.evaluate(() => window.DataStore.get('draftsage/source').mode)) === 'auto' && (await page.$('[data-todo=login]')) === null, '«Usar Auto» cambia la fuente y quita el aviso')
  await page.click('.ec-actions .ec-btn'); await page.waitForSelector('.ec-modal', { state: 'detached' })
  await page.evaluate(() => window.draftsage.simulate({ championId: 145, opponentChampionId: 222, role: 3, lobbyTier: 5 }))
  await page.click('.ecp-fab'); await page.waitForSelector('.ecs')
  ok((await page.$('[data-todo=sim]')) !== null, 'simulación activa: aviso en Inicio')
  await page.click('[data-act=todo-unsim]')
  ok((await page.$('[data-todo=sim]')) === null, '«Salir» de la simulación quita el aviso')

  // ---------- 6) inglés ----------
  await page.click('[data-tab=more]'); await page.click('[data-act=lang]')
  await page.click('[data-tab=home]')
  ok(/Home/.test(await page.textContent('[data-tab=home]')) && (await page.textContent('[data-act=panel] .ecs-state')) === 'On', 'inglés: pestañas y estados traducidos')
  await page.click('[data-tab=more]'); await page.click('[data-act=lang]')
} catch (e) { fail++; console.log('EXCEPCIÓN:', e.message); await page.screenshot({ path: shots + '/menu-fail.png' }).catch(() => {}) }
console.log('errores de página:', errors.length ? errors.join(' | ') : 'ninguno')
console.log(`pass ${pass} / fail ${fail}`)
await browser.close(); srv.kill()
process.exit(fail ? 1 : 0)
})()
