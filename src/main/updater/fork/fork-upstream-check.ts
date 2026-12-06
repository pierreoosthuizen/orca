import { app, Notification } from 'electron'
import type { UpdateStatus } from '../../../shared/updater/update-status-types'
import { upstreamReleaseSinceBuild } from '../../../shared/updater/fork-build'
import { translateMain } from '../../i18n/main-i18n'
import { listMainRepoReleaseBuildsUntil } from '../releases/updater-release-builds'
import { updaterErrorMessage } from '../lifecycle/updater-coded-error'
import {
  sortReleaseBuildsNewestFirst,
  type ReleaseBuild
} from '../../../shared/updater/release-channel'

let notifiedVersion: string | null = null
// Held so the notification is not garbage-collected before macOS shows it.
let shownNotification: Notification | null = null

function notifyNewerUpstreamRelease(version: string): void {
  if (version === notifiedVersion || !Notification.isSupported()) {
    return
  }
  notifiedVersion = version
  shownNotification = new Notification({
    title: translateMain(
      'forkBuildUpdate.notificationTitle',
      'Upstream Orca {{version}} released since this build',
      {
        version
      }
    ),
    body: translateMain(
      'forkBuildUpdate.notificationBody',
      'This is a fork build. Run /update-orca-fork to merge upstream and rebuild.'
    )
  })
  shownNotification.show()
}

let inFlight: Promise<ReleaseBuild | undefined> | null = null

// Pages 20 at a time and stops at the first stable, not 100 full releases per check.
async function fetchLatestStable(): Promise<ReleaseBuild | undefined> {
  const builds = await listMainRepoReleaseBuildsUntil((found) =>
    found.some((build) => build.channel === 'stable')
  )
  return sortReleaseBuildsNewestFirst(builds.filter((build) => build.channel === 'stable'))[0]
}

export type ForkCheckOutcome = { checked: () => void; failed: () => void }

/** Fork builds never install stablyai releases; report a newer upstream release to merge instead. */
export function runForkUpstreamCheck(
  sendStatus: (status: UpdateStatus) => void,
  userInitiated: boolean,
  outcome: ForkCheckOutcome
): void {
  if (inFlight && !userInitiated) {
    return
  }
  if (userInitiated) {
    sendStatus({ state: 'checking', userInitiated: true })
  }
  // A user check joins a running background fetch; its handler runs last, so its status wins.
  inFlight ??= fetchLatestStable().finally(() => {
    inFlight = null
  })
  void inFlight.then(
    (latest) => {
      outcome.checked()
      const version = upstreamReleaseSinceBuild(app.getVersion(), latest)
      sendStatus({
        state: 'not-available',
        userInitiated: userInitiated || undefined,
        ...(version ? { forkUpstreamUpdate: { version } } : {})
      })
      if (version && !userInitiated) {
        notifyNewerUpstreamRelease(version)
      }
    },
    (error: unknown) => {
      console.warn('[updater] fork upstream release check failed', error)
      outcome.failed()
      if (userInitiated) {
        sendStatus({ state: 'error', ...updaterErrorMessage(error), userInitiated: true })
      }
    }
  )
}
