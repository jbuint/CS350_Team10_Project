import { test } from 'node:test'
import assert from 'node:assert/strict'
import { codeResolver } from './courseCodes.js'

const catalog = [
  { code: 'CS.20006', previousCode: 'CS206', title: '데이타구조' },
  { code: 'MAE.20031', previousCode: 'MAE231', title: '고체역학' },
  { code: 'ME.20031', previousCode: 'ME231', title: '고체역학' },
  { code: 'MAE.20011', previousCode: 'MAE211', title: '열역학' },
  { code: 'ME.20011', previousCode: 'ME211', title: '정역학' },
]
const key = codeResolver(catalog)

test('an old course number and the current one are the same course', () => {
  assert.equal(key('CS206'), key('CS.20006'))
  assert.equal(key('cs 206'), key('CS.20006'))
})

test('a renamed department maps to the new code only when the title matches', () => {
  assert.equal(key('MAE.20031'), key('ME.20031'))
  assert.equal(key('MAE231'), key('ME.20031'))
  assert.notEqual(key('MAE.20011'), key('ME.20011'))
})

test('unknown codes still compare by their compact form', () => {
  assert.equal(key('XX.10000'), key('xx 10000'))
})
