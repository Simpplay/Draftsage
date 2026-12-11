import './_setup.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
const { damageKind, damageBalance } = await import('../../src/domain/team-balance.js')

test('damageKind: traduce el tipo del cliente y rechaza lo desconocido', () => {
  assert.equal(damageKind('kPhysical'), 'ad'); assert.equal(damageKind('kMagic'), 'ap'); assert.equal(damageKind('kMixed'), 'mix')
  assert.equal(damageKind(undefined), null); assert.equal(damageKind('algo'), null)
})
test('damageBalance: reparto, mixtos a medias y avisos', () => {
  const b = damageBalance(['ad', 'ap', 'mix'])
  assert.equal(b.ad, 1.5); assert.equal(b.ap, 1.5); assert.equal(b.warn, null)
  assert.equal(damageBalance(['ad', 'ad', 'ad']).warn, 'noAp')
  assert.equal(damageBalance(['ap', 'ap', 'ap', 'ap']).warn, 'noAd')
  assert.equal(damageBalance(['ad', 'ad', 'ad', 'ad', 'ap']).warn, 'heavyAd')
  assert.equal(damageBalance(['ap', 'ap', 'ap', 'ap', 'ad']).warn, 'heavyAp')
})
test('damageBalance: pronto (menos de 3 conocidos) no avisa y los null no cuentan', () => {
  assert.equal(damageBalance(['ad', 'ad']).warn, null)
  assert.equal(damageBalance([null, null, 'ad']).known, 1)
  assert.equal(damageBalance([]).adShare, null)
})
