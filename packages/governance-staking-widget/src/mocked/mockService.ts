import type { RawLog } from '../history.ts'
import type {
  GovPosition,
  GovPositionRead,
  GovReceipt,
  GovStakingService,
  GovTxContext,
} from '../widgetRuntimeContract'
import {
  FIXTURE_ACCOUNT,
  FIXTURE_FIRST_BLOCK,
  FIXTURE_POSITION,
  fixtureHistoryLogs,
  fixtureTimestamp,
  makeHashFor,
  makeLog,
} from './fixtures.ts'

type Mode = 'ok' | 'error' | 'loading'
type TxKind = 'withdraw' | 'claim' | 'approve' | 'stake'

export interface MockServiceOptions {
  account?: string
  position?: Partial<GovPosition>
  historyLogs?: RawLog[]
  positionMode?: Mode
  historyMode?: Mode
  /**
   * `manual` leaves every wallet prompt and receipt pending until a test releases it
   * through `controls`; `auto` confirms and mines after `autoDelayMs`.
   */
  txMode?: 'auto' | 'manual'
  autoDelayMs?: number
}

export interface MockTxCall {
  kind: TxKind
  amount: string | null
  hash: string | null
}

interface Deferred<T> {
  promise: Promise<T>
  resolve: (value: T) => void
  reject: (reason: unknown) => void
}

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

function userRejection(): Error {
  return Object.assign(new Error('User rejected the request.'), { code: 4001 })
}

export interface MockServiceControls {
  /** Calls made to the writers, in order. */
  calls(): MockTxCall[]
  /** Number of wallet prompts currently open. */
  openPrompts(): number
  /** Number of transactions waiting for a receipt. */
  openReceipts(): number
  /** Wallet prompt: approve the oldest open request, returning its hash. */
  confirm(): void
  /** Wallet prompt: decline the oldest open request. */
  reject(): void
  /** Wallet prompt: fail the oldest open request with a non-rejection error. */
  failSend(): void
  /** Receipt: mine the oldest pending transaction successfully. */
  mine(): void
  /** Receipt: the oldest pending transaction reverts on chain. */
  revert(): void
  /** Receipt: one receipt check fails with an RPC error; the transaction stays pending. */
  failReceipt(): void
  /** Receipt: one receipt check times out (as viem does after 180 s); the transaction stays pending. */
  timeoutReceipt(): void
  /** Receipt: the wallet replaced the oldest pending transaction (sped up, cancelled or swapped). */
  replace(reason: 'repriced' | 'cancelled' | 'replaced'): void
  /** Withhold new logs from History until `releaseLogs`, as a lagging RPC would. */
  lagLogs(lag: boolean): void
  releaseLogs(): void
  /** Changes the on-chain position, as another device or accruing rewards would. */
  setPosition(position: Partial<GovPosition>): void
  /** Serve the position as of now (an older block) until `releasePosition`, as a lagging RPC would. */
  lagPosition(lag: boolean): void
  releasePosition(): void
  setPositionMode(mode: Mode): void
  setHistoryMode(mode: Mode): void
  setHistoryLogs(logs: RawLog[]): void
  /** While on, the first block of every timestamp batch fails to read (left out of the result). */
  failFirstTimestamp(on: boolean): void
  /** Block batches requested for timestamps, in order. */
  timestampRequests(): string[][]
  /** Number of times History was requested. */
  historyReads(): number
  positionReads(): number
}

export type MockGovStakingService = GovStakingService & { controls: MockServiceControls }

declare global {
  interface Window {
    __govMock?: MockServiceControls
  }
}

export function createMockGovStakingService(
  options: MockServiceOptions = {},
): MockGovStakingService {
  const account = options.account ?? FIXTURE_ACCOUNT
  const txMode = options.txMode ?? 'auto'
  const autoDelayMs = options.autoDelayMs ?? 250
  let position: GovPosition = { ...FIXTURE_POSITION, ...options.position }
  let allLogs: RawLog[] = options.historyLogs ?? fixtureHistoryLogs(account)
  let visibleLogs: RawLog[] = allLogs
  let logLag = false
  let positionMode: Mode = options.positionMode ?? 'ok'
  let historyMode: Mode = options.historyMode ?? 'ok'
  let nextBlock = FIXTURE_FIRST_BLOCK + 1000n
  let nextHash = 0xb000
  let positionLag = false
  let positionReads = 0
  let historyReads = 0
  let failFirstTimestamp = false
  const timestampRequests: string[][] = []
  let served: GovPositionRead = { ...position, blockNumber: nextBlock - 1n }
  const syncServed = () => {
    if (!positionLag) served = { ...position, blockNumber: nextBlock - 1n }
  }

  const calls: MockTxCall[] = []
  const prompts: Array<{
    call: MockTxCall
    decision: Deferred<string>
  }> = []
  interface ReceiptEntry {
    call: MockTxCall
    build: () => GovReceipt
    waiters: Array<{ resolve: (receipt: GovReceipt) => void; reject: (reason: unknown) => void }>
    outcome?: GovReceipt
    pendingError?: Error
  }
  const receipts: ReceiptEntry[] = []
  const receiptsByHash = new Map<string, ReceiptEntry>()

  function applyEffect(call: MockTxCall, minedHash?: string): GovReceipt {
    const blockNumber = nextBlock++
    const hash = minedHash ?? call.hash ?? makeHashFor(0)
    const amount = call.amount === null ? 0n : BigInt(call.amount)
    const logs: RawLog[] = []
    const claimable = position.claimable
    if (call.kind === 'withdraw') {
      position = {
        ...position,
        staked: position.staked - amount,
        available: position.available + amount,
        claimable: 0n,
      }
      if (claimable > 0n) logs.push(makeLog('reputation', account, hash, blockNumber, 0, claimable))
      logs.push(makeLog('withdraw', account, hash, blockNumber, logs.length, amount))
    } else if (call.kind === 'claim') {
      position = { ...position, claimable: 0n }
      if (claimable > 0n) logs.push(makeLog('reputation', account, hash, blockNumber, 0, claimable))
    } else if (call.kind === 'approve') {
      position = { ...position, allowance: amount }
    } else {
      position = {
        ...position,
        staked: position.staked + amount,
        available: position.available - amount,
        allowance: position.allowance > amount ? position.allowance - amount : 0n,
      }
      logs.push(makeLog('staked', account, hash, blockNumber, 0, amount))
    }
    allLogs = [...allLogs, ...logs]
    if (!logLag) visibleLogs = allLogs
    syncServed()
    return { status: 'success', blockNumber, logs, hash }
  }

  function start(kind: TxKind, amount: bigint | null): Promise<string> {
    const call: MockTxCall = {
      kind,
      amount: amount === null ? null : amount.toString(),
      hash: null,
    }
    calls.push(call)
    const decision = deferred<string>()
    prompts.push({ call, decision })
    if (txMode === 'auto') {
      setTimeout(() => confirm(), autoDelayMs)
    }
    return decision.promise
  }

  function confirm() {
    const prompt = prompts.shift()
    if (!prompt) return
    const hash = makeHashFor(nextHash++)
    prompt.call.hash = hash
    const entry: ReceiptEntry = {
      call: prompt.call,
      waiters: [],
      build: () => applyEffect(prompt.call),
    }
    receipts.push(entry)
    receiptsByHash.set(hash, entry)
    prompt.decision.resolve(hash)
    if (txMode === 'auto') setTimeout(() => mine(), autoDelayMs)
  }

  function settle(entry: ReceiptEntry, outcome: GovReceipt) {
    entry.outcome = outcome
    const waiting = entry.waiters
    entry.waiters = []
    waiting.forEach((waiter) => waiter.resolve(outcome))
  }

  function mine() {
    const entry = receipts.shift()
    if (!entry) return
    settle(entry, entry.build())
  }

  function failCheck(error: Error) {
    const entry = receipts[0]
    if (!entry) return
    if (entry.waiters.length === 0) {
      entry.pendingError = error
      return
    }
    const waiting = entry.waiters
    entry.waiters = []
    waiting.forEach((waiter) => waiter.reject(error))
  }

  const controls: MockServiceControls = {
    calls: () => calls.map((call) => ({ ...call })),
    openPrompts: () => prompts.length,
    openReceipts: () => receipts.length,
    confirm,
    reject() {
      prompts.shift()?.decision.reject(userRejection())
    },
    failSend() {
      prompts.shift()?.decision.reject(new Error('Internal JSON-RPC error.'))
    },
    mine,
    revert() {
      const entry = receipts.shift()
      if (entry) {
        settle(entry, {
          status: 'reverted',
          blockNumber: nextBlock++,
          logs: [],
          hash: entry.call.hash ?? makeHashFor(0),
        })
      }
    },
    failReceipt() {
      failCheck(new Error('Receipt lookup failed.'))
    },
    timeoutReceipt() {
      failCheck(
        Object.assign(new Error('Timed out while waiting for transaction.'), {
          name: 'WaitForTransactionReceiptTimeoutError',
        }),
      )
    },
    replace(reason) {
      const entry = receipts.shift()
      if (!entry) return
      const replacementHash = makeHashFor(nextHash++)
      const mined =
        reason === 'repriced'
          ? applyEffect(entry.call, replacementHash)
          : {
              status: 'success' as const,
              blockNumber: nextBlock++,
              logs: [],
              hash: replacementHash,
            }
      settle(entry, { ...mined, replacement: reason })
    },
    lagLogs(lag) {
      logLag = lag
    },
    releaseLogs() {
      logLag = false
      visibleLogs = allLogs
    },
    setPosition(next) {
      position = { ...position, ...next }
      nextBlock += 1n
      syncServed()
    },
    lagPosition(lag) {
      positionLag = lag
    },
    releasePosition() {
      positionLag = false
      syncServed()
    },
    setPositionMode(mode) {
      positionMode = mode
    },
    setHistoryMode(mode) {
      historyMode = mode
    },
    setHistoryLogs(logs) {
      allLogs = logs
      visibleLogs = logs
    },
    failFirstTimestamp(on) {
      failFirstTimestamp = on
    },
    timestampRequests: () => timestampRequests.map((batch) => [...batch]),
    historyReads: () => historyReads,
    positionReads: () => positionReads,
  }

  if (typeof window !== 'undefined') window.__govMock = controls

  const never = <T>() => new Promise<T>(() => undefined)

  const service: GovStakingService = {
    async readPosition() {
      positionReads += 1
      if (positionMode === 'loading') return never<GovPositionRead>()
      if (positionMode === 'error') throw new Error('Fuse RPC unavailable')
      return { ...served }
    },
    async readHistory() {
      historyReads += 1
      if (historyMode === 'loading') return never<RawLog[]>()
      if (historyMode === 'error') throw new Error('Fuse RPC unavailable')
      return [...visibleLogs]
    },
    async readBlockTimestamps(blockNumbers) {
      timestampRequests.push(blockNumbers.map((block) => block.toString()))
      const readable = failFirstTimestamp ? blockNumbers.slice(1) : blockNumbers
      return Object.fromEntries(
        readable.map((block) => [block.toString(), fixtureTimestamp(block)] as const),
      )
    },
    waitForReceipt(hash) {
      const entry = receiptsByHash.get(hash)
      if (!entry) return Promise.reject(new Error('Unknown transaction'))
      if (entry.outcome) return Promise.resolve(entry.outcome)
      if (entry.pendingError) {
        const error = entry.pendingError
        entry.pendingError = undefined
        return Promise.reject(error)
      }
      return new Promise<GovReceipt>((resolve, reject) => {
        entry.waiters.push({ resolve, reject })
      })
    },
    withdraw: (_context: GovTxContext, amount) => start('withdraw', amount),
    claim: () => start('claim', null),
    approve: (_context, amount) => start('approve', amount),
    stake: (_context, amount) => start('stake', amount),
  }

  return Object.assign(service, { controls })
}
