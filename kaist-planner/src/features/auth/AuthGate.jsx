import { useCallback, useEffect, useRef, useState } from 'react'
import { CircleAlert, LoaderCircle } from 'lucide-react'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { endSession, getGoogleChallenge, readSession, signInWithCredential } from './authApi.js'
import { loadGoogleIdentity } from './googleIdentity.js'
import kaistLogo from './assets/kaist-logo-white.png'
import './auth.css'

function LoginLayout({ children }) {
  return (
    <div className="login-layout">
      <aside className="login-brand" aria-label="KAIST 졸업플래너">
        <span className="login-wordmark">
          <img src={kaistLogo} alt="KAIST" width="396" height="110" />
        </span>
        <div className="login-brand-copy">
          <p>졸업플래너</p>
          <span>남은 졸업요건과 평점을<br />{' '}한 화면에서</span>
        </div>
      </aside>
      <main className="login-main">
        <section className="login-content" aria-labelledby="login-heading">
          {children}
        </section>
      </main>
    </div>
  )
}

function LoginAlert({ children }) {
  return (
    <Alert variant="destructive" className="login-alert">
      <CircleAlert aria-hidden="true" />
      <AlertDescription>{children}</AlertDescription>
    </Alert>
  )
}

function LoadingStatus({ children }) {
  return (
    <p className="login-loading" role="status">
      <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
      {children}
    </p>
  )
}

function GoogleSignIn({ onSignIn }) {
  const target = useRef(null)
  const [attempt, setAttempt] = useState(0)
  const [status, setStatus] = useState({ phase: 'loading' })

  useEffect(() => {
    const element = target.current
    let active = true
    let verifying = false
    let previousWidth
    let observer

    async function receiveCredential({ credential }) {
      if (!active || verifying) return
      verifying = true
      setStatus({ phase: 'verifying' })
      try {
        const { user } = await signInWithCredential(credential)
        if (active) onSignIn(user)
      } catch (error) {
        if (active) {
          setStatus({ phase: 'error', message: error.message, reload: error.code === 'challenge_expired' })
        }
      } finally {
        verifying = false
      }
    }

    async function initialize() {
      try {
        const { clientId, nonce, workspaceDomain } = await getGoogleChallenge()
        if (!active) return
        const identity = await loadGoogleIdentity()
        if (!active) return

        identity.initialize({
          client_id: clientId,
          nonce,
          ...(workspaceDomain ? { hd: workspaceDomain } : {}),
          callback: receiveCredential,
          auto_select: false,
          ux_mode: 'popup',
        })

        function renderButton() {
          const width = Math.min(400, Math.floor(element.clientWidth))
          if (!active || width < 1 || width === previousWidth) return
          previousWidth = width
          element.replaceChildren()
          identity.renderButton(element, {
            type: 'standard',
            theme: 'filled_blue',
            size: 'large',
            shape: 'rectangular',
            text: 'signin_with',
            locale: 'ko',
            width: String(width),
            click_listener: () => {
              if (active && !verifying) setStatus({ phase: 'selecting' })
            },
          })
        }

        renderButton()
        observer = new ResizeObserver(renderButton)
        observer.observe(element)
        setStatus({ phase: 'ready' })
      } catch (error) {
        if (active) setStatus({ phase: 'error', message: error.message, reload: true })
      }
    }

    initialize()
    return () => {
      active = false
      observer?.disconnect()
      element.replaceChildren()
    }
  }, [attempt, onSignIn])

  const verifying = status.phase === 'verifying'
  const retry = status.phase === 'error' && status.reload

  return (
    <div className="login-sign-in">
      <div
        ref={target}
        className="login-google-button"
        inert={verifying || retry}
        hidden={retry}
      />
      {status.phase === 'loading' && <LoadingStatus>Google 로그인 준비 중…</LoadingStatus>}
      {status.phase === 'selecting' && (
        <p className="login-muted" role="status">
          Google 계정 선택 창을 확인해 주세요. 창을 닫았다면 버튼을 다시 눌러 주세요.
        </p>
      )}
      {verifying && <LoadingStatus>로그인 확인 중…</LoadingStatus>}
      {status.phase === 'error' && <LoginAlert>{status.message}</LoginAlert>}
      {retry && (
        <Button type="button" variant="outline" className="login-action" onClick={() => {
          setStatus({ phase: 'loading' })
          setAttempt((value) => value + 1)
        }}>
          Google 로그인 다시 불러오기
        </Button>
      )}
    </div>
  )
}

export default function AuthGate({ children, authenticatedPath }) {
  const [user, setUser] = useState(undefined)
  const [sessionError, setSessionError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [signingOut, setSigningOut] = useState(false)

  useEffect(() => {
    let active = true
    readSession().then(({ user }) => {
      if (active) setUser(user)
    }).catch((error) => {
      if (active) setSessionError(error.message)
    })
    return () => { active = false }
  }, [attempt])

  const refreshSession = useCallback(() => {
    setSessionError('')
    setUser(undefined)
    setAttempt((value) => value + 1)
  }, [])

  useEffect(() => {
    if (user === undefined || !authenticatedPath) return
    const path = user ? authenticatedPath : '/'
    document.title = user ? 'KAIST 졸업플래너' : '로그인 · KAIST 졸업플래너'
    if (window.location.pathname !== path) {
      window.history.replaceState(null, '', path + window.location.search + window.location.hash)
    }
  }, [authenticatedPath, user])

  const userId = user?.id
  useEffect(() => {
    if (!userId) return
    let active = true

    function checkSession() {
      readSession().then(({ user: current }) => {
        if (active && current?.id !== userId) {
          setUser((previous) => previous?.id === userId ? current : previous)
        }
      }).catch(() => {
        // A failed connection does not invalidate an otherwise active session.
      })
    }

    window.addEventListener('focus', checkSession)
    return () => {
      active = false
      window.removeEventListener('focus', checkSession)
    }
  }, [userId])

  async function signOut() {
    if (signingOut) return
    setSigningOut(true)
    setSessionError('')
    try {
      await endSession(user?.id)
      window.google?.accounts?.id?.disableAutoSelect?.()
      setUser(null)
    } catch (error) {
      if (error.code === 'account_changed') refreshSession()
      else setSessionError(error.message)
    } finally {
      setSigningOut(false)
    }
  }

  if (user && children) return children({ user, signOut, signingOut, sessionError, refreshSession })

  return (
    <LoginLayout>
      <h1 id="login-heading">{user ? '로그인 완료' : '로그인'}</h1>
      {user ? (
        <>
          <div className="login-account">
            {user.name && <strong>{user.name}</strong>}
            <p>{user.email}</p>
          </div>
          {sessionError && <LoginAlert>{sessionError}</LoginAlert>}
          <Button type="button" size="lg" className="login-action login-sign-out" disabled={signingOut} onClick={signOut}>
            {signingOut ? '로그아웃하는 중…' : '로그아웃'}
          </Button>
        </>
      ) : user === undefined ? (
        sessionError ? (
          <>
            <LoginAlert>{sessionError}</LoginAlert>
            <Button type="button" variant="outline" className="login-action" onClick={refreshSession}>
              다시 시도
            </Button>
          </>
        ) : <LoadingStatus>로그인 상태 확인 중…</LoadingStatus>
      ) : <GoogleSignIn onSignIn={setUser} />}
    </LoginLayout>
  )
}
