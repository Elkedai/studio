import { setResponseHeader, type H3Event } from 'h3'
import { defineNitroPlugin } from 'nitropack/runtime'

/**
 * SVG files get a sandbox CSP: opened directly they cannot run scripts on this origin. An editor could otherwise
 * upload an SVG with a script that acts as whoever opens it (inviting an admin, reading the Studio session).
 * As <img> they render as before. Set before the response goes out (after the route rules' own CSP).
 */
const SVG_CSP = 'default-src \'none\'; style-src \'unsafe-inline\'; sandbox'

export default defineNitroPlugin((nitroApp) => {
  const isSvg = (path: string) => /\.svgz?$/i.test(path.split('?')[0]!)
  // A built-in Nitro hook; the module's own NitroRuntimeHooks augmentation hides it from the types.
  const hooks = nitroApp.hooks as unknown as { hook: (name: 'beforeResponse', fn: (event: H3Event) => void) => void }
  hooks.hook('beforeResponse', (event) => {
    if (isSvg(event.path)) setResponseHeader(event, 'Content-Security-Policy', SVG_CSP)
  })
})
