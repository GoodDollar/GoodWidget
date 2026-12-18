import React, { useState, type ComponentProps } from 'react'
import type { Decorator, Meta, StoryObj } from '@storybook/react'
import { GoodWidgetProvider } from '@goodwidget/core'
import {
  Newsfeed,
  type NewsfeedAdapter,
  type NewsfeedConfig,
  type NewsItemClickPayload,
} from '@goodwidget/newsfeed'
import { Button, YStack } from '@goodwidget/ui'
import { NEWS_FEED_URLS, NEWS_FIXTURE_ORIGIN } from '../../fixtures/newsFeedFixtures'

type NewsfeedStoryArgs = ComponentProps<typeof Newsfeed> & { theme?: 'dark' | 'light' }

const withThemeControl: Decorator<NewsfeedStoryArgs> = (Story, { args }) => (
  <GoodWidgetProvider key={args.theme ?? 'dark'} defaultTheme={args.theme ?? 'dark'}>
    <YStack padding="$4">
      <Story />
    </YStack>
  </GoodWidgetProvider>
)

const meta: Meta<NewsfeedStoryArgs> = {
  title: 'QA/Newsfeed/Fixtures',
  component: Newsfeed,
  tags: ['autodocs', 'qa'],
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component:
          'Standalone `@goodwidget/newsfeed` fixtures. Every story reads from an in-page fixture feed (`fixtures/newsFeedFixtures.ts`), so no network is needed and nothing here imports Citizen Claim or GoodWallet.',
      },
    },
  },
  argTypes: {
    theme: {
      control: 'radio',
      options: ['dark', 'light'],
      description: 'Passed to the provider as defaultTheme.',
    },
  },
  args: { theme: 'dark' },
  decorators: [withThemeControl],
}
export default meta
type Story = StoryObj<NewsfeedStoryArgs>

const source = (feedUrl: string, extra: Partial<NewsfeedConfig> = {}): NewsfeedConfig => ({
  feedUrl,
  publicationLabel: 'Publication',
  ...extra,
})

export const Populated: Story = {
  args: {
    source: source(NEWS_FEED_URLS.populated, { tag: 'fixture-tag', context: 'fixture-context' }),
  },
}

export const NoPublicationLabel: Story = {
  args: { source: { feedUrl: NEWS_FEED_URLS.populated } },
}

export const Loading: Story = {
  args: { source: source(NEWS_FEED_URLS.hang) },
}

export const Empty: Story = {
  args: { source: source(NEWS_FEED_URLS.empty) },
}

export const Unavailable: Story = {
  args: { source: source(NEWS_FEED_URLS.error) },
}

export const MalformedResponse: Story = {
  args: { source: source(NEWS_FEED_URLS.malformed) },
}

/** First request fails with a 503. Retry succeeds. */
export const UnavailableThenRetry: Story = {
  args: { source: source(NEWS_FEED_URLS.failOnce) },
}

export const LongText: Story = {
  args: { source: source(NEWS_FEED_URLS.longText) },
}

export const MissingAndBrokenImages: Story = {
  args: { source: source(NEWS_FEED_URLS.images) },
}

export const PartialData: Story = {
  args: { source: source(NEWS_FEED_URLS.partial) },
}

function ClickLogStory() {
  const [log, setLog] = useState<NewsItemClickPayload[]>([])
  return (
    <YStack gap="$4" width="100%">
      <Newsfeed
        source={source(NEWS_FEED_URLS.populated)}
        onItemClick={(payload) => setLog((l) => [...l, payload])}
      />
      <pre data-testid="news-click-log" style={{ margin: 0, fontSize: 12 }}>
        {JSON.stringify(log)}
      </pre>
    </YStack>
  )
}

/** The host callback receives `{ id, url }` once per activation of the article link. */
export const ClickCallback: Story = {
  render: () => <ClickLogStory />,
}

function Labeled({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div data-testid={label} style={{ width: '100%' }}>
      <p style={{ fontWeight: 600, margin: '0 0 8px' }}>{label}</p>
      {children}
    </div>
  )
}

/** Two different sources on one page. Their results are not shared. */
export const TwoSources: Story = {
  render: () => (
    <YStack gap="$6" width="100%">
      <Labeled label="feed-a">
        <Newsfeed
          source={source(NEWS_FEED_URLS.populated, { publicationLabel: 'Source A' })}
          testID="NewsfeedA"
        />
      </Labeled>
      <Labeled label="feed-b">
        <Newsfeed
          source={source(NEWS_FEED_URLS.second, { publicationLabel: 'Source B' })}
          testID="NewsfeedB"
        />
      </Labeled>
    </YStack>
  ),
}

/** The same source mounted twice shares one request. */
export const SameSourceTwice: Story = {
  render: () => (
    <YStack gap="$6" width="100%">
      <Labeled label="feed-a">
        <Newsfeed source={source(NEWS_FEED_URLS.populated)} testID="NewsfeedA" />
      </Labeled>
      <Labeled label="feed-b">
        <Newsfeed source={source(NEWS_FEED_URLS.populated)} testID="NewsfeedB" />
      </Labeled>
    </YStack>
  ),
}

function SwitchSourceStory() {
  const [useSecond, setUseSecond] = useState(false)
  return (
    <YStack gap="$4" width="100%">
      <Button onPress={() => setUseSecond((v) => !v)}>
        {useSecond ? 'Use first source' : 'Use second source'}
      </Button>
      <Newsfeed source={source(useSecond ? NEWS_FEED_URLS.second : NEWS_FEED_URLS.populated)} />
    </YStack>
  )
}

/** Changing the `source` prop reloads the feed. */
export const SwitchingSource: Story = {
  render: () => <SwitchSourceStory />,
}

declare global {
  interface Window {
    __newsAdapterAborted?: boolean
  }
}

const fixtureEntries = async (signal: AbortSignal) => {
  const response = await fetch(NEWS_FEED_URLS.populated, { signal })
  return ((await response.json()) as { data: unknown[] }).data
}

const adapters = {
  labelled: {
    sourceId: `${NEWS_FIXTURE_ORIGIN}/adapter/labelled`,
    publicationLabel: 'Adapter label',
    load: ({ signal }) => fixtureEntries(signal),
  },
  unlabelled: {
    sourceId: `${NEWS_FIXTURE_ORIGIN}/adapter/unlabelled`,
    load: ({ signal }) => fixtureEntries(signal),
  },
  abortError: {
    sourceId: `${NEWS_FIXTURE_ORIGIN}/adapter/abort-error`,
    load: () => Promise.reject(new DOMException('The operation was aborted', 'AbortError')),
  },
  neverSettles: {
    sourceId: `${NEWS_FIXTURE_ORIGIN}/adapter/never-settles`,
    load: () => new Promise<unknown[]>(() => {}),
  },
  observesSignal: {
    sourceId: `${NEWS_FIXTURE_ORIGIN}/adapter/observes-signal`,
    load: ({ signal }) =>
      new Promise<unknown[]>((_, reject) => {
        signal.addEventListener('abort', () => {
          window.__newsAdapterAborted = true
          reject(new DOMException('Aborted', 'AbortError'))
        })
      }),
  },
} satisfies Record<string, NewsfeedAdapter>

/** An adapter with `publicationLabel` shows the badge on every card. */
export const AdapterWithLabel: Story = { args: { source: adapters.labelled } }

/** An adapter without `publicationLabel` shows no badge. */
export const AdapterWithoutLabel: Story = { args: { source: adapters.unlabelled } }

/** The adapter rejects with an AbortError the widget did not cause. It must not load forever. */
export const AdapterRejectsAbortError: Story = { args: { source: adapters.abortError } }

/** The adapter never settles and ignores the signal. After 15 seconds the widget gives up. */
export const AdapterNeverSettles: Story = { args: { source: adapters.neverSettles } }

function UnmountStory() {
  const [mounted, setMounted] = useState(true)
  return (
    <YStack gap="$4" width="100%">
      <Button onPress={() => setMounted(false)}>Unmount</Button>
      {mounted ? <Newsfeed source={adapters.observesSignal} /> : null}
    </YStack>
  )
}

/** Unmounting while the adapter is loading aborts its signal and shows no error. */
export const AdapterUnmountedWhileLoading: Story = {
  render: () => <UnmountStory />,
}
