/** A response that isn't 2xx. `message` is the API's own (`{ message }` body) when it sends one. */
export class HttpError extends Error {
  readonly status: number

  constructor(status: number, message?: string) {
    super(message ?? `HTTP request failed (${status})`)
    this.name = 'HttpError'
    this.status = status
  }
}
