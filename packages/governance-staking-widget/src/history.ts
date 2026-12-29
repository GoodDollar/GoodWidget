import { REPUTATION_EARNED_TOPIC, STAKED_TOPIC, STAKE_WITHDRAW_TOPIC } from './constants.ts'
import { formatG, formatGood } from './format.ts'

export interface RawLog {
  transactionHash: string
  blockNumber: bigint
  logIndex: number
  topics: readonly string[]
  data: string
}

export type HistoryKind = 'stake' | 'withdraw' | 'claim'

export interface HistoryRow {
  /** Transaction hash; one row per transaction. */
  hash: string
  kind: HistoryKind
  /** G$ staked or withdrawn, in base units. Null for a pure GOOD claim. */
  amount: bigint | null
  /** GOOD paid out in the same transaction, in base units. */
  good: bigint | null
  blockNumber: bigint | null
  logIndex: number
  status: 'confirmed' | 'pending'
}

const lower = (value: string) => value.toLowerCase()

function topicForAddress(address: string): string {
  return `0x${lower(address).replace(/^0x/, '').padStart(64, '0')}`
}

/** Keeps only the logs emitted for `account` (the RPC filter already does, receipts do not). */
export function logsForStaker(logs: readonly RawLog[], account: string): RawLog[] {
  const wanted = topicForAddress(account)
  return logs.filter((log) => log.topics[1] !== undefined && lower(log.topics[1]) === wanted)
}

/**
 * Builds one row per transaction from raw contract logs.
 *
 * - Staked                           -> "Staked X G$" (an accompanying GOOD payout is not shown)
 * - StakeWithdraw (+ ReputationEarned) -> "Withdrew X G$ + Y GOOD"
 * - ReputationEarned on its own        -> "Claimed Y GOOD"
 *
 * Newest first.
 */
export function deriveHistoryRows(logs: readonly RawLog[]): HistoryRow[] {
  const byHash = new Map<
    string,
    {
      hash: string
      blockNumber: bigint
      firstLogIndex: number
      staked: bigint | null
      withdrawn: bigint | null
      good: bigint | null
    }
  >()

  for (const log of logs) {
    const topic = log.topics[0] ? lower(log.topics[0]) : ''
    if (
      topic !== STAKED_TOPIC &&
      topic !== STAKE_WITHDRAW_TOPIC &&
      topic !== REPUTATION_EARNED_TOPIC
    ) {
      continue
    }
    const key = lower(log.transactionHash)
    let entry = byHash.get(key)
    if (!entry) {
      entry = {
        hash: log.transactionHash,
        blockNumber: log.blockNumber,
        firstLogIndex: log.logIndex,
        staked: null,
        withdrawn: null,
        good: null,
      }
      byHash.set(key, entry)
    }
    entry.firstLogIndex = Math.min(entry.firstLogIndex, log.logIndex)
    const value = BigInt(log.data)
    if (topic === STAKED_TOPIC) entry.staked = (entry.staked ?? 0n) + value
    else if (topic === STAKE_WITHDRAW_TOPIC) entry.withdrawn = (entry.withdrawn ?? 0n) + value
    else entry.good = (entry.good ?? 0n) + value
  }

  const rows: HistoryRow[] = []
  for (const entry of byHash.values()) {
    const base = {
      hash: entry.hash,
      blockNumber: entry.blockNumber,
      logIndex: entry.firstLogIndex,
      status: 'confirmed' as const,
    }
    if (entry.staked !== null) {
      rows.push({ ...base, kind: 'stake', amount: entry.staked, good: null })
    } else if (entry.withdrawn !== null) {
      rows.push({ ...base, kind: 'withdraw', amount: entry.withdrawn, good: entry.good })
    } else if (entry.good !== null) {
      rows.push({ ...base, kind: 'claim', amount: null, good: entry.good })
    }
  }

  return rows.sort((a, b) => {
    const blockA = a.blockNumber ?? 0n
    const blockB = b.blockNumber ?? 0n
    if (blockA !== blockB) return blockA > blockB ? -1 : 1
    return b.logIndex - a.logIndex
  })
}

export function describeRow(row: Pick<HistoryRow, 'kind' | 'amount' | 'good'>): string {
  switch (row.kind) {
    case 'stake':
      return `Staked ${formatG(row.amount ?? 0n)} G$`
    case 'withdraw':
      return row.good !== null && row.good > 0n
        ? `Withdrew ${formatG(row.amount ?? 0n)} G$ + ${formatGood(row.good)} GOOD`
        : `Withdrew ${formatG(row.amount ?? 0n)} G$`
    case 'claim':
      return `Claimed ${formatGood(row.good ?? 0n)} GOOD`
  }
}

/**
 * Puts this session's own transactions on top of the fetched rows.
 *
 * A placeholder disappears as soon as the fetched logs contain its transaction,
 * so the real row replaces it; until then (RPC logs lag behind the receipt) it
 * stays visible. Placeholders already in the fetched set are never duplicated.
 */
export function mergeHistory(
  fetched: readonly HistoryRow[],
  placeholders: readonly HistoryRow[],
): HistoryRow[] {
  const known = new Set(fetched.map((row) => lower(row.hash)))
  const seen = new Set<string>()
  const extra: HistoryRow[] = []
  for (const placeholder of placeholders) {
    const key = lower(placeholder.hash)
    if (known.has(key) || seen.has(key)) continue
    seen.add(key)
    extra.push(placeholder)
  }
  const pending = extra.filter((row) => row.status === 'pending')
  const confirmed = extra
    .filter((row) => row.status === 'confirmed')
    .sort((a, b) => ((b.blockNumber ?? 0n) > (a.blockNumber ?? 0n) ? 1 : -1))
  return [...pending, ...confirmed, ...fetched]
}
