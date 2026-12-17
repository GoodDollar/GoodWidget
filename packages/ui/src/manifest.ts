import { defaultTokenValues } from './theme'

export interface ComponentManifestEntry {
  name: string
  extends?: string
  themeKeys: string[]
  variants: string[]
}

export interface ThemeManifest {
  components: Record<string, ComponentManifestEntry>
  tokens: Record<string, string[]>
}

const componentRegistry = new Map<string, ComponentManifestEntry>()
const manifestListeners = new Set<() => void>()

export function registerComponent(entry: ComponentManifestEntry): void {
  const previous = componentRegistry.get(entry.name)
  componentRegistry.set(entry.name, entry)
  if (previous && previous.themeKeys.join(',') === entry.themeKeys.join(',')) return
  for (const listener of [...manifestListeners]) listener()
}

/** Calls `listener` whenever a component with new theme keys is registered, e.g. when a lazy widget chunk loads. */
export function subscribeThemeManifest(listener: () => void): () => void {
  manifestListeners.add(listener)
  return () => {
    manifestListeners.delete(listener)
  }
}

export function getComponentManifest(name: string): ComponentManifestEntry | undefined {
  return componentRegistry.get(name)
}

export function getThemeManifest(): ThemeManifest {
  const components: Record<string, ComponentManifestEntry> = {}
  for (const [name, entry] of componentRegistry) {
    components[name] = entry
  }

  return {
    components,
    tokens: Object.fromEntries(
      Object.entries(defaultTokenValues).map(([category, values]) => [category, Object.keys(values)]),
    ),
  }
}
