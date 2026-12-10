import { EcosystemWidgetElement } from './element'

const DEFAULT_TAG_NAME = 'gw-ecosystem-widget'

export function register(tagName: string = DEFAULT_TAG_NAME): string {
  if (typeof customElements === 'undefined') return tagName
  if (!customElements.get(tagName)) {
    // The registry rejects one constructor under two names, so each tag gets its own subclass.
    customElements.define(tagName, class extends EcosystemWidgetElement {})
  }
  return tagName
}

register()
