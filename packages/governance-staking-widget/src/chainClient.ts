import {
  custom,
  http,
  pad,
  toHex,
  type Address,
  type Chain,
  type Hex,
  type PublicClient,
} from 'viem'
import {
  createViemFallbackClient,
  type ViemFallbackStorage,
} from '@goodwidget/core/viemFallbackClient'
import {
  ERC20_ABI,
  FUSE_CHAIN_ID,
  FUSE_RPC_URL,
  GOVERNANCE_STAKING_ADDRESS,
  G_DOLLAR_ADDRESS,
  HISTORY_LOWER_BOUND_BLOCK,
  MULTICALL3_ADDRESS,
  MULTICALL3_BLOCK_NUMBER_ABI,
  REPUTATION_EARNED_TOPIC,
  STAKED_TOPIC,
  STAKE_WITHDRAW_TOPIC,
  STAKING_ABI,
} from './constants.ts'
import type { RawLog } from './history.ts'
import type {
  GovPositionRead,
  GovReceipt,
  GovStakingService,
  GovTxContext,
} from './widgetRuntimeContract'

const FUSE_CHAIN: Chain = {
  id: FUSE_CHAIN_ID,
  name: 'Fuse',
  nativeCurrency: { name: 'Fuse', symbol: 'FUSE', decimals: 18 },
  contracts: { multicall3: { address: MULTICALL3_ADDRESS, blockCreated: 16_146_628 } },
  rpcUrls: {
    default: { http: [FUSE_RPC_URL] },
    public: { http: [FUSE_RPC_URL] },
  },
}

function getRpcCacheStorage(): ViemFallbackStorage {
  try {
    if (typeof window !== 'undefined' && window.localStorage) return window.localStorage
  } catch {
    // Access itself throws in some privacy modes.
  }
  return {}
}

interface RpcLog {
  transactionHash: string
  blockNumber: string
  logIndex: string
  topics: string[]
  data: string
}

export class ProductionGovStakingService implements GovStakingService {
  private readonly fallbackClient = createViemFallbackClient(getRpcCacheStorage(), {
    chainIds: [FUSE_CHAIN_ID],
    rank: false,
  })
  private readonly publicClient: Promise<PublicClient>

  constructor(options: { rpcUrl?: string } = {}) {
    // A custom RPC (a local fork) is used alone, so a stopped fork fails loudly instead of
    // silently falling back to the public Fuse RPC.
    this.publicClient = this.fallbackClient.createPublicClient(
      options.rpcUrl
        ? { chain: FUSE_CHAIN, transport: http(options.rpcUrl) }
        : { chain: FUSE_CHAIN, fallbackRpcs: [FUSE_RPC_URL] },
    )
  }

  /**
   * One Multicall3 request (viem's built-in multicall) reads every number and the block
   * they belong to in the same call, so a node that is behind cannot mix old and new
   * balances and callers can tell how fresh the data is.
   */
  async readPosition(account: string): Promise<GovPositionRead> {
    const client = await this.publicClient
    const user = account as Address
    const [blockNumber, productivity, claimable, available, allowance] = await client.multicall({
      allowFailure: false,
      contracts: [
        {
          address: MULTICALL3_ADDRESS,
          abi: MULTICALL3_BLOCK_NUMBER_ABI,
          functionName: 'getBlockNumber',
        },
        {
          address: GOVERNANCE_STAKING_ADDRESS,
          abi: STAKING_ABI,
          functionName: 'getProductivity',
          args: [user],
        },
        {
          address: GOVERNANCE_STAKING_ADDRESS,
          abi: STAKING_ABI,
          functionName: 'getUserPendingReward',
          args: [user],
        },
        { address: G_DOLLAR_ADDRESS, abi: ERC20_ABI, functionName: 'balanceOf', args: [user] },
        {
          address: G_DOLLAR_ADDRESS,
          abi: ERC20_ABI,
          functionName: 'allowance',
          args: [user, GOVERNANCE_STAKING_ADDRESS],
        },
      ],
    })
    return { staked: productivity[0], claimable, available, allowance, blockNumber }
  }

  /**
   * A single staker-filtered `eth_getLogs` from the fixed lower bound. The call is
   * never shrunk into ranges and never issued without the staker topic: an
   * unfiltered read fails on the public RPC.
   */
  async readHistory(account: string): Promise<RawLog[]> {
    const client = await this.publicClient
    const logs = (await client.request({
      method: 'eth_getLogs',
      params: [
        {
          address: GOVERNANCE_STAKING_ADDRESS,
          fromBlock: toHex(HISTORY_LOWER_BOUND_BLOCK),
          toBlock: 'latest',
          topics: [
            [STAKED_TOPIC, STAKE_WITHDRAW_TOPIC, REPUTATION_EARNED_TOPIC],
            pad(account as Hex, { size: 32 }),
          ],
        },
      ],
    } as never)) as unknown as RpcLog[]
    return logs.map((log) => ({
      transactionHash: log.transactionHash,
      blockNumber: BigInt(log.blockNumber),
      logIndex: Number(BigInt(log.logIndex)),
      topics: log.topics,
      data: log.data,
    }))
  }

  async readBlockTimestamps(blockNumbers: bigint[]): Promise<Record<string, number>> {
    const client = await this.publicClient
    const unique = [...new Set(blockNumbers.map((block) => block.toString()))]
    const settled = await Promise.allSettled(
      unique.map(async (block) => {
        const { timestamp } = await client.getBlock({ blockNumber: BigInt(block) })
        return [block, Number(timestamp)] as const
      }),
    )
    return Object.fromEntries(
      settled.flatMap((result) => (result.status === 'fulfilled' ? [result.value] : [])),
    )
  }

  async waitForReceipt(hash: string): Promise<GovReceipt> {
    const client = await this.publicClient
    let replacement: { reason: GovReceipt['replacement']; hash: string } | undefined
    const receipt = await client.waitForTransactionReceipt({
      hash: hash as Hex,
      onReplaced: ({ reason, transaction }) => {
        replacement = { reason, hash: transaction.hash }
      },
    })
    return {
      status: receipt.status === 'success' ? 'success' : 'reverted',
      blockNumber: receipt.blockNumber,
      hash: replacement?.hash ?? hash,
      replacement: replacement?.reason,
      logs: receipt.logs
        .filter((log) => log.address.toLowerCase() === GOVERNANCE_STAKING_ADDRESS.toLowerCase())
        .map((log) => ({
          transactionHash: log.transactionHash,
          blockNumber: log.blockNumber,
          logIndex: log.logIndex,
          topics: log.topics,
          data: log.data,
        })),
    }
  }

  withdraw(context: GovTxContext, amount: bigint): Promise<string> {
    return this.write(context, GOVERNANCE_STAKING_ADDRESS, STAKING_ABI, 'withdrawStake', [amount])
  }

  claim(context: GovTxContext): Promise<string> {
    return this.write(context, GOVERNANCE_STAKING_ADDRESS, STAKING_ABI, 'withdrawRewards', [])
  }

  approve(context: GovTxContext, amount: bigint): Promise<string> {
    return this.write(context, G_DOLLAR_ADDRESS, ERC20_ABI, 'approve', [
      GOVERNANCE_STAKING_ADDRESS,
      amount,
    ])
  }

  stake(context: GovTxContext, amount: bigint): Promise<string> {
    return this.write(context, GOVERNANCE_STAKING_ADDRESS, STAKING_ABI, 'stake', [amount])
  }

  private async write(
    context: GovTxContext,
    address: Address,
    abi: readonly unknown[],
    functionName: string,
    args: readonly unknown[],
  ): Promise<string> {
    const wallet = await this.fallbackClient.createWalletClient({
      account: context.account as Address,
      chain: FUSE_CHAIN,
      transport: custom(context.provider as Parameters<typeof custom>[0]),
    })
    return wallet.writeContract({
      account: context.account as Address,
      chain: FUSE_CHAIN,
      address,
      abi,
      functionName,
      args,
    } as never)
  }
}

export function createGovStakingService(options: { rpcUrl?: string } = {}): GovStakingService {
  return new ProductionGovStakingService(options)
}
