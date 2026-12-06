const failureMessages = {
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

async function request(path, method = 'GET', body) {
  let response
  let data
  try {
    response = await fetch(`/api/auth/${path}`, {
      method,
      credentials: 'same-origin',
      ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(15000),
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
export const endSession = () => request('logout', 'POST')
