// Browser APIs jsdom doesn't implement and Radix UI uses. Installed once by tests/setup.ts (not
// with `vi.stubGlobal`, which is undone after each test).
export function installBrowserStubs() {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  Element.prototype.hasPointerCapture ??= () => false
  Element.prototype.releasePointerCapture ??= () => {}
  Element.prototype.scrollIntoView ??= () => {}
}
