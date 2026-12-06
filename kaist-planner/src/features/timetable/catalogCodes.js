import { catalog } from '@/features/planner/plannerData.js'
import { codeResolver } from './courseCodes.js'

export const courseKey = codeResolver(catalog)
