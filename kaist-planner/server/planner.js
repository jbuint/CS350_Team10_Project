import { createHash, randomUUID } from 'node:crypto'
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import express from 'express'
import { isPlannerState } from '../shared/plannerState.js'

function readRecord(file) {
  let record
  try {
    record = JSON.parse(readFileSync(file, 'utf8'))
  } catch (error) {
    if (error.code === 'ENOENT') return { revision: 0, data: null }
    throw error
  }
  if (!Number.isSafeInteger(record?.revision) || record.revision < 1 || !isPlannerState(record.data)) {
    throw new Error('Invalid planner record')
  }
  return record
}

function writeRecord(directory, file, record) {
  mkdirSync(directory, { recursive: true, mode: 0o700 })
  const temporary = join(directory, `.${randomUUID()}.tmp`)
  try {
    writeFileSync(temporary, JSON.stringify(record), { flag: 'wx', mode: 0o600 })
    renameSync(temporary, file)
  } finally {
    rmSync(temporary, { force: true })
  }
}

export function createPlannerRouter(directory, requireOrigin) {
  const router = express.Router()

  router.param('mode', (_req, res, next, mode) => {
    if (mode === 'main' || mode === 'demo') return next()
    res.status(404).json({ error: 'not_found' })
  })

  function accountFile(req, res) {
    const { user } = res.locals
    const id = createHash('sha256').update(JSON.stringify([user.id, req.params.mode])).digest('hex')
    return join(directory, `${id}.json`)
  }

  router.get('/:mode', (req, res) => {
    res.json(readRecord(accountFile(req, res)))
  })

  router.put('/:mode', requireOrigin, express.json({ limit: '4mb' }), (req, res) => {
    const { data, revision } = req.body ?? {}
    if (!Number.isSafeInteger(revision) || revision < 0 || !isPlannerState(data)) {
      return res.status(400).json({ error: 'invalid_planner_data' })
    }

    // The read, revision check, and atomic replacement run together in the app's single process.
    const file = accountFile(req, res)
    const current = readRecord(file)
    if (revision + 1 === current.revision && isDeepStrictEqual(data, current.data)) {
      return res.json({ revision: current.revision })
    }
    if (revision !== current.revision) return res.status(409).json({ error: 'planner_conflict' })

    const next = { revision: revision + 1, data }
    writeRecord(directory, file, next)
    res.json({ revision: next.revision })
  })

  router.use((_req, res) => res.status(404).json({ error: 'not_found' }))
  router.use((error, _req, res, next) => {
    if (res.headersSent) return next(error)
    if (error.status === 400 || error.status === 413) {
      return res.status(error.status).json({ error: 'invalid_planner_data' })
    }
    res.status(500).json({ error: 'planner_storage_failed' })
  })
  return router
}
