import GpaCalculator from './components/GpaCalculator'
// 프로필 JSON을 연결할 때 이 import 경로를 실제 파일 경로로 바꾸기
// 기대 필드 형식: { name, studentId, major }
import exampleData from './data/gpa-example-data.json'
import './App.css'

export default function App({ student = exampleData.student }) {
  return <GpaCalculator student={student} />
}
