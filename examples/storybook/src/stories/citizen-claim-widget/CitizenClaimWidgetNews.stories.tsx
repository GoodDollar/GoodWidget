import React, { useEffect, useMemo, useRef } from 'react'
import type { Meta, StoryObj } from '@storybook/react'
import {
  CitizenClaimWidget,
  createCitizenClaimWidgetCustodialExecution,
  type CitizenClaimWidgetProps,
} from '@goodwidget/citizen-claim-widget'
import {
  MockClaimExecutionWidgetStory,
  createMockClaimExecutionClientBundle,
  type CitizenClaimNewsProps,
} from '../helpers/citizenClaimWidgetStories'
import { createCustodialEip1193Provider } from '../../fixtures/custodialEip1193'
import { NEWS_FEED_URLS } from '../../fixtures/newsFeedFixtures'

type NewsState =
  | 'populated'
  | 'long-text'
  | 'empty'
  | 'empty-then-items'
  | 'unavailable'
  | 'loading'
  | 'slow'
  | 'partial'
  | 'images'
  | 'off'
  | 'invalid'

interface CitizenClaimWidgetNewsArgs {
  newsState: NewsState
  initialTab: NonNullable<CitizenClaimWidgetProps['initialTab']>
  theme: 'dark' | 'light'
}

const FEED_BY_STATE: Record<Exclude<NewsState, 'off' | 'invalid'>, string> = {
  populated: NEWS_FEED_URLS.populated,
  'long-text': NEWS_FEED_URLS.longText,
  empty: NEWS_FEED_URLS.empty,
  'empty-then-items': NEWS_FEED_URLS.emptyThenItems,
  unavailable: NEWS_FEED_URLS.error,
  loading: NEWS_FEED_URLS.hang,
  slow: NEWS_FEED_URLS.slow,
  partial: NEWS_FEED_URLS.partial,
  images: NEWS_FEED_URLS.images,
}

function recordNewsClick(payload: { id: string; url: string }) {
  if (typeof document === 'undefined') return
  const count = Number(document.body.dataset.newsItemClickCount ?? '0') + 1
  document.body.dataset.newsItemClickCount = String(count)
  document.body.dataset.newsItemLastClick = JSON.stringify(payload)
  console.info('[news] item clicked', payload)
}

function newsPropsFor(state: NewsState): CitizenClaimNewsProps {
  if (state === 'off') return {}
  if (state === 'invalid') {
    return { newsFeed: { feedUrl: 'not a url' }, onNewsItemClicked: recordNewsClick }
  }
  return {
    newsFeed: { feedUrl: FEED_BY_STATE[state], publicationLabel: 'Publication' },
    onNewsItemClicked: recordNewsClick,
  }
}

const meta: Meta<CitizenClaimWidgetNewsArgs> = {
  title: 'QA/CitizenClaimWidget/News Tab',
  component: CitizenClaimWidget,
  tags: ['autodocs', 'qa'],
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component:
          'The News tab is off unless the host passes `newsFeed`. These stories use the mocked claim execution (no RPC) and the in-page fixture feed, so the claim flow and the feed can be checked together. `newsState: off` passes no `newsFeed`; `invalid` passes an unusable config, which also hides the tab.',
      },
    },
  },
  argTypes: {
    newsState: {
      control: 'select',
      options: [
        'populated',
        'long-text',
        'empty',
        'empty-then-items',
        'unavailable',
        'loading',
        'slow',
        'partial',
        'images',
        'off',
        'invalid',
      ],
      description: 'Which fixture feed (or opt-out) the widget is given.',
    },
    initialTab: {
      control: 'radio',
      options: ['claim', 'news-feed', 'invite-rewards'],
      description: 'Tab selected on mount.',
    },
    theme: {
      control: 'radio',
      options: ['dark', 'light'],
      description: 'Passed to the widget as defaultTheme.',
    },
  },
  args: { newsState: 'populated', initialTab: 'claim', theme: 'dark' },
}
export default meta
type Story = StoryObj<CitizenClaimWidgetNewsArgs>

const render: Story['render'] = ({ newsState, initialTab, theme }) => (
  <MockClaimExecutionWidgetStory
    key={`${newsState}-${initialTab}-${theme}`}
    initialTab={initialTab}
    defaultTheme={theme}
    newsProps={newsPropsFor(newsState)}
  />
)

/** News enabled with a populated feed. Opens on the Claim tab. */
export const NewsEnabled: Story = { render }

export const NewsTabPopulated: Story = { render, args: { initialTab: 'news-feed' } }
export const NewsTabLongText: Story = {
  render,
  args: { initialTab: 'news-feed', newsState: 'long-text' },
}
export const NewsTabEmpty: Story = { render, args: { initialTab: 'news-feed', newsState: 'empty' } }
/** The feed is empty on the first request and has items on the next one. */
export const NewsTabEmptyThenItems: Story = {
  render,
  args: { initialTab: 'news-feed', newsState: 'empty-then-items' },
}
export const NewsTabUnavailable: Story = {
  render,
  args: { initialTab: 'news-feed', newsState: 'unavailable' },
}
export const NewsTabLoading: Story = {
  render,
  args: { initialTab: 'news-feed', newsState: 'loading' },
}
export const NewsTabPartialData: Story = {
  render,
  args: { initialTab: 'news-feed', newsState: 'partial' },
}
export const NewsTabMissingAndBrokenImages: Story = {
  render,
  args: { initialTab: 'news-feed', newsState: 'images' },
}

/** Claim flow while the feed is still loading (the request never answers). */
export const ClaimWhileNewsLoading: Story = { render, args: { newsState: 'loading' } }

/** Claim flow while the feed request fails. */
export const ClaimWhileNewsUnavailable: Story = { render, args: { newsState: 'unavailable' } }

/** Default: no `newsFeed`. No News tab, no placeholder and no feed request. */
export const NewsOff: Story = { render, args: { newsState: 'off' } }

/** `initialTab="news-feed"` without a feed falls back to the Claim tab. */
export const NewsOffInitialTabFallback: Story = {
  render,
  args: { newsState: 'off', initialTab: 'news-feed' },
}

/** An invalid `newsFeed` hides the tab and makes no request. */
export const NewsInvalidConfig: Story = { render, args: { newsState: 'invalid' } }

function CustomElementNewsStory({ newsState, initialTab, theme }: CitizenClaimWidgetNewsArgs) {
  const hostRef = useRef<HTMLDivElement | null>(null)
  const claimExecution = useMemo(
    () =>
      createCitizenClaimWidgetCustodialExecution({
        42220: createMockClaimExecutionClientBundle(42220, false),
        122: createMockClaimExecutionClientBundle(122, false),
      }),
    [],
  )

  useEffect(() => {
    let cancelled = false
    let element: HTMLElement | null = null
    let onClicked: ((event: Event) => void) | null = null
    const host = hostRef.current

    void (async () => {
      const { register } = await import('@goodwidget/citizen-claim-widget/register')
      const tag = await register()
      if (cancelled || !host) return
      element = document.createElement(tag)
      const widget = element as HTMLElement & Record<string, unknown>
      widget.provider = createCustodialEip1193Provider()
      widget.environment = 'development'
      widget.chainId = 42220
      widget.claimExecution = claimExecution
      widget.initialTab = initialTab
      widget.defaultTheme = theme
      const news = newsPropsFor(newsState)
      if (news.newsFeed) widget.newsFeed = news.newsFeed
      onClicked = (event) =>
        recordNewsClick((event as CustomEvent<{ id: string; url: string }>).detail)
      element.addEventListener('news-item-clicked', onClicked)
      host.appendChild(element)
    })()

    return () => {
      cancelled = true
      if (element && onClicked) element.removeEventListener('news-item-clicked', onClicked)
      element?.remove()
    }
  }, [claimExecution, initialTab, newsState, theme])

  return <div ref={hostRef} data-testid="CitizenClaimWidget-custom-element-host" />
}

/**
 * Same opt-in through the custom element: set `newsFeed` as a property and listen for
 * `news-item-clicked` (detail `{ id, url }`).
 */
export const CustomElement: Story = {
  render: (args) => (
    <CustomElementNewsStory key={`${args.newsState}-${args.initialTab}-${args.theme}`} {...args} />
  ),
  args: { initialTab: 'news-feed' },
}
