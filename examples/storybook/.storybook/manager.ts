import { addons } from 'storybook/internal/manager-api'

addons.setConfig({
  sidebar: {
    collapsedRoots: ['qa'],
    // Keep the existing QA story IDs and direct links.
    renderLabel: (item) =>
      item.type === 'root' && item.id === 'qa'
        ? 'QA - Mocked flows and states for agent/human review'
        : item.name,
  },
})
