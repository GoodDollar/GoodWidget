import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { test } from 'node:test'

const require = createRequire(import.meta.url)
const registerPath = require.resolve('../dist/register.cjs')

function loadRegister() {
  delete require.cache[registerPath]
  return require(registerPath)
}

test('register() returns the tag without touching customElements when there is no DOM', () => {
  assert.equal(typeof globalThis.customElements, 'undefined')
  const { register } = loadRegister()
  assert.equal(register(), 'gw-ecosystem-widget')
  assert.equal(register('server-tag'), 'server-tag')
})

test('every tag gets its own constructor, so a custom tag works after the default one', () => {
  const defined = new Map()
  const constructors = new Set()
  globalThis.HTMLElement = class {}
  globalThis.customElements = {
    get: (name) => defined.get(name),
    define(name, constructor) {
      if (constructors.has(constructor)) throw new Error('NotSupportedError: constructor already used')
      if (defined.has(name)) throw new Error('NotSupportedError: name already used')
      constructors.add(constructor)
      defined.set(name, constructor)
    },
  }
  try {
    const { register } = loadRegister()
    assert.ok(defined.has('gw-ecosystem-widget'), 'importing registers the default tag')
    assert.equal(register('my-ecosystem-widget'), 'my-ecosystem-widget')
    assert.equal(register('my-ecosystem-widget'), 'my-ecosystem-widget')
    assert.equal(register(), 'gw-ecosystem-widget')
    assert.equal(register('second-ecosystem-widget'), 'second-ecosystem-widget')
    assert.equal(defined.size, 3)
    assert.equal(constructors.size, 3)
  } finally {
    delete globalThis.customElements
    delete globalThis.HTMLElement
  }
})
