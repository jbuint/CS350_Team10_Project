import assert from 'node:assert/strict'
import { once } from 'node:events'
import { test } from 'node:test'
import express from 'express'
import { createAuthRouter, readAuthConfig } from './auth.js'

const origin = 'http://localhost:5173'
const clientId = 'test.apps.googleusercontent.com'

async function setup(t, { domain = '', secure = false } = {}) {
  const app = express()
  const configuredOrigin = secure ? 'https://planner.example.test' : origin
  let clock = Date.now()
  let nextClaims
  let verificationCalls = 0
  app.use('/api/auth', createAuthRouter(
    { clientId, origin: configuredOrigin, secure, workspaceDomain: domain },
    {
      now: () => clock,
      verifyIdToken: async (credential, audience) => {
        verificationCalls += 1
        assert.equal(audience, clientId)
        if (credential !== 'fixture-credential') throw new Error('Invalid test credential')
        return nextClaims
      },
    },
  ))

  const server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  const base = `http://127.0.0.1:${server.address().port}/api/auth`

  async function request(path, { method = 'GET', requestOrigin = configuredOrigin, cookie, body } = {}) {
    const response = await fetch(`${base}/${path}`, {
      method,
      headers: {
        ...(method === 'POST' ? { Origin: requestOrigin } : {}),
        ...(cookie ? { Cookie: cookie } : {}),
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    })
    return { status: response.status, cookies: response.headers.getSetCookie(), data: await response.json() }
  }

  const cookieValue = (header) => header.split(';', 1)[0]
  async function challenge() {
    const result = await request('challenge', { method: 'POST' })
    assert.equal(result.status, 200)
    assert.equal(result.data.clientId, clientId)
    const [cookie] = result.cookies
    return { ...result.data, cookie: cookieValue(cookie), header: cookie }
  }

  const postGoogle = (cookie, credential = 'fixture-credential') => request('google', {
    method: 'POST', cookie, body: { credential },
  })
  return {
    request, challenge, postGoogle, cookieValue,
    advance: (time) => { clock += time },
    claims: (nonce, changes) => {
      nextClaims = { nonce, sub: 'google-subject', email: 'student@kaist.ac.kr', email_verified: true, name: '김카이', ...changes }
    },
    verificationCalls: () => verificationCalls,
  }
}

test('a verified Google account gets a session cookie, and logout revokes it', async (t) => {
  const api = await setup(t, { secure: true, domain: 'kaist.ac.kr' })
  const challenge = await api.challenge()
  assert.match(challenge.header, /^__Host-kaist_google_challenge=/)
  assert.match(challenge.header, /HttpOnly; Secure; SameSite=Lax/)
  api.claims(challenge.nonce, { hd: 'kaist.ac.kr' })

  const signedIn = await api.postGoogle(challenge.cookie)
  assert.equal(signedIn.status, 200)
  assert.deepEqual(signedIn.data, { user: { id: 'google-subject', email: 'student@kaist.ac.kr', name: '김카이' } })
  const session = signedIn.cookies.find((cookie) => cookie.startsWith('__Host-kaist_session='))
  assert.match(session, /HttpOnly; Secure; SameSite=Lax/)
  const cookie = api.cookieValue(session)
  assert.deepEqual((await api.request('session', { cookie })).data, signedIn.data)
  assert.deepEqual((await api.request('session')).data, { user: null })

  const replay = await api.postGoogle(challenge.cookie)
  assert.equal(replay.data.error, 'challenge_expired')
  assert.equal(api.verificationCalls(), 1)

  assert.equal((await api.request('logout', { method: 'POST', cookie })).status, 200)
  assert.deepEqual((await api.request('session', { cookie })).data, { user: null })
})

test('login rejects an unverified credential, a mismatched nonce, and a missing Workspace claim', async (t) => {
  const api = await setup(t, { domain: 'kaist.ac.kr' })
  const challenge = await api.challenge()
  assert.equal((await api.postGoogle(challenge.cookie, 'unverified-fixture')).status, 401)
  api.claims('unmatched-nonce', { hd: 'kaist.ac.kr' })
  assert.equal((await api.postGoogle(challenge.cookie)).status, 401)
  api.claims(challenge.nonce)
  const result = await api.postGoogle(challenge.cookie)
  assert.deepEqual(result.data, { error: 'workspace_not_allowed' })
  assert.deepEqual(result.cookies, [])
})

test('mutation routes require the configured origin and nonce expiry remains enforced', async (t) => {
  const api = await setup(t)
  const wrongOrigin = await api.request('challenge', { method: 'POST', requestOrigin: 'http://localhost:3000' })
  assert.equal(wrongOrigin.status, 403)
  const challenge = await api.challenge()
  api.claims(challenge.nonce)
  api.advance(10 * 60 * 1000)
  assert.equal((await api.postGoogle(challenge.cookie)).data.error, 'challenge_expired')
  assert.equal(api.verificationCalls(), 0)
})

test('a verified session expires without newer browser activity', async (t) => {
  const api = await setup(t)
  const challenge = await api.challenge()
  api.claims(challenge.nonce)
  const signedIn = await api.postGoogle(challenge.cookie)
  const session = signedIn.cookies.find((cookie) => cookie.startsWith('kaist_session='))
  api.advance(8 * 60 * 60 * 1000)
  assert.deepEqual((await api.request('session', { cookie: api.cookieValue(session) })).data, { user: null })
})

test('configuration accepts localhost and HTTPS, and rejects public HTTP', () => {
  assert.equal(readAuthConfig({}).origin, origin)
  assert.equal(readAuthConfig({ AUTH_ORIGIN: 'https://planner.example.test', GOOGLE_CLIENT_ID: clientId }).secure, true)
  assert.throws(() => readAuthConfig({ AUTH_ORIGIN: 'http://planner.example.test' }), /AUTH_ORIGIN/)
})
