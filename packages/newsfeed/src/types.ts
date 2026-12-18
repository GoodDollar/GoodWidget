export type NewsfeedConfig = {
  feedUrl: string
  tag?: string
  context?: string
  /** Items requested per page. Defaults to 20. */
  pageSize?: number
  /** Text of the badge on each card. No badge is shown when this is empty. */
  publicationLabel?: string
}

export type NewsfeedLoadParams = {
  page: number
  pageSize: number
  signal: AbortSignal
}

export type NewsfeedAdapter = {
  /** Stable identifier used for caching and request sharing. */
  sourceId: string
  /** Text of the badge on each card. No badge is shown when this is empty. */
  publicationLabel?: string
  /** Returns the raw feed entries (the contents of the feed's `data` array). */
  load(params: NewsfeedLoadParams): Promise<unknown[]>
}

export type NewsfeedSource = NewsfeedConfig | NewsfeedAdapter

export type NewsItem = {
  id: string
  title: string
  summary?: string
  imageUrl?: string
  link?: string
  publishedAt?: string
}

export type NewsItemClickPayload = {
  id: string
  url: string
}

export type NewsfeedErrorKind = 'http' | 'network' | 'timeout' | 'malformed'

export class NewsfeedError extends Error {
  readonly kind: NewsfeedErrorKind

  constructor(kind: NewsfeedErrorKind, message: string) {
    super(message)
    this.name = 'NewsfeedError'
    this.kind = kind
  }
}
