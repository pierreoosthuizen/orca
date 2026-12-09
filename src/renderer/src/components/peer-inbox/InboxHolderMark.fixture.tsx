import { defineFixture } from '../../component-fixtures/component-fixture'
import { InboxHolderMark } from './InboxHolderMark'

export const tabAndTitle = defineFixture({
  width: 320,
  render: () => (
    <div className="flex flex-col gap-2 bg-background p-3 text-xs text-foreground">
      <div className="flex items-center gap-1">
        <span>Conduit chat</span>
        <InboxHolderMark peers="conduit" className="ml-1" />
      </div>
      <div className="flex items-center gap-1">
        <span>Two peers on one chat</span>
        <InboxHolderMark peers="conduit, forge" className="ml-1" />
      </div>
    </div>
  )
})
