# @goodwidget/newsfeed

A feed-backed news list for GoodWidget widgets. It renders `NewsCard`, loading, empty and unavailable states from `@goodwidget/ui`. It must be rendered inside `GoodWidgetProvider`.

```tsx
import { Newsfeed, isNewsfeedConfigValid } from '@goodwidget/newsfeed'

const source = { feedUrl: 'https://feed.example.com/posts', tag: 'ubi', publicationLabel: 'GoodDollar' }

if (isNewsfeedConfigValid(source)) {
  return <Newsfeed source={source} onItemClick={({ id, url }) => track(id, url)} />
}
```

## Source

- `NewsfeedConfig`: `{ feedUrl, tag?, context?, pageSize? (20), publicationLabel? }`. The request is `GET <feedUrl>?page=0&pageSize=<n>[&tag=][&context=]` with no custom headers and no credentials. The response is `{ data: [...] }`.
- `NewsfeedAdapter`: `{ sourceId, publicationLabel?, load({ page, pageSize, signal }): Promise<unknown[]> }`, where `load` resolves to the entries of the `data` array. `publicationLabel` works as for `NewsfeedConfig`. An adapter load has the same 15-second timeout as a URL feed: on timeout the `signal` is aborted and the widget shows "News is unavailable", even if `load` ignores the signal. A rejection (including an `AbortError` the widget did not cause) shows the same state.

## Behavior

- Entries need an `id` and a `title`. The first entry wins on a duplicate `id`. `content` becomes the summary. `link` and `picture.url` are used only when they are http(s) URLs. An invalid `publishedAt` is dropped.
- The first page is cached per source for the page session. Empty results are not cached, so an empty feed is requested again the next time the widget mounts. Several `<Newsfeed>` instances with the same source share one request. Different `feedUrl`, `tag`, `context` or `pageSize` values are cached separately.
- A failed or malformed response shows "News is unavailable". Retry bypasses the cache. Failures are never cached.
- No pagination UI. Only page 0 is loaded.
- `onItemClick` is called with `{ id, url }` when a card's link is pressed. Errors it throws are contained.
