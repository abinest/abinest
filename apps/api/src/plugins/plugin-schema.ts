const PLUGIN_SCHEMA_PATTERN = /^p_[a-z][a-z0-9_]*$/;

/** Postgres schema for a plugin id (`hello` → `p_hello`, `my-bot` → `p_my_bot`). */
export function pluginPostgresSchema(pluginId: string): string {
  const schema = `p_${pluginId.replaceAll("-", "_")}`;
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
