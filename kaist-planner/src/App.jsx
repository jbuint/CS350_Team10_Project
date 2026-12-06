import PlannerPage from '@/features/planner/PlannerPage.jsx'

export default function App() {
  const demo = new URLSearchParams(window.location.search).get('demo') === '1'
  return <PlannerPage demo={demo} />
}