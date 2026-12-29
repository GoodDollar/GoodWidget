# Governance Staking web app

This Vite app renders `GovernanceStakingWidget` on its own page, connected through Reown AppKit.
Run it with `pnpm --filter @goodwidget/governance-staking-web dev` (port 3005).

## Configuration

| Variable | Purpose | Fallback |
| --- | --- | --- |
| `VITE_REOWN_PROJECT_ID` | Reown project ID used for wallet connection. | None; the page says wallet connection is not configured. |
| `VITE_GOV_STAKING_RPC_URL` | RPC used alone for reads and receipts, e.g. a local fork. | The public Fuse RPC. |
| `VITE_GOV_STAKING_DEPOSITS_ENABLED` | `true` shows the Stake flow (approve, then stake). | Hidden. |

Keep local values in `.env.local`, which is ignored by Git. The widget reads the Fuse staking
contract through the public Fuse RPC and needs no other configuration.

## Running against a local Fuse fork

1. `anvil --fork-url https://rpc.fuse.io --port 8546` (chain id 122).
2. Point the wallet's Fuse network at `http://127.0.0.1:8546`, so its writes land on the fork, and fund the test account with G$ on the fork.
3. In `.env.local` set `VITE_GOV_STAKING_RPC_URL=http://127.0.0.1:8546`, so the widget's reads and receipts use the same fork, and `VITE_GOV_STAKING_DEPOSITS_ENABLED=true` for the stake run.
4. Run the app and check Withdraw, Claim, Stake (approve, then stake) and the gas the wallet shows.
