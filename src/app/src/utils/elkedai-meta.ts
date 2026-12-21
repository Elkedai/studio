/** True when the Elkedai fork is configured: `host.meta.elkedai` is always an object, so test for content. */
export function isElkedai(elkedai: unknown): boolean {
  return typeof elkedai === 'object' && elkedai !== null && Object.keys(elkedai).length > 0
}
