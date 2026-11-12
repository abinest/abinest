const PLUGIN_SCHEMA_PATTERN = /^plugin_[a-z][a-z0-9_]*$/;

/** Postgres schema for a plugin id (`hello` → `plugin_hello`, `my-bot` → `plugin_my_bot`). */
export function pluginPostgresSchema(pluginId: string): string {
  const schema = `plugin_${pluginId.replaceAll("-", "_")}`;
  if (!PLUGIN_SCHEMA_PATTERN.test(schema)) {
    throw new Error(`invalid plugin postgres schema: ${schema}`);
  }
  return schema;
}

/** Rewrite DATABASE_URL so Prisma migrate/client target `schema`. */
export function pluginDatabaseUrl(databaseUrl: string, schema: string): string {
  const url = new URL(databaseUrl);
  url.searchParams.set("schema", schema);
  return url.href;
}

/**
 * Prisma Client has no create-schema API. `schema` is only the validated
 * pluginId mapping (`plugin_` + id), never a request body.
 */
export async function ensurePluginPostgresSchema(
  prisma: {
    $executeRawUnsafe(query: string, ...values: unknown[]): Promise<unknown>;
  },
  schema: string,
): Promise<void> {
  await prisma.$executeRawUnsafe(`CREATE SCHEMA IF NOT EXISTS "${schema}"`);
}
