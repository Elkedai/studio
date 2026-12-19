import { describe, it, expect } from 'vitest'
import { computed, createSSRApp, defineComponent, h, provide } from 'vue'
import type { ComputedRef } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { formFieldInjectionKey, useFormField } from '@nuxt/ui/composables/useFormField'
import { useLinkFormField } from '../../../src/composables/useLinkFormField'

// Child = what a Nuxt UI input (UInputMenu) does: useFormField() reads the injected field unguarded.
async function render(field: Record<string, unknown> | undefined, hasSummary: boolean) {
  let describedBy: string | undefined
  let viaFieldHint: boolean | undefined
  const Input = defineComponent({
    setup() {
      const { ariaAttrs } = useFormField({})
      return () => {
        describedBy = (ariaAttrs.value as Record<string, string> | undefined)?.['aria-describedby']
        return h('input')
      }
    },
  })
  const Link = defineComponent({
    setup() {
      viaFieldHint = useLinkFormField(() => hasSummary).viaFieldHint.value
      return () => h(Input)
    },
  })
  const Root = defineComponent({
    setup() {
      if (field) provide(formFieldInjectionKey, computed(() => field) as unknown as ComputedRef<never>)
      return () => h(Link)
    },
  })
  await renderToString(createSSRApp(Root))
  return { describedBy, viaFieldHint }
}

describe('useLinkFormField', () => {
  it('does not break a Nuxt UI input outside a UFormField (TipTap link popover)', async () => {
    const result = await render(undefined, true)
    expect(result.viaFieldHint).toBe(false)
    expect(result.describedBy).toBeUndefined()
  })

  it('announces the summary through the field hint id inside a UFormField', async () => {
    const result = await render({ ariaId: 'f1', name: 'link', description: 'Kies een pagina' }, true)
    expect(result.viaFieldHint).toBe(true)
    expect(result.describedBy).toBe('f1-hint f1-description')
  })

  it('adds no hint without a summary', async () => {
    const result = await render({ ariaId: 'f1', name: 'link', description: 'Kies een pagina' }, false)
    expect(result.describedBy).toBe('f1-description')
  })

  it('leaves a field that has its own hint alone', async () => {
    const result = await render({ ariaId: 'f1', name: 'link', hint: 'Eigen hint' }, true)
    expect(result.viaFieldHint).toBe(false)
    expect(result.describedBy).toBe('f1-hint')
  })
})
