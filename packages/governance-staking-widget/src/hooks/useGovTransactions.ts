import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { FUSE_CHAIN_ID, RECEIPT_RETRY_MS } from '../constants.ts'
import { deriveHistoryRows, describeRow, logsForStaker, type HistoryRow } from '../history.ts'
import type { GovReceipt, GovStakingService } from '../widgetRuntimeContract'

export type GovTxKind = 'withdraw' | 'claim' | 'stake'
export type GovTxPhase = 'review' | 'awaiting_wallet' | 'confirming' | 'rejected' | 'failed'
export type GovTxStep = 'approve' | 'stake'

export interface GovTx {
  id: number
  kind: GovTxKind
  /** G$ in base units; null for a claim. */
  amount: bigint | null
  /** GOOD claimable at review time, shown as "Also pays out" (withdraw) or the claim amount. */
  good: bigint | null
  /** G$ that stays staked after a withdrawal, fixed at review time. */
  stakedAfter: bigint | null
  account: string
  chainId: number
  phase: GovTxPhase
  /** Stake flow only: the step the Stepper is on. */
  step: GovTxStep | null
  /** Stake flow only: false when the wallet's allowance already covers the amount. */
  needsApprove: boolean
  hash: string | null
  /** Submitted, but the receipt check timed out or failed; still pending and still being checked. */
  slow: boolean
  error: string | null
}

export interface GovNotice {
  account: string
  message: string
  hash: string | null
}

export interface GovCardError {
  account: string
  message: string
  hash: string | null
}

export const MESSAGES = {
  rejected: 'You declined in your wallet. Nothing was sent.',
  reverted: 'The transaction failed on Fuse and did not complete. Your stake is unchanged.',
  sendFailed: "We couldn't send the transaction. Nothing was submitted. Try again.",
  cancelled: 'The transaction was cancelled in your wallet. Nothing changed.',
  replaced:
    'The transaction was replaced by a different one in your wallet, so it did not complete. Check the replacement on the explorer.',
  accountChanged: 'The connected account changed. Close this and start again.',
  walletUnavailable: 'Your wallet is locked or disconnected. Reconnect it, then try again.',
  wrongNetwork: 'Your wallet is not on Fuse. Switch to Fuse, then try again.',
  approvedNotStaked: 'Approval confirmed. The stake was not sent.',
  otherPending:
    'Another transaction, from a different account or network, is still confirming. Wait for it to finish, then try again.',
} as const

const BUSY: ReadonlySet<GovTxPhase> = new Set(['awaiting_wallet', 'confirming'])

export function isBusyPhase(phase: GovTxPhase): boolean {
  return BUSY.has(phase)
}

const sameAddress = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()

/** Detects a wallet rejection anywhere along the error's cause chain. */
export function isUserRejection(error: unknown): boolean {
  let current: unknown = error
  for (let depth = 0; depth < 6 && current && typeof current === 'object'; depth += 1) {
    const candidate = current as {
      code?: unknown
      name?: unknown
      message?: unknown
      cause?: unknown
    }
    if (candidate.code === 4001 || candidate.code === 'ACTION_REJECTED') return true
    if (candidate.name === 'UserRejectedRequestError') return true
    if (
      typeof candidate.message === 'string' &&
      /user rejected|user denied|rejected the request|request rejected|denied transaction/i.test(
        candidate.message,
      )
    ) {
      return true
    }
    current = candidate.cause
  }
  return false
}

async function readLiveChainId(provider: unknown, fallback: number | null): Promise<number | null> {
  const request = (
    provider as { request?: (args: { method: string }) => Promise<unknown> } | null | undefined
  )?.request
  if (typeof request !== 'function') return fallback
  try {
    const raw = await (
      provider as { request: (args: { method: string }) => Promise<unknown> }
    ).request({
      method: 'eth_chainId',
    })
    const parsed = typeof raw === 'string' ? Number.parseInt(raw, 16) : Number(raw)
    return Number.isFinite(parsed) ? parsed : fallback
  } catch {
    return fallback
  }
}

interface UseGovTransactionsOptions {
  service: GovStakingService
  account: string | null
  chainId: number | null
  provider: unknown
  verifyAccount: () => Promise<string | null>
  /** Called with the receipt's block after a confirmed transaction, if account and chain still match. */
  onConfirmed: (blockNumber: bigint) => void
}

/**
 * Owns the single in-flight transaction for the widget.
 *
 * The transaction lives at widget level, not inside the drawer, so closing the
 * drawer never loses it: it keeps confirming in the background, shows as a
 * "Pending" row in History and settles into a notice or an error on the card.
 * Only one transaction runs at a time; pressing Withdraw or Claim again while
 * one is in flight reopens the drawer on it instead of starting a second.
 */
export function useGovTransactions({
  service,
  account,
  chainId,
  provider,
  verifyAccount,
  onConfirmed,
}: UseGovTransactionsOptions) {
  const [tx, setTx] = useState<GovTx | null>(null)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [notice, setNotice] = useState<GovNotice | null>(null)
  const [cardError, setCardError] = useState<GovCardError | null>(null)
  const [confirmedRows, setConfirmedRows] = useState<Record<string, HistoryRow[]>>({})

  const txRef = useRef<GovTx | null>(null)
  const drawerRef = useRef(false)
  const idRef = useRef(0)
  const contextRef = useRef({ account, chainId })
  const onConfirmedRef = useRef(onConfirmed)
  const invalidateRef = useRef<(() => void) | null>(null)
  const aliveRef = useRef(true)

  txRef.current = tx
  drawerRef.current = drawerOpen
  contextRef.current = { account, chainId }
  onConfirmedRef.current = onConfirmed

  useEffect(() => {
    aliveRef.current = true
    return () => {
      aliveRef.current = false
    }
  }, [])

  const patchTx = useCallback((id: number, patch: Partial<GovTx>) => {
    setTx((prev) => {
      if (!prev || prev.id !== id) return prev
      const next = { ...prev, ...patch }
      txRef.current = next
      return next
    })
  }, [])

  const dropTx = useCallback((id: number) => {
    setTx((prev) => {
      if (!prev || prev.id !== id) return prev
      txRef.current = null
      return null
    })
  }, [])

  const setDrawer = useCallback((open: boolean) => {
    drawerRef.current = open
    setDrawerOpen(open)
  }, [])

  // A transaction that has not been sent belongs to the account and network it was
  // reviewed on; once either changes it is discarded. One already sent keeps
  // confirming, but its drawer and Pending row are hidden from the new account.
  useEffect(() => {
    const current = txRef.current
    if (!current) return
    const matches =
      account !== null && sameAddress(current.account, account) && current.chainId === chainId
    if (matches) return
    if (!isBusyPhase(current.phase)) {
      setTx(null)
      setDrawer(false)
    } else if (drawerRef.current) {
      setDrawer(false)
    }
  }, [account, chainId, setDrawer])

  // "Switch to Fuse" is no longer true once the wallet is back on Fuse.
  useEffect(() => {
    if (chainId !== FUSE_CHAIN_ID) return
    setCardError((prev) => (prev?.message === MESSAGES.wrongNetwork ? null : prev))
  }, [chainId])

  const finish = useCallback(
    (
      kind: GovTxKind,
      owner: string,
      ownerChainId: number,
      rows: HistoryRow[],
      hash: string,
      blockNumber: bigint,
    ) => {
      const row = rows.find((candidate) => candidate.hash.toLowerCase() === hash.toLowerCase())
      const message = row
        ? describeRow(row)
        : kind === 'claim'
          ? 'Claim confirmed'
          : 'Transaction confirmed'
      const key = owner.toLowerCase()
      if (row) {
        setConfirmedRows((prev) => ({
          ...prev,
          [key]: [
            row,
            ...(prev[key] ?? []).filter(
              (existing) => existing.hash.toLowerCase() !== hash.toLowerCase(),
            ),
          ],
        }))
      }
      setNotice({ account: owner, message, hash })
      setCardError(null)
      const live = contextRef.current
      if (live.account && sameAddress(live.account, owner) && live.chainId === ownerChainId) {
        onConfirmedRef.current(blockNumber)
        invalidateRef.current?.()
      }
    },
    [],
  )

  const run = useCallback(
    async (initial: GovTx) => {
      const { id, account: owner, chainId: ownerChainId, kind } = initial
      const amount = initial.amount
      const settleFailure = (message: string, failedHash: string | null) => {
        const current = txRef.current
        const stillOwned = current !== null && current.id === id
        if (stillOwned && drawerRef.current) {
          patchTx(id, { phase: 'failed', error: message, hash: failedHash })
        } else {
          if (stillOwned) dropTx(id)
          setCardError({ account: owner, message, hash: failedHash })
        }
      }

      // Once Approve has confirmed, a failed or declined Stake must not claim nothing was sent.
      let approved = false

      const rejectOrFail = (error: unknown) => {
        if (!isUserRejection(error)) {
          settleFailure(approved ? MESSAGES.approvedNotStaked : MESSAGES.sendFailed, null)
          return
        }
        const message = approved ? MESSAGES.approvedNotStaked : MESSAGES.rejected
        const current = txRef.current
        if (current && current.id === id && drawerRef.current) {
          patchTx(id, { phase: 'rejected', error: message, hash: null })
        } else {
          if (current && current.id === id) dropTx(id)
          setCardError({ account: owner, message, hash: null })
        }
      }

      // The wallet, not this widget, decides what is signed, so ask it again before each request.
      const liveProblem = async (): Promise<string | null> => {
        const live = await verifyAccount().catch(() => null)
        if (live === null) return MESSAGES.walletUnavailable
        // With an address supplied by the host, verifyAccount answers with that address as it
        // was when this run began, so the account the widget shows now is checked as well.
        const shown = contextRef.current.account
        if (shown === null) return MESSAGES.walletUnavailable
        if (!sameAddress(live, owner) || !sameAddress(shown, owner)) return MESSAGES.accountChanged
        const liveChain = await readLiveChainId(provider, contextRef.current.chainId)
        if (liveChain !== FUSE_CHAIN_ID || liveChain !== ownerChainId) return MESSAGES.wrongNetwork
        return null
      }

      const startProblem = await liveProblem()
      if (startProblem !== null) {
        patchTx(id, { phase: 'failed', error: startProblem })
        return
      }

      // True while this run is still mounted, still the widget's transaction and the wallet
      // still shows the same account on Fuse. Otherwise it settles the failure and returns false.
      const canRequest = async (): Promise<boolean> => {
        if (!aliveRef.current || txRef.current?.id !== id) return false
        const problem = await liveProblem()
        if (!aliveRef.current || txRef.current?.id !== id) return false
        if (problem !== null) {
          settleFailure(problem, null)
          return false
        }
        return true
      }

      const context = { account: owner, provider }

      const refreshIfLive = (blockNumber: bigint) => {
        const liveNow = contextRef.current
        if (
          liveNow.account &&
          sameAddress(liveNow.account, owner) &&
          liveNow.chainId === ownerChainId
        ) {
          onConfirmedRef.current(blockNumber)
          invalidateRef.current?.()
        }
      }

      // A submitted transaction stays pending until a receipt exists. A timeout or an RPC
      // error while checking says nothing about the transaction, so keep checking.
      const confirmOne = async (
        hash: string,
        step: GovTxStep | null,
      ): Promise<GovReceipt | null> => {
        patchTx(id, { phase: 'confirming', hash, step, slow: false })
        while (aliveRef.current) {
          try {
            return await service.waitForReceipt(hash)
          } catch {
            patchTx(id, { slow: true })
            await new Promise((resolve) => setTimeout(resolve, RECEIPT_RETRY_MS))
          }
        }
        return null
      }

      // True when the transaction completed as sent (possibly sped up); otherwise it settles the
      // failure and returns false.
      const settleReceipt = (receipt: GovReceipt): boolean => {
        if (receipt.replacement === 'cancelled') {
          settleFailure(MESSAGES.cancelled, receipt.hash)
          refreshIfLive(receipt.blockNumber)
          return false
        }
        if (receipt.replacement === 'replaced') {
          settleFailure(MESSAGES.replaced, receipt.hash)
          refreshIfLive(receipt.blockNumber)
          return false
        }
        if (receipt.status !== 'success') {
          settleFailure(MESSAGES.reverted, receipt.hash)
          return false
        }
        return true
      }

      let hash: string
      try {
        if (kind === 'stake') {
          if (amount === null) throw new Error('missing amount')
          const position = await service.readPosition(owner)
          if (!(await canRequest())) return
          if (position.allowance < amount) {
            patchTx(id, { needsApprove: true })
            patchTx(id, { phase: 'awaiting_wallet', step: 'approve', error: null, hash: null })
            const approveHash = await service.approve(context, amount)
            const approval = await confirmOne(approveHash, 'approve')
            if (approval === null || !settleReceipt(approval)) return
            approved = true
            if (!(await canRequest())) return
          }
          patchTx(id, { phase: 'awaiting_wallet', step: 'stake', error: null, hash: null })
          hash = await service.stake(context, amount)
        } else if (kind === 'withdraw') {
          if (amount === null || amount <= 0n) throw new Error('missing amount')
          hash = await service.withdraw(context, amount)
        } else {
          hash = await service.claim(context)
        }
      } catch (error) {
        rejectOrFail(error)
        return
      }

      const receipt = await confirmOne(hash, kind === 'stake' ? 'stake' : null)
      if (receipt === null || !settleReceipt(receipt)) return
      let rows: HistoryRow[] = []
      try {
        rows = deriveHistoryRows(logsForStaker(receipt.logs, owner))
      } catch {
        rows = []
      }
      const current = txRef.current
      if (current && current.id === id) {
        dropTx(id)
        setDrawer(false)
      }
      finish(kind, owner, ownerChainId, rows, receipt.hash, receipt.blockNumber)
    },
    [dropTx, finish, patchTx, provider, service, setDrawer, verifyAccount],
  )

  const openReview = useCallback(
    (params: {
      kind: GovTxKind
      amount: bigint | null
      good: bigint | null
      stakedAfter?: bigint | null
      needsApprove?: boolean
    }) => {
      if (!account || chainId === null) return
      const current = txRef.current
      if (current && isBusyPhase(current.phase)) {
        if (sameAddress(current.account, account) && current.chainId === chainId) {
          setDrawer(true)
        } else {
          setCardError({ account, message: MESSAGES.otherPending, hash: null })
        }
        return
      }
      idRef.current += 1
      const next: GovTx = {
        id: idRef.current,
        kind: params.kind,
        amount: params.amount,
        good: params.good,
        stakedAfter: params.stakedAfter ?? null,
        account,
        chainId,
        phase: 'review',
        step: null,
        needsApprove: params.needsApprove ?? true,
        hash: null,
        slow: false,
        error: null,
      }
      txRef.current = next
      setTx(next)
      setNotice(null)
      setCardError(null)
      setDrawer(true)
    },
    [account, chainId, setDrawer],
  )

  const confirm = useCallback(() => {
    const current = txRef.current
    if (!current || isBusyPhase(current.phase)) return
    const started: GovTx = {
      ...current,
      phase: 'awaiting_wallet',
      step: current.kind === 'stake' ? (current.needsApprove ? 'approve' : 'stake') : null,
      error: null,
      hash: null,
      slow: false,
    }
    txRef.current = started
    setTx(started)
    void run(started)
  }, [run])

  const closeDrawer = useCallback(() => {
    const current = txRef.current
    setDrawer(false)
    if (current && !isBusyPhase(current.phase)) {
      txRef.current = null
      setTx(null)
    }
  }, [setDrawer])

  const dismissNotice = useCallback(() => setNotice(null), [])
  const dismissCardError = useCallback(() => setCardError(null), [])

  const owned =
    tx !== null && account !== null && sameAddress(tx.account, account) && tx.chainId === chainId
  const visibleTx = owned ? tx : null

  const pendingRow = useMemo<HistoryRow | null>(() => {
    if (
      !visibleTx ||
      visibleTx.phase !== 'confirming' ||
      !visibleTx.hash ||
      visibleTx.step === 'approve'
    ) {
      return null
    }
    return {
      hash: visibleTx.hash,
      kind: visibleTx.kind === 'stake' ? 'stake' : visibleTx.kind,
      amount: visibleTx.amount,
      good: null,
      blockNumber: null,
      logIndex: 0,
      status: 'pending',
    }
  }, [visibleTx])

  const accountKey = account?.toLowerCase() ?? null
  const accountConfirmed = accountKey ? (confirmedRows[accountKey] ?? []) : []

  const placeholders = useMemo<HistoryRow[]>(
    () => (pendingRow ? [pendingRow, ...accountConfirmed] : accountConfirmed),
    [pendingRow, accountConfirmed],
  )

  const forgetConfirmed = useCallback(
    (hashes: string[]) => {
      if (!accountKey || hashes.length === 0) return
      const known = new Set(hashes.map((hash) => hash.toLowerCase()))
      setConfirmedRows((prev) => {
        const existing = prev[accountKey]
        if (!existing) return prev
        const kept = existing.filter((row) => !known.has(row.hash.toLowerCase()))
        return kept.length === existing.length ? prev : { ...prev, [accountKey]: kept }
      })
    },
    [accountKey],
  )

  const bindInvalidate = useCallback((invalidate: () => void) => {
    invalidateRef.current = invalidate
  }, [])

  return {
    tx: visibleTx,
    busy: visibleTx !== null && isBusyPhase(visibleTx.phase),
    drawerOpen: drawerOpen && visibleTx !== null,
    notice: notice && account && sameAddress(notice.account, account) ? notice : null,
    cardError: cardError && account && sameAddress(cardError.account, account) ? cardError : null,
    placeholders,
    openReview,
    confirm,
    closeDrawer,
    dismissNotice,
    dismissCardError,
    forgetConfirmed,
    bindInvalidate,
  }
}
