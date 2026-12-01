/**
 * Database connection URLs. The app's own variable names come first; hosted
 * databases connected through Vercel add theirs under other names, so those
 * are accepted too. Lives next to the schema because prisma.config.ts needs it
 * in the Docker image, where src/ is not copied.
 */

type Env = Record<string, string | undefined>

// Not `prisma+postgres://` (Accelerate): the pg driver cannot connect to it.
const POSTGRES_URL = /^postgres(ql)?:\/\//

function firstPostgresUrl(env: Env, names: string[]): string | undefined {
  return names
    .map((name) => env[name]?.trim())
    .find((url) => url && POSTGRES_URL.test(url))
}

/** What the app connects with (pooled when the host offers that). */
export function databaseUrl(env: Env = process.env): string | undefined {
  return firstPostgresUrl(env, [
    'POSTGRES_PRISMA_URL',
    'DATABASE_URL_POOLED',
    'DATABASE_URL',
    'POSTGRES_URL',
  ])
}

/** What migrations connect with: a direct connection when there is one. */
export function directDatabaseUrl(env: Env = process.env): string | undefined {
  return firstPostgresUrl(env, [
    'POSTGRES_URL_NON_POOLING',
    'DATABASE_URL_UNPOOLED',
    'POSTGRES_PRISMA_URL',
    'DATABASE_URL',
    'POSTGRES_URL',
    'DATABASE_URL_POOLED',
  ])
}
