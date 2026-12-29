import { REPUTATION_EARNED_TOPIC, STAKED_TOPIC, STAKE_WITHDRAW_TOPIC } from '../constants.ts'
import type { RawLog } from '../history.ts'
import type { GovPosition } from '../widgetRuntimeContract'

export const FIXTURE_ACCOUNT = '0x4Ec1B2e5b1B7C8c0E5E3d7a0C2f1c5d7a9B8e6F3'
export const FIXTURE_OTHER_ACCOUNT = '0x9c1A2b3D4e5F60718293a4B5c6D7e8F90a1B2c3D'

const GOOD = 10n ** 18n

/** 800.00 G$ staked, 12.40 GOOD claimable, 1,250.00 G$ available. */
export const FIXTURE_POSITION: GovPosition = {
  staked: 80_000n,
  claimable: (1240n * GOOD) / 100n,
  available: 125_000n,
  allowance: 0n,
}

/** First block of the fixture history; later blocks are 6 hours apart. */
export const FIXTURE_FIRST_BLOCK = 16_000_000n
const FIXTURE_BASE_TIMESTAMP = Date.UTC(2026, 11, 1, 10, 42, 0) / 1000
const BLOCK_SPACING_SECONDS = 6 * 3600

export function fixtureTimestamp(block: bigint): number {
  return FIXTURE_BASE_TIMESTAMP + Number(block - FIXTURE_FIRST_BLOCK) * BLOCK_SPACING_SECONDS
}

export function staker32(account: string): string {
  return `0x${account.replace(/^0x/, '').toLowerCase().padStart(64, '0')}`
}

const word = (value: bigint) => `0x${value.toString(16).padStart(64, '0')}`

export function makeHashFor(index: number): string {
  return `0x${index.toString(16).padStart(64, '0')}`
}

export function makeLog(
  kind: 'staked' | 'withdraw' | 'reputation',
  account: string,
  hash: string,
  blockNumber: bigint,
  logIndex: number,
  value: bigint,
): RawLog {
  const topic =
    kind === 'staked'
      ? STAKED_TOPIC
      : kind === 'withdraw'
        ? STAKE_WITHDRAW_TOPIC
        : REPUTATION_EARNED_TOPIC
  return {
    transactionHash: hash,
    blockNumber,
    logIndex,
    topics: [topic, staker32(account)],
    data: word(value),
  }
}

/** Stake, then a claim, then a withdrawal with a GOOD payout, oldest to newest. */
export function fixtureHistoryLogs(account: string = FIXTURE_ACCOUNT, rows = 3): RawLog[] {
  const logs: RawLog[] = []
  const kinds = ['stake', 'claim', 'withdraw'] as const
  for (let index = 0; index < rows; index += 1) {
    const kind = kinds[index % kinds.length]
    const block = FIXTURE_FIRST_BLOCK + BigInt(index)
    const hash = makeHashFor(0xa000 + index)
    if (kind === 'stake') {
      logs.push(makeLog('staked', account, hash, block, 0, 100_000n + BigInt(index) * 100n))
    } else if (kind === 'claim') {
      logs.push(makeLog('reputation', account, hash, block, 0, (850n * GOOD) / 100n))
    } else {
      logs.push(makeLog('reputation', account, hash, block, 0, (1240n * GOOD) / 100n))
      logs.push(makeLog('withdraw', account, hash, block, 1, 25_000n))
    }
  }
  return logs
}
