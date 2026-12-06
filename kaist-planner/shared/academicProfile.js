export const ACADEMIC_TRACKS = ['undecided', 'none', 'advanced', 'minor', 'double', 'fusion', 'designated', 'special']

const departmentName = (value) => typeof value === 'string' && value.trim() === value && value.length > 0 && value.length <= 80

function validTracks(tracks) {
  if (tracks === undefined) return true
  if (!Array.isArray(tracks) || tracks.length < 1 || tracks.length > 6) return false
  if (!tracks.every((track) => typeof track?.id === 'string' && /^[a-z][a-z-]*\.[a-z0-9-]+$/.test(track.id)
      && (track.settings === undefined || (track.settings && typeof track.settings === 'object' && !Array.isArray(track.settings)
        && Object.values(track.settings).every((value) => typeof value === 'string'))))) return false
  return new Set(tracks.map((track) => track.id)).size === tracks.length
    && tracks.filter((track) => track.id.startsWith('primary-major.')).length === 1
}

export function isAcademicProfile(profile) {
  if (!profile || !Number.isInteger(profile.admissionYear) || profile.admissionYear < 1971 || profile.admissionYear > 2100
      || !departmentName(profile.major) || !ACADEMIC_TRACKS.includes(profile.track) || !validTracks(profile.tracks)) return false
  return ['minor', 'double'].includes(profile.track)
    ? departmentName(profile.secondaryMajor) && profile.secondaryMajor !== profile.major
    : profile.secondaryMajor === null
}
