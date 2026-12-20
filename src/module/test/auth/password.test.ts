import { test } from 'vitest'
import assert from 'node:assert/strict'
import { hashPassword, passwordProblem, verifyPassword } from '../../src/runtime/auth/password'

test('hashPassword stores scrypt with a random salt', async () => {
  const a = await hashPassword('correct horse battery')
  const b = await hashPassword('correct horse battery')
  assert.match(a, /^scrypt\$[\w+/=]+\$[\w+/=]+$/)
  assert.notEqual(a, b)
})

test('verifyPassword accepts the right password and rejects a wrong one', async () => {
  const stored = await hashPassword('correct horse battery')
  assert.equal(await verifyPassword('correct horse battery', stored), true)
  assert.equal(await verifyPassword('correct horse batterY', stored), false)
})

test('verifyPassword is false without a stored hash (unknown or invited user)', async () => {
  assert.equal(await verifyPassword('whatever password', undefined), false)
})

test('verifyPassword is false for a malformed hash instead of throwing', async () => {
  assert.equal(await verifyPassword('whatever password', 'scrypt$broken'), false)
  assert.equal(await verifyPassword('whatever password', 'bcrypt$a$b'), false)
})

test('passwordProblem enforces 12 to 128 characters', () => {
  assert.equal(passwordProblem('a'.repeat(11)), 'Kies een wachtwoord van minimaal 12 tekens.')
  assert.equal(passwordProblem('a'.repeat(12)), null)
  assert.equal(passwordProblem('a'.repeat(128)), null)
  assert.equal(passwordProblem('a'.repeat(129)), 'Kies een wachtwoord van maximaal 128 tekens.')
})
