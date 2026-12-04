const normalizeText = (value) => String(value ?? '').toLowerCase().replace(/[^0-9a-z가-힣]/g, '')

function toBigrams(text) {
  const grams = new Set()
  for (let index = 0; index < text.length - 1; index += 1) grams.add(text.slice(index, index + 2))
  return grams
}

export function findQnaItem(input, items, threshold = 0.4) {
  const queryGrams = toBigrams(normalizeText(input))
  if (queryGrams.size === 0) return null

  let best = null
  let bestScore = 0
  for (const item of items) {
    const itemGrams = toBigrams(normalizeText(item.question))
    if (itemGrams.size === 0) continue
    let hits = 0
    for (const gram of queryGrams) if (itemGrams.has(gram)) hits += 1
    const score = hits / Math.min(queryGrams.size, itemGrams.size)
    if (score > bestScore) {
      bestScore = score
      best = item
    }
  }
  return bestScore >= threshold ? best : null
}