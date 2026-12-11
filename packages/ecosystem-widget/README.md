# Ecosystem Widget

Compose existing GoodWidget widgets inside one wallet-aware shell.

```tsx
import { EcosystemWidget } from '@goodwidget/ecosystem-widget'

<EcosystemWidget
  widgets={['citizen-claim', 'goodreserve', 'streaming', 'ai-credits']}
  provider={walletProvider}
  widgetProps={{ 'ai-credits': { backendUrl: 'https://example.com' } }}
/>
```

Only the selected enabled widget is imported and mounted. Changing selection
unmounts the previous widget; returning to it starts a new instance. In-progress
state and transaction progress are not guaranteed to be recovered on remount.
Switching does not itself cancel or resubmit a transaction. A transaction started
before switching can still complete, but its widget callback may not fire after
unmount. Check its status before submitting another transaction.

`provider`, `config`, `themeOverrides`, `defaultTheme`, and the wallet
`addressOverride`, `chainIdOverride`, `connectOverride`, `disconnectOverride`,
`switchChainOverride`, and `availableChainIdsOverride` follow
`GoodWidgetProvider`. `supportedChains` optionally narrows a widget's supported
chain IDs; it cannot add support for chains the widget does not support.
For custodial Citizen Claim, it restricts the configured per-chain clients
and client factory independently of the active wallet network and its available
chains. Changing the supported chain set remounts Citizen Claim.
`widgetProps` supplies widget-specific callbacks and configuration, including
AI Credits' `baseRpcUrl` and `celoRpcUrl`. Other widgets use their existing RPC
configuration; this wrapper does not replace their RPC clients.

## Custom RPC support per widget

The wrapper adds no RPC props and does not change the widgets' RPC
implementations. Support today, per widget:

| Widget | Custom RPC |
| --- | --- |
| AI Credits | Base and Celo, via `baseRpcUrl` and `celoRpcUrl` in `widgetProps['ai-credits']`. |
| GoodReserve | XDC read-only, via `xdcRpcUrl` in `widgetProps.goodreserve`. It is not used for the wallet signer. |
| Citizen Claim | Custom read clients in custodial mode only (`claimExecution` / `clientFactory`). Self-custody uses the built-in RPCs. |
| Streaming | No custom RPC support currently. |

Broader RPC support is a separate follow-up.

## Layout and connect screen

The shell is a bounded column: the header and the bottom bar stay pinned and
only the widget area scrolls, so the navigation stays reachable with long
content. The height is capped at the viewport (`100dvh`) with a 500px minimum;
it does not read an explicit height set on the host element. Set
`contentMaxWidth` (default 480) to widen the content column; the custom element
forwards it to the outer provider.

Until a wallet is connected the shell shows a connect screen and mounts or
requests no widget code. Once connected, the wallet is shared with every
widget, so switching does not prompt again. The connect screen is built from
existing `packages/ui` components and tokens (`ConnectPrompt`); PR #300's
design spec does not draw this state, so it is a documented design gap pending
a drawn frame.

Intentional behaviour:

- Both connect buttons are intended: the header button gives persistent access
  to connection, and the main-screen button is the primary call to action when
  disconnected. Both trigger the same wrapper-level connection flow.
- The bottom bar stays enabled before connect. Selecting a tab only changes the
  highlighted widget; the connect screen stays and no widget code is requested
  until a wallet connects, then the selected widget loads.
- "More" is disabled when four or fewer widgets are enabled. The wrapper
  supports exactly four widgets, so the drawer cannot be opened from the
  wrapper today; it is covered with mock entries on the `WidgetDrawer`
  primitive (Drawer Scroll story).

Known design notes against the PR #300 spec:

- `input.disabledOpacity` is referenced for the disabled BottomBarItem but is
  not defined in `packages/ui/src/presets.ts`. The existing 0.5 opacity is
  used; no token was added.
- The drawer row descriptions, inactive bottom-bar labels, and the secondary text on the connect and unavailable screens use `$colorSoft` in dark mode because
  `$placeholderColor` falls below 4.5:1 there (about 4.3:1 on the bar, 4.2:1 on the card). `$colorSoft` is about 10.6:1 and 10.2:1 in the GoodDollar preset. Light mode is unchanged.
- On a 390px screen the header title wraps to two lines to leave room for the
  network badge and wallet controls; the spec draws a single 64px row.

Set `nativeMode` for a host-owned native wallet. The wrapper waits for its
provider's account and presents neither connect nor disconnect controls. For
other hosts, the wallet chip uses the existing wallet controls: if no
`disconnectOverride` is supplied, it explains how to disconnect in the wallet.
For AppKit, use `useAppKitSession` from `@goodwidget/embed/appkit-provider` to
pass the existing session and supply a `disconnectOverride` that opens the
network settings with `disconnectLabel="Network settings"`.

The web component exposes the same configuration as JavaScript properties:

```html
<gw-ecosystem-widget></gw-ecosystem-widget>
<script type="module">
  import '@goodwidget/ecosystem-widget/register'
  const widget = document.querySelector('gw-ecosystem-widget')
  widget.widgets = ['citizen-claim', 'goodreserve']
  widget.provider = window.ethereum
  widget.defaultTheme = 'light'
</script>
```

`register` is synchronous and safe to import during server-side rendering (it
does nothing without `customElements`). It defines `gw-ecosystem-widget` by
default. To use another tag, call `register('my-tag')`; each tag gets a fresh
subclass because a custom element constructor cannot be defined twice.
Importing `@goodwidget/ecosystem-widget/register` registers the default tag.

Widget-specific callbacks are supplied through `widgetProps`. The custom
element also accepts `themeOverrides` and `config`, including the shared CSS
custom-property bridge from `@goodwidget/embed`.

## Outstanding human-only checks

Automated and simulated-wallet checks do not cover these:

- Live wallets: an injected wallet (MetaMask) connecting once and switching all
  four widgets; an AppKit/Reown session where the chip opens network settings;
  a native provider with `nativeMode`.
- Account change: the header chip follows an account change in simulated tests,
  but each widget's own data follows it only with live RPC. Confirm per widget
  with a real provider.
- Visual review of light and dark against the PR #300 reference, including
  contrast inside the widgets: AI Credits link pills look faint in light mode
  and the GoodReserve XDC chip has low contrast in light mode. Both are inside
  the widgets, outside the wrapper's scope, and unchanged here.
