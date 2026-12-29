import assert from 'node:assert/strict'
import { test } from 'node:test'
import { REPUTATION_EARNED_TOPIC, STAKED_TOPIC, STAKE_WITHDRAW_TOPIC } from './constants.ts'
import {
  deriveHistoryRows,
  describeRow,
  logsForStaker,
  mergeHistory,
  type HistoryRow,
  type RawLog,
} from './history.ts'

const STAKER = '0x1111111111111111111111111111111111111111'
const STAKER_TOPIC = `0x${'0'.repeat(24)}${STAKER.slice(2)}`
const OTHER_TOPIC = `0x${'0'.repeat(24)}${'2'.repeat(40)}`

const word = (value: bigint) => `0x${value.toString(16).padStart(64, '0')}`

function log(
  topic: string,
  hash: string,
  block: number,
  index: number,
  value: bigint,
  staker = STAKER_TOPIC,
): RawLog {
  return {
    transactionHash: hash,
    blockNumber: BigInt(block),
    logIndex: index,
    topics: [topic, staker],
    data: word(value),
  }
}

const GOOD = 12_400_000_000_000_000_000n

test('derives stake, withdraw and claim rows by transaction hash, newest first', () => {
  const rows = deriveHistoryRows([
    log(STAKED_TOPIC, '0xa', 10, 0, 50000n),
    log(REPUTATION_EARNED_TOPIC, '0xa', 10, 1, 5n),
    log(REPUTATION_EARNED_TOPIC, '0xb', 20, 0, GOOD),
    log(REPUTATION_EARNED_TOPIC, '0xc', 30, 0, GOOD),
    log(STAKE_WITHDRAW_TOPIC, '0xc', 30, 1, 25000n),
  ])
  assert.deepEqual(
    rows.map((row) => [row.hash, row.kind, row.amount, row.good]),
    [
      ['0xc', 'withdraw', 25000n, GOOD],
      ['0xb', 'claim', null, GOOD],
      ['0xa', 'stake', 50000n, null],
    ],
  )
})

test('describes rows', () => {
  assert.equal(
    describeRow({ kind: 'withdraw', amount: 25000n, good: GOOD }),
    'Withdrew 250.00 G$ + 12.40 GOOD',
  )
  assert.equal(describeRow({ kind: 'withdraw', amount: 25000n, good: null }), 'Withdrew 250.00 G$')
  assert.equal(describeRow({ kind: 'stake', amount: 80000n, good: null }), 'Staked 800.00 G$')
  assert.equal(describeRow({ kind: 'claim', amount: null, good: GOOD }), 'Claimed 12.40 GOOD')
})

test('ignores unrelated events and other stakers on receipt logs', () => {
  const logs = [
    log(STAKED_TOPIC, '0xa', 1, 0, 100n),
    log(STAKED_TOPIC, '0xb', 1, 1, 100n, OTHER_TOPIC),
    { ...log('0xdead', '0xc', 1, 2, 1n) },
  ]
  assert.equal(logsForStaker(logs, STAKER).length, 2)
  assert.equal(deriveHistoryRows(logsForStaker(logs, STAKER)).length, 1)
})

test('merge puts pending first and drops placeholders already fetched', () => {
  const fetched = deriveHistoryRows([log(STAKE_WITHDRAW_TOPIC, '0xa', 10, 0, 100n)])
  const pending: HistoryRow = {
    hash: '0xP',
    kind: 'withdraw',
    amount: 5n,
    good: null,
    blockNumber: null,
    logIndex: 0,
    status: 'pending',
  }
  const lagging: HistoryRow = { ...pending, hash: '0xL', status: 'confirmed', blockNumber: 11n }
  const duplicate: HistoryRow = { ...pending, hash: '0xA', status: 'confirmed', blockNumber: 10n }
  const merged = mergeHistory(fetched, [lagging, pending, duplicate])
  assert.deepEqual(
    merged.map((row) => row.hash),
    ['0xP', '0xL', '0xa'],
  )
})
