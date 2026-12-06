export const ACADEMIC_TRACKS = ['undecided', 'none', 'advanced', 'minor', 'double', 'fusion', 'designated', 'special']

const departmentName = (value) => typeof value === 'string' && value.trim() === value && value.length > 0 && value.length <= 80

export function isAcademicProfile(profile) {
  if (!profile || !Number.isInteger(profile.admissionYear) || profile.admissionYear < 1971 || profile.admissionYear > 2100
      || !departmentName(profile.major) || !ACADEMIC_TRACKS.includes(profile.track)) return false
  return ['minor', 'double'].includes(profile.track)
    ? departmentName(profile.secondaryMajor) && profile.secondaryMajor !== profile.major
    : profile.secondaryMajor === null
}
