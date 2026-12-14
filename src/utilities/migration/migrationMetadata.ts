import {
  DBType,
  DbSchema,
  RdsDatabase,
  SQLiteDriver,
  inspectMigrationSourceDependencies,
} from "@l-v-yonsama/multi-platform-database-drivers";
import type {
  ConnectionSetting,
  MigrationDependencies,
  DbTable,
  MySQLDriver,
  PostgresDriver,
  SQLServerDriver,
  OracleDriver,
  RDSBaseDriver,
} from "@l-v-yonsama/multi-platform-database-drivers";
import type { MigrationTableItem } from "../../shared/MigrationParams";
import { workflow } from "../driverResolver";

type MetadataDriver = MySQLDriver | PostgresDriver | SQLServerDriver | OracleDriver;
export async function migrationDependencies(
  setting: ConnectionSetting,
  schema: string,
  tables: string[]
): Promise<MigrationDependencies> {
  const result = await workflow<RDSBaseDriver, MigrationDependencies>(
    {
      ...setting,
      readOnly: true,
      resourceFilter: undefined,
      database: setting.dbType === DBType.MySQL ? schema : setting.database,
    },
    (driver) => inspectMigrationSourceDependencies(driver, schema, tables),
    true
  );
  if (!result.ok || !result.result) {
    throw new Error("Could not read source foreign keys.");
  }
  return result.result;
}
/** The existing PostgreSQL explorer represents table names with quote_ident(). */
export const migrationTableName = (name: string, dbType: DBType): string =>
  dbType === DBType.Postgres && name.startsWith('"') && name.endsWith('"')
    ? name.slice(1, -1).replace(/""/g, '"')
    : name;

export function migrationTableItems(tables: DbTable[], dbType: DBType): MigrationTableItem[] {
  return tables
    .filter((t) => String(t.tableType).toUpperCase() === "TABLE")
    .filter((t) => dbType !== DBType.SQLite || !/^sqlite_/i.test(t.name))
    .map((t) => ({
      name: migrationTableName(t.name, dbType),
      comment: t.comment,
      estimatedRows: t.estimatedRows,
    }));
}

export async function migrationSchemas(
  setting: ConnectionSetting
): Promise<{ name: string; isDefault?: boolean }[]> {
  const result = await workflow<MetadataDriver, { name: string; isDefault?: boolean }[]>(
    { ...setting, readOnly: true, resourceFilter: undefined },
    async (driver) => {
      // Reuse the existing catalog entry points without loading every table's columns.
      const schemas = await driver.getSchemas(new RdsDatabase(setting.database ?? ""));
      return schemas
        .filter((s) => !/^(mysql|sys|information_schema|pg_catalog)$/i.test(s.name))
        .map((s) => ({ name: s.name, isDefault: s.isDefault || s.name === setting.database }));
    },
    true
  );
  if (!result.ok || !result.result) {
    throw new Error("Metadata collection failed.");
  }
  return result.result;
}
export async function migrationTables(
  setting: ConnectionSetting,
  schema: string
): Promise<MigrationTableItem[]> {
  const result = await workflow<MetadataDriver | SQLiteDriver, MigrationTableItem[]>(
    { ...setting, readOnly: true, resourceFilter: undefined },
    async (driver) => {
      const tables =
        driver instanceof SQLiteDriver
          ? (await driver.getInfomationSchemas()).flatMap((db) =>
              db.children
                .filter((s) => s.name === schema || (schema === "main" && s.isDefault))
                .flatMap((s) => s.children)
            )
          : await driver.getTables(new DbSchema(schema));
      return migrationTableItems(tables, setting.dbType).sort((a, b) =>
        a.name.localeCompare(b.name)
      );
    },
    true
  );
  if (!result.ok || !result.result) {
    throw new Error("Metadata collection failed.");
  }
  return result.result;
}
