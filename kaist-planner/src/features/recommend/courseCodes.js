export function compactCode(code) {
  return String(code ?? '').replace(/[\s.\-_]/g, '').toUpperCase()
}

export function makeCodeResolver(courses) {
  const toCurrent = new Map()
  for (const c of courses) {
    const cur = compactCode(c.과목번호)
    toCurrent.set(cur, cur)
    const old = c['과거 과목번호']
    if (old) toCurrent.set(compactCode(old), cur)
  }
  return (code) => {
    const key = compactCode(code)
    if (toCurrent.has(key)) return toCurrent.get(key)
    if (key.startsWith('MAE')) {
      const asMe = 'ME' + key.slice(3)
      if (toCurrent.has(asMe)) return toCurrent.get(asMe)
    }
    return key
  }
}