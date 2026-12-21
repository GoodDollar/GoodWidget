// Canonical URLs reported to analytics instead of the live location. The live URL can carry
// wallet-related deep-link values (signerAddress, operatorSignature), which must never leave the
// browser, so only these two fixed values are ever sent.
const REGULAR_PAGE_URL = 'https://aicredits.gooddollar.org/'
const ANTSEED_PAGE_URL = 'https://aicredits.gooddollar.org/?source=antseed'

const GOOGLE_TAG_MANAGER_SCRIPT_URL = 'https://www.googletagmanager.com/gtm.js'

// Guards against a second initialization within the same page load.
let hasInitializedAnalytics = false

interface AnalyticsReadyEvent {
  event: 'ai_credits_analytics_ready'
  ai_credits_page_url: string
  ai_credits_referrer: string
}

// Reduces the referrer to its origin, or '' when absent, opaque (serialized as 'null'), or invalid.
function normalizeReferrerOrigin(referrer: string): string {
  if (!referrer) return ''
  try {
    const origin = new URL(referrer).origin
    return origin === 'null' ? '' : origin
  } catch {
    return ''
  }
}

// Builds the event the Tag Manager draft listens for. The page URL is one of two fixed values
// chosen by the `source` query param; the referrer is reduced to its origin.
function buildAnalyticsReadyEvent(search: string, referrer: string): AnalyticsReadyEvent {
  const isAntseed = new URLSearchParams(search).get('source') === 'antseed'

  return {
    event: 'ai_credits_analytics_ready',
    ai_credits_page_url: isAntseed ? ANTSEED_PAGE_URL : REGULAR_PAGE_URL,
    ai_credits_referrer: normalizeReferrerOrigin(referrer),
  }
}

// Loads the Tag Manager container without sending a Referer header, so the full page URL
// is not disclosed through the script request itself.
function appendGoogleTagManagerScript(containerId: string) {
  const scriptUrl = new URL(GOOGLE_TAG_MANAGER_SCRIPT_URL)
  scriptUrl.searchParams.set('id', containerId)

  const scriptElement = document.createElement('script')
  scriptElement.async = true
  scriptElement.referrerPolicy = 'no-referrer'
  scriptElement.src = scriptUrl.toString()
  document.head.appendChild(scriptElement)
}

/**
 * Sets up page-view analytics for the AI Credits app, once per page load.
 *
 * The dataLayer is initialized and the `ai_credits_analytics_ready` event is queued BEFORE the
 * Tag Manager script loads, so the container can read it as soon as it starts. Does nothing when
 * no container id is configured, which keeps tracking off for deployments that have not opted in.
 */
export function initializeAiCreditsAnalytics(containerId: string | undefined) {
  if (!containerId || hasInitializedAnalytics) return
  hasInitializedAnalytics = true

  const dataLayer = window.dataLayer ?? []
  window.dataLayer = dataLayer

  // Google's gtag snippet pushes the `arguments` object itself; pushing the rest array instead
  // would not be recognized as a gtag command. The rest parameter only types the call sites.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  function gtag(...gtagCommandArguments: unknown[]) {
    dataLayer.push(arguments)
  }
  gtag('js', new Date())

  dataLayer.push(buildAnalyticsReadyEvent(window.location.search, document.referrer))

  appendGoogleTagManagerScript(containerId)
}
