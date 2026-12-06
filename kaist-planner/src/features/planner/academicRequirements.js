import { catalog } from './plannerData.js'

export const BULLETIN = 'https://bulletin.kaist.ac.kr/com/lgin/SsoCtr/initPageWork.do?gbn=BM'
export const ACADEMIC_DEPARTMENTS = [...new Set(['무학과', ...catalog.map((course) => course.department)])]
  .filter((name) => name !== 'Capstone Design').sort((a, b) => a.localeCompare(b, 'ko'))

export const TRACK_LABELS = {
  undecided: '미정', none: '추가전공 없음', advanced: '심화전공', minor: '부전공',
  double: '복수전공', fusion: '자유융합전공', designated: '지정융합전공', special: '특별지정전공',
}
export const requiresSecondaryMajor = (track) => ['minor', 'double'].includes(track)
export const DEMO_ACADEMIC_PROFILE = { admissionYear: 2023, major: '기계공학과', track: 'double', secondaryMajor: '전산학부' }

const CS = '전산학부'
const ME = '기계공학과'
const MAS = '수리과학과'
const NQE = '원자력및양자공학과'
const CE = '건설및환경공학과'
const EE = '전기및전자공학부'
const EE_LABS = ['EE.30005', 'EE.40005']
const EE_CORE = ['EE.20001', 'EE.20002', 'EE.20004', 'EE.20009', 'EE.20010', 'EE.20011']
const eeSource = (year) => year >= 2023 ? 'https://ee.kaist.ac.kr/under-req/2023/' : 'https://ee.kaist.ac.kr/under-req/2018-2/'
const CS_BULLETIN = 'https://bulletin.kaist.ac.kr/_prog/filedown.php?file=en%2F2024%2F1220%2F03%2F1220_1724654812.pdf%7C%5BEnglish%5D2024_SchoolofComputing_Course+Requirements+.pdf'
const ME_REQUIRED = ['ME.20000', 'ME.30040', 'ME.40000']
const ME_OLD_REQUIRED = [...ME_REQUIRED, 'ME.30003', 'ME.20005']
const ME_BASIC = ['MAS.10009', 'MAS.20001', 'MAS.20002']
const ceRequired = (year) => year >= 2021 ? ['CE250', 'CE212', 'CE252', 'CE253'] : ['CE201', 'CE230', 'CE350', 'CE371']
const SOURCES = {
  [CS]: 'https://cs.kaist.ac.kr/content?menu=318',
  [ME]: 'https://me.kaist.ac.kr/eng/education/education_010200.html',
  [CE]: 'https://bulletin.kaist.ac.kr/_prog/filedown.php?file=en%2F2024%2F1218%2F03%2F1218_1712295951.pdf%7C%5BEnglish%5D2024_DepartmentofCivilandEnvironmentalEngineering_Course+Requirements+.pdf',
  [MAS]: 'https://mathsci.kaist.ac.kr/home/edu/requirement/',
  [NQE]: 'https://nuclear.kaist.ac.kr/study/curriculum01.php',
}
const CS_REQUIRED = [
  ['CS.20004', 'MAS.20075', 'MA.20060'], ['CS.20006'], ['CS.30000'],
  ['CS.30101', 'EE.30012'], ['CS.30200'], ['CS.30300'],
]
const CS_CAPSTONE = [
  'CS.30500', 'CS.30600', 'CS.30704', 'CS.40008', 'CS.40009', 'CS.40203', 'CS.40402',
  'CS.40503', 'CS.40504', 'CS.40507', 'CS.40509', 'CS.40703', 'CS.40704', 'CS.40802',
]
const ME_FOUNDATION = [
  'ME.20011', 'ME.20021', 'ME.20031', 'ME.20051', 'ME.20007',
  'ME.30011', 'ME.30051', 'ME.30060', 'ME.30070',
]
const MAS_CORE = ['MAS212', 'MAS241', 'MAS311', 'MAS321', 'MAS331', 'MAS341', 'MAS355']
const MAS_FOUNDATION = ['MAS109', 'MAS201', 'MAS202', 'MAS250']
const major = (name, required, department, kind, codes) => ({ name, required, department, kind, codes })
const group = (name, codes, min = 1) => ({ name, codes, min })

export function academicRequirements(profile) {
  const rules = {
    total: null, categories: [], requiredCourses: [], groups: [], sources: [],
    notes: [], termLimit: { spring: 24, fall: 24 }, mainDepartment: profile?.major,
  }
  if (!profile) return rules
  const { admissionYear: year, major: department, track, secondaryMajor } = profile
  const isDouble = track === 'double'
  const add = (value) => rules.categories.push(value)
  const need = (value) => rules.groups.push(value)
  const source = (label, url) => rules.sources.push({ label, url })
  source('KAIST 학사요람', BULLETIN)
  if (year < 2016) {
    rules.notes.push('2015학번 이전은 130학점 기준과 2016학번 이후 요건 적용 여부를 확인해 주세요.')
    return rules
  }
  rules.total = year >= 2023 ? 138 : 136
  rules.minimumGpa = 2
  source('KAIST 학칙', 'https://rule.kaist.ac.kr/lmxsrv/law/lawFullContent.do?SEQ=42&SEQ_HISTORY=3917')
  source('입학년도별 총학점 안내', 'https://ee.kaist.ac.kr/notices/%ED%95%99%EC%82%AC%EA%B3%BC%EC%A0%95-%EC%98%81%EC%96%B4%ED%95%84%EC%88%98%EC%9A%94%EA%B1%B4-%EB%AF%B8%EC%B6%A9%EC%A1%B1%EC%9E%90%EC%97%90-%EB%8C%80%ED%95%9C-%EC%88%98%EB%A3%8C%EC%A6%9D-%EB%B0%9C/')
  source('KAIST 전공 선택 및 중복 인정 기준', 'https://www.kaist.ac.kr/kr/html/edu/03110304.html')
  if (year >= 2018) {
    source('학사과정 공통 교과 및 AU 요건', SOURCES[NQE])
    add({ name: '교양필수', required: 7 })
    add({ name: '기초필수', required: 23 })
    add({ name: '교양 활동', required: year >= 2023 ? 4 : 8, unit: 'AU' })
    if (year >= 2022) add({ name: '인문사회', required: isDouble ? 12 : 21 })
    if (year >= 2022) rules.notes.push('인문사회 핵심 교과목 및 계열 조건과 기초필수 대체과목은 요람에서 함께 확인해 주세요.')
  }
  if (SOURCES[department]) source(`${department} 이수요건`, SOURCES[department])

  switch (department) {
    case CS:
      source('전산학부 학사요람 PDF', CS_BULLETIN)
      add({ name: '기초선택', required: isDouble ? 3 : 9 })
      need(group('선형대수학개론', ['MAS.10009']))
      add(major('전공필수', 19, CS, 'required', CS_REQUIRED.flat()))
      add(major('전공선택', 30, CS, 'elective'))
      CS_REQUIRED.forEach((codes) => need(group(codes[0], codes)))
      if (year >= 2020) need(group('전산학부 캡스톤 팀 프로젝트', CS_CAPSTONE))
      if (!isDouble) {
        add(major('연구', 3, CS, 'research', ['CS.91000', 'CS.40008']))
        need(group('전산학부 졸업연구 또는 전산학 프로젝트', ['CS.91000', 'CS.40008']))
      }
      if (track === 'advanced') add({ ...major('전산 심화전공', 12, CS, 'elective'), reserve: 30, minLevel: 3 })
      rules.notes.push('전산학부 개별연구, 상호인정 교과목, 인턴십 예외 및 학과 승인 내역은 요람에서 확인해 주세요.')
      break
    case ME: {
      const older = year < 2022
      const mandatory = older ? ME_OLD_REQUIRED : ME_REQUIRED
      const required = older ? 12 : 9
      add({ name: '기초선택', required: isDouble ? 3 : 9 })
      if (!isDouble) need(group('기계공학과 지정 기초선택', ME_BASIC, 2))
      add({ ...major('전공필수', required, ME, 'required', mandatory), alternatives: older ? [['ME.30003', 'ME.20005']] : [] })
      add(major('전공선택', track === 'advanced' ? 51 : 36, ME, 'elective'))
      ME_REQUIRED.forEach((code) => need(group(code, [code])))
      if (older) need(group('기계공학실험', ['ME.30003', 'ME.20005']))
      need(group('기계공학과 전공 기반과목', ME_FOUNDATION, track === 'advanced' && year <= 2023 ? 9 : 5))
      if (!isDouble) {
        const research = ['ME490', 'ME.91000', 'ME.40001']
        add(major('연구', 3, ME, 'research', research))
        need(group('기계공학과 졸업연구 또는 창의적시스템구현 II', research))
      }
      rules.notes.push('기계공학과 총학점·코호트 기준은 학과의 2025년 11월 개정 영문 안내를 적용했습니다. CoE 인정과 인턴십 대체는 학과에서 확인해 주세요.')
      break
    }
    case CE: {
      const mandatory = ceRequired(year)
      add(major('전공필수', 12, CE, 'required', mandatory))
      add(major('전공선택', track === 'advanced' ? 45 : 33, CE, 'elective'))
      mandatory.forEach((code) => need(group(code, [code])))
      if (!isDouble) {
        const research = ['CE490', 'CE.91000', 'CE476']
        add(major('연구', 3, CE, 'research', research))
        need(group('건설및환경공학과 졸업연구 또는 지정 설계과목', research))
      }
      rules.notes.push('건설및환경공학과는 타 학과 지정선택과 경과조치 적용 여부를 학사요람에서 확인해 주세요.')
      break
    }
    case MAS:
      add({ name: '기초선택', required: isDouble ? 3 : 9 })
      need(group('수리과학과 지정 기초선택', isDouble ? MAS_FOUNDATION.slice(1) : MAS_FOUNDATION, isDouble ? 1 : 2))
      add(major('전공선택', 42, MAS, 'elective'))
      need(group('수리과학과 지정 전공과목', MAS_CORE, 4))
      if (!isDouble) add(major('연구', 3, MAS, 'research', ['MAS490', 'MAS491', 'MAS495', 'INT483', 'INT484', 'INT485']))
      if (track === 'advanced') {
        const codes = ['MAS242', 'MAS312', 'MAS430', 'MAS440']
        add(major('수리과학 심화전공', 13, MAS, 'required', codes))
        codes.forEach((code) => need(group(code, [code])))
      }
      rules.notes.push('수리과학과의 타 학과 과목 인정, 반복 개별연구 및 대체과목은 요람에서 확인해 주세요.')
      break
    case EE: {
      if (year < 2018) {
        source('전기및전자공학부 2016~2017학번 이수요건', 'https://ee.kaist.ac.kr/under-req/20162017/')
        rules.notes.push('전기및전자공학부 2016~2017학번은 학과의 별도 전공요건표를 확인해 주세요.')
        break
      }
      source('전기및전자공학부 이수요건', eeSource(year))
      add({ name: '기초선택', required: isDouble ? 3 : 9 })
      need(group('전기및전자공학부 지정 기초선택', ME_BASIC, isDouble ? 1 : 2))
      add(major('전공필수', 15, EE, 'required', [...EE_LABS, ...EE_CORE]))
      add({ ...major('전공선택', track === 'advanced' ? 47 : 35, EE, 'elective'), excess: { codes: [...EE_LABS, ...EE_CORE], required: 15 } })
      EE_LABS.forEach((code) => need(group(code, [code])))
      need(group('전기및전자공학부 지정 전공과목', EE_CORE, 3))
      if (!isDouble) {
        const research = ['EE490', 'EE.91000']
        add(major('연구', 3, EE, 'research', research))
        need(group('전기및전자공학부 졸업연구', research))
      }
      rules.notes.push('전기및전자공학부 개별연구 인정과 Co-op 대체는 학과 요건을 확인해 주세요.')
      break
    }
    case NQE:
      add(major('전공필수', 12, NQE, 'required', ['NQE.20002', 'NQE.20004', 'NQE.30005', 'NQE.40002']))
      add(major('전공선택', 30, NQE, 'elective'))
      if (!isDouble) add({ name: '기초선택', required: 9 })
      if (track === 'advanced') rules.notes.push('원자력및양자공학과 심화전공 세부 항목은 학과 요람에서 확인해 주세요.')
      break
    default:
      rules.notes.push('이 주전공은 공통 기준을 표시합니다. 전공별 학점과 지정 과목은 학사요람에서 확인해 주세요.')
  }

  if (track === 'advanced' && ![CS, ME, MAS, CE, EE, NQE].includes(department)) rules.notes.push('심화전공의 세부 이수요건은 해당 학과에서 확인해 주세요.')

  if (requiresSecondaryMajor(track) && secondaryMajor) {
    const label = `${TRACK_LABELS[track]} · ${secondaryMajor}`
    if (secondaryMajor === CS) {
      source('전산학부 추가전공 이수요건', SOURCES[CS])
      const threshold = isDouble ? 40 : 21
      add(major(label, threshold, CS, 'major', CS_REQUIRED.flat()))
      add(major(`${label} 필수`, isDouble ? 19 : 15, CS, 'required', CS_REQUIRED.flat()))
      if (isDouble && year >= 2020 && department !== CS) need(group('전산학부 캡스톤 팀 프로젝트', CS_CAPSTONE))
    } else if (secondaryMajor === ME) {
      source('기계공학과 추가전공 이수요건', SOURCES[ME])
      const mandatory = year >= 2022 ? ME_REQUIRED : ME_OLD_REQUIRED
      const alternatives = year < 2022 ? [['ME.30003', 'ME.20005']] : []
      add({ ...major(label, isDouble ? 40 : 21, ME, 'major', mandatory), alternatives })
      if (isDouble) {
        add({ ...major(`${label} 필수`, year >= 2022 ? 9 : 12, ME, 'required', mandatory), alternatives })
      } else {
        add({ ...major(`${label} 필수 과목`, 2, ME, 'required', mandatory), alternatives, unit: '과목' })
      }
    } else if (secondaryMajor === CE) {
      source('건설및환경공학과 추가전공 학사요람 PDF', SOURCES[CE])
      const mandatory = ceRequired(year)
      add(major(label, isDouble ? 40 : 18, CE, 'major', mandatory))
      add(major(`${label} 필수`, 12, CE, 'required', mandatory))
      mandatory.forEach((code) => need(group(code, [code])))
    } else if (secondaryMajor === EE && year >= 2018) {
      source('전기및전자공학부 추가전공 이수요건', eeSource(year))
      const codes = [...EE_LABS, ...EE_CORE]
      add(major(label, isDouble ? 40 : 21, EE, 'major', codes))
      add(major(`${label} 필수`, isDouble ? 15 : 12, EE, 'required', codes))
      need(group(EE_LABS[0], [EE_LABS[0]]))
      if (isDouble) {
        need(group(EE_LABS[1], [EE_LABS[1]]))
        need(group('전기및전자공학부 지정 전공과목', EE_CORE, 3))
      }
    } else if (secondaryMajor === MAS) {
      source('수리과학과 추가전공 이수요건', SOURCES[MAS])
      add(major(label, isDouble ? 40 : 18, MAS, 'major'))
      if (isDouble) need(group('수리과학과 지정 전공과목', MAS_CORE, 4))
    } else {
      rules.notes.push(`${label} 세부 학점은 해당 학과 이수요건에서 확인해 주세요.`)
    }
    rules.notes.push(isDouble ? '복수전공 과목 중복 인정 한도와 기초선택 완화는 학과별로 확인해 주세요.'
      : '부전공과 타 전공 간 중복 인정은 학사요람에서 확인해 주세요.')
  }
  if (track === 'fusion') {
    add({ name: '자유융합전공', required: 12, kind: 'fusion', department })
    add({ name: '자유융합 참여 학사조직', required: 2, kind: 'fusionDepartments', department, unit: '개' })
  }
  if (['designated', 'special'].includes(track)) rules.notes.push('지정·특별지정전공의 프로그램별 세부 기준은 학사요람에서 확인해 주세요.')
  if (['none', 'undecided'].includes(track)) rules.notes.push('2016학번부터 주전공 외 이수 유형을 1개 이상 선택해야 합니다.')
  rules.requiredCourses = [...new Set(rules.groups.filter(({ codes }) => codes.length === 1).map(({ codes }) => codes[0]))]
  return rules
}
