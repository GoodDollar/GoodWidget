export const FUSE_CHAIN_ID = 122
export const FUSE_RPC_URL = 'https://rpc.fuse.io'
export const FUSE_EXPLORER_URL = 'https://explorer.fuse.io'

/** GovernanceStakingV2, resolved from the NameService `GDAO_STAKING` entry on Fuse. */
export const GOVERNANCE_STAKING_ADDRESS = '0xB7C3e738224625289C573c54d402E9Be46205546' as const
export const G_DOLLAR_ADDRESS = '0x495d133B938596C9984d462F007B676bDc57eCEC' as const
export const GOOD_TOKEN_ADDRESS = '0x603B8C0F110E037b51A381CBCacAbb8d6c6E4543' as const

/** Multicall3 on Fuse (the same address on every chain). */
export const MULTICALL3_ADDRESS = '0xcA11bde05977b3631167028862bE2a173976CA11' as const

export const MULTICALL3_BLOCK_NUMBER_ABI = [
  {
    type: 'function',
    name: 'getBlockNumber',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: 'blockNumber', type: 'uint256' }],
  },
] as const

export const G_DOLLAR_DECIMALS = 2
export const GOOD_DECIMALS = 18

/** Block the current staking contract was deployed at; History never scans below it. */
export const HISTORY_LOWER_BOUND_BLOCK = 15_977_106n

/** Pause before asking again after a receipt check times out or fails. */
export const RECEIPT_RETRY_MS = 2000

/** How often the position is re-read while the page is open and visible. */
export const POSITION_POLL_MS = 60_000

/** After a confirmed transaction: pause between re-reads until the data reaches the receipt's block. */
export const POSITION_CONFIRM_RETRY_MS = 2000

/** After a confirmed transaction: how long to keep re-reading before leaving it to the regular refresh. */
export const POSITION_CONFIRM_TIMEOUT_MS = 30_000

/** Rows shown before "Show more". */
export const HISTORY_PAGE_SIZE = 10

export const STAKED_TOPIC = '0x9e71bc8eea02a63969f509818f2dafb9254532904319f9dbda79b67bd34a5f3d'
export const STAKE_WITHDRAW_TOPIC =
  '0x1248d48e2de900a1010c7fce73506969ecec243600bfc08b641b158f26d857cd'
export const REPUTATION_EARNED_TOPIC =
  '0x43848d0574703c28d68ae8958e0571521618f60c4bcacfb094cff2156eaae0f1'

export const STAKING_ABI = [
  {
    type: 'function',
    name: 'stake',
    stateMutability: 'nonpayable',
    inputs: [{ name: '_amount', type: 'uint256' }],
    outputs: [],
  },
  {
    type: 'function',
    name: 'withdrawStake',
    stateMutability: 'nonpayable',
    inputs: [{ name: '_amount', type: 'uint256' }],
    outputs: [],
  },
  {
    type: 'function',
    name: 'withdrawRewards',
    stateMutability: 'nonpayable',
    inputs: [],
    outputs: [],
  },
  {
    type: 'function',
    name: 'getProductivity',
    stateMutability: 'view',
    inputs: [{ name: '_user', type: 'address' }],
    outputs: [
      { name: 'userAmount', type: 'uint256' },
      { name: 'totalProductivity', type: 'uint256' },
    ],
  },
  {
    type: 'function',
    name: 'getUserPendingReward',
    stateMutability: 'view',
    inputs: [{ name: '_user', type: 'address' }],
    outputs: [{ name: '', type: 'uint256' }],
  },
] as const

export const ERC20_ABI = [
  {
    type: 'function',
    name: 'balanceOf',
    stateMutability: 'view',
    inputs: [{ name: 'account', type: 'address' }],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    type: 'function',
    name: 'allowance',
    stateMutability: 'view',
    inputs: [
      { name: 'owner', type: 'address' },
      { name: 'spender', type: 'address' },
    ],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    type: 'function',
    name: 'approve',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'spender', type: 'address' },
      { name: 'amount', type: 'uint256' },
    ],
    outputs: [{ name: '', type: 'bool' }],
  },
] as const

export function explorerTxUrl(hash: string): string {
  return `${FUSE_EXPLORER_URL}/tx/${hash}`
}
