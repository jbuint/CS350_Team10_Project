import { Check, CircleAlert, Layers, LogOut, Plus, Upload } from 'lucide-react'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { findDesignCourse, MAX_PLANS } from './plannerData.js'
import { calculateGpa, formatGpa, totalAu, totalCredits } from './plannerMath.js'
import PlannerGpaTab from './PlannerGpaTab.jsx'
import kaistLogo from '../auth/assets/kaist-logo-white.png'

export function PlannerSidebar({
  plans, activePlanId, profile, onSwitch, onCreate, onUpload, onImport, onSignOut, signingOut, sessionError,
}) {
  const atLimit = plans.length >= MAX_PLANS
  return (
    <aside className="planner-sidebar" aria-label="플랜 선택">
      <div className="planner-brand"><img src={kaistLogo} alt="KAIST" width="396" height="110" /></div>
      <div className="planner-profile">
        <Avatar className="size-8">
          <AvatarFallback className="bg-white text-primary">{profile.name.slice(0, 1)}</AvatarFallback>
        </Avatar>
        <div className="planner-profile-text">
          <p title={profile.name}>{profile.name}</p>
          {profile.email ? <small title={profile.email}>{profile.email}</small>
            : <small>{profile.department} · {profile.admissionYear}학번</small>}
        </div>
      </div>

      <nav className="planner-plan-list" aria-label="내 플랜">
        <p className="planner-nav-label">플랜</p>
        {plans.map((plan) => (
          <button
            type="button" key={plan.id} className="planner-nav-item"
            aria-current={activePlanId === plan.id ? 'true' : undefined} onClick={() => onSwitch(plan.id)}
            title={plan.name}
          >
            <Layers className="size-4" aria-hidden="true" />
            <span>{plan.name}</span>
            {activePlanId === plan.id && <Check className="size-4" aria-hidden="true" />}
          </button>
        ))}
        <button type="button" className="planner-nav-item planner-new-plan" disabled={atLimit} onClick={onCreate}>
          <Plus className="size-4" aria-hidden="true" /> 새 플랜 만들기
        </button>
        {atLimit && <p className="planner-nav-label">플랜은 최대 {MAX_PLANS}개까지 만들 수 있어요.</p>}
        {onImport && <button type="button" className="planner-nav-item planner-new-plan" onClick={onImport}>
          기존 브라우저 플랜 가져오기
        </button>}
      </nav>

      <Button
        type="button" variant="outline" size="lg" className="planner-upload"
        onClick={onUpload}
      >
        <Upload className="size-4" aria-hidden="true" /> 성적 엑셀 업로드
      </Button>
      {onSignOut && (
        <button type="button" className="planner-nav-item planner-sign-out" disabled={signingOut} onClick={onSignOut}>
          <LogOut className="size-4" aria-hidden="true" />
          {signingOut ? '로그아웃하는 중…' : '로그아웃'}
        </button>
      )}
      {sessionError && <small className="planner-session-error" role="alert">{sessionError}</small>}
    </aside>
  )
}

function RequirementRow({ name, required, unit, done, expected, missing }) {
  const doneWidth = Math.min(100, (done / required) * 100)
  const planWidth = Math.min(100 - doneWidth, (expected / required) * 100)

  return (
    <div className="requirement-row">
      <dt>{name}</dt>
      <dd>
        <div className="requirement-count"><strong>{done}</strong> / {required}</div>
        <div
          className="requirement-track" role="img"
          aria-label={`${name} 이수 ${done}${unit}, 계획 ${expected}${unit}, 부족 ${missing}${unit}`}
        >
          <span style={{ width: `${doneWidth}%` }} />
          <span style={{ width: `${planWidth}%` }} />
        </div>
        {missing > 0 && (
          <p className="planner-warning"><CircleAlert className="size-3" aria-hidden="true" /> {missing}{unit} 부족</p>
        )}
      </dd>
    </div>
  )
}

function Requirements({ progress, rules, english, onEnglish, onRequired }) {
  const { completed, categories, unearned, requiredMissing } = progress
  const secondary = completed.filter((course) => course.code.toUpperCase().startsWith(rules.secondaryMajor.prefix))
  const physical = totalAu(completed.filter((course) => /체육/.test(course.category)))
  const leadership = totalAu(completed.filter((course) => /인성|리더십/.test(course.category)))

  return (
    <div className="requirements-content">
      <p className="requirements-label">예시 졸업 기준</p>
      <h2>{unearned ? `졸업까지 ${unearned}학점` : '총 이수 학점 요건 충족'}</h2>
      {requiredMissing.length > 0 && (
        <div className="planner-required-alert">
          <div className="flex gap-3">
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <div>
              <strong>계획에 없는 필수 과목 {requiredMissing.length}개</strong>
              {requiredMissing.map((code) => (
                <div key={code}>{findDesignCourse(code)?.title ?? code}</div>
              ))}
            </div>
          </div>
          <button type="button" className="planner-text-button" onClick={() => onRequired(requiredMissing[0])}>담기</button>
        </div>
      )}
      <h3 className="requirements-label">학점 요건</h3>
      <dl className="requirements-list">
        {categories.map((item) => <RequirementRow key={item.name} {...item} />)}
      </dl>
      <div className="requirement-legend" aria-label="요건 막대 범례">
        <span>이수</span><span>계획</span><span>부족</span>
      </div>
      <h3 className="requirements-label">기타 요건</h3>
      <dl className="other-requirements">
        <div><dt>{rules.secondaryMajor.label}</dt><dd>{totalCredits(secondary)} / {rules.secondaryMajor.required}</dd></div>
        <div>
          <dt>영어 졸업요건</dt>
          <dd><button type="button" className="planner-text-button underline" onClick={onEnglish}>
            {english ? `${english.test} ${english.score}` : '점수 넣기'}
          </button></dd>
        </div>
        <div><dt>체육 AU</dt><dd>{physical} / 2</dd></div>
        <div><dt>인성/리더십 AU</dt><dd>{leadership} / 2</dd></div>
      </dl>
    </div>
  )
}

export function PlannerRightPanel({ history, plan, progress, requirements, english, onEnglish, onRequired, renderGpaTab, onTarget }) {
  const values = calculateGpa(history, plan.semesters)
  return (
    <aside className="planner-right" aria-label="졸업요건 및 학점 계산">
      <dl className="gpa-values mb-4 rounded-md bg-[#edf0f4] p-2.5">
        <div><dt>현재 누적 평점</dt><dd>{formatGpa(values.current)} <small>/ 4.3</small></dd></div>
        <div><dt>예상 누적 평점</dt><dd>{formatGpa(values.projected)} <small>/ 4.3</small></dd></div>
      </dl>
      <Tabs defaultValue="requirements" className="planner-tabs">
        <TabsList variant="line" className="planner-tabs-list" aria-label="플래너 요약">
          <TabsTrigger value="requirements">졸업요건</TabsTrigger>
          <TabsTrigger value="gpa">학점 계산</TabsTrigger>
        </TabsList>
        <TabsContent value="requirements">
          <Requirements progress={progress} rules={requirements} english={english} onEnglish={onEnglish} onRequired={onRequired} />
        </TabsContent>
        <TabsContent value="gpa">
          {renderGpaTab ? renderGpaTab({ history, plan })
            : <PlannerGpaTab key={plan.id} history={history} plan={plan} values={values} onTarget={onTarget} />}
        </TabsContent>
      </Tabs>
    </aside>
  )
}
