/** Which meeting platform a link belongs to. */
export type MeetingPlatform = 'zoom' | 'google_meet' | 'microsoft_teams'

/** Zoom, Google Meet and Microsoft Teams (work and personal) links, matched on the hostname. */
export function meetingPlatform(url: string): MeetingPlatform | null {
  let host: string
  try {
    host = new URL(url).hostname.toLowerCase()
  } catch {
    return null
  }
  if (host === 'zoom.us' || host.endsWith('.zoom.us') || host === 'zoomgov.com' || host.endsWith('.zoomgov.com')) return 'zoom'
  if (host === 'meet.google.com') return 'google_meet'
  if (host === 'teams.microsoft.com' || host === 'teams.live.com' || host === 'teams.cloud.microsoft' || host === 'gov.teams.microsoft.us') return 'microsoft_teams'
  return null
}

export function isMeetingLink(url: string): boolean {
  return meetingPlatform(url) !== null
}
