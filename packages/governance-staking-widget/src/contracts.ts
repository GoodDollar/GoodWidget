import { parseAbi, type Address, type Chain } from 'viem'

import { FUSE_CHAIN_ID, FUSE_DEFAULT_RPC_URLS, FUSE_EXPLORER_URL } from './network.ts'

export const FUSE_CHAIN: Chain = {
  id: FUSE_CHAIN_ID,
  name: 'Fuse',
  nativeCurrency: { name: 'Fuse', symbol: 'FUSE', decimals: 18 },
  rpcUrls: {
    default: { http: [...FUSE_DEFAULT_RPC_URLS] },
    public: { http: [...FUSE_DEFAULT_RPC_URLS] },
  },
  blockExplorers: {
    default: { name: 'Fuse Explorer', url: FUSE_EXPLORER_URL },
  },
}

export const GOVERNANCE_STAKING_ADDRESSES = {
  v2: '0xB7C3e738224625289C573c54d402E9Be46205546',
  v1: '0xFAF457Fb4A978Be059506F6CD41f9B30fCa753b0',
} as const satisfies Record<GovernanceStakingRelease, Address>

export const GOODDOLLAR_FUSE_ADDRESS: Address = '0x495d133B938596C9984d462F007B676bDc57eCEC'

export type GovernanceStakingRelease = 'v2' | 'v1'

export const GOVERNANCE_STAKING_RELEASES: readonly GovernanceStakingRelease[] = ['v2', 'v1']

export const DEPOSIT_RELEASE: GovernanceStakingRelease = 'v2'

export const GOODDOLLAR_DECIMALS = 2
export const GOOD_DECIMALS = 18

export const governanceStakingAbi = parseAbi([
  'struct UserInfo { uint128 amount; uint128 rewardDebt; uint128 rewardEarn; uint128 rewardMinted; }',
  'function users(address user) view returns (UserInfo)',
  'function getUserPendingReward(address user) view returns (uint256)',
  'function stake(uint256 amount)',
  'function withdrawStake(uint256 amount)',
  'function withdrawRewards() returns (uint256)',
])

export const goodDollarAbi = parseAbi([
  'function balanceOf(address account) view returns (uint256)',
  'function allowance(address owner, address spender) view returns (uint256)',
  'function approve(address spender, uint256 amount) returns (bool)',
])
