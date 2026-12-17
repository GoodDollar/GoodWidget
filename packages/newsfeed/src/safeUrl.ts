declare const process: { env?: { NODE_ENV?: string } } | undefined

const ALLOWED_PROTOCOLS = new Set(['http:', 'https:'])

export function toSafeHttpUrl(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.trim() === '') return undefined
  try {
    const parsed = new URL(value.trim())
    return ALLOWED_PROTOCOLS.has(parsed.protocol) ? parsed.href : undefined
  } catch {
    return undefined
  }
}

export function invokeHostCallbackSafely<Payload>(
  callbackName: string,
  callback: ((payload: Payload) => void) | undefined,
  payload: Payload,
): void {
  if (!callback) return
  try {
    callback(payload)
  } catch (error) {
    if (typeof process !== 'undefined' && process.env?.NODE_ENV !== 'production') {
      console.warn(`[Newsfeed] ${callbackName} threw; the error was contained.`, { error })
    }
  }
}
