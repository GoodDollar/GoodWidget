const TAG_NAME = 'gw-governance-staking-widget'

export async function register(tagName: string = TAG_NAME): Promise<string> {
  if (typeof customElements === 'undefined') return tagName
  if (!customElements.get(tagName)) {
    const { GovernanceStakingWidgetElement } = await import('./element.ts')
    if (!customElements.get(tagName)) {
      customElements.define(tagName, GovernanceStakingWidgetElement)
    }
  }
  return tagName
}

void register()
