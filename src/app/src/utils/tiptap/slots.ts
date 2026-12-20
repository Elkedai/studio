import { titleCase } from 'scule'
import type { ComponentMeta } from '../../types/editor'

export function getSlotDisplay(componentMeta: ComponentMeta | undefined, slotName: string): { label: string, description?: string } {
  const slotMeta = componentMeta?.meta.studio?.slots?.[slotName]

  const display: { label: string, description?: string } = {
    label: slotMeta?.label ?? slotName,
  }
  if (slotMeta?.description !== undefined) {
    display.description = slotMeta.description
  }

  return display
}

/** Elkedai: display name of a component: its Studio meta label (`defineStudioMeta({ label })`), else the title-cased name. */
export function getComponentLabel(name: string, componentMeta: ComponentMeta | undefined): string {
  return componentMeta?.meta.studio?.label?.trim() || titleCase(name).replace(/^U /, '')
}
