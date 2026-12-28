import { NewsfeedError } from './types.ts'
import type { NewsfeedConfig } from './types.ts'

export const DEFAULT_PAGE_SIZE = 20
export const REQUEST_TIMEOUT_MS = 15_000

/**
 * Runs an adapter load with the same timeout as URL feeds. The timeout aborts the signal handed to
 * `load` and rejects even when the adapter ignores that signal; a caller abort rejects with an AbortError.
 */
export function loadWithTimeout(
  load: (signal: AbortSignal) => Promise<unknown[]>,
  callerSignal: AbortSignal,
  timeoutMs: number = REQUEST_TIMEOUT_MS,
): Promise<unknown[]> {
  return new Promise<unknown[]>((resolve, reject) => {
    const controller = new AbortController()
    let timer: ReturnType<typeof setTimeout> | undefined
    const cleanup = () => {
      clearTimeout(timer)
      callerSignal.removeEventListener('abort', onCallerAbort)
    }
    const onCallerAbort = () => {
      cleanup()
      controller.abort()
      reject(new DOMException('Aborted', 'AbortError'))
    }
    if (callerSignal.aborted) {
      onCallerAbort()
      return
    }
    callerSignal.addEventListener('abort', onCallerAbort, { once: true })
    timer = setTimeout(() => {
      cleanup()
      controller.abort()
      reject(new NewsfeedError('timeout', 'The news request timed out'))
    }, timeoutMs)

    new Promise<unknown[]>((done) => done(load(controller.signal))).then(
      (entries) => {
        cleanup()
        resolve(entries)
      },
      (error) => {
        cleanup()
        reject(error)
      },
    )
  })
}

export function buildFeedUrl(config: NewsfeedConfig, page: number, pageSize: number): string {
  const url = new URL(config.feedUrl.trim())
  url.searchParams.set('page', String(page))
  url.searchParams.set('pageSize', String(pageSize))
  if (config.tag) url.searchParams.set('tag', config.tag)
  if (config.context) url.searchParams.set('context', config.context)
  return url.href
}

export async function fetchNewsfeed(
  config: NewsfeedConfig,
  params: { page: number; pageSize: number; signal: AbortSignal },
): Promise<unknown[]> {
  const controller = new AbortController()
  let timedOut = false
  const abortFromCaller = () => controller.abort()
  if (params.signal.aborted) controller.abort()
  else params.signal.addEventListener('abort', abortFromCaller, { once: true })
  const timer = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, REQUEST_TIMEOUT_MS)

  try {
    let response: Response
    try {
      response = await fetch(buildFeedUrl(config, params.page, params.pageSize), {
        method: 'GET',
        credentials: 'omit',
        signal: controller.signal,
      })
    } catch (error) {
      if (params.signal.aborted) throw error
      if (timedOut) throw new NewsfeedError('timeout', 'The news request timed out')
      throw new NewsfeedError('network', 'The news request failed')
    }

    if (!response.ok)
      throw new NewsfeedError('http', `The news request returned ${response.status}`)

    let body: unknown
    try {
      body = await response.json()
    } catch (error) {
      if (params.signal.aborted) throw error
      if (timedOut) throw new NewsfeedError('timeout', 'The news request timed out')
      throw new NewsfeedError('malformed', 'The news response was not valid JSON')
    }

    const data = (body as { data?: unknown } | null)?.data
    if (!Array.isArray(data))
      throw new NewsfeedError('malformed', 'The news response has no data array')
    return data
  } finally {
    clearTimeout(timer)
    params.signal.removeEventListener('abort', abortFromCaller)
  }
}
