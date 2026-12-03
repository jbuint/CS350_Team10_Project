import { Check, CircleAlert, Layers, Plus, Upload } from 'lucide-react'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { findDesignCourse, MAX_PLANS } from './plannerData.js'
import { calculateGpa, formatGpa, totalAu, totalCredits } from './plannerMath.js'

export function PlannerSidebar({ plans, activePlanId, profile, onSwitch, onCreate, onUpload }) {
  const atLimit = plans.length >= MAX_PLANS
  return (
    <aside className="planner-sidebar" aria-label="플랜 선택">
      <div className="planner-brand" aria-label="KAIST">KAIST</div>
      <div className="planner-profile">
        <Avatar className="size-8">
          <AvatarFallback className="bg-white text-primary">{profile.name.slice(0, 1)}</AvatarFallback>
        </Avatar>
        <div>
          <p>{profile.name}</p>
          <small>{profile.department} · {profile.admissionYear}학번</small>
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
      </nav>

      <Button
        type="button" variant="outline" size="lg" className="planner-upload"
        onClick={onUpload}
      >
        <Upload className="size-4" aria-hidden="true" /> 성적 엑셀 업로드
      </Button>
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
      <p className="requirements-example">예시 졸업 기준</p>
    </div>
  )
}

function GpaSummary({ history, plan }) {
  const values = calculateGpa(history, plan.semesters)
  return (
    <div className="planner-gpa">
      <dl className="gpa-values">
        <div><dt>현재 누적 평점</dt><dd>{formatGpa(values.current)} <small>/ 4.3</small></dd></div>
        <div><dt>예상 누적 평점</dt><dd>{formatGpa(values.projected)} <small>/ 4.3</small></dd></div>
      </dl>
      <div className="major-gpa">
        <span>전공 평점 (지금 → 예상)</span>
        <strong>{formatGpa(values.major)} → {formatGpa(values.projectedMajor)}</strong>
      </div>
      <p className="requirements-label">S/U(P/F) 과목은 평점 계산 제외</p>
    </div>
  )
}

export function PlannerRightPanel({ history, plan, progress, requirements, english, onEnglish, onRequired, renderGpaTab }) {
  return (
    <aside className="planner-right" aria-label="졸업요건 및 학점 계산">
      <Tabs defaultValue="requirements" className="planner-tabs">
        <TabsList variant="line" className="planner-tabs-list" aria-label="플래너 요약">
          <TabsTrigger value="requirements">졸업요건</TabsTrigger>
          <TabsTrigger value="gpa">학점 계산</TabsTrigger>
        </TabsList>
        <TabsContent value="requirements">
          <Requirements progress={progress} rules={requirements} english={english} onEnglish={onEnglish} onRequired={onRequired} />
        </TabsContent>
        <TabsContent value="gpa">
          {renderGpaTab ? renderGpaTab({ history, plan }) : <GpaSummary history={history} plan={plan} />}
        </TabsContent>
      </Tabs>
    </aside>
  )
}
