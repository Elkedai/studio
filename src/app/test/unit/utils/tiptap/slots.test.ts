import { expect, test, it, describe } from 'vitest'
import { getSlotDisplay, getComponentLabel } from '../../../../src/utils/tiptap/slots'
import type { ComponentMeta } from '../../../../src/types/editor'

describe('getSlotDisplay', () => {
  const componentMeta: ComponentMeta = {
    name: 'AuthorCard',
    path: '/path/to/AuthorCard.vue',
    meta: {
      props: [],
      slots: [],
      events: [],
      studio: {
        slots: {
          title: { label: 'Heading' },
          description: { label: 'Short description', description: 'Displayed under the title' },
        },
      },
    },
  }

  test('returns the studio label and description when annotated', () => {
    expect(getSlotDisplay(componentMeta, 'title')).toEqual({ label: 'Heading' })
    expect(getSlotDisplay(componentMeta, 'description')).toEqual({
      label: 'Short description',
      description: 'Displayed under the title',
    })
  })

  test('falls back to the slot name when not annotated', () => {
    expect(getSlotDisplay(componentMeta, 'footer')).toEqual({ label: 'footer' })
    expect(getSlotDisplay(undefined, 'default')).toEqual({ label: 'default' })
  })
})

describe('getComponentLabel', () => {
  const meta = (studio?: Record<string, unknown>) => ({ name: 'ProofStrip', path: '', meta: { props: [], slots: [], events: [], studio } }) as unknown as ComponentMeta
  it('uses the Studio meta label', () => {
    expect(getComponentLabel('proof-strip', meta({ label: 'Bewijsstrook' }))).toBe('Bewijsstrook')
  })
  it('falls back to the title-cased name without a label or meta', () => {
    expect(getComponentLabel('proof-strip', meta({}))).toBe('Proof Strip')
    expect(getComponentLabel('proof-strip', undefined)).toBe('Proof Strip')
    expect(getComponentLabel('u-button', undefined)).toBe('Button')
  })
})
