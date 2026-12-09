import { TestContext } from './test-context'

/**
 * The entities (src/**\/*.schema.ts) and the migrations must describe the
 * same schema. If this fails, a schema change is missing from a migration.
 */
it('migrations produce exactly the schema the entities describe', async () => {
  const ctx = await TestContext.create()
  try {
    const diff = await ctx.dataSource.driver.createSchemaBuilder().log()
    expect(diff.upQueries.map((query) => query.query)).toEqual([])
  } finally {
    await ctx.destroy()
  }
}, 120_000)
