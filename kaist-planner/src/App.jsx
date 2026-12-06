import { lazy, Suspense } from 'react'
import AuthGate from '@/features/auth/AuthGate.jsx'

const AccountPlanner = lazy(() => import('@/features/planner/AccountPlanner.jsx'))

export default function App() {
  const demo = new URLSearchParams(window.location.search).get('demo') === '1'

  return (
    <AuthGate authenticatedPath="/planner">
      {(auth) => (
        <Suspense fallback={<p className="p-6" role="status">플래너 불러오는 중…</p>}>
          <AccountPlanner key={auth.user.id} auth={auth} demo={demo} />
        </Suspense>
      )}
    </AuthGate>
  )
}
