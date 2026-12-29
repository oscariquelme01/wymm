/** Leaves the app for another site (a bank's consent page). Its own module so tests can stub it. */
export function redirectTo(url: string): void {
  window.location.assign(url)
}
