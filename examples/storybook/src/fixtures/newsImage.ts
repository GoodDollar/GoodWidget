// Bundled raster (above Vite's inline limit) so it resolves to an absolute http(s) URL in Storybook.
export const NEWS_IMAGE_URL = new URL('./news-fixture.png', import.meta.url).href
