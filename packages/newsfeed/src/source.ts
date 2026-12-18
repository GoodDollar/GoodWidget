import { DEFAULT_PAGE_SIZE } from './fetchNewsfeed.ts'
import { toSafeHttpUrl } from './safeUrl.ts'
import type { NewsfeedAdapter, NewsfeedConfig, NewsfeedSource } from './types.ts'

export function isNewsfeedAdapter(source: NewsfeedSource): source is NewsfeedAdapter {
  return typeof (source as NewsfeedAdapter).load === 'function'
}

function isOptionalString(value: unknown): boolean {
  return value === undefined || typeof value === 'string'
}

export function isNewsfeedConfigValid(source: unknown): source is NewsfeedSource {
  if (!source || typeof source !== 'object') return false
  const candidate = source as Record<string, unknown>

  if (typeof candidate.load === 'function') {
    return (
      typeof candidate.sourceId === 'string' &&
      candidate.sourceId.trim() !== '' &&
      isOptionalString(candidate.publicationLabel)
    )
  }

  if (!toSafeHttpUrl(candidate.feedUrl)) return false
  if (!isOptionalString(candidate.tag) || !isOptionalString(candidate.context)) return false
  if (!isOptionalString(candidate.publicationLabel)) return false
  const { pageSize } = candidate
  if (
    pageSize !== undefined &&
    !(typeof pageSize === 'number' && Number.isInteger(pageSize) && pageSize >= 1)
  ) {
    return false
  }
  return true
}

export function getPageSize(config: NewsfeedConfig): number {
  return config.pageSize ?? DEFAULT_PAGE_SIZE
}

export function getSourceKey(source: NewsfeedSource): string {
  if (isNewsfeedAdapter(source)) return `adapter:${source.sourceId}`
  return JSON.stringify([
    source.feedUrl,
    source.tag ?? '',
    source.context ?? '',
    0,
    getPageSize(source),
  ])
}
