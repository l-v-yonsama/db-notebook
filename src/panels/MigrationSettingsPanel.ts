import dayjs from "dayjs";
import {
  DBDriverResolver,
  DBType,
  ResourceType,
  buildTableDependencyGraph,
  createTableDependencyDiagram,
} from "@l-v-yonsama/multi-platform-database-drivers";
import type {
  DbSchema,
  DbTable,
  MigrationPlan,
} from "@l-v-yonsama/multi-platform-database-drivers";
import {
  ExtensionContext,
  NotebookCellData,
  NotebookCellKind,
  ProgressLocation,
  Uri,
  ViewColumn,
  WebviewPanel,
  commands,
  window,
  workspace,
} from "vscode";
import { CREATE_NEW_NOTEBOOK, MIGRATE_TO } from "../constant";
import { openNotebookFile, writeNotebookFile } from "../notebook/notebookFileUtil";
import type { ActionCommand } from "../shared/ActionParams";
import type { ComponentName } from "../shared/ComponentName";
import type { MigrationAction, MigrationDraft } from "../shared/MigrationParams";
import { migrationDependencyRows } from "../shared/MigrationParams";
import { StateStorage } from "../utilities/StateStorage";
import { resolveConnectionSetting } from "../utilities/driverResolver";
import { existsUri } from "../utilities/fsUtil";
import { MigrationSession, migrationConnectionItem } from "../utilities/migration/MigrationSession";
import type { MigrationSessionServices } from "../utilities/migration/MigrationSession";
import { migrationNotebookScript } from "../utilities/migration/migrationNotebook";
import {
  migrationDependencies,
  migrationSchemas,
  migrationTableName,
  migrationTableItems,
  migrationTables,
} from "../utilities/migration/migrationMetadata";
import { BasePanel } from "./BasePanel";

const progressNumber = new Intl.NumberFormat("en-US");

async function createMigrationOutput(
  plan: MigrationPlan,
  extension: "sql" | "dbn"
): Promise<Uri | undefined> {
  const folder = workspace.workspaceFolders?.[0];
  if (!folder || folder.uri.scheme !== "file") {
    await window.showErrorMessage(
      extension === "sql"
        ? "Open a local workspace folder to export migration SQL."
        : "Open a local workspace folder to generate a migration script."
    );
    return;
  }
  const directory = Uri.joinPath(folder.uri, "reports", "migration");
  await workspace.fs.createDirectory(directory);
  // Leave room in the filename for the timestamp, collision sequence and temporary suffix.
  const safeName = (value: string): string =>
    value
      .replace(/[^a-zA-Z0-9_-]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 42) || "db";
  const name = [
    safeName(plan.source.connectionName),
    safeName(plan.source.schemaName),
    "to",
    safeName(plan.target.connectionName),
    safeName(plan.target.schemaName),
  ].join("-");
  const timestamp = dayjs().format("YYYYMMDD-HHmm");
  let uri = Uri.joinPath(directory, `${name}-${timestamp}.${extension}`);
  for (let sequence = 2; await existsUri(uri); sequence++) {
    uri = Uri.joinPath(directory, `${name}-${sequence}-${timestamp}.${extension}`);
  }
  return uri;
}

async function saveMigrationScript(plan: MigrationPlan, draft: MigrationDraft): Promise<void> {
  const uri = await createMigrationOutput(plan, "dbn");
  if (!uri) {
    return;
  }
  const cells = [
    new NotebookCellData(
      NotebookCellKind.Markup,
      [
        "# Migration",
        "Edit the TypeScript cell, then run it to fetch and migrate the source data.",
        "Edit the expressions inside transformBatch to customize values. Preserve the planned output columns and row count.",
        "Each dependency group commits independently. Completed DDL and earlier commits can remain after an error.",
        ...plan.diagnostics.map((d) => `- ${d.message}`),
      ].join("\n\n"),
      "markdown"
    ),
    new NotebookCellData(NotebookCellKind.Code, migrationNotebookScript(plan, draft), "typescript"),
  ];
  await writeNotebookFile(cells, uri);
  try {
    await openNotebookFile(uri, { viewColumn: ViewColumn.Two });
  } catch {
    await window.showErrorMessage(
      `The migration notebook was saved, but could not be opened: ${uri.fsPath}`
    );
  }
}

export class MigrationSettingsPanel extends BasePanel {
  static currentPanel?: MigrationSettingsPanel;
  private static storage: StateStorage;
  private static session?: MigrationSession;
  private unsubscribe?: () => void;
  private ready = false;

  static configure(context: ExtensionContext, storage: StateStorage): void {
    this.storage = storage;
    // Remove the legacy record; migration state now lives only in memory.
    void context.globalState.update("migration.lastJob", undefined);
  }
  static canReopen(): boolean {
    return !!this.session;
  }
  private static services(): MigrationSessionServices {
    return {
      connections: () => this.storage.getPasswordlessConnectionSettingList(),
      setting: (name) => this.storage.getConnectionSettingByName(name),
      authenticate: (setting) => resolveConnectionSetting(setting, true),
      schemas: migrationSchemas,
      tables: migrationTables,
      dependencies: migrationDependencies,
      resolver: DBDriverResolver.getInstance(),
    };
  }
  private constructor(panel: WebviewPanel, extensionUri: Uri) {
    super(panel, extensionUri);
    this.attach();
  }
  getComponentName(): ComponentName {
    return "MigrationSettingsPanel";
  }
  private attach(): void {
    this.unsubscribe?.();
    this.unsubscribe = MigrationSettingsPanel.session?.subscribe(() => {
      void this.sendState();
    });
  }
  private releaseReservation(session: MigrationSession, plan: MigrationPlan): void {
    session.releaseReservation(plan);
    if (
      !MigrationSettingsPanel.currentPanel &&
      MigrationSettingsPanel.session === session &&
      !session.active &&
      !session.state.job
    ) {
      session.dispose();
      MigrationSettingsPanel.session = undefined;
    }
  }
  static async render(extensionUri: Uri, resource?: DbSchema | DbTable): Promise<void> {
    const current = this.session;
    const currentJob = current?.state.job;
    if (!current?.locked && resource) {
      const name = resource.meta.conName;
      const setting = await this.storage.getConnectionSettingByName(name);
      if (!setting) {
        await window.showInformationMessage("The selected connection is no longer available.");
        return;
      }
      const connection = migrationConnectionItem(setting);
      if (connection.issue) {
        await window.showInformationMessage(connection.issue.message);
        return;
      }
      // Recheck after asynchronous credential access: opening a panel must never replace an active job.
      if (this.session === current && current?.state.job === currentJob && !current?.locked) {
        const schemaName =
          resource.resourceType === ResourceType.Schema ? resource.name : resource.meta.schemaName;
        const schema =
          resource.resourceType === ResourceType.Schema
            ? (resource as DbSchema)
            : this.storage.getFirstRdsDatabaseByName(name)?.getSchema({ name: schemaName });
        if (!schema || !schemaName) {
          await window.showInformationMessage("Reload the schema in DB Explorer first.");
          return;
        }
        const tables = migrationTableItems(schema.children, setting.dbType);
        this.session?.dispose();
        this.session = new MigrationSession(
          this.services(),
          {
            connection,
            databaseName: setting.dbType === DBType.MySQL ? schemaName : setting.database,
            schemaName,
            tables,
            filtersApplied: Object.values(setting.resourceFilter ?? {}).some(Boolean),
          },
          resource.resourceType === ResourceType.Table
            ? [migrationTableName(resource.name, setting.dbType)]
            : undefined
        );
      }
    }
    if (!this.session) {
      await window.showInformationMessage("Select a schema or table first.");
      return;
    }
    if (this.currentPanel) {
      this.currentPanel.attach();
      this.currentPanel.panel.reveal(ViewColumn.One);
      await this.currentPanel.sendState();
    } else {
      const panel = window.createWebviewPanel(
        "MigrationSettingsType",
        "Migration Settings",
        ViewColumn.One,
        {
          enableScripts: true,
          retainContextWhenHidden: true,
          localResourceRoots: [
            Uri.joinPath(extensionUri, "out"),
            Uri.joinPath(extensionUri, "webview-ui/build"),
          ],
        }
      );
      this.currentPanel = new MigrationSettingsPanel(panel, extensionUri);
    }
  }
  private async sendState(): Promise<void> {
    if (this.ready && MigrationSettingsPanel.session) {
      try {
        await this.panel.webview.postMessage({
          command: "migrationState",
          componentName: this.getComponentName(),
          value: { state: MigrationSettingsPanel.session.snapshot() },
        });
      } catch {
        // The panel can disappear between a checkpoint and this notification.
      }
    }
  }
  protected preDispose(): void {
    this.unsubscribe?.();
    this.ready = false;
    if (MigrationSettingsPanel.currentPanel === this) {
      MigrationSettingsPanel.currentPanel = undefined;
      const session = MigrationSettingsPanel.session;
      if (session && !session.active) {
        session.dispose();
        MigrationSettingsPanel.session = undefined;
      }
    }
  }
  protected async recieveMessageFromWebview(message: ActionCommand): Promise<void> {
    if (message.command === "ready") {
      this.ready = true;
      await this.sendState();
      return;
    }
    if (message.command === "cancel") {
      this.dispose();
      return;
    }
    if (message.command !== "migration") {
      return;
    }
    const action: MigrationAction = message.params,
      session = MigrationSettingsPanel.session;
    if (!session || action.sessionId !== session.state.sessionId) {
      return;
    }
    try {
      switch (action.type) {
        case "edit":
          session.edit(action.revision, action.draft);
          return;
        case "validate":
          await session.validate(action.revision);
          return;
        case "inspectMapping": {
          const response = await session.inspectMapping(action);
          if (this.ready) {
            await this.panel.webview.postMessage({
              command: "migrationMapping",
              componentName: this.getComponentName(),
              value: {
                sessionId: action.sessionId,
                revision: action.revision,
                requestId: action.requestId,
                response,
              },
            });
          }
          return;
        }
        case "cancel":
          session.cancel();
          return;
        case "loadAllTables":
          await session.loadAllTables();
          return;
        case "retryDependencies":
          if (session.state.dependencyLoadFailed && !session.locked) {
            await session.loadSourceDependencies();
          }
          return;
        case "addDependencies":
          await session.addDependencies(action.revision, action.sourceTable);
          return;
        case "clearRecord":
          session.clearRecord();
          return;
        case "saveNotebook": {
          const plan = session.reserve(action.revision, action.planId, "notebook");
          if (!plan) {
            return;
          }
          try {
            await saveMigrationScript(plan, session.state.draft);
          } catch {
            await window.showErrorMessage(
              "Could not save the migration notebook in reports/migration."
            );
          } finally {
            this.releaseReservation(session, plan);
          }
          return;
        }
        case "showTableDependencies": {
          const state = session.state;
          const source = state.source;
          if (
            action.revision !== state.revision ||
            !source?.tables.some((t) => t.name === action.sourceTable)
          ) {
            return;
          }
          const { diagrams } = migrationDependencyRows(state)(action.sourceTable);
          const cells = diagrams.map(({ side, root, foreignKeys }) => {
            const tables = side === "source" ? source.tables : state.targetTables;
            const graph = buildTableDependencyGraph(
              tables.map(({ name }) => ({ name, meta: {}, children: [] })),
              { root, schemaName: root.schemaName, databaseName: root.databaseName, foreignKeys }
            );
            const title =
              side === "source"
                ? "Source table dependencies"
                : "Target dependencies reported by validation";
            return new NotebookCellData(
              NotebookCellKind.Markup,
              createTableDependencyDiagram(graph, title),
              "markdown"
            );
          });
          if (cells.length) {
            await commands.executeCommand(CREATE_NEW_NOTEBOOK, cells);
          }
          return;
        }
        case "run":
        case "exportSql": {
          const operation = action.type === "run" ? "migrate" : "exportSql";
          const plan = session.reserve(
            action.revision,
            action.planId,
            operation,
            action.confirmReplace
          );
          if (!plan) {
            return;
          }
          let filePath: string | undefined;
          try {
            if (operation === "exportSql") {
              const uri = await createMigrationOutput(plan, "sql");
              if (!uri) {
                return;
              }
              filePath = uri.fsPath;
            }
            await window.withProgress(
              {
                location: ProgressLocation.Notification,
                title: `${
                  operation === "migrate" ? "Migrating tables" : "Exporting migration SQL"
                } · [Open panel](command:${MIGRATE_TO})`,
                cancellable: true,
              },
              async (progress, token) => {
                const listener = token.onCancellationRequested(() => session.cancel());
                const unsubscribe = session.subscribe(() => {
                  const p = session.state.job?.progress;
                  progress.report({
                    message:
                      session.state.job?.state === "stopping"
                        ? "Stopping: waiting for the current statement and cleanup..."
                        : p
                        ? `${p.message} ${progressNumber.format(
                            p.tables.finished
                          )}/${progressNumber.format(
                            p.tables.total
                          )} tables; ${progressNumber.format(
                            p.rows.committed
                          )} committed; ${progressNumber.format(
                            p.rows.exported
                          )} exported; ${progressNumber.format(
                            Math.round(p.elapsedMs / 1000)
                          )}s elapsed`
                        : "Preparing connections...",
                  });
                });
                try {
                  if (token.isCancellationRequested) {
                    session.cancel();
                  }
                  // Keep SDK publication exclusive even if another export picks the same filename.
                  await session.execute(plan, operation, filePath ? { filePath } : undefined);
                } finally {
                  listener.dispose();
                  unsubscribe();
                }
              }
            );
            const job = session.state.job;
            const output = job?.result?.result.output;
            if (
              operation === "exportSql" &&
              output?.complete &&
              output.filePath &&
              output.filePath === filePath
            ) {
              try {
                // Let VS Code select the configured editor for .sql files.
                await commands.executeCommand("vscode.open", Uri.file(output.filePath), {
                  viewColumn: ViewColumn.Two,
                  preview: false,
                });
              } catch {
                await window.showErrorMessage(
                  `Migration SQL was saved, but the file could not be opened: ${output.filePath}`
                );
              }
            }
            if (
              !MigrationSettingsPanel.currentPanel &&
              MigrationSettingsPanel.session === session &&
              job &&
              session.state.job === job &&
              !session.active
            ) {
              const show = await window.showInformationMessage(
                session.state.notice ?? "Migration finished. Review the result.",
                "Show result"
              );
              if (show && MigrationSettingsPanel.session === session && session.state.job === job) {
                await MigrationSettingsPanel.render(this.extensionUri);
              }
            }
          } finally {
            this.releaseReservation(session, plan);
          }
          return;
        }
      }
    } catch {
      session.state.notice =
        "The requested action could not be completed. Check the migration result before retrying.";
      session.notify();
    }
  }
}
