/** Elkedai: whether the page runs inside an iframe (the device preview frames the site; Studio stays out of it). */
export function isInsideFrame(win: { self: Window, top: Window | null }): boolean {
  return win.self !== win.top
}
