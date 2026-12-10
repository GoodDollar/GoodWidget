// Match the deployed Celo AntSeed vault read used by ai-credits-widget/src/chainClient.ts.
const CELO_RPC = 'https://forno.celo.org'
const ANTSEED_VAULT = '0x4Dd0136b9aabD5823cf0F65d89e8fB882C660885'
const ONE_G_WEI = 10n ** 18n
const GD_USD_PER_TOKEN = '0x06a695c1' // gdUsdPerToken(uint128)
const READ_ONE_G_PRICE = GD_USD_PER_TOKEN + ONE_G_WEI.toString(16).padStart(64, '0')

/** Current USD quote for one G$, not the historical USD cost of the deposits. */
export async function fetchVaultGdUsdPrice(signal: AbortSignal): Promise<number | null> {
  try {
    const response = await fetch(CELO_RPC, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'omit',
      signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]),
      body: JSON.stringify({
        jsonrpc: '2.0', id: 1, method: 'eth_call',
        params: [{ to: ANTSEED_VAULT, data: READ_ONE_G_PRICE }, 'latest'],
      }),
    })
    if (!response.ok) return null
    const { result }: { result?: unknown } = await response.json()
    if (typeof result !== 'string' || !/^0x[\da-f]{64}$/i.test(result)) return null
    const usd = Number(BigInt(result)) / 1e18
    return usd > 0 && Number.isFinite(usd) ? usd : null
  } catch {
    return null
  }
}
