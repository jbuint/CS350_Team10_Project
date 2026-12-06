import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import express from 'express'
import { createAuthRouter } from './auth.js'

const origin = 'http://localhost:5173'
const clientId = 'test.apps.googleusercontent.com'

function plannerState(name) {
  return {
    version: 1,
    activePlanId: 'plan-a',
    plans: [{ id: 'plan-a', name, semesters: [{ id: '2026-fall', year: 2026, term: 'fall', courses: [] }] }],
    history: [],
    historySource: 'empty',
    english: null,
  }
}

async function setup(t, directory) {
  const app = express()
  app.use('/api/auth', createAuthRouter({ origin, clientId, secure: false, workspaceDomain: '' }, {
    plannerDataDir: directory,
    verifyIdToken: async (credential) => {
      const [id, nonce] = credential.split(':')
      return { sub: id, nonce, email_verified: true, email: `${id}@example.test` }
    },
  }))
  const server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  const base = `http://127.0.0.1:${server.address().port}/api/auth`

  async function request(path, { method = 'GET', account, cookie, body } = {}) {
    const response = await fetch(`${base}/${path}`, {
      method,
      headers: {
        ...(method === 'GET' ? {} : { Origin: origin }),
        ...(account ? { 'X-Planner-Account': account } : {}),
        ...(cookie ? { Cookie: cookie } : {}),
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    })
    return { status: response.status, cookies: response.headers.getSetCookie(), data: await response.json() }
  }

  async function login(account) {
    const challenge = await request('challenge', { method: 'POST' })
    const result = await request('google', {
      method: 'POST', cookie: challenge.cookies[0].split(';', 1)[0],
      body: { credential: `${account}:${challenge.data.nonce}` },
    })
    assert.equal(result.status, 200)
    return result.cookies.find((cookie) => cookie.startsWith('kaist_session=')).split(';', 1)[0]
  }

  function read(cookie, account, mode = 'main') {
    return request(`planner/${mode}`, { cookie, account })
  }

  function save(cookie, account, data, revision) {
    return request('planner/main', { method: 'PUT', cookie, account, body: { data, revision } })
  }

  return { request, login, read, save }
}

test('planner records only load and save under the session owner, with demo data separate', async (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'kaist-plans-'))
  t.after(() => rmSync(directory, { recursive: true, force: true }))
  const api = await setup(t, directory)
  assert.equal((await api.read()).status, 401)

  const aliceSession = await api.login('alice')
  const bobSession = await api.login('bob')
  const alicePlan = {
    ...plannerState('Alice plan'),
    academicProfile: { admissionYear: 2023, major: '전산학부', track: 'double', secondaryMajor: '기계공학과' },
  }
  assert.equal((await api.save(aliceSession, 'alice', {
    ...alicePlan, academicProfile: { ...alicePlan.academicProfile, secondaryMajor: '전산학부' },
  }, 0)).status, 400)
  assert.deepEqual((await api.save(aliceSession, 'alice', alicePlan, 0)).data, { revision: 1 })
  assert.equal((await api.read(bobSession, 'alice')).data.error, 'account_changed')
  assert.equal((await api.save(bobSession, 'alice', alicePlan, 0)).data.error, 'account_changed')
  assert.deepEqual((await api.read(bobSession, 'bob')).data, { revision: 0, data: null })
  assert.deepEqual((await api.read(aliceSession, 'alice', 'demo')).data, { revision: 0, data: null })
  assert.deepEqual((await api.read(aliceSession, 'alice')).data, { revision: 1, data: alicePlan })
})

test('planner rejects conflicting edits, accepts exact retries, and survives a new server process', async (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'kaist-plans-'))
  t.after(() => rmSync(directory, { recursive: true, force: true }))
  const api = await setup(t, directory)
  const cookie = await api.login('student')
  const plan = plannerState('My plan')
  assert.equal((await api.save(cookie, 'student', {}, 0)).status, 400)
  assert.deepEqual((await api.save(cookie, 'student', plan, 0)).data, { revision: 1 })
  assert.deepEqual((await api.save(cookie, 'student', plan, 0)).data, { revision: 1 })
  assert.equal((await api.save(cookie, 'student', plannerState('Outdated plan'), 0)).data.error, 'planner_conflict')

  const resumed = await setup(t, directory)
  const newCookie = await resumed.login('student')
  assert.deepEqual((await resumed.read(newCookie, 'student')).data, { revision: 1, data: plan })
})

test('an account can save five plans and every saved plan must have a semester', async (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'kaist-plans-'))
  t.after(() => rmSync(directory, { recursive: true, force: true }))
  const api = await setup(t, directory)
  const cookie = await api.login('student')
  const state = plannerState('첫 플랜')
  state.plans = Array.from({ length: 5 }, (_, index) => ({
    ...state.plans[0], id: `plan-${index}`, name: `플랜 ${index}`,
  }))
  state.activePlanId = state.plans[0].id
  assert.equal((await api.save(cookie, 'student', state, 0)).status, 200)
  const invalid = structuredClone(state)
  invalid.plans[4].semesters = []
  assert.equal((await api.save(cookie, 'student', invalid, 1)).status, 400)
  assert.equal((await api.read(cookie, 'student')).data.data.plans.length, 5)
})
