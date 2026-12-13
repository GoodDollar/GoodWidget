# @goodwidget/governance-staking-widget

Manage GOOD governance staking positions on Fuse: withdraw staked G$ and claim GOOD rewards.

```tsx
import { GovernanceStakingWidget } from '@goodwidget/governance-staking-widget'

<GovernanceStakingWidget provider={window.ethereum} />
```

```html
<script type="module">
  import '@goodwidget/governance-staking-widget/register'
</script>
<gw-governance-staking-widget></gw-governance-staking-widget>
```

## Props

| Prop                   | Default        | Purpose                                                                    |
| ---------------------- | -------------- | -------------------------------------------------------------------------- |
| `provider`             | detected       | EIP-1193 wallet provider                                                   |
| `depositsEnabled`      | `false`        | Shows the form for staking more G$ in the current contract                 |
| `rpcUrl`               | public Fuse RPCs | Fuse endpoint for reads. Must be `https`, or `http` on loopback          |
| `defaultTheme`         | `dark`         | `light` or `dark`                                                          |
| `config`, `themeOverrides` | none       | Widget and host theming                                                    |
| `onTransactionSuccess` | none           | Called with `{ kind, release, address, amount, transactionHash }`          |
| `onTransactionError`   | none           | Called with `{ kind, release, address, reason }`                           |

## Contracts

| Release | Address                                      | Supported actions                 |
| ------- | -------------------------------------------- | --------------------------------- |
| v2      | `0xB7C3e738224625289C573c54d402E9Be46205546` | Withdraw, claim GOOD, deposit     |
| v1      | `0xFAF457Fb4A978Be059506F6CD41f9B30fCa753b0` | Withdraw only                     |

The v1 contract mints its rewards to a superseded GOOD token (`0x3A92…4DFf`), not the live one, so the widget shows v1 rewards as retired GOOD and marks Claim unavailable. A v1 withdrawal still pays out those retired-token rewards, as the contract requires.

Contract addresses are fixed in the package and cannot be changed by the host.

## Verify against a Fuse fork

```sh
anvil --fork-url https://rpc.fuse.io --port 8546 --auto-impersonate
pnpm --filter @goodwidget/governance-staking-widget verify:fork
```

With the fork running, the `QA / GovernanceStakingWidget / Fuse Fork / Simulated Staker` story drives the widget in a browser as a real staker, with no wallet extension. To run that flow as a test:

```sh
GSW_FORK=1 pnpm exec playwright test tests/widgets/governance-staking-widget/fork.spec.ts
```

The run spends the stakers' positions, so restart the fork before repeating it. `rpc.fuse.io` keeps only recent state, so a fork from it stops serving reads after a few minutes; start it right before a run, or pass an archive endpoint to `--fork-url`.
