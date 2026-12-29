import type {
  DBType,
  GeneralResult,
  MigrationColumnMapping,
  MigrationDependencies,
  MigrationDiagnostic,
  MigrationMappingInspection,
  MigrationOptions,
  MigrationPlan,
  MigrationProgress,
  MigrationReport,
  MigrationResult,
  SqlLiteralMode,
} from "@l-v-yonsama/multi-platform-database-drivers";

/** Explicit display fields only: never serialize a ConnectionSetting to the webview. */
export type MigrationConnectionItem = {
  name: string;
  dbType: DBType;
  environment?: string;
  host?: string;
  port?: number;
  database?: string;
  issue?: Pick<MigrationDiagnostic, "code" | "message">;
};
export type MigrationTableItem = { name: string; comment?: string; estimatedRows?: number };
export type MigrationSource = {
  connection: MigrationConnectionItem;
  databaseName?: string;
  schemaName: string;
  tables: MigrationTableItem[];
  filtersApplied: boolean;
};
export type MigrationDraft = {
  targetConnectionName: string;
  targetSchema: string;
  matchByName: boolean;
  tables: {
    sourceTable: string;
    targetTable: string;
    selected: boolean;
    columnMappings?: MigrationColumnMapping[];
  }[];
  content: NonNullable<MigrationOptions["content"]>;
  createMissingTables: boolean;
  existingData: NonNullable<MigrationOptions["existingData"]>;
  recreateExistingTables: boolean;
  /** Export SQL only. Defaults to readable when omitted from an older draft. */
  sqlLiteralMode?: SqlLiteralMode;
};
/** Apply mode-dependent settings to the editable draft on either side of the webview. */
export function normalizeMigrationDraft(draft: MigrationDraft): void {
  draft.sqlLiteralMode ??= "readable";
  if (draft.content === "dataOnly") {
    draft.createMissingTables = false;
    draft.recreateExistingTables = false;
  }
  if (draft.content === "structureOnly") {
    draft.createMissingTables = true;
    draft.existingData = "append";
  }
  if (draft.recreateExistingTables) {
    draft.existingData = "replace";
  }
  if (draft.matchByName) {
    draft.tables.forEach((t) => {
      t.targetTable = t.sourceTable;
    });
  }
}
export type MigrationJobRecord = {
  id: string;
  operation: "migrate" | "exportSql";
  state: "running" | "stopping" | "finished" | "reviewRequired";
  plan: MigrationPlan;
  progress?: MigrationProgress;
  report?: MigrationReport;
  result?: MigrationResult;
};
export type MigrationPanelState = {
  sessionId: string;
  revision: number;
  source?: MigrationSource;
  connections: MigrationConnectionItem[];
  draft: MigrationDraft;
  targetSchemas: { name: string; isDefault?: boolean }[];
  targetTables: MigrationTableItem[];
  loadingTarget: boolean;
  validating: boolean;
  inspectingDependencies?: boolean;
  dependencyLoadFailed?: boolean;
  sourceDependencies?: MigrationDependencies;
  preparing: boolean;
  plan?: MigrationPlan;
  diagnostics: MigrationDiagnostic[];
  job?: MigrationJobRecord;
  notice?: string;
};
type MigrationVersion = { sessionId: string; revision: number };
export type MigrationMappingRequest = MigrationVersion & {
  type: "inspectMapping";
  sourceTable: string;
  requestId: number;
  preview: boolean;
  columnMappings?: MigrationColumnMapping[];
};
export type MigrationAction =
  | MigrationMappingRequest
  | (MigrationVersion & { type: "edit"; draft: MigrationDraft })
  | (MigrationVersion & { type: "validate" })
  | (MigrationVersion & { type: "addDependencies" | "showTableDependencies"; sourceTable: string })
  | (MigrationVersion & {
      type: "run" | "exportSql" | "saveNotebook";
      planId: string;
      confirmReplace?: boolean;
    })
  | {
      sessionId: string;
      type: "cancel" | "loadAllTables" | "retryDependencies" | "clearRecord";
    };
export type MigrationPanelEvent =
  | {
      command: "migrationState";
      componentName: "MigrationSettingsPanel";
      value: { state: MigrationPanelState };
    }
  | {
      command: "migrationMapping";
      componentName: "MigrationSettingsPanel";
      value: MigrationVersion & {
        requestId: number;
        response: GeneralResult<MigrationMappingInspection>;
      };
    };

export { migrationDependencyRows } from "./migrationDependencyRows";
