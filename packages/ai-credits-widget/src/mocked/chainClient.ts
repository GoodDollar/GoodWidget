import type { AccountRef } from '../backendTypes'
import { BASE_CHAIN_ID, type AiCreditsChainClient } from '../chainClient'
import { ANTSEED_DEPOSITS_BASE_ADDRESS, buildSetOperatorPayload } from '../operatorConsent'
import { buildQuoteAmounts } from '../quoteMath'
import type { SignerOperatorStatus, OperatorConsentPayloadResponse } from '../operatorConsent'
import type {
  AiCreditsOnChainBalance,
  AiCreditsQuote,
  AiCreditsRemainingCredits,
} from '../widgetRuntimeContract'

/** An empty deposits account: nothing available and nothing locked in channels. */
const EMPTY_ON_CHAIN_BALANCE: AiCreditsOnChainBalance = { availableUsd: '0', lockedUsd: '0' }

const mockOperatorAcceptedSigners = new Set<string>()
// Revocation has to outrank the constructor's `operatorAccepted`, otherwise a mock seeded
// as consented could never report the withdrawal and waitForOperatorRevoke would spin.
const mockOperatorRevokedSigners = new Set<string>()

function normalizeAddress(address: string): string {
  return address.toLowerCase()
}

export function markMockOperatorConsent(signer: string): void {
  const normalized = normalizeAddress(signer)
  mockOperatorRevokedSigners.delete(normalized)
  mockOperatorAcceptedSigners.add(normalized)
}

export function clearMockOperatorConsent(signer: string): void {
  const normalized = normalizeAddress(signer)
  mockOperatorAcceptedSigners.delete(normalized)
  mockOperatorRevokedSigners.add(normalized)
}

export class MockAiCreditsChainClient implements AiCreditsChainClient {
  private operatorAccepted: boolean
  private readonly gdUsdPerToken: number
  private readonly goodIdVerified: boolean
  private readonly buyerBalances: Record<string, bigint>
  private readonly onChainBalance: AiCreditsOnChainBalance | null

  constructor(
    options: {
      operatorAccepted?: boolean
      gdUsdPerToken?: number
      goodIdVerified?: boolean
      buyerBalances?: Record<string, bigint>
      /** Balance the deposits contract reports; `null` makes the read fail, as a Base RPC outage would. */
      onChainBalance?: AiCreditsOnChainBalance | null
    } = {},
  ) {
    this.operatorAccepted = options.operatorAccepted ?? false
    this.gdUsdPerToken = options.gdUsdPerToken ?? 0.0015
    this.goodIdVerified = options.goodIdVerified ?? false
    this.buyerBalances = Object.fromEntries(
      Object.entries(options.buyerBalances ?? {}).map(([buyer, balance]) => [
        normalizeAddress(buyer),
        balance,
      ]),
    )
    // `undefined` means "not configured" (empty account); an explicit `null` means "read fails".
    this.onChainBalance =
      options.onChainBalance === undefined ? EMPTY_ON_CHAIN_BALANCE : options.onChainBalance
  }

  async getBuyerStoredBalance(buyer: string): Promise<bigint> {
    if (this.onChainBalance === null) {
      throw new Error('Mock buyer balance read failed')
    }
    const normalizedBuyer = normalizeAddress(buyer)
    if (normalizedBuyer in this.buyerBalances) {
      return this.buyerBalances[normalizedBuyer]!
    }
    return BigInt(this.onChainBalance.availableUsd) + BigInt(this.onChainBalance.lockedUsd)
  }

  async isGoodIdVerified(): Promise<boolean> {
    return this.goodIdVerified
  }

  async fetchGdUsdPerToken(): Promise<number> {
    return this.gdUsdPerToken
  }

  async buildQuote(depositG: string, streamG: string): Promise<AiCreditsQuote> {
    return buildQuoteAmounts(depositG, streamG)
  }

  async getSignerOperatorStatus(ref: AccountRef): Promise<SignerOperatorStatus> {
    const payer = normalizeAddress(ref.payer)
    const signer = normalizeAddress(ref.signer)
    const operatorAddress = '0x0000000000000000000000000000000000000004'
    const operatorAccepted =
      !mockOperatorRevokedSigners.has(signer) &&
      (this.operatorAccepted || mockOperatorAcceptedSigners.has(signer))
    return {
      enabled: true,
      account: payer,
      signerAddress: signer,
      operatorAddress,
      currentOperator: operatorAccepted
        ? operatorAddress
        : '0x0000000000000000000000000000000000000000',
      operatorAccepted,
      consentNonce: '0',
    }
  }

  async buildOperatorConsentPayload(
    ref: AccountRef,
    operatorStatus?: SignerOperatorStatus,
  ): Promise<OperatorConsentPayloadResponse> {
    const status = operatorStatus ?? (await this.getSignerOperatorStatus(ref))
    if (!status.enabled || !status.operatorAddress) {
      return {
        enabled: false,
        account: normalizeAddress(ref.payer),
        signerAddress: normalizeAddress(ref.signer),
      }
    }
    return {
      enabled: true,
      account: normalizeAddress(ref.payer),
      signerAddress: normalizeAddress(ref.signer),
      typedData: buildSetOperatorPayload(
        BASE_CHAIN_ID,
        ANTSEED_DEPOSITS_BASE_ADDRESS,
        status.operatorAddress,
        BigInt(status.consentNonce),
        { name: 'AntseedDeposits', version: '1' },
      ),
    }
  }

  async getWithdrawableUsd(): Promise<string> {
    return '0'
  }

  async getOnChainBalance(): Promise<AiCreditsOnChainBalance> {
    if (this.onChainBalance === null) {
      throw new Error('Mock on-chain balance read failed')
    }
    return this.onChainBalance
  }

  async getRemainingCredits(): Promise<AiCreditsRemainingCredits> {
    return {
      principalUsd: '0',
      bonusUsd: '0',
      lockedBonusUsd: '0',
      earnedBonusUsd: '0',
      withdrawalUnlockAt: '0',
    }
  }

  async getSignerAuthNonce(): Promise<bigint> {
    return 0n
  }
}
