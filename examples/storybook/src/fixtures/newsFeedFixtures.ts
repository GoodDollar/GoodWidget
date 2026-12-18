import { NEWS_IMAGE_URL } from './newsImage'

/**
 * In-page fixture feed for stories and Playwright. It answers `fetch` calls to the fixture origin
 * only, so stories work in a plain Storybook with no network. Every request is logged on
 * `window.__newsFeedRequests`.
 */
export const NEWS_FIXTURE_ORIGIN = 'https://news-fixture.example.test'

export const NEWS_FEED_URLS = {
  populated: `${NEWS_FIXTURE_ORIGIN}/feeds/populated`,
  second: `${NEWS_FIXTURE_ORIGIN}/feeds/second`,
  empty: `${NEWS_FIXTURE_ORIGIN}/feeds/empty`,
  error: `${NEWS_FIXTURE_ORIGIN}/feeds/error`,
  failOnce: `${NEWS_FIXTURE_ORIGIN}/feeds/fail-once`,
  emptyThenItems: `${NEWS_FIXTURE_ORIGIN}/feeds/empty-then-items`,
  malformed: `${NEWS_FIXTURE_ORIGIN}/feeds/malformed`,
  hang: `${NEWS_FIXTURE_ORIGIN}/feeds/hang`,
  slow: `${NEWS_FIXTURE_ORIGIN}/feeds/slow`,
  longText: `${NEWS_FIXTURE_ORIGIN}/feeds/long-text`,
  images: `${NEWS_FIXTURE_ORIGIN}/feeds/images`,
  partial: `${NEWS_FIXTURE_ORIGIN}/feeds/partial`,
} as const

export type NewsFeedRequestLog = {
  url: string
  path: string
  page: string | null
  pageSize: string | null
  tag: string | null
  context: string | null
  credentials: string | undefined
  hasHeaders: boolean
}

declare global {
  interface Window {
    __newsFeedRequests?: NewsFeedRequestLog[]
    __newsFeedShimInstalled?: boolean
  }
}

type RawEntry = Record<string, unknown>

// Midday UTC so the formatted date is the same in every timezone.
const entry = (id: number, overrides: RawEntry = {}): RawEntry => ({
  id: `fixture-${id}`,
  title: `Example headline ${id} for a news item`,
  content:
    'A short plain-text summary of the article. It is clamped to three lines in the card, with an ellipsis when the text is longer than that.',
  picture: { url: NEWS_IMAGE_URL },
  link: `https://example.com/articles/${id}`,
  publishedAt: `2026-12-${String(9 + id).padStart(2, '0')}T12:00:00.000Z`,
  ...overrides,
})

const brokenImageUrl = () => `${window.location.origin}/__news-fixture__/missing-image.png`

const LONG_TITLE =
  'A very long headline that keeps going well past the width of the card so that the clamp has to cut it off with an ellipsis after the third line of text is reached on a narrow screen'
const LONG_SUMMARY = 'A long plain-text summary that also runs past the clamp. '.repeat(8).trim()

function payloadFor(name: string): unknown {
  switch (name) {
    case 'populated':
      return { data: [entry(1), entry(2), entry(3)] }
    case 'second':
      return {
        data: [
          entry(11, {
            title: 'Second source: community update',
            link: 'https://example.com/second/11',
          }),
          entry(12, {
            title: 'Second source: partner announcement',
            link: 'https://example.com/second/12',
          }),
        ],
      }
    case 'slow':
      return { data: [entry(1), entry(2)] }
    case 'empty':
      return { data: [] }
    case 'long-text':
      return { data: [entry(1, { title: LONG_TITLE, content: LONG_SUMMARY })] }
    case 'images':
      return {
        data: [
          entry(1, { title: 'Entry without an image', picture: undefined }),
          entry(2, {
            title: 'Entry with an image that fails to load',
            picture: { url: brokenImageUrl() },
          }),
          entry(3, {
            title: 'Entry with an unsafe image URL',
            picture: { url: 'javascript:alert(1)' },
          }),
        ],
      }
    case 'partial':
      return {
        data: [
          entry(1, { title: 'Complete entry' }),
          { id: 'fixture-no-title', content: 'Skipped because it has no title' },
          'not an object',
          entry(3, { title: 'Entry without a link', link: undefined }),
          entry(4, { title: 'Entry with an unsafe link', link: 'javascript:alert(1)' }),
          entry(5, {
            title: 'Entry without a summary or date',
            content: undefined,
            publishedAt: undefined,
          }),
          entry(1, { title: 'Duplicate id is dropped' }),
        ],
      }
    default:
      return { data: [] }
  }
}

const delay = (ms: number, signal?: AbortSignal | null) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms)
    signal?.addEventListener('abort', () => {
      clearTimeout(timer)
      reject(new DOMException('Aborted', 'AbortError'))
    })
  })

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

export function installNewsFeedFixture(): void {
  if (typeof window === 'undefined' || window.__newsFeedShimInstalled) return
  window.__newsFeedShimInstalled = true
  window.__newsFeedRequests = []
  const realFetch = window.fetch.bind(window)
  const failOnceSeen = new Set<string>()
  const emptyThenItemsSeen = new Set<string>()

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const raw = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    if (!raw.startsWith(NEWS_FIXTURE_ORIGIN)) return realFetch(input, init)

    const url = new URL(raw)
    window.__newsFeedRequests?.push({
      url: url.href,
      path: url.pathname,
      page: url.searchParams.get('page'),
      pageSize: url.searchParams.get('pageSize'),
      tag: url.searchParams.get('tag'),
      context: url.searchParams.get('context'),
      credentials: init?.credentials,
      hasHeaders: Boolean(init?.headers),
    })

    const name = url.pathname.replace('/feeds/', '')
    if (name === 'hang') {
      await new Promise<never>((_, reject) => {
        init?.signal?.addEventListener('abort', () =>
          reject(new DOMException('Aborted', 'AbortError')),
        )
      })
    }
    if (name === 'slow') await delay(2500, init?.signal)
    if (name === 'error') return json({ error: 'fixture failure' }, 500)
    if (name === 'malformed') return new Response('<html>not json</html>', { status: 200 })
    if (name === 'fail-once') {
      if (!failOnceSeen.has(url.pathname)) {
        failOnceSeen.add(url.pathname)
        return json({ error: 'fixture failure' }, 503)
      }
      return json(payloadFor('populated'))
    }
    if (name === 'empty-then-items') {
      if (!emptyThenItemsSeen.has(url.pathname)) {
        emptyThenItemsSeen.add(url.pathname)
        return json(payloadFor('empty'))
      }
      return json(payloadFor('populated'))
    }
    return json(payloadFor(name))
  }
}

installNewsFeedFixture()
