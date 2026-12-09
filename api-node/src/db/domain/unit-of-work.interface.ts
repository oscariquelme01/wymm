export const UNIT_OF_WORK = Symbol('UNIT_OF_WORK')

/**
 * Runs `fn` in its own database transaction: repositories used inside it join
 * that transaction automatically. If called inside an existing transaction,
 * `fn` simply joins it. Stateless, so concurrent calls don't interfere.
 */
export interface UnitOfWork {
  run<T>(fn: () => Promise<T>): Promise<T>
}
