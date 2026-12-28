import { useCallback, useEffect, useRef, useState } from 'react'
import type { Address, PublicClient } from 'viem'
import type { AiCreditsChainClient } from './chainClient'
import { fetchVaultPaymentMinimums, type VaultPaymentMinimums } from './vaultMinimums'

type MinimumsRequest = {
  payer: string | null
  buyer: string | null
  chainClient: AiCreditsChainClient
  publicClient: Promise<PublicClient>
  vault: Address
  skipValidation: boolean
}

type MinimumsResult = MinimumsRequest & {
  revision: number
  identityGeneration: number
  minimums: VaultPaymentMinimums | null
  minimumError: string | null
}

type BalanceResult = MinimumsRequest & {
  revision: number
  identityGeneration: number
  buyerBalance: bigint | null
  balanceError: string | null
}

/** Loads payment minimums without letting a prior buyer's exemption survive selection changes. */
export function usePaymentMinimums(request: MinimumsRequest) {
  const { payer, buyer, chainClient, publicClient, vault, skipValidation } = request
  const [revision, setRevision] = useState(0)
  const [minimumsResult, setMinimumsResult] = useState<MinimumsResult | null>(null)
  const [balanceResult, setBalanceResult] = useState<BalanceResult | null>(null)
  const identityRef = useRef<MinimumsRequest | null>(null)
  const identityGenerationRef = useRef(0)
  const previousIdentity = identityRef.current
  if (
    !previousIdentity ||
    previousIdentity.payer !== payer ||
    previousIdentity.buyer !== buyer ||
    previousIdentity.chainClient !== chainClient ||
    previousIdentity.publicClient !== publicClient ||
    previousIdentity.vault !== vault ||
    previousIdentity.skipValidation !== skipValidation
  ) {
    identityGenerationRef.current += 1
    identityRef.current = { payer, buyer, chainClient, publicClient, vault, skipValidation }
  }
  const identityGeneration = identityGenerationRef.current
  const refresh = useCallback(() => setRevision((previous) => previous + 1), [])

  useEffect(() => {
    if (!payer || !buyer) return
    let cancelled = false
    const identity = {
      payer,
      buyer,
      chainClient,
      publicClient,
      vault,
      skipValidation,
      revision,
      identityGeneration,
    }
    void Promise.resolve(
      skipValidation
        ? Promise.resolve({
            firstDepositUsd: '1.00',
            minDepositUsd: '1.00',
            minStreamUsd: '1.00',
            isFirstDeposit: true,
          })
        : publicClient.then((client) => fetchVaultPaymentMinimums(client, vault, payer as Address)),
    ).then(
      (minimums) => {
        if (cancelled) return
        setMinimumsResult({ ...identity, minimums, minimumError: null })
      },
      () => {
        if (cancelled) return
        setMinimumsResult({
          ...identity,
          minimums: null,
          minimumError: 'Could not load vault minimums. Refresh to try again.',
        })
      },
    )
    void Promise.resolve(
      skipValidation ? Promise.resolve(0n) : chainClient.getBuyerStoredBalance(buyer),
    ).then(
      (buyerBalance) => {
        if (cancelled) return
        setBalanceResult({ ...identity, buyerBalance, balanceError: null })
      },
      () => {
        if (cancelled) return
        setBalanceResult({
          ...identity,
          buyerBalance: null,
          balanceError: 'Could not check buyer balance. Refresh to try again.',
        })
      },
    )
    return () => {
      cancelled = true
    }
  }, [payer, buyer, chainClient, publicClient, vault, skipValidation, revision, identityGeneration])

  const minimumsCurrent =
    minimumsResult &&
    minimumsResult.payer === payer &&
    minimumsResult.buyer === buyer &&
    minimumsResult.chainClient === chainClient &&
    minimumsResult.publicClient === publicClient &&
    minimumsResult.vault === vault &&
    minimumsResult.skipValidation === skipValidation &&
    minimumsResult.revision === revision &&
    minimumsResult.identityGeneration === identityGeneration
      ? minimumsResult
      : null
  const balanceCurrent =
    balanceResult &&
    balanceResult.payer === payer &&
    balanceResult.buyer === buyer &&
    balanceResult.chainClient === chainClient &&
    balanceResult.publicClient === publicClient &&
    balanceResult.vault === vault &&
    balanceResult.skipValidation === skipValidation &&
    balanceResult.revision === revision &&
    balanceResult.identityGeneration === identityGeneration
      ? balanceResult
      : null

  return {
    minDepositUsd:
      balanceCurrent?.buyerBalance === 0n
        ? (minimumsCurrent?.minimums?.firstDepositUsd ?? null)
        : (minimumsCurrent?.minimums?.minDepositUsd ?? null),
    minStreamUsd: minimumsCurrent?.minimums?.minStreamUsd ?? null,
    isFirstDeposit:
      balanceCurrent?.buyerBalance === 0n || (minimumsCurrent?.minimums?.isFirstDeposit ?? true),
    depositBlockedReason:
      minimumsCurrent?.minimumError ??
      balanceCurrent?.balanceError ??
      (!balanceCurrent || balanceCurrent.buyerBalance === null
        ? 'Checking buyer balance...'
        : null),
    refresh,
  }
}
