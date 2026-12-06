import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { readAccountPlanner, saveAccountPlanner } from '@/features/auth/authApi.js'
import { isPlannerState } from '../../../shared/plannerState.js'
import PlannerPage from './PlannerPage.jsx'
import { initialPlanner } from './plannerData.js'

const sessionChanged = (error) => error.code === 'session_expired' || error.code === 'account_changed'

function firstAccountPlan(demo) {
  const example = initialPlanner(demo)
  return demo ? example : { ...example, history: [], historySource: 'empty' }
}

function findLegacyPlanner(demo) {
  const key = `kaist-planner:${demo ? 'demo' : 'main'}:v1`
  try {
    const data = JSON.parse(localStorage.getItem(key))
    if (!isPlannerState(data)) return null
    return !demo && data.historySource === 'example' ? { ...data, history: [], historySource: 'empty' } : data
  } catch {
    return null
  }
}

export default function AccountPlanner({ auth, demo }) {
  const { user, refreshSession } = auth
  const mode = demo ? 'demo' : 'main'
  const [record, setRecord] = useState(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const revision = useRef(0)

  useEffect(() => {
    const controller = new AbortController()
    readAccountPlanner(user.id, mode, controller.signal).then(({ data, revision: savedRevision }) => {
      if (controller.signal.aborted) return
      revision.current = savedRevision
      setRecord({
        data: data ?? firstAccountPlan(demo),
        legacy: data === null ? findLegacyPlanner(demo) : null,
      })
    }).catch((error) => {
      if (controller.signal.aborted) return
      if (sessionChanged(error)) refreshSession()
      else setError(error.message)
    })
    return () => controller.abort()
  }, [user.id, mode, demo, attempt, refreshSession])

  async function save(data) {
    const before = revision.current
    try {
      const result = await saveAccountPlanner(user.id, mode, data, before)
      revision.current = result.revision
    } catch (error) {
      if (sessionChanged(error)) refreshSession()
      if (error.code === 'request_failed') {
        // Recover when the server accepted the save but the response was lost.
        const confirmed = await readAccountPlanner(user.id, mode).catch(() => null)
        if (confirmed?.revision === before + 1 && JSON.stringify(confirmed.data) === JSON.stringify(data)) {
          revision.current = confirmed.revision
          return
        }
      }
      throw error
    }
  }

  if (record) {
    return (
      <PlannerPage
        demo={demo} account={user} startingData={record.data} legacyData={record.legacy}
        saveAccountPlan={save} onSignOut={auth.signOut} signingOut={auth.signingOut} sessionError={auth.sessionError}
      />
    )
  }

  return (
    <main className="planner-account-state">
      {error ? (
        <>
          <p role="alert">{error}</p>
          <Button type="button" onClick={() => {
            setError('')
            setAttempt((value) => value + 1)
          }}>다시 시도</Button>
        </>
      ) : <p role="status">플래너 불러오는 중…</p>}
      <Button type="button" variant="outline" onClick={auth.signOut} disabled={auth.signingOut}>로그아웃</Button>
      {auth.sessionError && <p role="alert">{auth.sessionError}</p>}
    </main>
  )
}
