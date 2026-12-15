import type { EIP1193Provider } from '@goodwidget/core'

const USER_REJECTED = 4001

interface ForkProviderOptions {
  rpcUrl: string
  account: string
  rejectTransactions?: boolean
}

export function createForkEip1193Provider({
  rpcUrl,
  account,
  rejectTransactions = false,
}: ForkProviderOptions): EIP1193Provider {
  let nextId = 0

  const forward = async (method: string, params: unknown) => {
    const response = await fetch(rpcUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: (nextId += 1), method, params: params ?? [] }),
    })
    const { result, error } = await response.json()
    if (error) throw Object.assign(new Error(error.message), { code: error.code })
    return result
  }

  const provider = {
    request: async ({ method, params }: { method: string; params?: unknown }) => {
      if (method === 'eth_accounts' || method === 'eth_requestAccounts') return [account]
      if (method === 'wallet_switchEthereumChain') return null
      if (method === 'eth_sendTransaction' && rejectTransactions) {
        throw Object.assign(new Error('User rejected the request.'), { code: USER_REJECTED })
      }
      return forward(method, params)
    },
    on: () => undefined,
    removeListener: () => undefined,
  }

  return provider as unknown as EIP1193Provider
}
