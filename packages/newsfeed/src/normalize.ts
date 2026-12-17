import { toSafeHttpUrl } from './safeUrl.ts'
import type { NewsItem } from './types.ts'

function asId(value: unknown): string | undefined {
  if (typeof value === 'string' && value.trim() !== '') return value.trim()
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  return undefined
}

function asText(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const text = value.replace(/\s+/g, ' ').trim()
  return text === '' ? undefined : text
}

function asIsoDate(value: unknown): string | undefined {
  if (typeof value !== 'string' && typeof value !== 'number') return undefined
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString()
}

function readPictureUrl(picture: unknown): string | undefined {
  if (!picture || typeof picture !== 'object') return undefined
  return toSafeHttpUrl((picture as { url?: unknown }).url)
}

/** Maps raw feed entries to display items. Entries without an id or title are skipped and ids are unique. */
export function normalizeNewsItems(entries: unknown): NewsItem[] {
  if (!Array.isArray(entries)) return []
  const seen = new Set<string>()
  const items: NewsItem[] = []

  for (const entry of entries) {
    if (!entry || typeof entry !== 'object') continue
    const raw = entry as Record<string, unknown>
    const id = asId(raw.id)
    const title = asText(raw.title)
    if (!id || !title || seen.has(id)) continue
    seen.add(id)

    items.push({
      id,
      title,
      summary: asText(raw.content),
      imageUrl: readPictureUrl(raw.picture),
      link: toSafeHttpUrl(raw.link),
      publishedAt: asIsoDate(raw.publishedAt),
    })
  }

  return items
}

export function formatPublishedDate(isoDate: string | undefined): string | undefined {
  if (!isoDate) return undefined
  const date = new Date(isoDate)
  if (Number.isNaN(date.getTime())) return undefined
  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(date)
}
