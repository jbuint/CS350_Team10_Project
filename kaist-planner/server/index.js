import { existsSync } from 'node:fs'
import { loadEnvFile } from 'node:process'
import { fileURLToPath } from 'node:url'
import express from 'express'
import { createAuthApp, googlePopupHeaders, readAuthConfig } from './auth.js'

const envFile = fileURLToPath(new URL('../.env', import.meta.url))
if (existsSync(envFile)) loadEnvFile(envFile)

const dist = fileURLToPath(new URL('../dist/', import.meta.url))
if (!existsSync(`${dist}index.html`)) {
  console.error('npm run build 이후 npm start를 실행해 주세요.')
  process.exit(1)
}

const authConfig = readAuthConfig(process.env)
const app = createAuthApp(authConfig)
const origin = new URL(authConfig.origin)
const port = Number(process.env.PORT || origin.port || 5173)
const host = process.env.HOST || '127.0.0.1'

app.use((_req, res, next) => {
  res.set(googlePopupHeaders)
  next()
})
app.use(express.static(dist))
app.get('/planner', (_req, res) => res.sendFile('index.html', { root: dist }))
app.listen(port, host, () => {
  console.log(`Planner listening on ${host}:${port}`)
})
