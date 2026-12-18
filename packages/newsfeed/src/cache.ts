import { normalizeNewsItems } from './normalize.ts'
import type { NewsItem } from './types.ts'

type InFlight = {
  promise: Promise<NewsItem[]>
  controller: AbortController
  subscribers: number
}

const results = new Map<string, NewsItem[]>()
const inFlight = new Map<string, InFlight>()

export function peekCachedNews(key: string): NewsItem[] | undefined {
  return results.get(key)
}

export function clearNewsCache(): void {
  results.clear()
  for (const request of inFlight.values()) request.controller.abort()
  inFlight.clear()
}

/**
 * Loads items once per key for the page session. Concurrent callers share one request;
 * that request is only aborted when every caller has aborted. Failures and empty results are never cached.
 * `bypass` skips stored results (used by Retry) but still joins a request that is already running.
 */
export function loadNewsCached(
  key: string,
  load: (signal: AbortSignal) => Promise<unknown[]>,
  options: { signal: AbortSignal; bypass?: boolean },
): Promise<NewsItem[]> {
  const { signal, bypass } = options

  if (!bypass) {
    const cached = results.get(key)
    if (cached) return Promise.resolve(cached)
  }

  let request = inFlight.get(key)
  if (!request) {
    const controller = new AbortController()
    const created: InFlight = {
      controller,
      subscribers: 0,
      promise: new Promise<unknown[]>((resolve) => resolve(load(controller.signal))).then(
        (entries) => normalizeNewsItems(entries),
      ),
    }
    created.promise.then(
      (items) => {
        if (inFlight.get(key) === created) {
          if (items.length > 0) results.set(key, items)
          inFlight.delete(key)
        }
      },
      () => {
        if (inFlight.get(key) === created) inFlight.delete(key)
      },
    )
    inFlight.set(key, created)
    request = created
  }

  const shared = request
  shared.subscribers += 1

  return new Promise<NewsItem[]>((resolve, reject) => {
    const onAbort = () => {
      shared.subscribers -= 1
      if (shared.subscribers <= 0) {
        shared.controller.abort()
        if (inFlight.get(key) === shared) inFlight.delete(key)
      }
      reject(new DOMException('Aborted', 'AbortError'))
    }
    if (signal.aborted) {
      onAbort()
      return
    }
    signal.addEventListener('abort', onAbort, { once: true })
    shared.promise.then(
      (items) => {
        signal.removeEventListener('abort', onAbort)
        resolve(items)
      },
      (error) => {
        signal.removeEventListener('abort', onAbort)
        reject(error)
      },
    )
  })
}
