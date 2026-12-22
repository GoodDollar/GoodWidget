# Governance Staking web app

This Vite app renders `GovernanceStakingWidget` on its own page, connected through Reown AppKit.
Run it with `pnpm --filter @goodwidget/governance-staking-web dev` (port 3005).

## Configuration

| Variable | Purpose | Fallback |
| --- | --- | --- |
| `VITE_REOWN_PROJECT_ID` | Reown project ID used for wallet connection. | None; the page says wallet connection is not configured. |

Keep local values in `.env.local`, which is ignored by Git. The widget reads the Fuse staking
contract through the public Fuse RPC and needs no other configuration.
