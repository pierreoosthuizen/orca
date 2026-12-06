import { isPrereleaseAppVersion } from '../app-lifecycle/identity/app-version'
import type { ReleaseBuild } from './release-channel'

// build:mac's `-local.<ms>.<sha12>` stamp marks fork builds, which must never take stablyai releases.
const FORK_BUILD_SUFFIX = /[-.]local\.(\d+)\.[0-9A-Za-z-]+$/

/** When this fork build was made (epoch ms), or null when this is not a fork build. */
export function getForkBuildTime(appVersion: string): number | null {
  const stamp = FORK_BUILD_SUFFIX.exec(appVersion)?.[1]
  return stamp ? Number(stamp) : null
}

export function isForkBuild(appVersion: string): boolean {
  return getForkBuildTime(appVersion) !== null
}

/** Latest upstream stable published after this build; release tags sit off main, so versions don't compare. */
export function upstreamReleaseSinceBuild(
  appVersion: string,
  latest: Pick<ReleaseBuild, 'version' | 'publishedAt'> | null | undefined
): string | null {
  const builtAt = getForkBuildTime(appVersion)
  if (builtAt === null || !latest?.publishedAt || isPrereleaseAppVersion(latest.version)) {
    return null
  }
  return Date.parse(latest.publishedAt) > builtAt ? latest.version : null
}
