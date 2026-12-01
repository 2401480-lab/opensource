import { databaseUrl, directDatabaseUrl } from '../../prisma/database-url'

const A = 'postgresql://a/db'
const B = 'postgres://b/db'

describe('database urls', () => {
  it('prefers the app’s own names', () => {
    const env = {
      POSTGRES_PRISMA_URL: A,
      POSTGRES_URL_NON_POOLING: B,
      DATABASE_URL: 'postgres://other/db',
      DATABASE_URL_UNPOOLED: 'postgres://other/db',
    }
    expect(databaseUrl(env)).toBe(A)
    expect(directDatabaseUrl(env)).toBe(B)
  })

  it('falls back to the names hosted databases use', () => {
    expect(databaseUrl({ DATABASE_URL: A })).toBe(A)
    expect(databaseUrl({ POSTGRES_PRISMA_URL: '', POSTGRES_URL: B })).toBe(B)
    const env = { DATABASE_URL: A, DATABASE_URL_UNPOOLED: B }
    expect(directDatabaseUrl(env)).toBe(B)
    expect(directDatabaseUrl({ DATABASE_URL: A })).toBe(A)
  })

  it('runs the app pooled and migrations direct when only those names exist', () => {
    const env = { DATABASE_URL: A, DATABASE_URL_POOLED: B }
    expect(databaseUrl(env)).toBe(B)
    expect(directDatabaseUrl(env)).toBe(A)
  })

  it('skips urls the driver cannot use', () => {
    const env = { DATABASE_URL: 'prisma+postgres://x', POSTGRES_URL: B }
    expect(databaseUrl(env)).toBe(B)
    expect(databaseUrl({})).toBeUndefined()
  })
})
