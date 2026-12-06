import { describe, expect, it } from 'vitest'
import { createLocalBuildVersion } from '../../../config/scripts/desktop-distribution/macos/build-mac-local.mjs'
import { getForkBuildTime, upstreamReleaseSinceBuild } from './fork-build'

const BUILT_AT = Date.parse('2026-12-05T10:00:00Z')

// If build:mac changes its stamp and this stops matching, fork builds would accept stablyai updates.
describe('fork build detection', () => {
  it('recognises every version build:mac stamps and recovers its build time', () => {
    for (const base of ['1.4.214', '1.5.0-rc.2']) {
      expect(getForkBuildTime(createLocalBuildVersion(base, BUILT_AT, 'b9b82bec909c'))).toBe(
        BUILT_AT
      )
    }
    for (const release of ['1.4.214', '1.5.0-rc.2', '1.4.215-hourly.20261206.1']) {
      expect(getForkBuildTime(release)).toBeNull()
    }
  })

  it('reports only a stable upstream release published after the build', () => {
    const fork = createLocalBuildVersion('1.4.214', BUILT_AT, 'b9b82bec909c')
    const after = '2026-12-06T11:00:34Z'
    expect(upstreamReleaseSinceBuild(fork, { version: '1.4.292', publishedAt: after })).toBe(
      '1.4.292'
    )
    expect(
      upstreamReleaseSinceBuild(fork, { version: '1.4.291', publishedAt: '2026-12-05T09:00:00Z' })
    ).toBeNull()
    expect(
      upstreamReleaseSinceBuild(fork, { version: '1.4.293-rc.1', publishedAt: after })
    ).toBeNull()
    expect(
      upstreamReleaseSinceBuild('1.4.214', { version: '1.4.292', publishedAt: after })
    ).toBeNull()
  })
})
