import { createHash, randomUUID } from "node:crypto";
import {
  DBType,
  tableDependencyId,
  migrationConnectionIssue,
} from "@l-v-yonsama/multi-platform-database-drivers";
import type {
  ConnectionSetting,
  DBDriverResolver,
  MigrationCallOptions,
  MigrationDependencies,
  MigrationOptions,
  MigrationPlan,
  MigrationResult,
  MigrationSqlOutput,
} from "@l-v-yonsama/multi-platform-database-drivers";
import { migrationDependencyRows, normalizeMigrationDraft } from "../../shared/MigrationParams";
import type {
  MigrationConnectionItem,
  MigrationDraft,
  MigrationJobRecord,
  MigrationMappingRequest,
  MigrationPanelState,
  MigrationSource,
  MigrationTableItem,
} from "../../shared/MigrationParams";

export type MigrationSessionServices = {
  connections(): ConnectionSetting[];
  setting(name: string): Promise<ConnectionSetting | undefined>;
  authenticate(setting: ConnectionSetting): Promise<ConnectionSetting>;
  schemas(setting: ConnectionSetting): Promise<{ name: string; isDefault?: boolean }[]>;
  tables(setting: ConnectionSetting, schema: string): Promise<MigrationTableItem[]>;
  dependencies(
    setting: ConnectionSetting,
    schema: string,
    tables: string[]
  ): Promise<MigrationDependencies>;
  resolver: Pick<
    DBDriverResolver,
    "planMigration" | "migrate" | "exportMigrationSql" | "inspectMigrationMapping"
  >;
};
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));
const fingerprint = (settings: ConnectionSetting[]): string =>
  createHash("sha256").update(JSON.stringify(settings)).digest("hex");
class MigrationSettingsError extends Error {}
export const migrationConnectionItem = (
  setting: ConnectionSetting,
  sourceType?: DBType
): MigrationConnectionItem => ({
  name: setting.name,
  dbType: setting.dbType,
  environment: setting.environment,
  host: setting.host,
  port: setting.port,
  database: setting.database,
  issue: migrationConnectionIssue(setting, sourceType),
});

/** Webview coordination only. All migration decisions, SQL, transactions and cleanup belong to the SDK. */
export class MigrationSession {
  readonly state: MigrationPanelState;
  private listeners = new Set<() => void>();
  private validation?: AbortController;
  private mappingInspection?: AbortController;
  private controller?: AbortController;
  private metadataGeneration = 0;
  private settingsFingerprint?: string;
  private disposed = false;
  private reservedPlan?: MigrationPlan;
  private executing = false;

  constructor(
    private services: MigrationSessionServices,
    source?: MigrationSource,
    selected?: string[]
  ) {
    this.state = {
      sessionId: randomUUID(),
      revision: 0,
      source,
      connections: [],
      draft: {
        targetConnectionName: "",
        targetSchema: "",
        matchByName: true,
        tables: (source?.tables ?? []).map((t) => ({
          sourceTable: t.name,
          targetTable: t.name,
          selected: selected ? selected.includes(t.name) : true,
        })),
        content: "structureAndData",
        createMissingTables: true,
        existingData: "append",
        recreateExistingTables: false,
        sqlLiteralMode: "readable",
      },
      targetSchemas: [],
      targetTables: [],
      loadingTarget: false,
      validating: false,
      preparing: false,
      diagnostics: [],
    };
    this.refreshConnections();
    void this.loadSourceDependencies();
  }
  get running(): boolean {
    return this.state.job?.state === "running" || this.state.job?.state === "stopping";
  }
  get locked(): boolean {
    return this.running || this.state.preparing;
  }
  get active(): boolean {
    return !!this.reservedPlan || this.executing || this.running;
  }
  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
  snapshot(): MigrationPanelState {
    return clone(this.state);
  }
  notify(): void {
    for (const listener of this.listeners) {
      listener();
    }
  }
  private refreshConnections(): void {
    this.state.connections = this.services
      .connections()
      .map((c) => migrationConnectionItem(c, this.state.source?.connection.dbType));
  }
  private error(message: string): void {
    this.state.notice = message;
    this.notify();
  }
  private invalidate(): void {
    this.validation?.abort();
    this.validation = undefined;
    this.state.validating = false;
    this.state.plan = undefined;
    this.settingsFingerprint = undefined;
    this.state.diagnostics = [];
  }
  edit(revision: number, draft: MigrationDraft): void {
    if (this.locked || !Number.isSafeInteger(revision) || revision <= this.state.revision) {
      return;
    }
    const allowed = new Set(this.state.source?.tables.map((t) => t.name));
    if (
      !draft ||
      !Array.isArray(draft.tables) ||
      draft.tables.length !== allowed.size ||
      new Set(draft.tables.map((t) => t?.sourceTable)).size !== allowed.size ||
      draft.tables.some(
        (t) =>
          !t ||
          !allowed.has(t.sourceTable) ||
          typeof t.targetTable !== "string" ||
          typeof t.selected !== "boolean"
      ) ||
      typeof draft.targetConnectionName !== "string" ||
      typeof draft.targetSchema !== "string" ||
      typeof draft.matchByName !== "boolean" ||
      typeof draft.createMissingTables !== "boolean" ||
      !["structureAndData", "dataOnly", "structureOnly"].includes(draft.content) ||
      !["append", "replace"].includes(draft.existingData) ||
      typeof draft.recreateExistingTables !== "boolean" ||
      (draft.sqlLiteralMode !== undefined &&
        !["direct", "readable", "encoded"].includes(draft.sqlLiteralMode))
    ) {
      this.error("Invalid migration settings. Reload the panel and try again.");
      return;
    }
    const previous = this.state.draft;
    this.mappingInspection?.abort();
    this.invalidate();
    this.state.revision = revision;
    this.state.job = undefined;
    this.state.notice = undefined;
    this.state.draft = clone(draft);
    normalizeMigrationDraft(this.state.draft);
    const previousTargets = new Map(
      previous.tables.map((table) => [table.sourceTable, table.targetTable])
    );
    for (const table of this.state.draft.tables) {
      if (
        previous.targetConnectionName !== draft.targetConnectionName ||
        previous.targetSchema !== draft.targetSchema ||
        previousTargets.get(table.sourceTable) !== table.targetTable
      ) {
        delete table.columnMappings;
      }
    }
    if (previous.targetConnectionName !== draft.targetConnectionName) {
      this.state.draft.targetSchema = "";
      this.state.targetSchemas = [];
      this.state.targetTables = [];
      void this.loadTarget(true);
    } else if (previous.targetSchema !== draft.targetSchema) {
      this.state.targetTables = [];
      void this.loadTarget(false);
    }
    this.notify();
  }
  private async loadTarget(schemas: boolean): Promise<void> {
    const generation = ++this.metadataGeneration;
    this.state.loadingTarget = false;
    const name = this.state.draft.targetConnectionName;
    if (!name) {
      return;
    }
    const candidate = this.state.connections.find((c) => c.name === name);
    if (!candidate || candidate.issue) {
      this.error(candidate?.issue?.message ?? "Choose an available target connection.");
      return;
    }
    this.state.loadingTarget = true;
    try {
      const setting = await this.services.setting(name);
      if (!setting) {
        throw new Error();
      }
      const resolved = await this.services.authenticate(setting);
      if (schemas) {
        const items = await this.services.schemas(resolved);
        if (generation !== this.metadataGeneration || this.disposed) {
          return;
        }
        this.state.targetSchemas = items;
        const same = items.find((s) => s.name === this.state.source?.schemaName);
        this.state.draft.targetSchema =
          same?.name ??
          (items.length === 1 ? items[0].name : items.find((s) => s.isDefault)?.name ?? "");
      }
      const schema = this.state.draft.targetSchema;
      if (schema) {
        if (!this.state.targetSchemas.some((s) => s.name === schema)) {
          throw new Error();
        }
        const tables = await this.services.tables(resolved, schema);
        if (generation !== this.metadataGeneration || this.disposed) {
          return;
        }
        this.state.targetTables = tables;
      }
    } catch {
      if (generation === this.metadataGeneration) {
        this.state.notice =
          "Could not load target metadata. Check the connection, authentication and metadata permissions; select the connection again to retry.";
      }
    } finally {
      if (generation === this.metadataGeneration && !this.disposed) {
        this.state.loadingTarget = false;
        this.notify();
      }
    }
  }
  async loadSourceDependencies(): Promise<void> {
    const source = this.state.source;
    if (!source?.tables.length) {
      return;
    }
    const tables = source.tables;
    const current = () => !this.disposed && source.tables === tables;
    this.state.inspectingDependencies = true;
    this.state.dependencyLoadFailed = false;
    this.notify();
    try {
      const setting = await this.services.setting(source.connection.name);
      if (!setting) {
        throw new Error();
      }
      const info = await this.services.dependencies(
        setting,
        source.schemaName,
        tables.map((t) => t.name)
      );
      if (current()) {
        this.state.sourceDependencies = info;
      }
    } catch {
      if (current()) {
        this.state.dependencyLoadFailed = true;
      }
    } finally {
      if (current()) {
        this.state.inspectingDependencies = false;
        this.notify();
      }
    }
  }
  async addDependencies(revision: number, sourceTable: string): Promise<void> {
    if (this.locked || revision !== this.state.revision) {
      return;
    }
    if (!this.state.draft.tables.some((row) => row.sourceTable === sourceTable)) {
      return;
    }
    const dependencies = migrationDependencyRows(this.state)(sourceTable);
    if (dependencies.loadFiltered) {
      await this.loadAllTables();
      if (
        this.disposed ||
        this.state.revision !== revision + 1 ||
        this.state.source?.filtersApplied
      ) {
        return;
      }
    }
    const names = new Set(dependencies.toSelect);
    if (names.size) {
      const draft = clone(this.state.draft);
      for (const row of draft.tables) {
        if (names.has(row.sourceTable)) {
          row.selected = true;
        }
      }
      this.edit(this.state.revision + 1, draft);
    }
  }
  async loadAllTables(): Promise<void> {
    if (this.locked || !this.state.source) {
      return;
    }
    const source = this.state.source;
    const controller = new AbortController();
    this.controller = controller;
    this.state.preparing = true;
    this.invalidate();
    this.notify();
    try {
      const setting = await this.services.setting(source.connection.name);
      if (!setting) {
        throw new Error();
      }
      const tables = await this.services.tables(
        await this.services.authenticate(setting),
        source.schemaName
      );
      if (controller.signal.aborted || this.disposed) {
        return;
      }
      const current = new Map(this.state.draft.tables.map((t) => [t.sourceTable, t]));
      source.tables = tables;
      source.filtersApplied = false;
      this.state.inspectingDependencies = false;
      this.state.draft.tables = tables.map(
        (t) =>
          current.get(t.name) ?? {
            sourceTable: t.name,
            targetTable: t.name,
            selected: false,
          }
      );
      this.state.revision++;
      this.state.job = undefined;
      void this.loadSourceDependencies();
    } catch {
      this.state.notice =
        "Could not reload source tables. Check the connection and metadata permissions.";
    } finally {
      this.state.preparing = false;
      this.controller = undefined;
      this.notify();
    }
  }
  private async options(): Promise<{ options: MigrationOptions; fingerprint: string }> {
    const source = this.state.source,
      draft = clone(this.state.draft);
    if (
      !source ||
      !draft.targetConnectionName ||
      !draft.targetSchema ||
      !this.state.targetSchemas.some((s) => s.name === draft.targetSchema) ||
      !draft.tables.some((t) => t.selected)
    ) {
      throw new MigrationSettingsError(
        "Select a target connection, schema and at least one table."
      );
    }
    const [from, to] = await Promise.all([
      this.services.setting(source.connection.name),
      this.services.setting(draft.targetConnectionName),
    ]);
    if (!from || !to) {
      throw new MigrationSettingsError(
        "A connection setting is missing. Reopen Migration Settings."
      );
    }
    const target = migrationConnectionItem(to, from.dbType);
    if (target.issue) {
      throw new MigrationSettingsError(target.issue.message);
    }
    if (from.dbType !== source.connection.dbType) {
      throw new MigrationSettingsError(
        "A connection setting changed product. Reopen Migration Settings."
      );
    }
    source.connection = migrationConnectionItem(from);
    source.databaseName = from.dbType === DBType.MySQL ? source.schemaName : from.database;
    this.refreshConnections();
    const hash = fingerprint([from, to]);
    const [resolvedFrom, resolvedTo] = await Promise.all([
      this.services.authenticate(from),
      this.services.authenticate(to),
    ]);
    return {
      fingerprint: hash,
      options: {
        source: { connection: resolvedFrom, schemaName: source.schemaName },
        target: { connection: resolvedTo, schemaName: draft.targetSchema },
        tables: draft.tables
          .filter((t) => t.selected)
          .map((t) => ({
            sourceTable: t.sourceTable,
            targetTable: draft.matchByName ? t.sourceTable : t.targetTable,
            allowEmptyReplacement: draft.existingData === "replace",
            ...(draft.content === "dataOnly" && t.columnMappings !== undefined
              ? { columnMappings: t.columnMappings }
              : {}),
          })),
        content: draft.content,
        createMissingTables: draft.createMissingTables,
        existingData: draft.existingData,
        batchSize: 500,
        cancelCheckIntervalRows: 500,
        recreateExistingTables: draft.recreateExistingTables,
      },
    };
  }
  async inspectMapping(
    request: MigrationMappingRequest
  ): ReturnType<DBDriverResolver["inspectMigrationMapping"]> {
    if (
      this.locked ||
      request.revision !== this.state.revision ||
      this.state.draft.content !== "dataOnly"
    ) {
      return { ok: false, message: "Select a table in the current Data only settings." };
    }
    this.mappingInspection?.abort();
    const controller = new AbortController();
    this.mappingInspection = controller;
    try {
      const { options } = await this.options();
      const table = options.tables?.find((item) => item.sourceTable === request.sourceTable);
      if (!table || controller.signal.aborted) {
        return { ok: false, message: "The table selection changed. Open column mapping again." };
      }
      return await this.services.resolver.inspectMigrationMapping(
        { ...options, tables: [{ ...table, columnMappings: request.columnMappings }] },
        request.preview === true,
        controller.signal
      );
    } catch (error) {
      return {
        ok: false,
        message:
          error instanceof MigrationSettingsError
            ? error.message
            : "The column mapping could not be loaded.",
      };
    } finally {
      if (this.mappingInspection === controller) {
        this.mappingInspection = undefined;
      }
    }
  }
  async validate(revision: number): Promise<void> {
    if (this.locked || this.state.loadingTarget || revision !== this.state.revision) {
      return;
    }
    this.invalidate();
    const controller = new AbortController();
    this.validation = controller;
    this.state.validating = true;
    this.notify();
    try {
      const resolved = await this.options();
      if (controller.signal.aborted) {
        return;
      }
      const planned = await this.services.resolver.planMigration(resolved.options, {
        signal: controller.signal,
      });
      if (controller.signal.aborted) {
        return;
      }
      const source = this.state.source;
      const tableNames = new Map(
        source?.tables.map(({ name }) => [
          tableDependencyId({
            databaseName: source.databaseName,
            schemaName: source.schemaName,
            tableName: name,
          }),
          name,
        ])
      );
      this.state.diagnostics = planned.diagnostics.map((diagnostic) => {
        const tableName = diagnostic.tableId && tableNames.get(diagnostic.tableId);
        return tableName
          ? { ...diagnostic, message: `${tableName}: ${diagnostic.message}` }
          : diagnostic;
      });
      if (planned.ok && planned.result) {
        this.state.plan = planned.result;
        this.settingsFingerprint = resolved.fingerprint;
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        this.state.notice =
          error instanceof MigrationSettingsError
            ? error.message
            : "Could not prepare the migration plan. Check authentication and connection settings.";
      }
    } finally {
      if (this.validation === controller && !this.disposed) {
        this.validation = undefined;
        this.state.validating = false;
        this.notify();
      }
    }
  }
  /** Reserve synchronously, before authentication, output preparation or any SDK call can yield. */
  reserve(
    revision: number,
    planId: string,
    operation: "migrate" | "exportSql" | "notebook",
    confirmReplace = false
  ): MigrationPlan | undefined {
    if (
      this.locked ||
      this.state.validating ||
      this.state.loadingTarget ||
      revision !== this.state.revision ||
      !this.state.plan ||
      this.state.plan.id !== planId ||
      this.state.job?.state === "reviewRequired"
    ) {
      this.error("Review the current plan before starting. Another operation may still be active.");
      return;
    }
    if (operation === "migrate" && this.state.plan.existingData === "replace" && !confirmReplace) {
      this.error(
        this.state.plan.recreateExistingTables
          ? "Confirm dropping and recreating the selected existing target tables."
          : "Confirm deletion of all existing rows in the selected target tables."
      );
      return;
    }
    if (
      this.state.plan.tables.some((table) =>
        table.columnMappings?.some((mapping) => mapping.kind === "script")
      )
    ) {
      this.error("Open Map columns and choose values for the script-mapped columns.");
      return;
    }
    if (
      operation === "migrate" &&
      this.state.plan.content === "structureOnly" &&
      this.state.plan.tables.every((t) => t.action === "useExisting")
    ) {
      this.error("No tables to create.");
      return;
    }
    this.state.preparing = true;
    this.state.job = undefined;
    this.state.notice = undefined;
    this.controller = new AbortController();
    this.notify();
    this.reservedPlan = clone(this.state.plan);
    return this.reservedPlan;
  }
  releaseReservation(plan?: MigrationPlan): void {
    if (plan && plan !== this.reservedPlan) {
      return;
    }
    if (!this.running) {
      this.state.preparing = false;
      this.controller = undefined;
      this.reservedPlan = undefined;
      this.notify();
    }
  }
  cancel(): void {
    this.validation?.abort();
    this.controller?.abort();
    if (this.running && this.state.job) {
      this.state.job.state = "stopping";
    }
    this.state.notice =
      "Cancellation requested. Waiting for the current statement, rollback and cleanup.";
    this.notify();
  }
  async execute(
    plan: MigrationPlan,
    operation: "migrate" | "exportSql",
    output?: MigrationSqlOutput
  ): Promise<void> {
    if (
      !this.state.preparing ||
      !this.controller ||
      this.running ||
      this.executing ||
      this.reservedPlan !== plan
    ) {
      return;
    }
    this.executing = true;
    const controller = this.controller;
    try {
      const resolved = await this.options();
      if (resolved.fingerprint !== this.settingsFingerprint) {
        this.invalidate();
        throw new MigrationSettingsError(
          "Connection settings changed. Review a fresh plan before starting."
        );
      }
      if (controller.signal.aborted) {
        return;
      }
      const job: MigrationJobRecord = {
        id: randomUUID(),
        operation,
        state: "running",
        plan,
      };
      this.state.job = job;
      this.state.preparing = false;
      this.notify();
      const call: MigrationCallOptions = {
        signal: controller.signal,
        expectedPlan: plan,
        onProgress: (p) => {
          job.progress = p;
          this.notify();
        },
        onCheckpoint: (c) => {
          job.report = c.report;
        },
      };
      const result: MigrationResult =
        operation === "migrate"
          ? await this.services.resolver.migrate(resolved.options, call)
          : await this.services.resolver.exportMigrationSql(resolved.options, output!, {
              ...call,
              sqlLiteralMode: this.state.draft.sqlLiteralMode ?? "readable",
            });
      job.result = result;
      job.report = result.result;
      job.state = "finished";
      this.state.notice = result.message;
    } catch (error) {
      if (this.state.job && this.running) {
        this.state.job.state = "reviewRequired";
      }
      this.state.notice =
        error instanceof MigrationSettingsError
          ? error.message
          : "The operation could not be completed. Inspect the result and database state before retrying.";
    } finally {
      this.state.preparing = false;
      this.controller = undefined;
      this.reservedPlan = undefined;
      this.executing = false;
      // A fresh metadata review is required even when the operation was cancelled.
      this.invalidate();
      this.notify();
    }
  }
  clearRecord(): void {
    if (this.locked) {
      return;
    }
    this.state.job = undefined;
    this.state.notice = undefined;
    this.notify();
  }
  dispose(): void {
    this.disposed = true;
    this.mappingInspection?.abort();
    this.validation?.abort();
    this.controller?.abort();
    this.metadataGeneration++;
    this.listeners.clear();
    // The panel retains an active operation; idle sessions are discarded on close.
  }
}
