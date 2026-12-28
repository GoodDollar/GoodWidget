import assert from 'node:assert/strict'
import test from 'node:test'

import { clearNewsCache, loadNewsCached, peekCachedNews } from './cache.ts'
import { buildFeedUrl, fetchNewsfeed, loadWithTimeout } from './fetchNewsfeed.ts'
import { normalizeNewsItems } from './normalize.ts'
import { invokeHostCallbackSafely, toSafeHttpUrl } from './safeUrl.ts'
import { getSourceKey, isNewsfeedConfigValid } from './source.ts'
import { NewsfeedError } from './types.ts'

const never = new AbortController().signal

test('toSafeHttpUrl only accepts http and https', () => {
  assert.equal(toSafeHttpUrl('https://example.com/a'), 'https://example.com/a')
  assert.equal(toSafeHttpUrl('http://example.com'), 'http://example.com/')
  assert.equal(toSafeHttpUrl('javascript:alert(1)'), undefined)
  assert.equal(toSafeHttpUrl('data:image/png;base64,AAAA'), undefined)
  assert.equal(toSafeHttpUrl('/relative'), undefined)
  assert.equal(toSafeHttpUrl(''), undefined)
  assert.equal(toSafeHttpUrl(42), undefined)
})

test('invokeHostCallbackSafely contains callback errors', () => {
  const received: unknown[] = []
  invokeHostCallbackSafely('cb', (payload: { id: string }) => received.push(payload), { id: '1' })
  assert.deepEqual(received, [{ id: '1' }])
  const warn = console.warn
  console.warn = () => {}
  try {
    assert.doesNotThrow(() =>
      invokeHostCallbackSafely(
        'cb',
        () => {
          throw new Error('boom')
        },
        { id: '1' },
      ),
    )
  } finally {
    console.warn = warn
  }
  assert.doesNotThrow(() => invokeHostCallbackSafely('cb', undefined, { id: '1' }))
})

test('normalizeNewsItems maps valid entries and drops unusable ones', () => {
  const items = normalizeNewsItems([
    {
      id: 'a',
      title: '  First   headline ',
      content: 'Body\n text',
      link: 'https://example.com/a',
      picture: { url: 'https://cdn.example.com/a.png' },
      publishedAt: '2026-12-10T12:00:00.000Z',
    },
    { id: 7, title: 'Numeric id' },
    { id: 'a', title: 'Duplicate id' },
    { id: 'no-title' },
    { title: 'No id' },
    null,
    'text',
    {
      id: 'unsafe',
      title: 'Unsafe',
      link: 'javascript:alert(1)',
      picture: { url: 'data:image/png;base64,AAAA' },
      publishedAt: 'nope',
    },
  ])
  assert.deepEqual(
    items.map((item) => item.id),
    ['a', '7', 'unsafe'],
  )
  assert.equal(items[0].title, 'First headline')
  assert.equal(items[0].summary, 'Body text')
  assert.equal(items[0].imageUrl, 'https://cdn.example.com/a.png')
  assert.equal(items[0].link, 'https://example.com/a')
  assert.equal(items[0].publishedAt, '2026-12-10T12:00:00.000Z')
  assert.equal(items[1].link, undefined)
  assert.equal(items[2].link, undefined)
  assert.equal(items[2].imageUrl, undefined)
  assert.equal(items[2].publishedAt, undefined)
})

test('normalizeNewsItems returns [] for non-arrays', () => {
  assert.deepEqual(normalizeNewsItems(undefined), [])
  assert.deepEqual(normalizeNewsItems({ data: [] }), [])
})

test('isNewsfeedConfigValid validates configs and adapters', () => {
  assert.equal(isNewsfeedConfigValid({ feedUrl: 'https://feed.example.com/posts' }), true)
  assert.equal(
    isNewsfeedConfigValid({
      feedUrl: 'https://feed.example.com',
      tag: 't',
      context: 'c',
      pageSize: 5,
    }),
    true,
  )
  assert.equal(isNewsfeedConfigValid({ feedUrl: 'javascript:alert(1)' }), false)
  assert.equal(isNewsfeedConfigValid({ feedUrl: '' }), false)
  assert.equal(isNewsfeedConfigValid({}), false)
  assert.equal(isNewsfeedConfigValid(null), false)
  assert.equal(isNewsfeedConfigValid('https://feed.example.com'), false)
  assert.equal(isNewsfeedConfigValid({ feedUrl: 'https://feed.example.com', pageSize: 0 }), false)
  assert.equal(isNewsfeedConfigValid({ feedUrl: 'https://feed.example.com', tag: 1 }), false)
  assert.equal(isNewsfeedConfigValid({ sourceId: 'fixtures', load: async () => [] }), true)
  assert.equal(isNewsfeedConfigValid({ sourceId: '', load: async () => [] }), false)
  assert.equal(
    isNewsfeedConfigValid({
      sourceId: 'fixtures',
      publicationLabel: 'GoodDollar',
      load: async () => [],
    }),
    true,
  )
  assert.equal(
    isNewsfeedConfigValid({ sourceId: 'fixtures', publicationLabel: 1, load: async () => [] }),
    false,
  )
})

test('getSourceKey separates feeds that differ by endpoint, tag, context or page size', () => {
  const base = { feedUrl: 'https://feed.example.com/posts' }
  const keys = new Set([
    getSourceKey(base),
    getSourceKey({ ...base, tag: 'a' }),
    getSourceKey({ ...base, context: 'a' }),
    getSourceKey({ ...base, pageSize: 5 }),
    getSourceKey({ feedUrl: 'https://other.example.com/posts' }),
  ])
  assert.equal(keys.size, 5)
  assert.equal(getSourceKey(base), getSourceKey({ ...base }))
})

test('buildFeedUrl encodes page, pageSize, tag and context', () => {
  const url = new URL(
    buildFeedUrl(
      { feedUrl: 'https://feed.example.com/posts?x=1', tag: 'a b', context: 'c&d' },
      0,
      20,
    ),
  )
  assert.equal(url.searchParams.get('x'), '1')
  assert.equal(url.searchParams.get('page'), '0')
  assert.equal(url.searchParams.get('pageSize'), '20')
  assert.equal(url.searchParams.get('tag'), 'a b')
  assert.equal(url.searchParams.get('context'), 'c&d')
  const bare = new URL(buildFeedUrl({ feedUrl: 'https://feed.example.com/posts' }, 0, 20))
  assert.equal(bare.searchParams.has('tag'), false)
  assert.equal(bare.searchParams.has('context'), false)
})

test('a padded feedUrl accepted by validation is fetched with the trimmed URL', async () => {
  const padded = { feedUrl: '\u00a0 https://feed.example.com/posts \u00a0' }
  assert.equal(isNewsfeedConfigValid(padded), true)
  assert.equal(buildFeedUrl(padded, 0, 20), 'https://feed.example.com/posts?page=0&pageSize=20')
  const calls: string[] = []
  await withFetch(
    (async (url: string) => {
      calls.push(url)
      return new Response(JSON.stringify({ data: [] }), { status: 200 })
    }) as unknown as typeof fetch,
    () => fetchNewsfeed(padded, { page: 0, pageSize: 20, signal: new AbortController().signal }),
  )
  assert.deepEqual(calls, ['https://feed.example.com/posts?page=0&pageSize=20'])
})

async function withFetch<T>(impl: typeof fetch, run: () => Promise<T>): Promise<T> {
  const original = globalThis.fetch
  globalThis.fetch = impl
  try {
    return await run()
  } finally {
    globalThis.fetch = original
  }
}

const params = () => ({ page: 0, pageSize: 20, signal: never })
const config = { feedUrl: 'https://feed.example.com/posts' }

test('fetchNewsfeed returns the data array of an OK response', async () => {
  const calls: Array<[string, RequestInit | undefined]> = []
  const data = await withFetch(
    (async (url: string, init?: RequestInit) => {
      calls.push([url, init])
      return new Response(JSON.stringify({ data: [{ id: '1' }] }), { status: 200 })
    }) as unknown as typeof fetch,
    () => fetchNewsfeed(config, params()),
  )
  assert.deepEqual(data, [{ id: '1' }])
  assert.equal(calls[0][1]?.credentials, 'omit')
  assert.equal(calls[0][1]?.headers, undefined)
})

test('fetchNewsfeed maps failures to NewsfeedError kinds', async () => {
  const kindOf = async (impl: typeof fetch) => {
    try {
      await withFetch(impl, () => fetchNewsfeed(config, params()))
    } catch (error) {
      return error instanceof NewsfeedError ? error.kind : 'other'
    }
    return 'none'
  }
  assert.equal(
    await kindOf((async () => new Response('x', { status: 500 })) as unknown as typeof fetch),
    'http',
  )
  assert.equal(
    await kindOf(
      (async () => new Response('not json', { status: 200 })) as unknown as typeof fetch,
    ),
    'malformed',
  )
  assert.equal(
    await kindOf((async () => new Response('{}', { status: 200 })) as unknown as typeof fetch),
    'malformed',
  )
  assert.equal(
    await kindOf((async () => {
      throw new TypeError('Failed to fetch')
    }) as unknown as typeof fetch),
    'network',
  )
})

test('fetchNewsfeed rethrows when the caller aborts', async () => {
  const controller = new AbortController()
  const pending = withFetch(
    ((_url: string, init?: RequestInit) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () =>
          reject(new DOMException('Aborted', 'AbortError')),
        )
      })) as unknown as typeof fetch,
    () => fetchNewsfeed(config, { page: 0, pageSize: 20, signal: controller.signal }),
  )
  controller.abort()
  await assert.rejects(pending, (error: Error) => error.name === 'AbortError')
})

test('loadNewsCached shares one request, caches successes and never caches failures', async () => {
  clearNewsCache()
  let calls = 0
  const load = async () => {
    calls += 1
    return [{ id: '1', title: 'One' }]
  }
  const [first, second] = await Promise.all([
    loadNewsCached('k', load, { signal: never }),
    loadNewsCached('k', load, { signal: never }),
  ])
  assert.equal(calls, 1)
  assert.deepEqual(first, second)
  assert.equal(peekCachedNews('k')?.length, 1)
  await loadNewsCached('k', load, { signal: never })
  assert.equal(calls, 1)
  await loadNewsCached('k', load, { signal: never, bypass: true })
  assert.equal(calls, 2)

  let failures = 0
  const fail = async () => {
    failures += 1
    throw new NewsfeedError('http', 'nope')
  }
  await assert.rejects(loadNewsCached('bad', fail, { signal: never }))
  assert.equal(peekCachedNews('bad'), undefined)
  await assert.rejects(loadNewsCached('bad', fail, { signal: never }))
  assert.equal(failures, 2)
})

test('loadNewsCached aborts the shared request only when every caller has aborted', async () => {
  clearNewsCache()
  let requestSignal: AbortSignal | undefined
  const load = (signal: AbortSignal) => {
    requestSignal = signal
    return new Promise<unknown[]>(() => {})
  }
  const a = new AbortController()
  const b = new AbortController()
  const first = loadNewsCached('shared', load, { signal: a.signal })
  const second = loadNewsCached('shared', load, { signal: b.signal })
  a.abort()
  await assert.rejects(first, (error: Error) => error.name === 'AbortError')
  assert.equal(requestSignal?.aborted, false)
  b.abort()
  await assert.rejects(second, (error: Error) => error.name === 'AbortError')
  assert.equal(requestSignal?.aborted, true)
})

test('loadNewsCached turns a throwing adapter into a rejection', async () => {
  clearNewsCache()
  await assert.rejects(
    loadNewsCached(
      'sync',
      () => {
        throw new Error('sync failure')
      },
      { signal: never },
    ),
  )
})

test('loadNewsCached does not cache empty results but still shares the request', async () => {
  clearNewsCache()
  let calls = 0
  let release: () => void = () => {}
  const gate = new Promise<void>((resolve) => (release = resolve))
  const load = async () => {
    calls += 1
    await gate
    return calls === 1 ? [] : [{ id: '1', title: 'One' }]
  }
  const pending = [
    loadNewsCached('empty', load, { signal: never }),
    loadNewsCached('empty', load, { signal: never }),
  ]
  release()
  const [first, second] = await Promise.all(pending)
  assert.equal(calls, 1)
  assert.deepEqual([first, second], [[], []])
  assert.equal(peekCachedNews('empty'), undefined)

  const later = await loadNewsCached('empty', load, { signal: never })
  assert.equal(calls, 2)
  assert.equal(later.length, 1)
  assert.equal(peekCachedNews('empty')?.length, 1)
})

test('loadWithTimeout passes results through and clears its timer', async () => {
  const entries = await loadWithTimeout(async () => [{ id: '1' }], never, 20)
  assert.deepEqual(entries, [{ id: '1' }])
  await assert.rejects(
    loadWithTimeout(
      async () => {
        throw new NewsfeedError('http', 'nope')
      },
      never,
      20,
    ),
    (error: unknown) => error instanceof NewsfeedError && error.kind === 'http',
  )
})

test('loadWithTimeout times out an adapter that never settles and aborts its signal', async () => {
  let adapterSignal: AbortSignal | undefined
  await assert.rejects(
    loadWithTimeout(
      (signal) => {
        adapterSignal = signal
        return new Promise<unknown[]>(() => {})
      },
      never,
      20,
    ),
    (error: unknown) => error instanceof NewsfeedError && error.kind === 'timeout',
  )
  assert.equal(adapterSignal?.aborted, true)
})

test('loadWithTimeout rejects with an AbortError only when the caller aborts', async () => {
  const caller = new AbortController()
  let adapterSignal: AbortSignal | undefined
  const pending = loadWithTimeout(
    (signal) => {
      adapterSignal = signal
      return new Promise<unknown[]>(() => {})
    },
    caller.signal,
    1000,
  )
  caller.abort()
  await assert.rejects(pending, (error: unknown) => (error as Error).name === 'AbortError')
  assert.equal(adapterSignal?.aborted, true)
  await assert.rejects(
    loadWithTimeout(() => new Promise<unknown[]>(() => {}), caller.signal, 1000),
    (error: unknown) => (error as Error).name === 'AbortError',
  )
})
