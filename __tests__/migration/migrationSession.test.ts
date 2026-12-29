import { describe, expect, it, vi } from "vitest";
import { DBType, DbTable } from "@l-v-yonsama/multi-platform-database-drivers";
import type {
  MigrationExecutionResult,
  MigrationPlan,
  SqlLiteralMode,
} from "@l-v-yonsama/multi-platform-database-drivers";
import { ResultSetDataBuilder } from "@l-v-yonsama/rdh";
import {
  MigrationSession,
  migrationConnectionItem,
  type MigrationSessionServices,
} from "../../src/utilities/migration/MigrationSession";
import {
  migrationTableItems,
  migrationTableName,
} from "../../src/utilities/migration/migrationMetadata";
import { migrationDependencyRows } from "../../src/shared/MigrationParams";

function fk(child: string, parent: string, schema = "public", parentSchema = schema) {
  return {
    child: { schemaName: schema, tableName: child },
    parent: { schemaName: parentSchema, tableName: parent },
    constraintName: child + "_" + parent,
  };
}

const deferred = <T>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
};
function fixture() {
  const connection = {
    name: "source",
    dbType: DBType.MySQL,
    database: "source",
    password: "SECRET",
    ssh: { use: false, password: "SSH_SECRET" },
  } as any;
  const plan = {
    id: "plan",
    source: { schemaName: "source", connectionName: "source" },
    target: { schemaName: "target", connectionName: "target" },
    tables: [{ id: "t", action: "useExisting" }],
    groups: [],
    content: "dataOnly",
    existingData: "append",
    recreateExistingTables: false,
    dropOrder: [],
  } as unknown as MigrationPlan;
  const services: MigrationSessionServices = {
    connections: () => [
      connection,
      { ...connection, name: "target" },
      { ...connection, name: "other" },
    ],
    setting: vi.fn(async (name) => ({ ...connection, name })),
    authenticate: vi.fn(async (setting) => setting),
    schemas: vi.fn(async () => [{ name: "target" }]),
    tables: vi.fn(async () => [{ name: "T" }]),
    dependencies: vi.fn(async () => ({ side: "source" as const, foreignKeys: [], missing: [] })),
    resolver: {
      inspectMigrationMapping: vi.fn(),
      planMigration: vi.fn(async () => ({
        ok: true,
        status: "succeeded",
        message: "",
        diagnostics: [],
        cleanupResults: [],
        result: plan,
      })),
      migrate: vi.fn(),
      exportMigrationSql: vi.fn(),
    },
  };
  const session = new MigrationSession(services, {
    connection: migrationConnectionItem(connection),
    schemaName: "source",
    tables: [{ name: "T" }],
    filtersApplied: false,
  });
  const ready = async (existingData: "append" | "replace" = "append") => {
    session.edit(1, { ...session.snapshot().draft, targetConnectionName: "target", existingData });
    await vi.waitFor(() => expect(session.state.loadingTarget).toBe(false));
    await session.validate(1);
  };
  return { session, services, ready, plan, connection };
}
describe("Migration webview coordination", () => {
  it.each([undefined, "direct", "readable", "encoded"] as const)(
    "forwards the SQL string mode only to export calls (mode=%s)",
    async (sqlLiteralMode: SqlLiteralMode | undefined) => {
      const { session, services, ready, plan } = fixture();
      expect(session.state.draft.sqlLiteralMode).toBe("readable");
      await ready();
      session.edit(2, { ...session.snapshot().draft, sqlLiteralMode });
      expect(session.state.draft.sqlLiteralMode).toBe(sqlLiteralMode ?? "readable");
      await session.validate(2);
      const options = vi.mocked(services.resolver.planMigration).mock.lastCall![0];
      expect(options).not.toHaveProperty("sqlLiteralMode");
      const result: MigrationExecutionResult = {
        ok: true,
        status: "succeeded",
        message: "Exported",
        jobId: "export-job",
        cancellationRequested: false,
        summary: ResultSetDataBuilder.createEmpty().build(),
        result: {
          operation: "exportSql",
          tableResults: [],
          groupResults: [],
          ddlResults: [],
          diagnostics: [],
          cleanupResults: [],
        },
      };
      vi.mocked(services.resolver.exportMigrationSql).mockResolvedValue(result);
      const output = { filePath: "/workspace/export.sql" };
      const approved = session.reserve(2, plan.id, "exportSql")!;
      await session.execute(approved, "exportSql", output);
      expect(services.resolver.exportMigrationSql).toHaveBeenCalledOnce();
      const [exportOptions, exportOutput, call] = vi.mocked(services.resolver.exportMigrationSql)
        .mock.calls[0];
      expect(exportOptions).not.toHaveProperty("sqlLiteralMode");
      expect(exportOutput).toBe(output);
      expect(call).toMatchObject({ expectedPlan: plan, signal: expect.any(AbortSignal) });
      expect(call).toHaveProperty("sqlLiteralMode", sqlLiteralMode ?? "readable");
      expect(services.resolver.migrate).not.toHaveBeenCalled();
      expect(session.state.job?.state).toBe("finished");
      expect(session.state.job?.result).toBe(result);
    }
  );
  it("does not forward the export string mode to a normal migration", async () => {
    const { session, services, ready, plan } = fixture();
    await ready();
    session.edit(2, { ...session.snapshot().draft, sqlLiteralMode: "readable" });
    await session.validate(2);
    vi.mocked(services.resolver.migrate).mockResolvedValue({
      ok: true,
      status: "succeeded",
      message: "Migrated",
      jobId: "migration-job",
      cancellationRequested: false,
      summary: ResultSetDataBuilder.createEmpty().build(),
      result: {
        operation: "migrate",
        tableResults: [],
        groupResults: [],
        ddlResults: [],
        diagnostics: [],
        cleanupResults: [],
      },
    });
    const approved = session.reserve(2, plan.id, "migrate")!;
    await session.execute(approved, "migrate");
    expect(services.resolver.migrate).toHaveBeenCalledOnce();
    const [options, call] = vi.mocked(services.resolver.migrate).mock.calls[0];
    expect(options).not.toHaveProperty("sqlLiteralMode");
    expect(call).not.toHaveProperty("sqlLiteralMode");
    expect(services.resolver.exportMigrationSql).not.toHaveBeenCalled();
  });
  it.each([null, "", "compatibility", "unknown", 1])(
    "rejects an invalid SQL string mode from the webview (%s)",
    (sqlLiteralMode) => {
      const { session } = fixture();
      session.edit(1, { ...session.snapshot().draft, sqlLiteralMode } as any);
      expect(session.state.revision).toBe(0);
      expect(session.state.draft.sqlLiteralMode).toBe("readable");
      expect(session.state.notice).toContain("Invalid migration settings");
    }
  );
  it("adds a missing target by its draft mapping and skips ambiguous mappings", async () => {
    const { services, connection } = fixture();
    const session = new MigrationSession(
      services,
      {
        connection,
        schemaName: "src",
        filtersApplied: false,
        tables: ["emp", "dept", "also_dept", "region"].map((name) => ({ name })),
      },
      ["emp"]
    );
    const draft = session.snapshot().draft;
    draft.matchByName = false;
    draft.tables.forEach((row, i) => {
      row.targetTable = ["staff", "d", "d", "r"][i];
    });
    session.edit(1, draft);
    session.state.draft.targetSchema = "dst";
    session.state.diagnostics = [
      {
        code: "UNSELECTED_DEPENDENCY",
        severity: "error",
        message: "Missing target tables",
        dependencies: {
          side: "target",
          foreignKeys: [fk("staff", "d", "dst"), fk("staff", "r", "dst")],
          missing: [
            { schemaName: "dst", tableName: "d" },
            { schemaName: "dst", tableName: "r" },
          ],
        },
      },
    ];
    expect(migrationDependencyRows(session.state)("emp").diagrams).toMatchObject([
      { side: "target", root: { schemaName: "dst", tableName: "staff" } },
    ]);
    await session.addDependencies(1, "emp");
    expect(session.state.draft.tables.filter((t) => t.selected).map((t) => t.sourceTable)).toEqual([
      "emp",
      "region",
    ]);
  });
  it("inspects parents without a target and includes filtered dependencies without changing existing mappings", async () => {
    const { services, connection } = fixture();
    const session = new MigrationSession(services, {
      connection,
      schemaName: "public",
      filtersApplied: true,
      tables: [{ name: "emp" }],
    });
    session.edit(1, {
      ...session.snapshot().draft,
      matchByName: false,
      tables: [{ sourceTable: "emp", targetTable: "staff", selected: true }],
    });
    vi.mocked(services.dependencies).mockResolvedValue({
      side: "source",
      foreignKeys: [fk("emp", "dept"), fk("emp", "other", "public", "external")],
      missing: [
        { schemaName: "public", tableName: "dept" },
        { schemaName: "external", tableName: "other" },
      ],
    });
    vi.mocked(services.tables).mockResolvedValue([
      { name: "emp" },
      { name: "dept" },
      { name: "other" },
    ]);
    await vi.waitFor(() => expect(session.state.sourceDependencies).toBeDefined());
    expect(services.resolver.planMigration).not.toHaveBeenCalled();
    await session.addDependencies(1, "emp");
    expect(session.state.draft.tables).toEqual([
      { sourceTable: "emp", targetTable: "staff", selected: true },
      { sourceTable: "dept", targetTable: "dept", selected: true },
      { sourceTable: "other", targetTable: "other", selected: false },
    ]);
  });
  it("loads all rows once and adds only the parents reachable from the clicked row", async () => {
    const { services, connection, session: initial } = fixture();
    await vi.waitFor(() => expect(initial.state.sourceDependencies).toBeDefined());
    vi.mocked(services.dependencies)
      .mockClear()
      .mockResolvedValue({
        side: "source",
        missing: [],
        foreignKeys: [
          fk("emp", "dept"),
          fk("dept", "customer"),
          fk("emp", "dept"),
          fk("orders", "region"),
          fk("a", "b"),
          fk("b", "a"),
        ],
      });
    const tables = ["emp", "dept", "customer", "orders", "region", "a", "b", "isolated"];
    const session = new MigrationSession(
      services,
      {
        connection,
        schemaName: "public",
        tables: tables.map((name) => ({ name })),
        filtersApplied: false,
      },
      ["emp", "orders"]
    );
    await vi.waitFor(() => expect(session.state.sourceDependencies).toBeDefined());
    const row = migrationDependencyRows(session.state);
    expect(row("emp").lines).toEqual(["・ → dept → customer"]);
    expect(row("dept").lines).toEqual(["・ → customer"]);
    expect(row("customer").lines).toEqual([]);
    expect(row("customer").diagrams).toMatchObject([
      { side: "source", root: { schemaName: "public", tableName: "customer" } },
    ]);
    expect(row("isolated").diagrams).toEqual([]);
    expect(row("a").lines).toEqual(["・ → b → a"]);
    await session.addDependencies(0, "emp");
    expect(session.state.draft.tables.filter((t) => t.selected).map((t) => t.sourceTable)).toEqual([
      "emp",
      "dept",
      "customer",
      "orders",
    ]);
    const draft = session.snapshot().draft;
    draft.tables[0].selected = false;
    session.edit(2, draft);
    expect(migrationDependencyRows(session.state)("emp")).toMatchObject({
      lines: ["・ → dept → customer"],
      toSelect: [],
    });
    expect(services.dependencies).toHaveBeenCalledTimes(1);
    expect(services.dependencies).toHaveBeenCalledWith(expect.anything(), "public", tables);
  });
  it("sends only explicit display fields and decodes explorer PostgreSQL identifiers", () => {
    const { session } = fixture();
    const json = JSON.stringify(session.snapshot());
    expect(json).not.toContain("SECRET");
    expect(json).not.toContain("password");
    expect(json).not.toContain("ssh");
    expect(migrationTableName('"a""b.c"', DBType.Postgres)).toBe('a"b.c');
    expect(migrationTableName('"literal"', DBType.MySQL)).toBe('"literal"');
    expect(
      migrationTableItems(
        [new DbTable("items", "TABLE"), new DbTable("sqlite_sequence", "TABLE")],
        DBType.SQLite
      ).map((t) => t.name)
    ).toEqual(["items"]);
  });
  it("rejects stale edits/plans, double starts and unconfirmed replacement", async () => {
    const { session, services, ready, plan } = fixture();
    plan.existingData = "replace";
    await ready("replace");
    expect(vi.mocked(services.resolver.planMigration).mock.calls[0][0]).toMatchObject({
      batchSize: 500,
      cancelCheckIntervalRows: 500,
    });
    expect(vi.mocked(services.resolver.planMigration).mock.calls[0][0].tables).toEqual([
      { sourceTable: "T", targetTable: "T", allowEmptyReplacement: true },
    ]);
    session.edit(0, { ...session.snapshot().draft, targetSchema: "old" });
    expect(session.state.draft.targetSchema).toBe("target");
    expect(session.reserve(0, plan.id, "migrate")).toBeUndefined();
    expect(session.reserve(1, plan.id, "migrate")).toBeUndefined();
    expect(session.reserve(1, plan.id, "migrate", true)).toBeDefined();
    expect(session.reserve(1, plan.id, "migrate", true)).toBeUndefined();
    session.releaseReservation();
    session.edit(2, { ...session.snapshot().draft, createMissingTables: false });
    expect(session.reserve(2, plan.id, "migrate", true)).toBeUndefined();
  });
  it("ignores old target responses and old validation after settings change", async () => {
    const { session, services, ready, plan } = fixture();
    const old = deferred<{ name: string }[]>();
    vi.mocked(services.schemas).mockImplementationOnce(() => old.promise);
    session.edit(1, { ...session.snapshot().draft, targetConnectionName: "other" });
    await vi.waitFor(() => expect(services.schemas).toHaveBeenCalled());
    session.edit(2, { ...session.snapshot().draft, targetConnectionName: "target" });
    await vi.waitFor(() => expect(session.state.loadingTarget).toBe(false));
    old.resolve([{ name: "wrong" }]);
    await old.promise;
    expect(session.state.targetSchemas).toEqual([{ name: "target" }]);
    const pending = deferred<any>();
    vi.mocked(services.resolver.planMigration).mockReturnValueOnce(pending.promise);
    const validation = session.validate(2);
    await vi.waitFor(() => expect(services.resolver.planMigration).toHaveBeenCalled());
    session.edit(3, { ...session.snapshot().draft, createMissingTables: false });
    pending.resolve({ ok: true, diagnostics: [], result: plan });
    await validation;
    expect(session.state.plan).toBeUndefined();
    expect(session.state.validating).toBe(false);
  });
  it("forwards cancellation and keeps the job in memory until SDK cleanup returns", async () => {
    const { session, services, ready, plan } = fixture();
    await ready();
    const cleanup = deferred<MigrationExecutionResult>();
    let signal: AbortSignal | undefined;
    vi.mocked(services.resolver.migrate).mockImplementation(async (_options, call) => {
      signal = call?.signal;
      return cleanup.promise;
    });
    const approved = session.reserve(1, plan.id, "migrate")!;
    const execution = session.execute(approved, "migrate");
    await vi.waitFor(() => expect(signal).toBeDefined());
    session.cancel();
    expect(signal!.aborted).toBe(true);
    expect(session.running).toBe(true);
    expect(session.reserve(1, plan.id, "migrate")).toBeUndefined();
    const result: MigrationExecutionResult = {
      ok: false,
      status: "cancelled",
      message: "Cancelled safely",
      jobId: "sdk-job",
      cancellationRequested: true,
      summary: ResultSetDataBuilder.createEmpty().build(),
      result: {
        operation: "migrate",
        tableResults: [],
        groupResults: [],
        ddlResults: [],
        diagnostics: [],
        cleanupResults: [{ resource: "disconnect", ok: true }],
      },
    };
    cleanup.resolve(result);
    await execution;
    expect(session.locked).toBe(false);
    expect(session.state.job?.state).toBe("finished");
    expect(session.state.job?.result).toEqual(result);
    expect(session.state.plan).toBeUndefined();
  });
  it("requires a new review if connection settings change and never starts the SDK", async () => {
    const { session, services, ready, plan, connection } = fixture();
    await ready();
    const approved = session.reserve(1, plan.id, "migrate")!;
    vi.mocked(services.setting).mockImplementation(async (name) => ({
      ...connection,
      name,
      database: "changed",
    }));
    await session.execute(approved, "migrate");
    expect(services.resolver.migrate).not.toHaveBeenCalled();
    expect(session.state.notice).toContain("Connection settings changed");
    expect(session.state.plan).toBeUndefined();
  });
  it("clears the previous result on an edit, a new run, or dismissal", async () => {
    const { session, plan, ready } = fixture();
    await ready();
    const previous = { id: "old", operation: "migrate" as const, state: "finished" as const, plan };
    session.state.job = previous;
    session.edit(2, { ...session.snapshot().draft, createMissingTables: false });
    expect(session.state.job).toBeUndefined();
    await session.validate(2);
    session.state.job = previous;
    expect(session.reserve(2, plan.id, "migrate")).toBeDefined();
    expect(session.state.job).toBeUndefined();
    session.releaseReservation();
    session.state.job = previous;
    session.clearRecord();
    expect(session.state.job).toBeUndefined();
  });
  it("normalizes recreation to replacement and disables it for data-only mode", async () => {
    const { session, services, ready, plan } = fixture();
    expect(session.state.draft.recreateExistingTables).toBe(false);
    await ready();
    plan.recreateExistingTables = true;
    plan.existingData = "replace";
    plan.tables[0].action = "recreate";
    session.edit(2, {
      ...session.snapshot().draft,
      recreateExistingTables: true,
      existingData: "append",
    });
    await session.validate(2);
    expect(session.state.draft.existingData).toBe("replace");
    expect(vi.mocked(services.resolver.planMigration).mock.lastCall?.[0]).toMatchObject({
      recreateExistingTables: true,
      existingData: "replace",
    });
    expect(session.reserve(2, plan.id, "migrate")).toBeUndefined();
    expect(session.reserve(2, plan.id, "migrate", true)).toBeDefined();
    session.releaseReservation();
    expect(session.reserve(2, plan.id, "notebook")).toBeDefined();
    expect(session.locked).toBe(true);
    expect(services.resolver.migrate).not.toHaveBeenCalled();
    session.releaseReservation();
    session.edit(3, { ...session.snapshot().draft, content: "dataOnly" });
    expect(session.state.draft.recreateExistingTables).toBe(false);
  });
});
