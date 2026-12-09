import { name, version } from '../package.json'

const DEFAULT_TAG_NAME = 'gw-bridging'

export const goodWidgetMetadata = { packageName: name, packageVersion: version } as const

/**
 * Register the <gw-bridging> custom element.
 *
 * Call once at the top of your app or in a <script> tag:
 *   import '@goodwidget/bridging-widget/register'
 *
 * Then use in HTML:
 *   <gw-bridging></gw-bridging>
 *
 * Resolves to the tag name so you can use it programmatically:
 *   const tag = await register()  // 'gw-bridging'
 *
 * Or register under a custom tag:
 *   const tag = await register('my-bridging-widget')
 */
export async function register(tagName: string = DEFAULT_TAG_NAME): Promise<string> {
  if (typeof customElements === 'undefined') return tagName
  if (!customElements.get(tagName)) {
    // Load the element only in the browser and guard concurrent registration.
    const { BridgingWidgetElement } = await import('./element')
    if (!customElements.get(tagName)) {
      customElements.define(tagName, BridgingWidgetElement)
    }
  }
  return tagName
}

void register().catch(() => undefined)
