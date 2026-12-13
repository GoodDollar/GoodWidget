import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useWallet } from '@goodwidget/core'
import type { EIP1193Provider } from '@goodwidget/core'
import {
  createPublicClient,
  createWalletClient,
  custom,
  fallback,
  http,
  type Address,
  type Hash,
  type PublicClient,
  type ReplacementReason,
  type TransactionReceipt,
} from 'viem'
import {
  FUSE_CHAIN,
  DEPOSIT_RELEASE,
  GOODDOLLAR_DECIMALS,
  GOODDOLLAR_FUSE_ADDRESS,
  GOOD_DECIMALS,
  GOVERNANCE_STAKING_ADDRESSES,
  GOVERNANCE_STAKING_RELEASES,
  goodDollarAbi,
  governanceStakingAbi,
  type GovernanceStakingRelease,
} from './contracts.ts'
import { formatTokenAmount, isAmountWithin } from './format.ts'
import { FUSE_CHAIN_ID, FUSE_CHAIN_PARAMETERS } from './network.ts'
import {
  TransactionReplacedError,
  TransactionRevertedError,
  describeNetworkSwitchError,
  describeTransactionError,
  isReceiptTimeout,
  isUnknownChainError,
  notifyHost,
  resolveRpcUrls,
} from './safety.ts'
import type {
  GovernanceStakingErrorDetail,
  GovernanceStakingPosition,
  GovernanceStakingSuccessDetail,
  GovernanceStakingTransaction,
  GovernanceStakingTransactionKind,
  GovernanceStakingWidgetAdapterResult,
  GovernanceStakingWidgetState,
} from './widgetRuntimeContract.ts'

export interface UseGovernanceStakingAdapterOptions {
  depositsEnabled?: boolean
  rpcUrl?: string
  onTransactionSuccess?: (detail: GovernanceStakingSuccessDetail) => void
  onTransactionError?: (detail: GovernanceStakingErrorDetail) => void
}

const RECEIPT_TIMEOUT_MS = 120_000
const POSITIONS_UNAVAILABLE = 'Your staking positions could not be loaded from Fuse.'

const DISCONNECTED_STATE: GovernanceStakingWidgetState = {
  status: 'disconnected',
  address: null,
  chainId: null,
  isWrongNetwork: false,
  networkError: null,
  positions: [],
  walletBalanceRaw: 0n,
  walletBalance: '0',
  stakeAllowanceRaw: 0n,
  depositsEnabled: false,
  transaction: null,
  error: null,
}

export async function readGovernanceStakingPosition(
  publicClient: PublicClient,
  release: GovernanceStakingRelease,
  account: Address,
): Promise<GovernanceStakingPosition> {
  const contract = { address: GOVERNANCE_STAKING_ADDRESSES[release], abi: governanceStakingAbi }
  const [userInfo, pendingRewardsRaw] = await Promise.all([
    publicClient.readContract({ ...contract, functionName: 'users', args: [account] }),
    publicClient.readContract({
      ...contract,
      functionName: 'getUserPendingReward',
      args: [account],
    }),
  ])
  const claimedRewardsRaw = userInfo.rewardMinted

  return {
    release,
    contractAddress: contract.address,
    stakedRaw: userInfo.amount,
    staked: formatTokenAmount(userInfo.amount, GOODDOLLAR_DECIMALS),
    pendingRewardsRaw,
    pendingRewards: formatTokenAmount(pendingRewardsRaw, GOOD_DECIMALS),
    claimedRewardsRaw,
    claimedRewards: formatTokenAmount(claimedRewardsRaw, GOOD_DECIMALS),
    isDeprecated: release !== DEPOSIT_RELEASE,
  }
}

export function isActivePosition(position: GovernanceStakingPosition): boolean {
  return position.stakedRaw > 0n || position.pendingRewardsRaw > 0n
}

export function useGovernanceStakingAdapter({
  depositsEnabled = false,
  rpcUrl,
  onTransactionSuccess,
  onTransactionError,
}: UseGovernanceStakingAdapterOptions = {}): GovernanceStakingWidgetAdapterResult {
  const { address, chainId, isConnected, provider, connect } = useWallet()
  const account = isConnected && address ? (address as Address) : null
  const isOnFuse = chainId === FUSE_CHAIN_ID

  const [state, setState] = useState<GovernanceStakingWidgetState>(DISCONNECTED_STATE)
  const positionsRef = useRef<GovernanceStakingPosition[]>([])
  const transactionInFlightRef = useRef(false)
  const loadSequenceRef = useRef(0)
  const mountedRef = useRef(true)

  const publicClient = useMemo(
    () =>
      createPublicClient({
        chain: FUSE_CHAIN,
        transport: fallback(resolveRpcUrls(rpcUrl).map((url) => http(url, { batch: true }))),
      }),
    [rpcUrl],
  )

  const walletClient = useMemo(
    () =>
      provider && account
        ? createWalletClient({
            account,
            chain: FUSE_CHAIN,
            transport: custom(provider as EIP1193Provider),
          })
        : null,
    [provider, account],
  )

  const refresh = useCallback(async () => {
    const sequence = (loadSequenceRef.current += 1)
    const isStale = () => sequence !== loadSequenceRef.current || !mountedRef.current

    if (!account) {
      positionsRef.current = []
      setState((previous) => ({
        ...DISCONNECTED_STATE,
        depositsEnabled,
        transaction: previous.transaction,
      }))
      return
    }

    setState((previous) => ({
      ...previous,
      status: previous.address === account && previous.status === 'ready' ? 'ready' : 'loading',
      positions: previous.address === account ? previous.positions : [],
      address: account,
      chainId: chainId ?? null,
      isWrongNetwork: !isOnFuse,
      networkError: isOnFuse ? null : previous.networkError,
      depositsEnabled,
      error: null,
    }))

    try {
      const goodDollar = { address: GOODDOLLAR_FUSE_ADDRESS, abi: goodDollarAbi }
      const [positions, walletBalanceRaw, stakeAllowanceRaw] = await Promise.all([
        Promise.all(
          GOVERNANCE_STAKING_RELEASES.map((release) =>
            readGovernanceStakingPosition(publicClient, release, account),
          ),
        ),
        publicClient.readContract({ ...goodDollar, functionName: 'balanceOf', args: [account] }),
        depositsEnabled
          ? publicClient.readContract({
              ...goodDollar,
              functionName: 'allowance',
              args: [account, GOVERNANCE_STAKING_ADDRESSES[DEPOSIT_RELEASE]],
            })
          : 0n,
      ])
      if (isStale()) return

      const activePositions = positions.filter(isActivePosition)
      positionsRef.current = activePositions
      setState((previous) => ({
        ...previous,
        status: activePositions.length > 0 ? 'ready' : 'empty',
        positions: activePositions,
        walletBalanceRaw,
        walletBalance: formatTokenAmount(walletBalanceRaw, GOODDOLLAR_DECIMALS),
        stakeAllowanceRaw,
      }))
    } catch {
      if (isStale()) return
      positionsRef.current = []
      setState((previous) => ({
        ...previous,
        status: 'error',
        positions: [],
        error: POSITIONS_UNAVAILABLE,
      }))
    }
  }, [account, chainId, depositsEnabled, isOnFuse, publicClient])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  useEffect(() => {
    positionsRef.current = []
  }, [account])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const setTransaction = useCallback((transaction: GovernanceStakingTransaction | null) => {
    if (mountedRef.current) setState((previous) => ({ ...previous, transaction }))
  }, [])

  const runTransaction = useCallback(
    async (
      kind: GovernanceStakingTransactionKind,
      release: GovernanceStakingRelease,
      amount: string | null,
      send: () => Promise<Hash>,
    ): Promise<boolean> => {
      const transaction = { kind, release, amount, error: null }
      const replacements: ReplacementReason[] = []
      let hash: Hash | null = null

      try {
        setTransaction({ ...transaction, hash, phase: 'awaiting-signature' })
        hash = await send()
        setTransaction({ ...transaction, hash, phase: 'confirming' })

        let receipt: TransactionReceipt | null = null
        while (!receipt) {
          try {
            receipt = await publicClient.waitForTransactionReceipt({
              hash,
              timeout: RECEIPT_TIMEOUT_MS,
              onReplaced: ({ reason }) => replacements.push(reason),
            })
          } catch (error: unknown) {
            if (!isReceiptTimeout(error) || !mountedRef.current) throw error
            setTransaction({ ...transaction, hash, phase: 'confirming', isDelayed: true })
          }
        }
        if (replacements.some((reason) => reason !== 'repriced')) {
          throw new TransactionReplacedError()
        }
        if (receipt.status !== 'success') throw new TransactionRevertedError()
        hash = receipt.transactionHash

        setTransaction({ ...transaction, hash, phase: 'success' })
        if (account) {
          notifyHost(onTransactionSuccess, {
            kind,
            release,
            address: account,
            amount,
            transactionHash: hash,
          })
        }
        return true
      } catch (error: unknown) {
        const reason = describeTransactionError(error)
        setTransaction({ ...transaction, hash, phase: 'error', error: reason })
        notifyHost(onTransactionError, { kind, release, address: account, reason })
        return false
      }
    },
    [account, onTransactionError, onTransactionSuccess, publicClient, setTransaction],
  )

  const withTransactionLock = useCallback(
    async (action: () => Promise<unknown>) => {
      if (transactionInFlightRef.current) return
      transactionInFlightRef.current = true
      try {
        await action()
      } finally {
        transactionInFlightRef.current = false
        await refresh()
      }
    },
    [refresh],
  )

  const withdraw = useCallback(
    async (release: GovernanceStakingRelease, amountRaw: bigint) => {
      const position = positionsRef.current.find((candidate) => candidate.release === release)
      if (!walletClient || !isOnFuse || !position) return
      if (!isAmountWithin(amountRaw, position.stakedRaw)) return

      await withTransactionLock(() =>
        runTransaction('withdraw', release, formatTokenAmount(amountRaw, GOODDOLLAR_DECIMALS), () =>
          walletClient.writeContract({
            address: GOVERNANCE_STAKING_ADDRESSES[release],
            abi: governanceStakingAbi,
            functionName: 'withdrawStake',
            args: [amountRaw],
          }),
        ),
      )
    },
    [isOnFuse, runTransaction, walletClient, withTransactionLock],
  )

  const claimRewards = useCallback(
    async (release: GovernanceStakingRelease) => {
      const position = positionsRef.current.find((candidate) => candidate.release === release)
      if (!walletClient || !isOnFuse || !position || position.pendingRewardsRaw <= 0n) return

      await withTransactionLock(() =>
        runTransaction('claim', release, null, () =>
          walletClient.writeContract({
            address: GOVERNANCE_STAKING_ADDRESSES[release],
            abi: governanceStakingAbi,
            functionName: 'withdrawRewards',
          }),
        ),
      )
    },
    [isOnFuse, runTransaction, walletClient, withTransactionLock],
  )

  const deposit = useCallback(
    async (amountRaw: bigint) => {
      if (!depositsEnabled || !walletClient || !account || !isOnFuse || amountRaw <= 0n) return

      const stakingAddress = GOVERNANCE_STAKING_ADDRESSES[DEPOSIT_RELEASE]
      const amount = formatTokenAmount(amountRaw, GOODDOLLAR_DECIMALS)
      const goodDollar = { address: GOODDOLLAR_FUSE_ADDRESS, abi: goodDollarAbi }

      await withTransactionLock(async () => {
        const [balanceRaw, allowanceRaw] = await Promise.all([
          publicClient.readContract({ ...goodDollar, functionName: 'balanceOf', args: [account] }),
          publicClient.readContract({
            ...goodDollar,
            functionName: 'allowance',
            args: [account, stakingAddress],
          }),
        ])
        if (!isAmountWithin(amountRaw, balanceRaw)) return

        if (allowanceRaw < amountRaw) {
          const approved = await runTransaction('approve', DEPOSIT_RELEASE, amount, () =>
            walletClient.writeContract({
              ...goodDollar,
              functionName: 'approve',
              args: [stakingAddress, amountRaw],
            }),
          )
          if (!approved) return
        }

        await runTransaction('deposit', DEPOSIT_RELEASE, amount, () =>
          walletClient.writeContract({
            address: stakingAddress,
            abi: governanceStakingAbi,
            functionName: 'stake',
            args: [amountRaw],
          }),
        )
      })
    },
    [
      account,
      depositsEnabled,
      isOnFuse,
      publicClient,
      runTransaction,
      walletClient,
      withTransactionLock,
    ],
  )

  const switchToFuse = useCallback(async () => {
    if (!provider) return
    const wallet = provider as EIP1193Provider
    setState((previous) => ({ ...previous, networkError: null }))
    try {
      try {
        await wallet.request({
          method: 'wallet_switchEthereumChain',
          params: [{ chainId: FUSE_CHAIN_PARAMETERS.chainId }],
        })
      } catch (error: unknown) {
        if (!isUnknownChainError(error)) throw error
        await wallet.request({ method: 'wallet_addEthereumChain', params: [FUSE_CHAIN_PARAMETERS] })
      }
    } catch (error: unknown) {
      if (mountedRef.current) {
        setState((previous) => ({ ...previous, networkError: describeNetworkSwitchError(error) }))
      }
    }
  }, [provider])

  const dismissTransaction = useCallback(() => {
    if (!transactionInFlightRef.current) setTransaction(null)
  }, [setTransaction])

  const actions = useMemo(
    () => ({
      connect: async () => {
        await connect()
      },
      switchToFuse,
      refresh,
      withdraw,
      claimRewards,
      deposit,
      dismissTransaction,
    }),
    [claimRewards, connect, deposit, dismissTransaction, refresh, switchToFuse, withdraw],
  )

  return { state, actions }
}
