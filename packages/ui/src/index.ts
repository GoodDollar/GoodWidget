// Config
export {
  createGoodWidgetConfig,
  createGoodWidgetThemes,
  mergeOverrideMaps,
  mergeThemeOverrides,
  defaultConfig,
  defaultPreset,
} from './config'
export type { TamaguiConfig } from './config'
export type {
  GoodWidgetConfig,
  GoodWidgetThemeOverrides,
  GoodWidgetThemes,
  GoodWidgetThemeValues,
  GoodWidgetTokenOverrides,
  GoodWidgetTokenValues,
  WidgetAnimationConfig,
  WidgetAnimationsPreset,
  WidgetComponentTheme,
  WidgetDesignPreset,
  WidgetDesignSemantics,
  WidgetFontDefinition,
  WidgetTypographyPreset,
} from './configTypes'

// Theme
export { defaultTokenValues, createGoodWidgetTokens, createThemeValues } from './theme'
export { defaultTokenPreset, goodWalletV2Preset } from './presets'

// createComponent + Manifest
export { createComponent } from './createComponent'
export { getThemeManifest, getComponentManifest, registerComponent, subscribeThemeManifest } from './manifest'
export type { ThemeManifest, ComponentManifestEntry } from './manifest'

// Layout
export { Container } from './components-test/Container'
export { Card } from './components/Card'
export { GlowCard } from './components/GlowCard'
export { Stack, XStack, YStack, ZStack } from './components-test/Stacks'
export { Separator } from './components/Separator'
export { ScrollArea } from './components-test/ScrollArea'

// Typography
export { Heading } from './components/Heading'
export { Text } from './components/Text'
export { WidgetVersion } from './components/WidgetVersion'
export type { WidgetVersionProps } from './components/WidgetVersion'
export { Anchor } from './components/Anchor'

// Inputs
export { Button, ButtonFrame, ButtonText, PillText } from './components/Button'
export type { ButtonProps } from './components/Button'
export { Input, InputFrame, InputLabel, InputError } from './components-test/Input'
export type { InputProps } from './components-test/Input'
export { Select } from './components-test/Select'
export type { SelectOption } from './components-test/Select'
export { Checkbox } from './components-test/Checkbox'
export { Switch } from './components-test/Switch'

// Feedback
export { Spinner } from './components-test/Spinner'
export {
  Toast,
  ToastContainer,
  createToast,
  updateToast,
  removeToast,
  useToast,
} from './components/Toast'
export type { ToastStatus, ToastConfig, ToastItem } from './components/Toast'

// Tooltip — hover/focus/tap label bubble that escapes overflow clipping
export { Tooltip } from './components/Tooltip'
export type { TooltipProps } from './components/Tooltip'
export { Alert } from './components-test/Alert'
export { Badge, BadgeText } from './components-test/Badge'
export { Drawer } from './components/Drawer'
export {
  NextTaskModal,
  NEXT_TASK_HEADLINE,
  NEXT_TASK_SUPPORTING_COPY,
  NEXT_TASK_RECOMMENDED_LABEL,
  NEXT_TASK_SKIP_LABEL,
  NEXT_TASK_STATUS_LABEL,
  NAVIGATION_FAILED_TOAST_MESSAGE,
  REJECTED_URL_TOAST_MESSAGE,
} from './components/NextTaskModal'
export type { NextTaskModalProps, NextTaskContent, NextTaskDismissReason } from './components/NextTaskModal'
export { NextTaskCtaCard } from './components/NextTaskCtaCard'
export { PageWizardProvider, PageWizardShell, usePageWizard } from './components/PageWizard'
export type { PageWizardContextValue, PageWizardStep } from './components/PageWizard'
export { Stepper } from './components/Stepper'
export type { StepperProps, StepperStepItem, StepperStepStatus } from './components/Stepper'
export { ProgressBar } from './components/ProgressBar'
export type { ProgressBarProps } from './components/ProgressBar'

// Icon — new component with inline SVG registry and semantic color/size props
export { Icon } from './components/Icon'
export type { IconName, IconSize, IconColor, IconProps } from './components/Icon'

// Activity icons — re-exported originals from @tamagui/lucide-icons for the
// widget "activity" glyph spec (#127). See components/ActivityIcons.ts.
export { CalendarDays, UserPlus, Megaphone, Waves, HandCoins, ShoppingCart } from './components/ActivityIcons'

// Stat icons — re-exported originals from @tamagui/lucide-icons for the glyphs
// on widget stat cards. See components/StatIcons.ts.
export { Coins, Repeat, Gift, Wallet, TrendingUp } from './components/StatIcons'

export { Sparkles, MoreHorizontal } from './components/EcosystemIcons'

// Dialog — new component backed by imperative store
export {
  GoodWidgetDialog,
  createDialog,
  updateDialogStatus,
  closeDialog,
  useDialog,
} from './components/Dialog'
export type { DialogConfig, DialogStatus } from './components/Dialog'

// Analytics
export { Scorecard, ScorecardGrid } from './components/Scorecard'
export type {
  ScorecardProps,
  ScorecardTrend,
  ScorecardVariant,
  ScorecardSize,
  ScorecardGridProps,
  ScorecardTooltip,
} from './components/Scorecard'
export { SkeletonBlock } from './components/Skeleton'
export type { SkeletonBlockProps } from './components/Skeleton'
export { formatMetricValue } from './utils/formatMetricValue'
export type { MetricFormat } from './utils/formatMetricValue'
export { resolveThemeColor } from './utils/resolveThemeColor'
export { PieDonutChart } from './components/PieDonutChart'
export type {
  PieDonutChartProps,
  PieDonutChartDataItem,
  PieDonutChartVariant,
  PieDonutChartSort,
} from './components/PieDonutChart'
export { Carousel } from './components/Carousel'
export type { CarouselProps } from './components/Carousel'
export { BarChart } from './components/BarChart'
export type {
  BarChartProps,
  BarChartDataItem,
  BarChartVariant,
  BarChartLayout,
  BarChartPadding,
  BarChartTooltipOptions,
  BarChartSegment,
  BarChartLegendItem,
} from './components/BarChart'
export { LineAreaChart } from './components/LineAreaChart'
export type {
  LineAreaChartProps,
  LineAreaChartDataItem,
  LineAreaChartSeriesDef,
  LineAreaChartReferenceLine,
  LineAreaChartSecondaryAxis,
  LineAreaChartVariant,
  LineAreaChartInterpolation,
  LineAreaChartPadding,
  LineAreaChartTooltipOptions,
} from './components/LineAreaChart'
export { DataTable } from './components/DataTable'
export type {
  DataTableProps,
  DataTableColumnDef,
  DataTableSort,
  DataTableVariant,
  DataTableColumnType,
  DataTableColumnAlign,
  DataTableSortDirection,
} from './components/DataTable'

// Web3
export { AddressDisplay } from './components-test/AddressDisplay'
export { WalletInfo } from './components-test/WalletInfo'
export { PermissionList, PermissionRow } from './components/PermissionRow'
export type { PermissionRowProps } from './components/PermissionRow'
export { WalletChip } from './components/WalletChip'
export type { WalletChipProps } from './components/WalletChip'
export { TokenAmount } from './components/TokenAmount'
export { TransactionButton } from './components-test/TransactionButton'
export { ChainBadge, getChainDisplayName } from './components-test/ChainBadge'

// Patterns / Composites
export { BottomAppBar } from './components/BottomAppBar'
export type { BottomAppBarProps } from './components/BottomAppBar'
export { BottomBarItem } from './components/BottomBarItem'
export type { BottomBarItemProps } from './components/BottomBarItem'
export { EcosystemHeader } from './components/EcosystemHeader'
export type { EcosystemHeaderProps } from './components/EcosystemHeader'
export { WidgetListRow } from './components/WidgetListRow'
export type { WidgetListRowProps } from './components/WidgetListRow'
export { WidgetUnavailable } from './components/WidgetUnavailable'
export type { WidgetUnavailableProps } from './components/WidgetUnavailable'
export { ConnectPrompt } from './components/ConnectPrompt'
export type { ConnectPromptProps } from './components/ConnectPrompt'
export { WidgetDrawer } from './components/WidgetDrawer'
export type { WidgetDrawerProps } from './components/WidgetDrawer'
export { MiniAppShell } from './components/MiniAppShell'
export { CircularActionButton } from './components/CircularActionButton'
export type { CircularActionButtonProps } from './components/CircularActionButton'
export { WidgetTabs } from './components/WidgetTabs'
export { Accordion } from './components/Accordion'
export type { AccordionProps, AccordionItem } from './components/Accordion'
export { ActionSheet } from './components-test/ActionSheet'
export { TokenInput } from './components-test/TokenInput'

export { copyTextToClipboard } from './clipboard'
