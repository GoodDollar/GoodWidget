import assert from 'node:assert/strict'
import test from 'node:test'

import { FUSE_DEFAULT_RPC_URLS } from './network.ts'
import {
  TRANSACTION_ERROR_MESSAGES,
  TransactionReplacedError,
  describeTransactionError,
  explorerTransactionUrl,
  isReceiptTimeout,
  notifyHost,
  resolveRpcUrls,
} from './safety.ts'

test('uses the public Fuse endpoints when no rpcUrl is given', () => {
  assert.deepEqual(resolveRpcUrls(undefined), FUSE_DEFAULT_RPC_URLS)
})

test('accepts https endpoints and http only on loopback', () => {
  assert.deepEqual(resolveRpcUrls('https://rpc.example.org/fuse'), ['https://rpc.example.org/fuse'])
  assert.deepEqual(resolveRpcUrls('http://127.0.0.1:8545'), ['http://127.0.0.1:8545/'])
  assert.deepEqual(resolveRpcUrls('http://localhost:8545'), ['http://localhost:8545/'])
})

test('falls back to the defaults for unsafe or malformed rpcUrl values', () => {
  for (const rpcUrl of [
    'http://rpc.example.org',
    'ws://rpc.example.org',
    'javascript:alert(1)',
    'file:///etc/passwd',
    'https://user:secret@rpc.example.org',
    'https://user@rpc.example.org',
    'https://:secret@rpc.example.org',
    'http://localhost.evil.example',
    'not a url',
    '',
  ]) {
    assert.deepEqual(resolveRpcUrls(rpcUrl), FUSE_DEFAULT_RPC_URLS, rpcUrl)
  }
})

test('maps wallet and chain failures to fixed messages', () => {
  assert.equal(describeTransactionError({ code: 4001 }), TRANSACTION_ERROR_MESSAGES.rejected)
  assert.equal(
    describeTransactionError({ name: 'Outer', cause: { name: 'Inner', cause: { code: 4001 } } }),
    TRANSACTION_ERROR_MESSAGES.rejected,
  )
  assert.equal(
    describeTransactionError({ name: 'ChainMismatchError' }),
    TRANSACTION_ERROR_MESSAGES.wrongChain,
  )
  assert.equal(
    describeTransactionError({ cause: { name: 'InsufficientFundsError' } }),
    TRANSACTION_ERROR_MESSAGES.insufficientGas,
  )
})

test('never surfaces raw error text', () => {
  const leaky = new Error('POST https://rpc.internal/?key=abc123 failed: <script>alert(1)</script>')
  assert.equal(describeTransactionError(leaky), TRANSACTION_ERROR_MESSAGES.unknown)
  assert.equal(
    describeTransactionError({ name: 'constructor' }),
    TRANSACTION_ERROR_MESSAGES.unknown,
  )
  assert.equal(describeTransactionError(null), TRANSACTION_ERROR_MESSAGES.unknown)
  assert.equal(describeTransactionError('boom'), TRANSACTION_ERROR_MESSAGES.unknown)
})

test('builds explorer links only for well-formed transaction hashes', () => {
  const hash = `0x${'ab'.repeat(32)}`
  assert.equal(explorerTransactionUrl(hash), `https://explorer.fuse.io/tx/${hash}`)
  for (const value of [
    null,
    '',
    '0x1234',
    `0x${'zz'.repeat(32)}`,
    `${hash}/../../evil`,
    `javascript:${hash}`,
  ]) {
    assert.equal(explorerTransactionUrl(value), null, String(value))
  }
})

test('contains errors thrown by host callbacks', () => {
  const received: number[] = []
  notifyHost((payload: number) => received.push(payload), 7)
  assert.deepEqual(received, [7])
  assert.doesNotThrow(() =>
    notifyHost(() => {
      throw new Error('host bug')
    }, 1),
  )
  assert.doesNotThrow(() => notifyHost(undefined, 1))
})

test('reports a transaction cancelled or replaced in the wallet', () => {
  assert.equal(
    describeTransactionError(new TransactionReplacedError()),
    TRANSACTION_ERROR_MESSAGES.replaced,
  )
})

test('recognises only a receipt timeout as a reason to keep waiting', () => {
  const timeout = new Error('timed out')
  timeout.name = 'WaitForTransactionReceiptTimeoutError'
  assert.equal(isReceiptTimeout(timeout), true)
  assert.equal(isReceiptTimeout(new Error('timed out')), false)
  assert.equal(isReceiptTimeout({ name: 'WaitForTransactionReceiptTimeoutError' }), false)
  assert.equal(isReceiptTimeout(null), false)
})
