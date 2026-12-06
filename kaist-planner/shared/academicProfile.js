export const ACADEMIC_TRACKS = ['undecided', 'none', 'advanced', 'minor', 'double', 'fusion', 'designated', 'special']

const departmentName = (value) => typeof value === 'string' && value.trim() === value && value.length > 0 && value.length <= 80

const validTracks = (tracks) => tracks === undefined || (Array.isArray(tracks) && tracks.length > 0 && tracks.length <= 6
  && tracks.every((track) => typeof track?.id === 'string' && track.id.length > 0
    && (track.settings === undefined || (track.settings !== null && typeof track.settings === 'object'))))

export function isAcademicProfile(profile) {
  if (!profile || !Number.isInteger(profile.admissionYear) || profile.admissionYear < 1971 || profile.admissionYear > 2100
      || !departmentName(profile.major) || !ACADEMIC_TRACKS.includes(profile.track) || !validTracks(profile.tracks)) return false
  return ['minor', 'double'].includes(profile.track)
    ? departmentName(profile.secondaryMajor) && profile.secondaryMajor !== profile.major
    : profile.secondaryMajor === null
}
