import { Check, CircleAlert, Layers, LogOut, Plus, Settings2, Upload } from 'lucide-react'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { RequirementGroups } from '../requirements/RequirementGroups.jsx'
import { requiredMissing } from '../requirements/requirements.js'
import { MAX_PLANS } from './plannerData.js'
import { findCatalogCourse } from '../../lib/courseCodes.js'
import { formatGpa } from './plannerMath.js'
import kaistLogo from '../auth/assets/kaist-logo-white.png'

export function PlannerSidebar({
  plans, activePlanId, profile, onSwitch, onCreate, onUpload, onImport, onSignOut, signingOut, sessionError, onEditProfile,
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

      <button type="button" className="planner-nav-item" onClick={onEditProfile}>학사 프로필 설정</button>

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
        <div className="requirement-count">
          <strong>{done + expected}</strong> / {required} {unit}
          <small>이수 {done}{unit} · 계획 {expected}{unit}</small>
        </div>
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

function Requirements({ progress, rules, evaluation, courses, english, onEnglish, onRequired }) {
  const { categories, unearned, afterPlan, earnedCredits, plannedCredits, groups } = progress
  const total = evaluation?.flatMap((category) => category.rules).find((rule) => rule.title === '졸업 이수 학점')

  return (
    <div className="requirements-content">
      {total ? (
        <div>
          <h2>이수 {total.done} / {total.required}학점</h2>
          <p className="requirements-label">계획 {total.planned}학점 · 이수 후 예상 {total.done + total.planned}학점</p>
          <p className="requirements-label">
            현재 부족 {Math.max(0, total.required - total.done)}학점 · 플랜 이수 후 부족 {Math.max(0, total.required - total.done - total.planned)}학점
          </p>
        </div>
      ) : <div>
        <h2>{rules.total == null ? '총학점 기준 확인 필요' : `이수 ${earnedCredits} / ${rules.total}학점`}</h2>
        {rules.total == null ? <p className="requirements-label">현재 이수 {earnedCredits}학점 · 계획 {plannedCredits}학점</p>
          : <>
            <p className="requirements-label">계획 {plannedCredits}학점 · 이수 후 예상 {earnedCredits + plannedCredits}학점</p>
            <p className="requirements-label">현재 부족 {unearned}학점 · 플랜 이수 후 부족 {afterPlan}학점</p>
          </>}
      </div>}
      {evaluation && <RequirementGroups evaluation={evaluation} courses={courses} />}
      {!evaluation && categories.length > 0 && (
        <>
          <h3 className="requirements-label">학점 및 활동 요건</h3>
          <dl className="requirements-list">
            {categories.map((item) => <RequirementRow key={item.name} {...item} />)}
          </dl>
          <div className="requirement-legend" aria-label="요건 막대 범례">
            <span>이수</span><span>계획</span><span>부족</span>
          </div>
        </>
      )}
      {evaluation && requiredMissing(evaluation).length > 0 && (
        <details className="academic-groups" open>
          <summary>계획에 없는 필수 과목</summary>
          <ul>
            {requiredMissing(evaluation).map((code) => (
              <li key={code}>
                <div><strong>{findCatalogCourse(code)?.title ?? code}</strong><span>{code}</span></div>
                <button type="button" className="planner-text-button" onClick={() => onRequired(code)}>과목 담기</button>
              </li>
            ))}
          </ul>
        </details>
      )}
      {!evaluation && groups.length > 0 && (
        <details className="academic-groups" open={groups.some((item) => item.missing > 0) || undefined}>
          <summary>지정 교과목 요건</summary>
          <ul>
            {groups.map(({ name, missingCodes, min, done, expected, missing }) => (
              <li key={name}>
                <div><strong>{findCatalogCourse(name)?.title ?? name}</strong>
                  <span>이수 {done} · 계획 {expected} / {min}과목</span></div>
                {missing > 0 && <button type="button" className="planner-text-button" onClick={() => onRequired(missingCodes[0])}>과목 담기</button>}
              </li>
            ))}
          </ul>
        </details>
      )}
      <dl className="other-requirements">
        <div>
          <dt>영어 점수</dt>
          <dd><button type="button" className="planner-text-button underline" onClick={onEnglish}>
            {english ? `${english.test} ${english.score}` : '점수 넣기'}
          </button></dd>
        </div>
      </dl>
      {rules.notes.length > 0 && <ul className="academic-notes">{rules.notes.map((note) => <li key={note}>{note}</li>)}</ul>}
      {rules.sources.length > 0 && (
        <ul className="academic-sources" aria-label="공식 출처">
          {rules.sources.map(({ label, url }) => (
            <li key={label}><a href={url} target="_blank" rel="noreferrer">{label}</a></li>
          ))}
        </ul>
      )}
    </div>
  )
}

export function PlannerRightPanel({
  values, progress, requirements, evaluation, missingBulletinTracks, courses, english, onEnglish, onRequired,
  tab, onTabChange, gpaPanel, summary, onEditProfile,
}) {
  return (
    <aside className="planner-right" aria-label="졸업요건 및 학점 계산">
      <dl className="gpa-values" aria-live="polite">
        <div>
          <dt>현재 누적 평점</dt>
          <dd>{formatGpa(values.current)} <small>/ 4.3</small></dd>
        </div>
        <div>
          <dt>예상 누적 평점</dt>
          <dd>{formatGpa(values.projected)} <small>/ 4.3</small></dd>
        </div>
      </dl>
      <Tabs value={tab} onValueChange={onTabChange} className="planner-side-tabs">
        <TabsList variant="line" aria-label="학사 정보">
          <TabsTrigger value="requirements">졸업요건</TabsTrigger>
          <TabsTrigger value="gpa">학점 계산</TabsTrigger>
        </TabsList>
        <TabsContent value="requirements" className="planner-requirements-tab" keepMounted>
          {summary && (
            <div className="requirements-heading">
              <p className="requirements-label">{summary}</p>
              <button type="button" className="planner-text-button requirements-settings" onClick={onEditProfile}>
                <Settings2 className="size-3" aria-hidden="true" /> 설정
              </button>
            </div>
          )}
          {requirements.minimumGpa !== undefined && (
            <p className="requirements-label">졸업 최소 평점 {requirements.minimumGpa.toFixed(2)} · 현재 {formatGpa(values.current)}</p>
          )}
          {missingBulletinTracks.length > 0 && (
            <p className="planner-warning">이 입학년도의 요건 자료 없음 · {missingBulletinTracks.join(', ')}</p>
          )}
          <Requirements
            progress={progress} rules={requirements} evaluation={evaluation} courses={courses}
            english={english} onEnglish={onEnglish} onRequired={onRequired}
          />
        </TabsContent>
        <TabsContent value="gpa" keepMounted>{gpaPanel}</TabsContent>
      </Tabs>
    </aside>
  )
}
