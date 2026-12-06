import { useEffect, useState } from 'react'
import { loadOfferingSections, termOffering } from './termOfferings.js'

export default function useTermOffering(target, demo) {
  const offering = target && termOffering(target, demo)
  const key = offering?.key
  const [loaded, setLoaded] = useState(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!key) return
    let active = true
    loadOfferingSections(key).then((sections) => {
      if (active) setLoaded({ key, attempt, sections })
    }).catch(() => {
      if (active) setLoaded({ key, attempt, error: true })
    })
    return () => { active = false }
  }, [key, attempt])

  if (!key) return offering
  if (loaded?.key !== key || loaded.attempt !== attempt) return { ...offering, loading: true }
  if (loaded.error) return { ...offering, error: true, retry: () => setAttempt((value) => value + 1) }
  return { ...offering, sections: loaded.sections }
}
