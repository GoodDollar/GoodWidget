const DEFAULT_TAG_NAME = 'governance-staking-widget'

export const goodWidgetMetadata = {
  packageName: '@goodwidget/governance-staking-widget',
  packageVersion: '0.1.0',
} as const

/**
 * Register the <governance-staking-widget> custom element.
 *
 *   import '@goodwidget/governance-staking-widget/register'
 *
 * Resolves to the tag name; pass a different tag to register under another name.
 */
export async function register(tagName: string = DEFAULT_TAG_NAME): Promise<string> {
  // Keep browser-only Custom Element dependencies out of server evaluation.
  if (typeof customElements === 'undefined') return tagName
  if (!customElements.get(tagName)) {
    const { GovernanceStakingWidgetElement } = await import('./element')
    // The auto-registration and an explicit caller can both pass the outer
    // check before this import settles; re-check so the loser is a no-op.
    if (!customElements.get(tagName)) {
      // A constructor can be defined once, so every other tag gets its own subclass.
      customElements.define(
        tagName,
        tagName === DEFAULT_TAG_NAME
          ? GovernanceStakingWidgetElement
          : class extends GovernanceStakingWidgetElement {},
      )
    }
  }
  return tagName
}

void register().catch(() => undefined)
