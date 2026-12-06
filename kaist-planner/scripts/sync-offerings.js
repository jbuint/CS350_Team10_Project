import { copyFileSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { prepareOfferings } from './portalOfferings.js'

const input = fileURLToPath(new URL('../src/data/data.json', import.meta.url))
const output = fileURLToPath(new URL('../src/data/offerings.json', import.meta.url))
const external = process.argv[2] ? resolve(process.argv[2]) : input

function replaceFile(target, prepare) {
  const temporary = `${target}.${process.pid}.tmp`
  try {
    prepare(temporary)
    renameSync(temporary, target)
  } finally {
    rmSync(temporary, { force: true })
  }
}

try {
  const source = JSON.parse(readFileSync(external, 'utf8').replace(/^\uFEFF/u, ''))
  const snapshot = prepareOfferings(source)
  const rows = Object.values(snapshot).flat()
  if (!rows.length) throw new Error('유효한 학사과정 분반이 없습니다. 연도·학기·과목번호·학점 열을 확인해 주세요.')

  const directory = fileURLToPath(new URL('../public/course-offerings', import.meta.url))
  const catalog = new Map()
  const termKeys = Object.keys(snapshot)
  mkdirSync(directory, { recursive: true })
  for (const [term, entries] of Object.entries(snapshot)) {
    for (const section of entries) {
      const { code, name, previousCode, department, category } = section
      const old = catalog.get(code)
      catalog.set(code, {
        code, name, previousCode: previousCode || old?.previousCode,
        department: department || old?.department, category: category || old?.category,
      })
    }
    replaceFile(join(directory, `${term}.json`), (file) => writeFileSync(file, JSON.stringify(entries) + '\n'))
  }
  const index = JSON.stringify({ terms: termKeys, catalog: [...catalog.values()] }, null, 2) + '\n'
  if (external !== input) replaceFile(input, (temporary) => copyFileSync(external, temporary))
  replaceFile(output, (temporary) => writeFileSync(temporary, index))
  const currentFiles = new Set(termKeys.map((term) => `${term}.json`))
  for (const file of readdirSync(directory)) {
    if (/^\d{4}-(spring|summer|fall|winter)\.json$/.test(file) && !currentFiles.has(file)) rmSync(join(directory, file))
  }
  console.log(`개설 자료 동기화 완료 · ${Object.keys(snapshot).length}학기 · ${rows.length}개 분반 · 시간표 사용 가능 ${rows.filter((row) => row.times).length}개`)
} catch (error) {
  console.error(`개설 자료를 가져오지 못했습니다. ${error.message}`)
  process.exitCode = 1
}
