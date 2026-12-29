/** Desktop layout (`xl`): the table opens the details in a drawer instead of a page. */
export function isDesktop(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(min-width: 80rem)').matches
}
