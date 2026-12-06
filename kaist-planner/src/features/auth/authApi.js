const failureMessages = {
  account_changed: '다른 계정으로 바뀌었어요. 현재 로그인 상태를 다시 확인합니다.',
  session_expired: '로그인 세션이 끝났어요. 다시 로그인해 주세요.',
  planner_conflict: '다른 탭이나 기기에서 플랜이 먼저 저장됐어요.',
  invalid_planner_data: '플랜 데이터의 형식이나 크기를 확인해 주세요.',
  planner_storage_failed: '서버에 플랜을 저장하거나 불러오지 못했어요.',
  challenge_expired: '로그인 대기 시간이 지났어요. 버튼을 다시 불러와 주세요.',
  google_not_configured: 'Google 클라이언트 ID를 설정한 뒤 서버를 다시 시작해 주세요.',
  invalid_credential: 'Google 계정을 확인하지 못했어요. 다시 시도해 주세요.',
  origin_mismatch: '현재 접속 주소를 서버의 AUTH_ORIGIN과 동일하게 맞춰 주세요.',
  workspace_not_allowed: '허용된 학교 또는 조직의 Google Workspace 계정으로 로그인해 주세요.',
  request_failed: '인증 서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.',
}

export class AuthRequestError extends Error {
  constructor(code) {
    super(failureMessages[code] ?? failureMessages.request_failed)
    this.code = code
  }
}

async function request(path, method = 'GET', body, { accountId, signal } = {}) {
  const headers = {}
  if (body) headers['Content-Type'] = 'application/json'
  if (accountId) headers['X-Planner-Account'] = accountId
  const timeout = AbortSignal.timeout(15000)
  let response
  let data
  try {
    response = await fetch(`/api/auth/${path}`, {
      method,
      credentials: 'same-origin',
      headers,
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    })
    data = await response.json()
  } catch {
    throw new AuthRequestError('request_failed')
  }

  if (!response.ok) throw new AuthRequestError(data?.error ?? 'request_failed')
  return data
}

let challengeRequest

export function getGoogleChallenge() {
  // The first React StrictMode mount and its replacement share one request and cookie.
  challengeRequest ??= request('challenge', 'POST').finally(() => {
    challengeRequest = undefined
  })
  return challengeRequest
}

export const readSession = () => request('session')
export const signInWithCredential = (credential) => request('google', 'POST', { credential })
export const endSession = (accountId) => request('logout', 'POST', undefined, { accountId })

export const readAccountPlanner = (accountId, mode, signal) => request(`planner/${mode}`, 'GET', undefined, { accountId, signal })

export const saveAccountPlanner = (accountId, mode, data, revision) => request(
  `planner/${mode}`, 'PUT', { data, revision }, { accountId },
)
