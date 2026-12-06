import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { mergePlannerChanges, samePlannerValue } from '../../../shared/plannerMerge.js'
import { AuthRequestError, readAccountPlanner, saveAccountPlanner } from '@/features/auth/authApi.js'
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
  const [conflict, setConflict] = useState(null)
  const resolving = useRef(null)

  useEffect(() => () => resolving.current?.('cancel'), [])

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

  function chooseConflict(conflicts) {
    return new Promise((resolve) => {
      resolving.current = resolve
      setConflict(conflicts)
    })
  }

  function finishConflict(choice) {
    resolving.current?.(choice)
    resolving.current = null
    setConflict(null)
  }

  async function save(data, base) {
    let outgoing = data
    let previous = base
    let expected = revision.current
    try {
      for (let retry = 0; retry < 5; retry += 1) {
        try {
          const result = await saveAccountPlanner(user.id, mode, outgoing, expected)
          revision.current = result.revision
          return outgoing
        } catch (error) {
          if (!['planner_conflict', 'request_failed'].includes(error.code)) throw error
          const remote = await readAccountPlanner(user.id, mode)
          if (samePlannerValue(remote.data, outgoing)) {
            revision.current = remote.revision
            return outgoing
          }
          if (remote.revision === expected || !remote.data) throw error
          let merged = mergePlannerChanges(previous, outgoing, remote.data)
          if (merged.conflicts.length) {
            const choice = await chooseConflict(merged.conflicts)
            if (choice === 'cancel') throw new AuthRequestError('planner_conflict')
            merged = mergePlannerChanges(previous, outgoing, remote.data, choice)
          }
          if (samePlannerValue(merged.data, remote.data)) {
            revision.current = remote.revision
            return merged.data
          }
          previous = remote.data
          expected = remote.revision
          outgoing = merged.data
        }
      }
      throw new AuthRequestError('planner_conflict')
    } catch (error) {
      if (sessionChanged(error)) refreshSession()
      throw error
    }
  }

  if (record) {
    return (
      <>
        <PlannerPage
          demo={demo} account={user} startingData={record.data} legacyData={record.legacy}
          saveAccountPlan={save} onSignOut={auth.signOut} signingOut={auth.signingOut} sessionError={auth.sessionError}
        />
        {conflict && (
          <Dialog open onOpenChange={(open) => { if (!open) finishConflict('cancel') }}>
            <DialogContent showCloseButton={false}>
              <DialogTitle>저장할 변경 선택</DialogTitle>
              <DialogDescription>다른 탭과 겹친 항목의 변경을 선택해 주세요. 나머지 항목은 합쳐서 저장합니다.</DialogDescription>
              <ul className="max-h-40 list-disc overflow-y-auto pl-5">
                {conflict.slice(0, 8).map((path) => <li key={path}>{path}</li>)}
                {conflict.length > 8 && <li>외 {conflict.length - 8}개</li>}
              </ul>
              <div className="flex flex-wrap justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => finishConflict('cancel')}>나중에 선택</Button>
                <Button type="button" variant="outline" onClick={() => finishConflict('remote')}>서버 변경 유지</Button>
                <Button type="button" onClick={() => finishConflict('local')}>내 변경 유지</Button>
              </div>
            </DialogContent>
          </Dialog>
        )}
      </>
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
