import { randomBytes } from 'node:crypto'
import { resolve } from 'node:path'
import express from 'express'
import { OAuth2Client } from 'google-auth-library'
import { createPlannerRouter } from './planner.js'

const CHALLENGE_AGE = 10 * 60 * 1000
const SESSION_AGE = 8 * 60 * 60 * 1000
const MAX_RECORDS = 4096
const RANDOM_VALUE = /^[A-Za-z0-9_-]{43}$/

export const googlePopupHeaders = {
  'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
}

export function readAuthConfig(env) {
  const configuredOrigin = (env.AUTH_ORIGIN || 'http://localhost:5173').trim()
  const url = new URL(configuredOrigin)
  const secure = url.protocol === 'https:'
  const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  if (url.origin !== configuredOrigin.replace(/\/$/, '') || (!secure && !(loopback && url.protocol === 'http:'))) {
    throw new Error('AUTH_ORIGIN은 HTTPS 웹 주소 또는 HTTP localhost 출처여야 합니다.')
  }

  const clientId = env.GOOGLE_CLIENT_ID?.trim() || ''
  if (clientId && !/^[a-z0-9-]+\.apps\.googleusercontent\.com$/i.test(clientId)) {
    throw new Error('GOOGLE_CLIENT_ID에 웹 애플리케이션용 Google 클라이언트 ID를 입력하세요.')
  }
  return {
    origin: url.origin, secure, clientId,
    workspaceDomain: env.AUTH_GOOGLE_WORKSPACE_DOMAIN?.trim().toLowerCase() || '',
  }
}

const randomValue = () => randomBytes(32).toString('base64url')

function readCookie(req, name) {
  const cookies = (req.get('Cookie') ?? '').split(';')
  const prefix = `${name}=`
  const cookie = cookies.map((value) => value.trim()).find((value) => value.startsWith(prefix))
  const value = cookie?.slice(prefix.length)
  return RANDOM_VALUE.test(value ?? '') ? value : undefined
}

function timedRecords(ttl, now) {
  const records = new Map()
  return {
    get(key) {
      const record = records.get(key)
      if (record?.expiresAt > now()) return record.value
      records.delete(key)
      return undefined
    },
    set(key, value) {
      const currentTime = now()
      for (const [recordKey, record] of records) {
        if (record.expiresAt > currentTime) break
        records.delete(recordKey)
      }
      if (records.size >= MAX_RECORDS) records.delete(records.keys().next().value)
      records.set(key, { value, expiresAt: currentTime + ttl })
    },
    delete: (key) => records.delete(key),
  }
}

export function createAuthRouter(config, { now = Date.now, verifyIdToken, plannerDataDir = resolve('.planner-data') } = {}) {
  const google = new OAuth2Client()
  const verify = verifyIdToken ?? (async (idToken, audience) => {
    const ticket = await google.verifyIdToken({ idToken, audience })
    return ticket.getPayload()
  })
  const sessions = timedRecords(SESSION_AGE, now)
  const challenges = timedRecords(CHALLENGE_AGE, now)
  const prefix = config.secure ? '__Host-' : ''
  const sessionCookie = `${prefix}kaist_session`
  const challengeCookie = `${prefix}kaist_google_challenge`
  const cookieOptions = { httpOnly: true, sameSite: 'lax', secure: config.secure, path: '/' }
  const router = express.Router()

  function requireOrigin(req, res, next) {
    if (req.get('Origin') !== config.origin) return res.status(403).json({ error: 'origin_mismatch' })
    next()
  }

  router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store')
    next()
  })

  const sessionUser = (req) => sessions.get(readCookie(req, sessionCookie)) ?? null

  router.get('/session', (req, res) => res.json({ user: sessionUser(req) }))

  function requirePlannerSession(req, res, next) {
    const user = sessionUser(req)
    if (!user) return res.status(401).json({ error: 'session_expired' })
    if (req.get('X-Planner-Account') !== user.id) {
      return res.status(409).json({ error: 'account_changed' })
    }
    res.locals.user = user
    next()
  }

  router.use('/planner', requirePlannerSession, createPlannerRouter(plannerDataDir, requireOrigin))

  router.post('/challenge', requireOrigin, (req, res) => {
    if (!config.clientId) return res.status(503).json({ error: 'google_not_configured' })

    const currentNonce = challenges.get(readCookie(req, challengeCookie))
    if (currentNonce) return res.json({ clientId: config.clientId, nonce: currentNonce, workspaceDomain: config.workspaceDomain })

    const id = randomValue()
    const nonce = randomValue()
    challenges.set(id, nonce)
    res.cookie(challengeCookie, id, { ...cookieOptions, maxAge: CHALLENGE_AGE })
    res.json({ clientId: config.clientId, nonce, workspaceDomain: config.workspaceDomain })
  })

  router.post('/google', requireOrigin, express.json({ limit: '16kb' }), async (req, res) => {
    if (!config.clientId) return res.status(503).json({ error: 'google_not_configured' })

    const id = readCookie(req, challengeCookie)
    const nonce = challenges.get(id)
    if (!nonce) return res.status(401).json({ error: 'challenge_expired' })

    const credential = req.body?.credential
    if (typeof credential !== 'string' || !credential || credential.length > 12000) {
      return res.status(400).json({ error: 'invalid_credential' })
    }

    let claims
    try {
      claims = await verify(credential, config.clientId)
    } catch {
      return res.status(401).json({ error: 'invalid_credential' })
    }

    if (typeof claims?.sub !== 'string' || !claims.sub || typeof claims.email !== 'string'
        || !claims.email || claims.email_verified !== true || claims.nonce !== nonce) {
      return res.status(401).json({ error: 'invalid_credential' })
    }
    if (config.workspaceDomain && claims.hd !== config.workspaceDomain) {
      return res.status(403).json({ error: 'workspace_not_allowed' })
    }
    if (challenges.get(id) !== nonce) return res.status(401).json({ error: 'challenge_expired' })

    challenges.delete(id)
    sessions.delete(readCookie(req, sessionCookie))
    const user = { id: claims.sub, email: claims.email, name: typeof claims.name === 'string' ? claims.name : '' }
    const session = randomValue()
    sessions.set(session, user)
    res.clearCookie(challengeCookie, cookieOptions)
    res.cookie(sessionCookie, session, { ...cookieOptions, maxAge: SESSION_AGE })
    res.json({ user })
  })

  router.post('/logout', requireOrigin, (req, res) => {
    const expectedAccount = req.get('X-Planner-Account')
    const user = sessionUser(req)
    if (user && expectedAccount && user.id !== expectedAccount) {
      return res.status(409).json({ error: 'account_changed' })
    }
    sessions.delete(readCookie(req, sessionCookie))
    challenges.delete(readCookie(req, challengeCookie))
    res.clearCookie(sessionCookie, cookieOptions)
    res.clearCookie(challengeCookie, cookieOptions)
    res.json({ user: null })
  })

  router.use((_req, res) => res.status(404).json({ error: 'not_found' }))

  // Body parsing errors and unexpected failures only expose a stable error code.
  router.use((error, _req, res, next) => {
    if (res.headersSent) return next(error)
    if (error.status === 400 || error.status === 413) {
      return res.status(error.status).json({ error: 'invalid_credential' })
    }
    res.status(500).json({ error: 'server_error' })
  })

  return router
}

export function createAuthApp(config) {
  const app = express()
  app.disable('x-powered-by')
  app.use('/api/auth', createAuthRouter(config))
  return app
}
