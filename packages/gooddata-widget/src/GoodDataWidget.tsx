/**
 * GoodDataWidget — top-level shell that owns dashboard registration/selection
 * and routing. Renders the single registered dashboard directly at the root
 * path when there is exactly one (the common case today), a picker linking
 * to each dashboard's stable subpath when there are several, and an explicit
 * "not found" page for any unmatched path — so direct navigation and page
 * refresh on a dashboard's own subpath always work. Does not wrap
 * TamaguiProvider itself; the host app supplies the theme provider, matching
 * every other GoodWidget package's convention.
 */
import React from 'react'
import { BrowserRouter, Link, Route, Routes, useParams } from 'react-router-dom'
import { Heading, Text, WidgetVersion, YStack } from '@goodwidget/ui'
import { version } from '../package.json'
import { getDashboard, listDashboards } from './dashboards/registry'
import type { DashboardDefinition } from './dashboards/types'

const CONTENT_MAX_WIDTH = 1120
const SITE_TITLE = 'GoodData Analytics'

const ManageTitleContext = React.createContext(false)

/** Sets the browser tab title while mounted and puts the previous one back on unmount. Does nothing
 * unless the host opted in with `manageDocumentTitle`, so an embedded widget never renames its host's tab. */
function useDocumentTitle(title: string) {
  const manageTitle = React.useContext(ManageTitleContext)
  React.useEffect(() => {
    if (!manageTitle || typeof document === 'undefined') return undefined
    const previousTitle = document.title
    document.title = title
    return () => {
      document.title = previousTitle
    }
  }, [manageTitle, title])
}

function dashboardTitle(dashboard: DashboardDefinition): string {
  return dashboard.title ?? `${SITE_TITLE} | ${dashboard.label}`
}

export interface GoodDataWidgetProps {
  /** Router basename, for when the host mounts this widget under a subpath rather than at the app root. */
  basename?: string
  /** Name the browser tab after the open dashboard. For a host page that is only this widget; leave it off when embedding. */
  manageDocumentTitle?: boolean
}

/** A router link in the theme's text color, underlined, so it stays readable and recognisable as a link in every theme and visit state. */
function PageLink({ to, children }: { to: string; children: React.ReactNode }) {
  return (
    <Link to={to}>
      <Text tone="default" textDecorationLine="underline">
        {children}
      </Text>
    </Link>
  )
}

function UnknownDashboardPage({ dashboardId }: { dashboardId?: string }) {
  useDocumentTitle(SITE_TITLE)
  return (
    <YStack gap="$3" data-testid="unknown-dashboard">
      <Heading level={2} tag="h1">
        Dashboard not found
      </Heading>
      <Text tone="soft">
        {dashboardId
          ? `"${dashboardId}" isn't a registered dashboard.`
          : "This page doesn't match a registered dashboard."}
      </Text>
      <PageLink to="/">Back to dashboards</PageLink>
    </YStack>
  )
}

function DashboardSelector() {
  const dashboards = listDashboards()
  useDocumentTitle(dashboards.length === 1 ? dashboardTitle(dashboards[0]) : SITE_TITLE)

  if (dashboards.length === 0) {
    return <Text tone="soft">No dashboards are registered.</Text>
  }

  // With exactly one dashboard registered, showing a picker just to click
  // through to the only option would be pointless friction — render it
  // directly, and it's still separately reachable at its own subpath.
  if (dashboards.length === 1) {
    const Dashboard = dashboards[0].component
    return <Dashboard />
  }

  return (
    <YStack gap="$4" data-testid="dashboard-selector">
      <Heading level={2} tag="h1">
        GoodData Dashboards
      </Heading>
      <YStack gap="$2">
        {dashboards.map((dashboard) => (
          <PageLink key={dashboard.id} to={`/${dashboard.path}`}>
            {dashboard.label}
          </PageLink>
        ))}
      </YStack>
    </YStack>
  )
}

function DashboardRoute() {
  const { dashboardId } = useParams<{ dashboardId: string }>()
  const dashboard = dashboardId ? getDashboard(dashboardId) : undefined

  if (!dashboard) {
    return <UnknownDashboardPage dashboardId={dashboardId} />
  }

  return <KnownDashboard dashboard={dashboard} />
}

function KnownDashboard({ dashboard }: { dashboard: DashboardDefinition }) {
  useDocumentTitle(dashboardTitle(dashboard))
  const Dashboard = dashboard.component
  return <Dashboard />
}

export function GoodDataWidget({ basename, manageDocumentTitle = false }: GoodDataWidgetProps = {}) {
  return (
    <ManageTitleContext.Provider value={manageDocumentTitle}>
    <YStack
      tag="main"
      width="100%"
      minHeight="100vh"
      backgroundColor="$background"
      alignItems="center"
      data-testid="gooddata-widget-page"
    >
      <YStack
        width="100%"
        maxWidth={CONTENT_MAX_WIDTH}
        paddingHorizontal="$6"
        paddingVertical="$8"
        $sm={{ paddingHorizontal: '$4', paddingVertical: '$6' }}
      >
        <BrowserRouter basename={basename}>
          <Routes>
            <Route path="/" element={<DashboardSelector />} />
            <Route path="/:dashboardId" element={<DashboardRoute />} />
            <Route path="*" element={<UnknownDashboardPage />} />
          </Routes>
        </BrowserRouter>
        <WidgetVersion name="GoodData" version={version} />
      </YStack>
    </YStack>
    </ManageTitleContext.Provider>
  )
}
