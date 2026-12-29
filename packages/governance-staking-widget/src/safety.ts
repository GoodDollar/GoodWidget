import { FUSE_DEFAULT_RPC_URLS, FUSE_EXPLORER_URL } from './network.ts'

const EIP1193_USER_REJECTED = 4001
const EIP1193_UNAUTHORIZED = 4100
const EIP1193_UNKNOWN_CHAIN = 4902
const MAX_ERROR_CAUSE_DEPTH = 5
const TRANSACTION_HASH_PATTERN = /^0x[0-9a-fA-F]{64}$/
const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]'])

export const TRANSACTION_ERROR_MESSAGES = {
  rejected: 'You rejected the request in your wallet.',
  unauthorized:
    'Your wallet has not allowed this site to use this account on Fuse. Reconnect your wallet with Fuse allowed, then try again.',
  wrongChain: 'Switch your wallet to Fuse and try again.',
  insufficientGas: 'Your wallet does not have enough FUSE to pay the network fee.',
  insufficientBalance: 'Your wallet no longer holds enough G$ for this amount.',
  reverted: 'The transaction was reverted on Fuse.',
  replaced: 'The transaction was cancelled or replaced in your wallet.',
  timeout: 'Fuse has not confirmed the transaction yet. Check the explorer before trying again.',
  unknown: 'The transaction could not be completed. Try again.',
} as const

export const NETWORK_SWITCH_MESSAGES = {
  rejected: 'You declined the switch to Fuse in your wallet.',
  failed:
    'Your wallet could not switch to Fuse. Add the Fuse network in your wallet and try again.',
} as const

export const CONNECT_MESSAGES = {
  rejected: 'You declined the connection in your wallet.',
  failed: 'No wallet could be reached. Open or install a wallet and try again.',
} as const

export type TransactionErrorMessage =
  (typeof TRANSACTION_ERROR_MESSAGES)[keyof typeof TRANSACTION_ERROR_MESSAGES]

const RECEIPT_TIMEOUT_ERROR = 'WaitForTransactionReceiptTimeoutError'

const ERROR_NAME_MESSAGES: Record<string, TransactionErrorMessage> = {
  UserRejectedRequestError: TRANSACTION_ERROR_MESSAGES.rejected,
  UnauthorizedProviderError: TRANSACTION_ERROR_MESSAGES.unauthorized,
  ChainMismatchError: TRANSACTION_ERROR_MESSAGES.wrongChain,
  InsufficientFundsError: TRANSACTION_ERROR_MESSAGES.insufficientGas,
  InsufficientBalanceError: TRANSACTION_ERROR_MESSAGES.insufficientBalance,
  ContractFunctionRevertedError: TRANSACTION_ERROR_MESSAGES.reverted,
  TransactionRevertedError: TRANSACTION_ERROR_MESSAGES.reverted,
  TransactionReplacedError: TRANSACTION_ERROR_MESSAGES.replaced,
  [RECEIPT_TIMEOUT_ERROR]: TRANSACTION_ERROR_MESSAGES.timeout,
}

export class TransactionRevertedError extends Error {
  override name = 'TransactionRevertedError'
}

export class InsufficientBalanceError extends Error {
  override name = 'InsufficientBalanceError'
}

export class TransactionReplacedError extends Error {
  override name = 'TransactionReplacedError'
}

export function isReceiptTimeout(error: unknown): boolean {
  return error instanceof Error && error.name === RECEIPT_TIMEOUT_ERROR
}

export function describeTransactionError(error: unknown): TransactionErrorMessage {
  let current: unknown = error
  for (let depth = 0; depth < MAX_ERROR_CAUSE_DEPTH; depth += 1) {
    if (!current || typeof current !== 'object') break
    const { code, name, cause } = current as { code?: unknown; name?: unknown; cause?: unknown }
    if (code === EIP1193_USER_REJECTED) return TRANSACTION_ERROR_MESSAGES.rejected
    if (code === EIP1193_UNAUTHORIZED) return TRANSACTION_ERROR_MESSAGES.unauthorized
    if (typeof name === 'string' && Object.hasOwn(ERROR_NAME_MESSAGES, name)) {
      return ERROR_NAME_MESSAGES[name]
    }
    current = cause
  }
  return TRANSACTION_ERROR_MESSAGES.unknown
}

function hasErrorCode(error: unknown, code: number): boolean {
  let current: unknown = error
  for (let depth = 0; depth < MAX_ERROR_CAUSE_DEPTH; depth += 1) {
    if (!current || typeof current !== 'object') return false
    const {
      code: currentCode,
      cause,
      data,
    } = current as {
      code?: unknown
      cause?: unknown
      data?: unknown
    }
    if (currentCode === code) return true
    current =
      cause ??
      (data && typeof data === 'object'
        ? (data as { originalError?: unknown }).originalError
        : undefined)
  }
  return false
}

export function isUnknownChainError(error: unknown): boolean {
  return hasErrorCode(error, EIP1193_UNKNOWN_CHAIN)
}

export function describeNetworkSwitchError(error: unknown): string {
  return hasErrorCode(error, EIP1193_USER_REJECTED)
    ? NETWORK_SWITCH_MESSAGES.rejected
    : NETWORK_SWITCH_MESSAGES.failed
}

export function describeConnectError(error: unknown): string {
  return hasErrorCode(error, EIP1193_USER_REJECTED)
    ? CONNECT_MESSAGES.rejected
    : CONNECT_MESSAGES.failed
}

export function resolveRpcUrls(rpcUrl: string | undefined): readonly string[] {
  if (rpcUrl === undefined) return FUSE_DEFAULT_RPC_URLS

  let parsed: URL
  try {
    parsed = new URL(rpcUrl)
  } catch {
    return FUSE_DEFAULT_RPC_URLS
  }

  const isSecure = parsed.protocol === 'https:'
  const isLoopback = parsed.protocol === 'http:' && LOOPBACK_HOSTS.has(parsed.hostname)
  if (!isSecure && !isLoopback) return FUSE_DEFAULT_RPC_URLS
  if (parsed.username || parsed.password) return FUSE_DEFAULT_RPC_URLS

  return [parsed.toString()]
}

export function explorerTransactionUrl(hash: string | null): string | null {
  if (!hash || !TRANSACTION_HASH_PATTERN.test(hash)) return null
  return `${FUSE_EXPLORER_URL}/tx/${hash}`
}

export function notifyHost<Payload>(
  callback: ((payload: Payload) => void) | undefined,
  payload: Payload,
): void {
  if (!callback) return
  try {
    callback(payload)
  } catch {
    return
  }
}
