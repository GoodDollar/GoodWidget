import {
  gToWei,
  parseGAmount,
  formatUsdDisplay,
  quoteDepositPrincipalUsd,
  quoteStreamPrincipalUsd,
} from './quoteMath'
import { formatExactGValue } from './format'
import type { AiCreditsQuote } from './widgetRuntimeContract'
import { parseAbi, type Address, type PublicClient } from 'viem'

const ONE_G_WEI = 10n ** 18n
const ONE_USD_18 = 10n ** 18n

const VAULT_MINIMUMS_ABI = parseAbi([
  'function minFirstDepositUsd() view returns (uint256)',
  'function minMonthlyStreamUsd() view returns (uint256)',
  'function totalDepositedGd(address account) view returns (uint256)',
  'function gdUsdPerToken(uint128 amount) view returns (uint256)',
])

export type VaultPaymentMinimums = {
  firstDepositUsd: string
  minDepositUsd: string | null
  minStreamUsd: string
  isFirstDeposit?: boolean
}

export function formatMinGDisplay(amountWei: bigint): string {
  const raw = Number(amountWei) / 1e18
  if (!Number.isFinite(raw) || raw <= 0) return '0'
  // Minimums always round up, so the displayed figure is never below the
  // amount the vault actually accepts.
  if (raw >= 1000) return formatExactGValue(Math.ceil(raw))
  if (raw >= 10) return formatExactGValue(Math.ceil(raw * 10) / 10)
  return formatExactGValue(Math.ceil(raw * 100) / 100)
}

export function formatMinGDisplayLocale(amountG: string): string {
  const value = parseGAmount(amountG)
  if (value <= 0) return amountG
  if (value >= 1000) return formatExactGValue(Math.ceil(value))
  return amountG
}

export function formatMinUsdDisplay(usd: string): string {
  return formatUsdDisplay(usd)
}

function parseUsdThreshold(usd: string | null): number {
  if (usd === null) return 0
  const value = Number.parseFloat(usd)
  return Number.isFinite(value) && value > 0 ? value : 0
}

export function getPaymentAmountValidation(params: {
  depositAmount: string
  streamAmount: string
  currentStreamAmount?: string | null
  minDepositUsd: string | null
  minStreamUsd: string | null
  quote: AiCreditsQuote | null
  gdUsdPerToken: number | null
  gBalance: string | null
}): {
  depositBelowMin: boolean
  streamBelowMin: boolean
  overBalance: boolean
  vaultMinimumsMet: boolean
  streamChanged: boolean
  hasPaymentAction: boolean
} {
  const depositG = parseGAmount(params.depositAmount)
  const streamG = parseGAmount(params.streamAmount)
  const balance = parseGAmount(params.gBalance ?? '0')
  const streamChanged = gToWei(params.streamAmount) !== gToWei(params.currentStreamAmount ?? '0')
  const hasPaymentAction = depositG > 0 || streamChanged
  const minDepositUsd = parseUsdThreshold(params.minDepositUsd)
  const minStreamUsd = parseUsdThreshold(params.minStreamUsd)
  const depositUsd =
    params.quote && params.gdUsdPerToken !== null
      ? Number.parseFloat(quoteDepositPrincipalUsd(params.quote, params.gdUsdPerToken))
      : 0
  const streamUsd =
    params.quote && params.gdUsdPerToken !== null
      ? Number.parseFloat(quoteStreamPrincipalUsd(params.quote, params.gdUsdPerToken))
      : 0
  const depositBelowMin =
    depositG > 0 && minDepositUsd > 0 && params.quote !== null && depositUsd < minDepositUsd
  const streamBelowMin =
    streamChanged &&
    streamG > 0 &&
    minStreamUsd > 0 &&
    params.quote !== null &&
    streamUsd < minStreamUsd
  const overBalance = depositG > balance
  const minsLoaded = params.minStreamUsd !== null
  const vaultMinimumsMet = !minsLoaded || (!depositBelowMin && !streamBelowMin)

  return {
    depositBelowMin,
    streamBelowMin,
    overBalance,
    vaultMinimumsMet,
    streamChanged,
    hasPaymentAction,
  }
}

export function getPayDisabledMessage(params: {
  canPay: boolean
  minsLoaded: boolean
  status: string
  minDepositUsd: string | null
  minStreamUsd: string | null
  isFirstDeposit?: boolean
  validation: {
    depositBelowMin: boolean
    streamBelowMin: boolean
    overBalance: boolean
  }
}): string | null {
  if (params.canPay) return null
  if (!params.minsLoaded) return 'Loading vault minimums…'
  if (params.validation.overBalance) {
    return 'One-time deposit exceeds your G$ balance. Reduce the deposit amount.'
  }
  if (params.validation.depositBelowMin && params.minDepositUsd) {
    const prefix = params.isFirstDeposit === false ? 'Deposit' : 'First deposit'
    return `${prefix} must be at least ${formatMinUsdDisplay(params.minDepositUsd)}.`
  }
  if (params.validation.streamBelowMin && params.minStreamUsd) {
    return `Monthly stream must be at least ${formatMinUsdDisplay(params.minStreamUsd)}.`
  }
  if (params.status !== 'quote_ready' && params.status !== 'payment_failed') {
    return 'Enter a deposit or change the monthly stream amount to continue.'
  }
  return 'Adjust the amounts to continue.'
}

function formatUsd18(usd18: bigint): string {
  return (Number(usd18) / 1e18).toFixed(2)
}

async function readGdUsd18(
  publicClient: PublicClient,
  vault: Address,
  gdAmountWei: bigint,
): Promise<bigint> {
  if (gdAmountWei <= 0n) return 0n
  return publicClient.readContract({
    address: vault,
    abi: VAULT_MINIMUMS_ABI,
    functionName: 'gdUsdPerToken',
    args: [gdAmountWei],
  })
}

async function minGdWeiForUsdThreshold(
  publicClient: PublicClient,
  vault: Address,
  minUsd18: bigint,
): Promise<bigint> {
  const usdPerOneG = await readGdUsd18(publicClient, vault, ONE_G_WEI)
  if (usdPerOneG <= 0n) return minUsd18
  return (minUsd18 * ONE_G_WEI + usdPerOneG - 1n) / usdPerOneG
}

export async function fetchVaultPaymentMinimums(
  publicClient: PublicClient,
  vault: Address,
  payer?: Address,
  buyerBalance?: bigint,
): Promise<VaultPaymentMinimums> {
  const [minFirstDepositUsd, minMonthlyStreamUsd] = await Promise.all([
    publicClient.readContract({
      address: vault,
      abi: VAULT_MINIMUMS_ABI,
      functionName: 'minFirstDepositUsd',
    }),
    publicClient.readContract({
      address: vault,
      abi: VAULT_MINIMUMS_ABI,
      functionName: 'minMonthlyStreamUsd',
    }),
  ])

  const effectiveFirstDepositUsd = minFirstDepositUsd > ONE_USD_18 ? minFirstDepositUsd : ONE_USD_18
  let minDepositUsd: string | null = formatUsd18(effectiveFirstDepositUsd)
  let isFirstDeposit = true
  if (payer) {
    const totalDeposited = await publicClient.readContract({
      address: vault,
      abi: VAULT_MINIMUMS_ABI,
      functionName: 'totalDepositedGd',
      args: [payer],
    })
    if (totalDeposited > 0n && buyerBalance !== 0n) {
      const subsequentMinUsd = minFirstDepositUsd / 10n
      minDepositUsd = subsequentMinUsd > 0n ? formatUsd18(subsequentMinUsd) : null
      isFirstDeposit = false
    }
  }

  return {
    firstDepositUsd: formatUsd18(effectiveFirstDepositUsd),
    minDepositUsd,
    minStreamUsd: formatUsd18(minMonthlyStreamUsd),
    isFirstDeposit,
  }
}

export async function validateVaultPaymentAmounts(params: {
  publicClient: PublicClient
  vault: Address
  payer: Address
  buyerBalance?: bigint
  depositAmount: string
  streamAmount: string
  currentStreamAmount?: string | null
}): Promise<void> {
  const depositG = parseGAmount(params.depositAmount)
  const streamG = parseGAmount(params.streamAmount)
  const hasDeposit = depositG > 0
  const streamChanged = gToWei(params.streamAmount) !== gToWei(params.currentStreamAmount ?? '0')
  const hasStreamUpdate = streamChanged && streamG > 0

  if (!hasDeposit && !streamChanged) {
    throw new Error('Enter a deposit or change the monthly stream amount')
  }

  const [minFirstDepositUsd, minMonthlyStreamUsd, totalDeposited] = await Promise.all([
    params.publicClient.readContract({
      address: params.vault,
      abi: VAULT_MINIMUMS_ABI,
      functionName: 'minFirstDepositUsd',
    }),
    params.publicClient.readContract({
      address: params.vault,
      abi: VAULT_MINIMUMS_ABI,
      functionName: 'minMonthlyStreamUsd',
    }),
    params.publicClient.readContract({
      address: params.vault,
      abi: VAULT_MINIMUMS_ABI,
      functionName: 'totalDepositedGd',
      args: [params.payer],
    }),
  ])

  if (hasStreamUpdate) {
    const monthlyWei = gToWei(params.streamAmount)
    const streamUsd = await readGdUsd18(params.publicClient, params.vault, monthlyWei)
    if (streamUsd < minMonthlyStreamUsd) {
      const minWei = await minGdWeiForUsdThreshold(
        params.publicClient,
        params.vault,
        minMonthlyStreamUsd,
      )
      throw new Error(
        `Monthly stream must be at least ${formatMinGDisplay(minWei)} G$ (about ${formatMinUsdDisplay(formatUsd18(minMonthlyStreamUsd))} at the current G$ price)`,
      )
    }
  }

  if (hasDeposit) {
    const isFirstOrEmptyBuyer = totalDeposited === 0n || params.buyerBalance === 0n
    const requiredUsd = isFirstOrEmptyBuyer
      ? params.buyerBalance === 0n
        ? minFirstDepositUsd > ONE_USD_18
          ? minFirstDepositUsd
          : ONE_USD_18
        : minFirstDepositUsd
      : minFirstDepositUsd / 10n
    if (requiredUsd > 0n) {
      const depositWei = gToWei(params.depositAmount)
      const depositUsd = await readGdUsd18(params.publicClient, params.vault, depositWei)
      if (depositUsd < requiredUsd) {
        const minWei = await minGdWeiForUsdThreshold(
          params.publicClient,
          params.vault,
          requiredUsd,
        )
        const prefix = isFirstOrEmptyBuyer ? 'First deposit' : 'Deposit'
        throw new Error(
          `${prefix} must be at least ${formatMinGDisplay(minWei)} G$ (about ${formatMinUsdDisplay(formatUsd18(requiredUsd))} at the current G$ price)`,
        )
      }
    }
  }
}
