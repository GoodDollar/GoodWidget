declare const process: {
  env: Record<string, string | undefined>
}

interface Window {
  ethereum?: unknown
}

interface ImportMetaEnv {
  readonly VITE_REOWN_PROJECT_ID?: string
  readonly VITE_GOV_STAKING_RPC_URL?: string
  readonly VITE_GOV_STAKING_DEPOSITS_ENABLED?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

declare function setImmediate(callback: (...args: unknown[]) => void, ...args: unknown[]): number
