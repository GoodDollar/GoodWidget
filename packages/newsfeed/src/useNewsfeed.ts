import { useCallback, useEffect, useRef, useState } from 'react'

import { loadNewsCached, peekCachedNews } from './cache.ts'
import { DEFAULT_PAGE_SIZE, fetchNewsfeed } from './fetchNewsfeed.ts'
import { getPageSize, getSourceKey, isNewsfeedAdapter } from './source.ts'
import type { NewsItem, NewsfeedSource } from './types.ts'

export type NewsfeedStatus = 'loading' | 'success' | 'empty' | 'error'

type NewsfeedState = { key: string; status: NewsfeedStatus; items: NewsItem[] }

function settled(key: string, items: NewsItem[]): NewsfeedState {
  return { key, status: items.length > 0 ? 'success' : 'empty', items }
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError'
}

function loadPageZero(source: NewsfeedSource, signal: AbortSignal): Promise<unknown[]> {
  if (isNewsfeedAdapter(source)) {
    return source.load({ page: 0, pageSize: DEFAULT_PAGE_SIZE, signal })
  }
  return fetchNewsfeed(source, { page: 0, pageSize: getPageSize(source), signal })
}

export function useNewsfeed(source: NewsfeedSource): {
  status: NewsfeedStatus
  items: NewsItem[]
  retry: () => void
} {
  const key = getSourceKey(source)
  const sourceRef = useRef(source)
  sourceRef.current = source

  const [state, setState] = useState<NewsfeedState>(() => {
    const cached = peekCachedNews(key)
    return cached ? settled(key, cached) : { key, status: 'loading', items: [] }
  })
  const [attempt, setAttempt] = useState(0)
  const bypassAttemptRef = useRef(-1)

  useEffect(() => {
    const bypass = bypassAttemptRef.current === attempt
    const cached = bypass ? undefined : peekCachedNews(key)
    if (cached) {
      setState(settled(key, cached))
      return undefined
    }

    const controller = new AbortController()
    setState({ key, status: 'loading', items: [] })
    loadNewsCached(key, (signal) => loadPageZero(sourceRef.current, signal), {
      signal: controller.signal,
      bypass,
    }).then(
      (items) => setState(settled(key, items)),
      (error) => {
        if (controller.signal.aborted || isAbortError(error)) return
        setState({ key, status: 'error', items: [] })
      },
    )
    return () => controller.abort()
  }, [key, attempt])

  const retry = useCallback(() => {
    bypassAttemptRef.current = attempt + 1
    setAttempt(attempt + 1)
  }, [attempt])

  if (state.key !== key) {
    const cached = peekCachedNews(key)
    return { ...(cached ? settled(key, cached) : { status: 'loading' as const, items: [] }), retry }
  }
  return { status: state.status, items: state.items, retry }
}
