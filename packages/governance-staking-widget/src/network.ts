export const FUSE_CHAIN_ID = 122
export const FUSE_DEFAULT_RPC_URLS = ['https://rpc.fuse.io', 'https://fuse.drpc.org'] as const
export const FUSE_EXPLORER_URL = 'https://explorer.fuse.io'

export const FUSE_CHAIN_PARAMETERS = {
  chainId: `0x${FUSE_CHAIN_ID.toString(16)}`,
  chainName: 'Fuse',
  nativeCurrency: { name: 'Fuse', symbol: 'FUSE', decimals: 18 },
  rpcUrls: [...FUSE_DEFAULT_RPC_URLS],
  blockExplorerUrls: [FUSE_EXPLORER_URL],
}
