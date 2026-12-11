import React, { useState } from 'react'
import { GoodWidgetProvider, useWallet } from '@goodwidget/core'
import type { CitizenClaimWidgetProps } from '@goodwidget/citizen-claim-widget'

function WalletState() {
  const { isConnected, address } = useWallet()
  return <output data-testid="claim-wallet">{isConnected ? `connected ${address}` : 'disconnected'}</output>
}

export function CitizenClaimWidget(props: CitizenClaimWidgetProps) {
  const [result, setResult] = useState('')
  const tryFactory = async (chainId: number) => {
    try {
      await props.clientFactory?.({ provider: {}, address: '0x1234', chainId })
      setResult(`allowed ${chainId}`)
    } catch {
      setResult(`blocked ${chainId}`)
    }
  }
  return (
    <GoodWidgetProvider
      provider={props.provider as React.ComponentProps<typeof GoodWidgetProvider>['provider']}
      addressOverride={props.addressOverride}
      chainIdOverride={props.chainIdOverride}
      connectOverride={props.connectOverride}
      availableChainIdsOverride={props.availableChainIdsOverride}
    >
      <WalletState />
      <output data-testid="claim-clients">
        {Object.keys(props.claimExecution?.clientsByChain ?? {}).sort().join(',')}
      </output>
      <output data-testid="claim-available">{props.availableChainIdsOverride?.join(',')}</output>
      <output data-testid="factory-result">{result}</output>
      <button onClick={() => void tryFactory(122)}>Factory Fuse</button>
      <button onClick={() => void tryFactory(42220)}>Factory Celo</button>
    </GoodWidgetProvider>
  )
}
