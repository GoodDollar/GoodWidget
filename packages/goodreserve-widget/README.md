# GoodReserve widget embedding

`GoodReserveWidget` accepts `hideHeader?: boolean` (default `false`) to hide the title, network badge and subtitle while retaining swap controls and wallet/network recovery states.

Hosts can pass `addressOverride?: string | null`, `chainIdOverride?: number | null`, `connectOverride?: () => Promise<void>`, `switchChainOverride?: (chainId: number) => Promise<void>`, and `availableChainIdsOverride?: number[] | null` along with `provider`. These are forwarded to the widget's `GoodWidgetProvider`. `null` address/chain overrides explicitly clear the corresponding value; `undefined` uses provider tracking. Network switching tries the provider first and uses the override as core's fallback.

## Restricting chains

The widget supports Celo (`42220`) and XDC (`50`). `availableChainIdsOverride` is an allowlist that restricts Reserve to the listed chains:

- Standalone: `<GoodReserveWidget availableChainIdsOverride={[42220]} />` allows Celo only.
- Through `EcosystemWidget` (and its custom element, as the `supportedChains` property), key the list by widget: `supportedChains={{ goodreserve: [42220] }}`. The wrapper intersects it with Reserve's chains and with the host's own `availableChainIdsOverride` (if set), and passes the result to Reserve as `availableChainIdsOverride`.

When a chain is not allowed:

- **Selection:** it is not offered in the network selector.
- **Switching:** `switchChain` refuses it, and the switch-network action only targets an allowed chain.
- **Swapping:** if the wallet is on a disallowed chain, the widget shows the unsupported-chain state and does not bootstrap the SDK or fetch quotes. Before signing, the swap re-reads the live wallet chain and, if it is disallowed, stops with the unsupported-chain state instead of sending any transaction, even if the wallet never emitted a chain-change event.

An empty array (`[]`) allows no chains: nothing is offered, there is no switch target (the switch action is disabled), and no swap can be signed. `null` or `undefined` (the default) means no restriction, so both supported chains behave as before. A key omitted from `supportedChains` is likewise unrestricted.
