import { XDC_CHAIN_ID } from './constants'

// Block-explorer transaction URLs for the supported reserve chains.
// XDC uses xdcscan.com/tx/<hash> — the Etherscan-style explorer registered in
// viem's xdc chain definition (chainId 50) as the canonical XDC explorer.
export function explorerTxUrl(chainId: number | null, txHash: string): string {
  return chainId === XDC_CHAIN_ID
    ? `https://xdcscan.com/tx/${txHash}`
    : `https://celoscan.io/tx/${txHash}`
}
