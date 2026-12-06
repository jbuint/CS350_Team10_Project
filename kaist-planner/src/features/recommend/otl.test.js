import assert from 'node:assert/strict'
import { test } from 'node:test'
import { otlLink } from './otl.js'

test('a known course opens its own OTL page, and an unknown one opens the OTL dictionary', () => {
  assert.deepEqual(otlLink('CS.30500'), { href: 'https://otl.kaist.ac.kr/dictionary?startCourseId=753&courseId=753', exact: true })
  assert.deepEqual(otlLink('XX.00000'), { href: 'https://otl.kaist.ac.kr/dictionary', exact: false })
})
