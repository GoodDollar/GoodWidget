import assert from 'node:assert/strict'
import {
  createPublicClient,
  createTestClient,
  createWalletClient,
  http,
  parseAbi,
  parseEther,
  type Address,
} from 'viem'
import {
  FUSE_CHAIN,
  GOODDOLLAR_FUSE_ADDRESS,
  GOVERNANCE_STAKING_ADDRESSES,
  goodDollarAbi,
  governanceStakingAbi,
  type GovernanceStakingRelease,
} from '../src/contracts.ts'
import { amountFromPercent } from '../src/format.ts'

const FORK_URL = process.env.FUSE_FORK_URL ?? 'http://127.0.0.1:8546'
const GOOD_ADDRESS: Address = '0x603B8C0F110E037b51A381CBCacAbb8d6c6E4543'
const STAKERS: Record<GovernanceStakingRelease, Address> = {
  v2: '0x6458941ddd4eab65716296935090ae62b9796c30',
  v1: '0x105CD8B5595dE4A8AB875ce170dbc9059148F3af',
}

const balanceAbi = parseAbi(['function balanceOf(address account) view returns (uint256)'])
const transport = http(FORK_URL)
const publicClient = createPublicClient({ chain: FUSE_CHAIN, transport })
const testClient = createTestClient({ chain: FUSE_CHAIN, transport, mode: 'anvil' })

const results: { step: string; result: 'Pass' | 'Fail'; detail: string }[] = []

async function check(step: string, run: () => Promise<string>) {
  try {
    results.push({ step, result: 'Pass', detail: await run() })
  } catch (error) {
    results.push({
      step,
      result: 'Fail',
      detail: error instanceof Error ? error.message : String(error),
    })
  }
}

async function snapshot(release: GovernanceStakingRelease, account: Address) {
  const staking = { address: GOVERNANCE_STAKING_ADDRESSES[release], abi: governanceStakingAbi }
  const [user, pending, goodDollar, good] = await Promise.all([
    publicClient.readContract({ ...staking, functionName: 'users', args: [account] }),
    publicClient.readContract({
      ...staking,
      functionName: 'getUserPendingReward',
      args: [account],
    }),
    publicClient.readContract({
      address: GOODDOLLAR_FUSE_ADDRESS,
      abi: balanceAbi,
      functionName: 'balanceOf',
      args: [account],
    }),
    publicClient.readContract({
      address: GOOD_ADDRESS,
      abi: balanceAbi,
      functionName: 'balanceOf',
      args: [account],
    }),
  ])
  return { staked: user.amount, minted: user.rewardMinted, pending, goodDollar, good }
}

type Snapshot = Awaited<ReturnType<typeof snapshot>>

function rewardsPaid(release: GovernanceStakingRelease, before: Snapshot, after: Snapshot) {
  const minted = after.minted - before.minted
  const liveGood = after.good - before.good
  assert.ok(minted >= before.pending)
  if (release === 'v2') {
    assert.equal(liveGood, minted)
    return `GOOD +${liveGood}`
  }
  assert.equal(liveGood, 0n)
  return `live GOOD +0, retired GOOD +${minted}`
}

async function send(
  account: Address,
  request: Parameters<ReturnType<typeof createWalletClient>['writeContract']>[0],
) {
  const walletClient = createWalletClient({ account, chain: FUSE_CHAIN, transport })
  const hash = await walletClient.writeContract(request)
  const receipt = await publicClient.waitForTransactionReceipt({ hash })
  assert.equal(receipt.status, 'success')
  return receipt
}

async function verifyRelease(release: GovernanceStakingRelease) {
  const account = STAKERS[release]
  const staking = {
    address: GOVERNANCE_STAKING_ADDRESSES[release],
    abi: governanceStakingAbi,
    account,
    chain: FUSE_CHAIN,
  }
  await testClient.setBalance({ address: account, value: parseEther('10') })

  const start = await snapshot(release, account)
  await check(`${release} read position`, async () => {
    assert.ok(start.staked > 0n)
    return `staked=${start.staked} pending=${start.pending} minted=${start.minted}`
  })

  await check(`${release} claim`, async () => {
    const receipt = await send(account, { ...staking, functionName: 'withdrawRewards' })
    const after = await snapshot(release, account)
    assert.equal(after.staked, start.staked)
    return `${rewardsPaid(release, start, after)} gas=${receipt.gasUsed}`
  })

  await check(`${release} partial withdraw (25%)`, async () => {
    const before = await snapshot(release, account)
    const amount = amountFromPercent(before.staked, 25)
    const receipt = await send(account, {
      ...staking,
      functionName: 'withdrawStake',
      args: [amount],
    })
    const after = await snapshot(release, account)
    assert.equal(before.staked - after.staked, amount)
    assert.equal(after.goodDollar - before.goodDollar, amount)
    return `G$ +${amount}, ${rewardsPaid(release, before, after)} gas=${receipt.gasUsed}`
  })

  await check(`${release} withdraw above stake is rejected`, async () => {
    const before = await snapshot(release, account)
    await assert.rejects(
      send(account, { ...staking, functionName: 'withdrawStake', args: [before.staked + 1n] }),
    )
    return 'reverted as expected'
  })

  await check(`${release} full withdraw`, async () => {
    const before = await snapshot(release, account)
    const receipt = await send(account, {
      ...staking,
      functionName: 'withdrawStake',
      args: [before.staked],
    })
    const after = await snapshot(release, account)
    assert.equal(after.staked, 0n)
    assert.equal(after.goodDollar - before.goodDollar, before.staked)
    return `G$ +${before.staked}, ${rewardsPaid(release, before, after)} gas=${receipt.gasUsed}`
  })
}

async function verifyDeposit() {
  const account = STAKERS.v2
  const stakingAddress = GOVERNANCE_STAKING_ADDRESSES.v2
  const goodDollar = {
    address: GOODDOLLAR_FUSE_ADDRESS,
    abi: goodDollarAbi,
    account,
    chain: FUSE_CHAIN,
  }
  const amount = 10_000n

  await check('v2 deposit with exact approval', async () => {
    const before = await snapshot('v2', account)
    assert.ok(before.goodDollar >= amount)
    await send(account, { ...goodDollar, functionName: 'approve', args: [stakingAddress, amount] })
    const receipt = await send(account, {
      address: stakingAddress,
      abi: governanceStakingAbi,
      account,
      chain: FUSE_CHAIN,
      functionName: 'stake',
      args: [amount],
    })
    const after = await snapshot('v2', account)
    const allowance = await publicClient.readContract({
      ...goodDollar,
      functionName: 'allowance',
      args: [account, stakingAddress],
    })
    assert.equal(after.staked - before.staked, amount)
    assert.equal(before.goodDollar - after.goodDollar, amount)
    assert.equal(allowance, 0n)
    return `staked +${amount} allowance left=${allowance} gas=${receipt.gasUsed}`
  })
}

const forkBlock = await publicClient.getBlockNumber()
const untouched = await testClient.snapshot()
try {
  await verifyRelease('v2')
  await verifyRelease('v1')
  await verifyDeposit()
} finally {
  await testClient.revert({ id: untouched })
}

console.log(`Fuse fork at block ${forkBlock} (${FORK_URL}), reset to its starting state`)
console.table(results)
process.exitCode = results.every((entry) => entry.result === 'Pass') ? 0 : 1
