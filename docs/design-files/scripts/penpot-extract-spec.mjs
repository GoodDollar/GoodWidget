const SHAPE_TYPE_NAMES = {
  board: 'board',
  text: 'text',
  rectangle: 'rect',
  ellipse: 'ellipse',
  path: 'path',
  group: 'group',
  boolean: 'boolean',
  image: 'image',
  'svg-raw': 'svg',
}

// Token properties whose resolved number is theme-independent, so it is safe (and useful for
// verification) to report the resolved value next to the token name.
const RESOLVABLE_TEXT_TOKEN_PROPS = ['fontSize', 'fontWeight', 'letterSpacing']

const roundToTwoDecimals = (value) => Math.round(value * 100) / 100

// Copies only the keys of `source` whose value is neither null nor a default.
function pickNonDefault(source, defaults) {
  const picked = {}
  for (const key of Object.keys(defaults)) {
    const value = source[key]
    if (value !== null && value !== undefined && value !== defaults[key]) picked[key] = value
  }
  return picked
}

// Layout facts of a flex board: direction, alignment, gaps and padding as raw numbers.
// Token bindings for the same properties are reported separately under `tokens`.
function describeFlexLayout(flex) {
  const layout = {
    direction: flex.dir,
    alignItems: flex.alignItems,
    justifyContent: flex.justifyContent,
    gap: { row: flex.rowGap, column: flex.columnGap },
    padding: {
      top: flex.topPadding,
      right: flex.rightPadding,
      bottom: flex.bottomPadding,
      left: flex.leftPadding,
    },
  }
  if (flex.wrap && flex.wrap !== 'nowrap') layout.wrap = flex.wrap
  return layout
}

// Raw (non-token) visual values. Anything listed here is a value the design did NOT bind to a
// token, which the translator reports so that unbound values are visible, not silently copied.
function describeUnboundVisuals(shape, tokens) {
  const raw = {}

  if (shape.fills && shape.fills.length > 0 && !tokens.fill) {
    raw.fills = shape.fills.map((fill) => ({
      color: fill.fillColor,
      opacity: fill.fillOpacity,
    }))
  }

  if (shape.strokes && shape.strokes.length > 0) {
    raw.strokes = shape.strokes.map((stroke) => ({
      // Colour is only reported when it is not token-bound.
      color: tokens.strokeColor ? undefined : stroke.strokeColor,
      width: stroke.strokeWidth,
      alignment: stroke.strokeAlignment,
      style: stroke.strokeStyle,
    }))
  }

  const hasRadiusToken = Object.keys(tokens).some((name) => name.startsWith('borderRadius'))
  if (!hasRadiusToken && shape.borderRadius) {
    raw.borderRadius = [
      shape.borderRadiusTopLeft,
      shape.borderRadiusTopRight,
      shape.borderRadiusBottomRight,
      shape.borderRadiusBottomLeft,
    ]
  }

  if (shape.opacity !== null && shape.opacity !== undefined && shape.opacity !== 1) {
    raw.opacity = shape.opacity
  }

  if (shape.shadows && shape.shadows.length > 0) {
    raw.shadows = shape.shadows.map((shadow) => ({
      style: shadow.style,
      offsetX: shadow.offsetX,
      offsetY: shadow.offsetY,
      blur: shadow.blur,
      spread: shadow.spread,
      color: shadow.color && shadow.color.color,
      opacity: shadow.color && shadow.color.opacity,
    }))
  }

  if (shape.blur) raw.blur = shape.blur

  return raw
}

// Typography of a text shape. fontSize/fontWeight/letterSpacing are the resolved numbers, so a
// reviewer can check them against the token value without opening Penpot.
function describeText(shape) {
  return {
    characters: shape.characters,
    fontFamily: shape.fontFamily,
    fontSize: Number(shape.fontSize),
    fontWeight: shape.fontWeight,
    lineHeight: Number(shape.lineHeight),
    letterSpacing: Number(shape.letterSpacing),
    align: shape.align,
    growType: shape.growType,
  }
}

// Sizing behaviour: "fix" = fixed size, "auto" = hug content, "fill" = fill the parent.
function describeSizing(shape) {
  const layoutChild = shape.layoutChild
  const horizontal = shape.horizontalSizing || (layoutChild && layoutChild.horizontalSizing)
  const vertical = shape.verticalSizing || (layoutChild && layoutChild.verticalSizing)
  const sizing = {}
  if (horizontal) sizing.horizontal = horizontal
  if (vertical) sizing.vertical = vertical
  return sizing
}

// Placement facts that only exist for a child of a flex board.
function describeFlexChild(shape) {
  const layoutChild = shape.layoutChild
  if (!layoutChild) return {}
  const child = {}
  if (layoutChild.absolute) child.absolute = true
  if (layoutChild.alignSelf && layoutChild.alignSelf !== 'auto') child.alignSelf = layoutChild.alignSelf
  const margins = pickNonDefault(layoutChild, {
    topMargin: 0,
    rightMargin: 0,
    bottomMargin: 0,
    leftMargin: 0,
    minWidth: null,
    maxWidth: null,
    minHeight: null,
    maxHeight: null,
  })
  return Object.keys(margins).length > 0 ? { ...child, constraints: margins } : child
}

// Overrides that a component instance can carry: changed text, hidden layers. Path glyph
// overrides are not machine readable, so icons are listed in the feature's meta.json instead.
function describeInstanceOverrides(instance) {
  const texts = []
  const hiddenLayers = []
  const visit = (shape, pathSegments) => {
    for (const child of shape.children || []) {
      const childPath = [...pathSegments, child.name]
      if (child.hidden) {
        hiddenLayers.push(childPath.join('/'))
        continue
      }
      if (child.type === 'text') texts.push({ layer: childPath.join('/'), characters: child.characters })
      visit(child, childPath)
    }
  }
  visit(instance, [])
  const nestedInstances = describeNestedInstances(instance)
  return nestedInstances.length > 0 ? { texts, hiddenLayers, nestedInstances } : { texts, hiddenLayers }
}

// Component instances nested inside an instance, with the variant each one is set to. This is
// where state lives (e.g. which BottomBarItem inside a BottomAppBar is "active"), so without it
// two frames in different states would export identically. Every descendant of a nested copy is
// itself reported as a copy by Penpot, so only the copy roots are kept: a descendant is skipped
// when it belongs to the same component as its nearest copy ancestor.
function describeNestedInstances(instance) {
  const nestedInstances = []
  const visit = (shape, pathSegments, ancestorComponentName) => {
    for (const child of shape.children || []) {
      const childPath = [...pathSegments, child.name]
      let childAncestorComponentName = ancestorComponentName
      if (child.isComponentCopyInstance && child.isComponentCopyInstance()) {
        const component = child.component()
        // Only variant-carrying copies hold state; plain copies are fully described by their component.
        if (component.name !== ancestorComponentName && component.variantProps) {
          nestedInstances.push({
            layer: childPath.join('/'),
            component: component.name,
            variant: component.variantProps,
          })
        }
        childAncestorComponentName = component.name
      }
      visit(child, childPath, childAncestorComponentName)
    }
  }
  visit(instance, [], instance.component().name)
  return nestedInstances
}

// One spec node. Component instances are emitted as references (component + variant +
// overrides); everything else is expanded recursively.
function describeNode(shape, parentIsFlex) {
  const tokens = shape.tokens || {}
  const node = {
    name: shape.name,
    type: SHAPE_TYPE_NAMES[shape.type] || shape.type,
    size: [roundToTwoDecimals(shape.width), roundToTwoDecimals(shape.height)],
  }
  if (shape.hidden) node.hidden = true

  const sizing = describeSizing(shape)
  if (Object.keys(sizing).length > 0) node.sizing = sizing

  if (parentIsFlex) {
    const flexChild = describeFlexChild(shape)
    if (Object.keys(flexChild).length > 0) node.flexChild = flexChild
  } else if (shape.parent) {
    // Outside a flex board the position relative to the parent is part of the design.
    node.position = [roundToTwoDecimals(shape.parentX), roundToTwoDecimals(shape.parentY)]
  }

  if (Object.keys(tokens).length > 0) node.tokens = { ...tokens }

  const unboundVisuals = describeUnboundVisuals(shape, tokens)
  if (Object.keys(unboundVisuals).length > 0) node.unbound = unboundVisuals

  if (shape.type === 'text') {
    node.text = describeText(shape)
    return node
  }

  if (shape.isComponentCopyInstance && shape.isComponentCopyInstance()) {
    const component = shape.component()
    node.instanceOf = { component: component.name, variant: component.variantProps || null }
    node.overrides = describeInstanceOverrides(shape)
    return node
  }

  if (shape.type === 'board') {
    if (shape.flex) node.layout = describeFlexLayout(shape.flex)
    if (shape.clipContent === false) node.clipContent = false
  }

  if (shape.children && shape.children.length > 0) {
    const isFlexBoard = Boolean(shape.flex)
    node.children = shape.children.map((child) => describeNode(child, isFlexBoard))
  }
  return node
}

// A component with all its variants. Variant containers hold one main shape per variant;
// a plain component main is a single variant without properties.
function describeComponent(topLevelBoard) {
  const isVariantContainer = topLevelBoard.isVariantContainer && topLevelBoard.isVariantContainer()
  const mainShapes = isVariantContainer ? topLevelBoard.children : [topLevelBoard]
  const variants = mainShapes.map((main) => {
    const component = main.component()
    const root = describeNode(main, false)
    // The main's position inside the variant container is canvas layout, not design.
    delete root.position
    return {
      properties: component.variantProps || null,
      annotation: component.annotation || undefined,
      root,
    }
  })
  return { name: topLevelBoard.name, variants }
}

import { mkdir, readdir, rename, unlink, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const ROOT = '00000000-0000-0000-0000-000000000000'
const TOKEN_KEYS = {
  fontFamily: 'fontFamilies', p1: 'paddingTop', p2: 'paddingRight',
  p3: 'paddingBottom', p4: 'paddingLeft', r1: 'borderRadiusTopLeft',
  r2: 'borderRadiusTopRight', r3: 'borderRadiusBottomRight', r4: 'borderRadiusBottomLeft',
}

function textRuns(content) {
  if (!content || typeof content !== 'object') return []
  return 'text' in content ? [content] : (content.children ?? []).flatMap(textRuns)
}

function textValue(content) {
  if (!content || typeof content !== 'object') return ''
  if ('text' in content) return content.text
  return (content.children ?? []).map(textValue).join(content.type === 'paragraph-set' ? '\n' : '')
}

function pageByName(file, name) {
  const pages = Object.values(file.data?.pagesIndex ?? {}).filter((p) => p.name === name || p.id === name)
  if (pages.length !== 1) throw new Error('Expected one API page for: ' + name)
  if (!pages[0].objects?.[ROOT]) throw new Error('Page object data is missing: ' + name)
  return pages[0]
}

function readShapes(page, files) {
  const objects = page.objects
  function visit(id, active = new Set()) {
    const o = objects[id]
    if (!o || active.has(id)) throw new Error('Missing or cyclic Penpot shape: ' + id)
    const chain = new Set(active).add(id)
    const type = { frame: 'board', rect: 'rectangle', svgRaw: 'svg-raw' }[o.type] ?? o.type
    const par = objects[o.parentId]
    const component = o.componentId && files.get(o.componentFile)?.data.components?.[o.componentId]
    if (o.componentId && !component) throw new Error('Unresolved Penpot component: ' + o.name + ' (' + o.componentId + ')')
    const variant = component?.variantProperties
    const fields = textRuns(o.content)[0] ?? {}
    const x = o.x ?? o.selrect?.x, y = o.y ?? o.selrect?.y
    const horizontalSizing = o.layoutItemHSizing ?? 'fix'
    const verticalSizing = o.layoutItemVSizing ?? 'fix'
    const h = o.layoutPadding ?? {}
    const m = o.layoutItemMargin ?? {}
    const tokens = Object.fromEntries(Object.entries(o.appliedTokens ?? {}).map(([key, value]) => [TOKEN_KEYS[key] ?? key, value]))
    return {
      ...o, ...fields, type, x, y, tokens, parent: par,
      parentX: x - (par?.x ?? par?.selrect?.x ?? 0), parentY: y - (par?.y ?? par?.selrect?.y ?? 0),
      width: o.width ?? o.selrect?.width, height: o.height ?? o.selrect?.height,
      characters: textValue(o.content), align: fields.textAlign,
      borderRadius: o.r1 || o.r2 || o.r3 || o.r4,
      borderRadiusTopLeft: o.r1 ?? 0, borderRadiusTopRight: o.r2 ?? 0,
      borderRadiusBottomRight: o.r3 ?? 0, borderRadiusBottomLeft: o.r4 ?? 0,
      clipContent: !o.showContent,
      horizontalSizing, verticalSizing,
      flex: o.layout === 'flex' ? {
        dir: o.layoutFlexDir, alignItems: o.layoutAlignItems,
        justifyContent: o.layoutJustifyContent, wrap: o.layoutWrapType,
        rowGap: o.layoutGap?.rowGap ?? 0, columnGap: o.layoutGap?.columnGap ?? 0,
        topPadding: h.p1 ?? 0, rightPadding: h.p2 ?? 0,
        bottomPadding: h.p3 ?? 0, leftPadding: h.p4 ?? 0,
      } : undefined,
      layoutChild: par?.layout === 'flex' ? {
        horizontalSizing, verticalSizing, absolute: o.layoutItemAbsolute,
        alignSelf: o.layoutItemAlignSelf,
        topMargin: m.m1 ?? 0, rightMargin: m.m2 ?? 0, bottomMargin: m.m3 ?? 0, leftMargin: m.m4 ?? 0,
        minWidth: o.layoutItemMinW, maxWidth: o.layoutItemMaxW,
        minHeight: o.layoutItemMinH, maxHeight: o.layoutItemMaxH,
      } : undefined,
      shadows: o.shadow,
      isComponentCopyInstance: () => Boolean(o.componentId && o.shapeRef && !o.mainInstance),
      isComponentMainInstance: () => o.mainInstance === true,
      isVariantContainer: () => o.type === 'frame' && (o.shapes ?? []).some((s) => objects[s]?.mainInstance && objects[s]?.variantId === o.id),
      component: () => component && {
        ...component,
        variantProps: variant?.length ? Object.fromEntries(variant.map(({ name, value }) => [name, value])) : null,
      },
      // Penpot stores children back-to-front; the handoff reads front-to-back.
      children: [...(o.shapes ?? [])].reverse().map((child) => visit(child, chain)),
    }
  }
  return visit(ROOT).children
}

export function extractSpec(file, componentsName, journeyName, linkedFiles = []) {
  const files = new Map([file, ...linkedFiles].map((f) => [f.id, f]))
  const components = readShapes(pageByName(file, componentsName), files)
    .filter((shape) => shape.type === 'board' && (shape.isVariantContainer() || shape.isComponentMainInstance()))
    .map(describeComponent).sort((a, b) => a.name.localeCompare(b.name, 'en'))
  const top = readShapes(pageByName(file, journeyName), files)
  const annotations = new Map()
  for (const shape of top.filter((shape) => shape.type === 'text')) {
    if (annotations.has(shape.name)) throw new Error('Duplicate journey annotation: ' + shape.name)
    annotations.set(shape.name, shape.characters)
  }
  const frames = top.filter((shape) => shape.type === 'board').map((shape) => {
    const step = Number(/^(\d+)\s*[·.)-]/u.exec(shape.name)?.[1])
    if (!Number.isSafeInteger(step) || step < 1) throw new Error('Journey frame needs a numbered name: ' + shape.name)
    return { name: shape.name, step, transitions: annotations.get('Transition: ' + shape.name) ?? 'none', root: describeNode(shape, false) }
  }).sort((a, b) => a.step - b.step)
  if (!frames.length || !components.length) throw new Error('Expected nonempty component and journey pages')
  if (new Set(frames.map(({ step }) => step)).size !== frames.length) throw new Error('Duplicate journey step')
  const notes = (annotations.get('Journey notes') ?? '').replace(/^Source: Notion spec "[^"]*" \(status [^)]*\)\.\s*/u, '')
  return { components, frames, notes }
}

async function requestFile(id, token) {
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) throw new Error('Expected a Penpot file UUID')
  const headers = { Accept: 'application/json', 'Content-Type': 'application/json' }
  if (token) headers.Authorization = 'Token ' + token
  const response = await fetch('https://design.penpot.app/api/main/methods/get-file', {
    method: 'POST', headers, body: JSON.stringify({ id }), redirect: 'error', signal: AbortSignal.timeout(30000),
  })
  if (!response.ok) throw new Error('Penpot get-file failed (HTTP ' + response.status + ')')
  const file = await response.json()
  if (file.id !== id || !file.data?.pagesIndex) throw new Error('Penpot returned an unexpected file')
  return file
}

async function cli([feature, fileId, componentsName, journeyName]) {
  if (!feature || !fileId || !componentsName || !journeyName) {
    throw new Error('Usage: penpot-extract-spec.mjs <feature-dir> <file-uuid> <components-page> <journey-page>')
  }
  const token = process.env.PENPOT_PAT // Optional for local use; OneCLI injects it for DesignAgent.
  const file = await requestFile(fileId, token)
  const refs = new Set()
  for (const name of [componentsName, journeyName]) {
    for (const o of Object.values(pageByName(file, name).objects)) {
      if (o.componentFile && o.componentFile !== fileId) refs.add(o.componentFile)
    }
  }
  const linked = await Promise.all([...refs].map((id) => requestFile(id, token)))
  const { frames, components, notes } = extractSpec(file, componentsName, journeyName, linked)
  const dir = path.join(feature, 'spec')
  for (const d of ['components', 'journey']) await mkdir(path.join(dir, d), { recursive: true, mode: 0o700 })
  const outputs = {
    components: new Set(components.map((_, i) => String(i + 1).padStart(4, '0') + '.json')),
    journey: new Set(frames.map(({ step }) => String(step).padStart(4, '0') + '.json')),
  }
  const stale = []
  for (const [subdir, names] of Object.entries(outputs)) {
    for (const name of await readdir(path.join(dir, subdir))) {
      if (name.endsWith('.json') && !/^\d{4,}\.json$/.test(name)) {
        throw new Error('Move the old local export out of ' + path.join(dir, subdir) + ' before regenerating')
      }
      if (/^\d{4,}\.json$/.test(name) && !names.has(name)) stale.push(path.join(dir, subdir, name))
    }
  }
  const save = async (fileName, value) => {
    const target = path.join(dir, fileName)
    await writeFile(target + '.tmp', JSON.stringify(value, null, 2) + '\n', { mode: 0o600 })
    await rename(target + '.tmp', target)
  }
  await save('journey.json', { notes, frames: frames.map(({ root, ...summary }) => summary) })
  for (const [i, component] of components.entries()) await save('components/' + String(i + 1).padStart(4, '0') + '.json', component)
  for (const frame of frames) await save('journey/' + String(frame.step).padStart(4, '0') + '.json', frame)
  for (const fileName of stale) await unlink(fileName)
  console.log('Penpot revision ' + file.revn + ': exported ' + components.length + ' components and ' + frames.length + ' journey frames.')
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  cli(process.argv.slice(2)).catch((e) => { console.error(e.message); process.exitCode = 1 })
}
