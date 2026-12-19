/**
 * Elkedai: the document the site is shown in. With the device preview open that is the page in its iframe
 * (same origin, inside Studio's shadow root); otherwise, or while the iframe is still loading, the site itself.
 */
export function previewDocument(host: Document = document, fallback: Document = document): Document {
  const iframe = host.querySelector('nuxt-studio')?.shadowRoot?.querySelector<HTMLIFrameElement>('iframe[data-studio-preview]')
  const framed = iframe?.contentDocument
  return framed?.body ? framed : fallback
}
