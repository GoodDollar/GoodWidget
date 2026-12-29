# Governance Staking Widget

The GOOD governance staking widget for the current GoodDollar `GovernanceStakingV2` contract on Fuse (chain 122): see your G$ stake and claimable GOOD, withdraw G$, claim GOOD and read your staking history.

```tsx
import { GovernanceStakingWidget } from '@goodwidget/governance-staking-widget'

<GovernanceStakingWidget provider={provider} />
```

For a Custom Element, import `@goodwidget/governance-staking-widget/register`. This import is safe during Node.js and Next.js server evaluation; it registers `<governance-staking-widget>` only in a browser. Set the injected EIP-1193 provider as an element property.

## Props

| Prop | Default | Purpose |
| --- | --- | --- |
| `provider` | none | Injected EIP-1193 provider. |
| `embedded` | `false` | Inside GoodWallet: no wallet or disconnect controls. |
| `depositsEnabled` | `false` | Shows the Stake flow (approve, then stake). Built and tested, hidden by default. |
| `rpcUrl` | public Fuse RPC | Reads and receipts use this RPC alone, e.g. a local fork. |
| `defaultTheme` | `dark` | `dark` or `light`. |
| `themeOverrides`, `config` | none | Passed to `GoodWidgetProvider`. |

## Behaviour

- Scope is the current Fuse staking contract only. There is no older or retired stake.
- Withdraw always sends the exact amount entered. It never sends `0`, because `withdrawStake(0)` withdraws everything.
- Withdrawing or claiming also pays out the pending GOOD, which the review step says.
- One transaction at a time. Closing the drawer does not cancel a transaction in flight; it shows as a pending row in History.
- History is derived from one raw `eth_getLogs` request, filtered to the connected staker, from the fixed lower bound block `15,977,106`. Rows are built per transaction hash. Block timestamps are only fetched for rows on screen.

## EIP-1193 capabilities

- `eth_accounts` and `eth_chainId` to read the connected wallet.
- `eth_requestAccounts` when the user selects **Connect wallet**.
- `wallet_switchEthereumChain` when the user selects **Switch to Fuse**.
- `eth_sendTransaction` when the user confirms a withdraw, claim or (when enabled) approve and stake.

Reads use the public Fuse RPC through `createViemFallbackClient`.

## Mocked runtime

`@goodwidget/governance-staking-widget/mocked` exports `createMockGovStakingService`, used by the Storybook fixtures and the Playwright tests. Pass it as the `service` prop. In a browser it exposes `window.__govMock` to release wallet prompts and receipts from tests.
