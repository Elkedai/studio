import { test } from 'vitest'
import assert from 'node:assert/strict'
import { authVars, themeCss } from '../../src/runtime/theme/css'
import { TOKENS, UI_MAP } from '../../src/runtime/theme/tokens'

const block = (css: string, selector: string) => css.slice(css.indexOf(selector), css.indexOf('}', css.indexOf(selector)))

test('light block declares every token, radius and ui mapping', () => {
  const light = block(themeCss(), ':host, .light {')
  for (const [t, v] of Object.entries(TOKENS.light)) assert.ok(light.includes(`--st-${t}: ${v};`))
  assert.ok(light.includes('--st-r-lg: 12px;'))
  for (const [ui, t] of Object.entries(UI_MAP)) assert.ok(light.includes(`${ui}: var(--st-${t});`))
})

test('dark block repeats the ui mapping with dark values', () => {
  const dark = block(themeCss(), '.dark {')
  for (const [t, v] of Object.entries(TOKENS.dark)) assert.ok(dark.includes(`--st-${t}: ${v};`))
  for (const [ui, t] of Object.entries(UI_MAP)) assert.ok(dark.includes(`${ui}: var(--st-${t});`))
})

test('brand colour lands in the light block only', () => {
  const css = themeCss({ brandColor: '#2b5fad' })
  assert.ok(block(css, ':host, .light {').includes('--st-primary: #2b5fad;'))
  assert.ok(block(css, '.dark {').includes('--st-primary: #f3f4f6;'))
})

test('injected value never reaches the css', () => {
  assert.ok(!themeCss({ brandColor: 'red; } * { display: none' }, () => {}).includes('display: none'))
})

test('authVars: defaults without options', () => {
  assert.deepEqual(authVars({}), {
    '--sa-text': '#111827', '--sa-muted': '#4b5563', '--sa-bg': '#ffffff', '--sa-surface': '#f3f4f6',
    '--sa-border': '#838a95', '--sa-line': '#d1d5db', '--sa-error': '#b91c1c', '--sa-success': '#15803d',
    '--sa-primary': '#111827', '--sa-focus': '#2451d6',
  })
})

test('authVars: brand and accent from config', () => {
  const v = authVars({ brandColor: '#0b5cad', accentColor: '#1d4ed8' })
  assert.equal(v['--sa-primary'], '#0b5cad')
  assert.equal(v['--sa-focus'], '#1d4ed8')
})

test('authVars: unreadable brand falls back', () => {
  assert.equal(authVars({ brandColor: '#f5a623' }, () => {})['--sa-primary'], '#111827')
})
