<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref } from "vue";
import VirtualList from "@virtual-list/vue";
import { formatNumber } from "@/directives/numberFormat";
import {
  vscode,
  migrationDependencyRows,
  normalizeMigrationDraft,
  type MessageEventData,
  type MigrationAction,
  type MigrationDraft,
  type MigrationPanelState,
} from "@/utilities/vscode";
import type {
  MigrationColumnMapping,
  MigrationDiagnostic,
  MigrationMappingInspection,
  MigrationPlan,
} from "@l-v-yonsama/multi-platform-database-drivers";
import PanelActionToolbar from "./base/PanelActionToolbar.vue";
import PerformanceTuningInsightCard from "./base/PerformanceTuningInsightCard.vue";
import MigrationColumnMappingDialog from "./MigrationColumnMappingDialog.vue";
import VsCodeButton from "./base/VsCodeButton.vue";
import VsCodeCheckbox from "./base/VsCodeCheckbox.vue";

const state = ref<MigrationPanelState>();
const draft = ref<MigrationDraft>();
const search = ref("");
const dialog = ref<HTMLDialogElement>();
const confirmation = ref<{ plan: MigrationPlan; revision: number; sessionId: string }>();
const confirmReplace = ref(false);
const mappingEditor = ref<{
  sourceConnection: string;
  targetConnection: string;
  sourceTable: string;
  targetTable: string;
  initial?: MigrationColumnMapping[];
  inspection?: MigrationMappingInspection;
  busy: boolean;
  error?: string;
}>();
let mappingRequestId = 0;
let localRevision = 0;
let validated = "";
let validationTimer: ReturnType<typeof setTimeout> | undefined;
const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value));
const running = computed(() => ["running", "stopping"].includes(state.value?.job?.state ?? ""));
const locked = computed(() => running.value || state.value?.preparing === true);
const selected = computed(() => draft.value?.tables.filter((t) => t.selected) ?? []);
const filtered = computed(
  () =>
    draft.value?.tables.filter((t) =>
      t.sourceTable.toLowerCase().includes(search.value.toLowerCase())
    ) ?? []
);
const target = computed(() =>
  state.value?.connections.find((c) => c.name === draft.value?.targetConnectionName)
);
const sqlLiteralModeDescription = computed(() => {
  switch (draft.value?.sqlLiteralMode) {
    case "direct":
      return "Embed text, line breaks and tabs directly with SQL quoting. Editors or SQL clients may change line endings or other characters.";
    case "encoded":
      return "Encode text using the target database's Unicode or hexadecimal expressions to prioritize data preservation.";
    case "readable":
    default:
      return "Keep ordinary text readable and represent control or invisible characters using the target database's functions or escapes.";
  }
});
const plan = computed(() => state.value?.plan);
const rowDependencies = computed(
  () => state.value && migrationDependencyRows(state.value, draft.value)
);
function rowAction(type: "addDependencies" | "showTableDependencies", sourceTable: string): void {
  if (state.value)
    send({
      type,
      sessionId: state.value.sessionId,
      revision: localRevision,
      sourceTable,
    });
}
const sourceTables = computed(() => new Map(state.value?.source?.tables.map((t) => [t.name, t])));
const plannedTables = computed(
  () => new Map(plan.value?.tables.map((t) => [t.source.tableName, t]))
);
function estimatedRows(name: string): number | undefined {
  const planned = plannedTables.value.get(name);
  return planned ? planned.estimatedRows : sourceTables.value.get(name)?.estimatedRows;
}
const job = computed(() => state.value?.job);
const progress = computed(() => job.value?.progress);
const report = computed(() => job.value?.result?.result ?? job.value?.report);
const blockingReason = computed(() => {
  if (locked.value) {
    return "An operation is active.";
  }
  if (job.value?.state === "reviewRequired") {
    return "Review and acknowledge the previous result first.";
  }
  if (!state.value?.source) {
    return "Select a schema or table in DB Explorer.";
  }
  if (!draft.value?.targetConnectionName) {
    return "Select a target connection.";
  }
  if (state.value?.loadingTarget) {
    return "Loading target metadata...";
  }
  if (!draft.value.targetSchema) {
    return "Select a target schema.";
  }
  if (!selected.value.length) {
    return "Select at least one table.";
  }
  if (state.value?.validating) {
    return "Validating...";
  }
  if (!plan.value) {
    return state.value.diagnostics.some((d) => d.severity === "error")
      ? "Resolve the validation errors before starting."
      : "Waiting for validation.";
  }
  return "";
});
const noTablesToCreate = computed(
  () =>
    plan.value?.content === "structureOnly" &&
    plan.value.tables.every((t) => t.action === "useExisting")
);
const statusMessage = computed(() => {
  if (!state.value) {
    return "Loading Migration Settings...";
  }
  if (state.value.notice) {
    return state.value.notice;
  }
  if (running.value) {
    return progress.value?.message || "Preparing connections...";
  }
  if (
    job.value?.state === "reviewRequired" ||
    state.value.diagnostics.some((d) => d.severity === "error")
  ) {
    return "";
  }
  return blockingReason.value || (noTablesToCreate.value ? "No tables to create." : "");
});
const messageGroups = computed(() => {
  const diagnostics: MigrationDiagnostic[] = [
    ...(state.value?.diagnostics ?? []),
    ...(report.value?.diagnostics ?? []),
    ...(report.value?.cleanupResults ?? [])
      .filter((c) => !c.ok)
      .map((c) => ({
        code: "CLEANUP_FAILED",
        severity: "error" as const,
        message: `${c.resource}: ${c.message ?? "Cleanup failed."}`,
      })),
  ];
  if (job.value?.state === "reviewRequired") {
    diagnostics.push({
      code: "REVIEW_REQUIRED",
      severity: "warning",
      message:
        "The operation ended without a final outcome. Inspect the DDL, committed groups and database state before retrying.",
    });
  }
  if (state.value?.dependencyLoadFailed) {
    diagnostics.push({
      code: "DEPENDENCY_LOAD_FAILED",
      severity: "warning",
      message: "Could not load source dependencies. Retry loading before continuing.",
    });
  }
  if (
    report.value?.ddlResults.length &&
    !diagnostics.some((d) => d.code === "DDL_NOT_ROLLBACKABLE")
  ) {
    diagnostics.push({
      code: "DDL_NOT_ROLLBACKABLE",
      severity: "warning",
      message:
        "Created definitions and earlier committed groups can remain after a stop or failure. Inspect these results before retrying.",
    });
  }
  const categories = {
    compatibility: [
      "Compatibility",
      "Target definitions and text ordering apply; numeric precision or character representation may change.",
    ],
    changes: [
      "Changes and rollback",
      "Target changes can affect related tables or remain after a stop.",
    ],
    dependencies: ["Table dependencies", "Review required tables and their mappings."],
    review: ["Review required", "Check the result and database state before retrying."],
    other: ["Migration issues", "Review these migration considerations."],
  };
  const groups = new Map<
    string,
    {
      key: string;
      severity: MigrationDiagnostic["severity"];
      title: string;
      summary: string;
      details: MigrationDiagnostic[];
    }
  >();
  const seen = new Set<string>();
  for (const d of diagnostics) {
    const identity = JSON.stringify([d.code, d.severity, d.tableId, d.message, d.dependencies]);
    if (seen.has(identity)) {
      continue;
    }
    seen.add(identity);
    const category =
      d.dependencies || /DEPENDENC/.test(d.code)
        ? "dependencies"
        : /^(PORTABLE_MIGRATION|NUMERIC_PRECISION_LOSS|TEXT_ENCODING_LOSS|DATABASE_WARNING|SOURCE_TRIGGERS_NOT_COPIED|UNSUPPORTED_PORTABLE_|INCOMPATIBLE_|SQLITE_SOURCE_ASSUMPTIONS|SQLITE_TYPE_MISMATCH)/.test(
            d.code
          )
        ? "compatibility"
        : [
            "DDL_NOT_ROLLBACKABLE",
            "RECREATE_EXISTING_TABLES",
            "SERVER_DDL_TRIGGERS_UNVERIFIED",
            "REPLACE_FOREIGN_KEY_ACTIONS",
            "EMPTY_SOURCE_REPLACEMENT",
          ].includes(d.code)
        ? "changes"
        : d.code === "REVIEW_REQUIRED"
        ? "review"
        : "other";
    const key = `${category}:${d.severity}`;
    let group = groups.get(key);
    if (!group) {
      const [title, summary] = categories[category];
      group = {
        key,
        severity: d.severity,
        title,
        summary: d.severity === "error" ? "Resolve these issues before continuing." : summary,
        details: [],
      };
      groups.set(key, group);
    }
    group.details.push(d);
  }
  return [...groups.values()].sort(
    (a, b) => Number(b.severity === "error") - Number(a.severity === "error")
  );
});
function diagnosticTableLabel(tableId: string): string {
  const table = (plan.value ?? job.value?.plan)?.tables.find((t) => t.id === tableId);
  return table ? tableLabel(table.source) : tableId;
}
const elapsed = (ms: number): string => {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  return seconds < 60
    ? `${formatNumber(seconds)}s`
    : `${formatNumber(Math.floor(seconds / 60))}m ${formatNumber(seconds % 60)}s`;
};
const tableLabel = (ref: {
  databaseName?: string;
  schemaName?: string;
  tableName: string;
}): string => [ref.databaseName, ref.schemaName, ref.tableName].filter(Boolean).join(" / ");
const connectionLabel = (name: string, environment?: string): string =>
  environment ? `${name} [${environment}]` : name;
const endpointLabel = (endpoint: MigrationPlan["target"]): string =>
  [
    connectionLabel(endpoint.connectionName, endpoint.environment),
    endpoint.databaseName,
    endpoint.schemaName,
  ]
    .filter(Boolean)
    .join(" / ");
const issueLabels: Record<string, string> = {
  READ_ONLY_TARGET: "Read-only",
  UNSUPPORTED_DATABASE: "Unsupported DB",
  SQLITE_SOURCE_ONLY: "Source only",
  UNSUPPORTED_TRANSPORT: "Unsupported transport",
};
function send(action: MigrationAction): void {
  vscode.postCommand({ command: "migration", params: action });
}
function simple(type: "cancel" | "loadAllTables" | "retryDependencies" | "clearRecord"): void {
  if (state.value) {
    send({ type, sessionId: state.value.sessionId });
  }
}
function scheduleValidation(): void {
  clearTimeout(validationTimer);
  validationTimer = setTimeout(() => {
    const s = state.value,
      d = draft.value;
    if (
      !s ||
      !d ||
      locked.value ||
      s.job?.state === "reviewRequired" ||
      s.loadingTarget ||
      s.validating ||
      !d.targetConnectionName ||
      !d.targetSchema ||
      !selected.value.length
    ) {
      return;
    }
    const key = `${s.sessionId}:${localRevision}`;
    if (validated === key) {
      return;
    }
    validated = key;
    send({ type: "validate", sessionId: s.sessionId, revision: localRevision });
  }, 400);
}
function edit(): void {
  const s = state.value,
    d = draft.value;
  if (!s || !d || locked.value) {
    return;
  }
  localRevision++;
  s.plan = undefined;
  s.diagnostics = [];
  s.notice = undefined;
  normalizeMigrationDraft(d);
  send({ type: "edit", sessionId: s.sessionId, revision: localRevision, draft: copy(d) });
  scheduleValidation();
}
function changeConnection(): void {
  if (!draft.value || !state.value) {
    return;
  }
  draft.value.targetSchema = "";
  state.value.targetSchemas = [];
  state.value.targetTables = [];
  edit();
}
function checkFiltered(selected: boolean): void {
  filtered.value.forEach((t) => {
    t.selected = selected;
  });
  edit();
}
function requestMapping(preview: boolean, columnMappings?: MigrationColumnMapping[]): void {
  const editor = mappingEditor.value;
  const session = state.value;
  if (!editor || !session) return;
  editor.busy = true;
  editor.error = undefined;
  if (editor.inspection) {
    editor.inspection.preview = undefined;
    editor.inspection.previewError = undefined;
  }
  send({
    type: "inspectMapping", sessionId: session.sessionId, revision: localRevision,
    requestId: ++mappingRequestId, sourceTable: editor.sourceTable, preview, columnMappings,
  });
}
function openMapping(table: MigrationDraft["tables"][number]): void {
  const source = state.value?.source;
  const targetConnection = draft.value?.targetConnectionName;
  if (!source || !targetConnection) return;
  mappingEditor.value = {
    sourceConnection: source.connection.name,
    targetConnection,
    sourceTable: table.sourceTable,
    targetTable: table.targetTable,
    initial: table.columnMappings,
    busy: true,
  };
  requestMapping(false);
}
function applyMapping(columnMappings: MigrationColumnMapping[]): void {
  const table = draft.value?.tables.find((item) => item.sourceTable === mappingEditor.value?.sourceTable);
  if (!table || locked.value) return;
  table.columnMappings = columnMappings;
  mappingEditor.value = undefined;
  edit();
}
function exportMigration(type: "exportSql" | "saveNotebook"): void {
  if (state.value && plan.value) {
    send({
      type,
      sessionId: state.value.sessionId,
      revision: localRevision,
      planId: plan.value.id,
    });
  }
}
async function reviewMigration(): Promise<void> {
  if (!state.value || !plan.value || blockingReason.value || noTablesToCreate.value) {
    return;
  }
  confirmation.value = {
    plan: copy(plan.value),
    revision: localRevision,
    sessionId: state.value.sessionId,
  };
  confirmReplace.value = false;
  await nextTick();
  dialog.value?.showModal();
}
function closeConfirmation(): void {
  dialog.value?.close();
  confirmation.value = undefined;
}
function startMigration(): void {
  const c = confirmation.value;
  if (!c || (c.plan.existingData === "replace" && !confirmReplace.value)) {
    return;
  }
  send({
    type: "run",
    sessionId: c.sessionId,
    revision: c.revision,
    planId: c.plan.id,
    confirmReplace: confirmReplace.value,
  });
  closeConfirmation();
}
function actionFor(item: MigrationDraft["tables"][number]): string {
  const table = plannedTables.value.get(item.sourceTable);
  if (!item.selected) {
    return "Not selected";
  }
  if (!table) {
    return "Needs review";
  }
  if (table.action === "recreate") {
    return plan.value?.content === "structureOnly" ? "Recreate" : "Recreate + copy";
  }
  if (table.action === "create") {
    return plan.value?.content === "structureOnly" ? "Create" : "Create + copy";
  }
  return plan.value?.content === "structureOnly"
    ? "Already exists — no changes"
    : plan.value?.existingData === "replace"
    ? "Replace all rows"
    : "Append";
}
function recieveMessage(data: MessageEventData): void {
  if ("componentName" in data && data.componentName === "MigrationSettingsPanel" && data.command === "migrationMapping") {
    const editor = mappingEditor.value;
    const { sessionId, revision, requestId, response } = data.value;
    if (editor && state.value?.sessionId === sessionId && revision === localRevision && requestId === mappingRequestId) {
      editor.busy = false;
      if (response.result && (response.ok || response.result.previewError)) {
        editor.inspection = response.result;
      } else {
        editor.error = response.message;
      }
    }
    return;
  }
  if (
    !("componentName" in data) ||
    data.componentName !== "MigrationSettingsPanel" ||
    data.command !== "migrationState"
  ) {
    return;
  }
  const incoming = data.value.state;
  if (incoming.sessionId === state.value?.sessionId && incoming.revision < localRevision) {
    return;
  }
  if (incoming.sessionId !== state.value?.sessionId) {
    search.value = "";
    validated = "";
    closeConfirmation();
    mappingEditor.value = undefined;
  } else if (locked.value && !incoming.plan) {
    // Revalidate the same settings after an operation invalidates the plan.
    validated = "";
  }
  state.value = incoming;
  draft.value = copy(incoming.draft);
  normalizeMigrationDraft(draft.value);
  localRevision = incoming.revision;
  if (
    confirmation.value &&
    (confirmation.value.revision !== incoming.revision ||
      confirmation.value.plan.id !== incoming.plan?.id)
  ) {
    closeConfirmation();
  }
  scheduleValidation();
}
onBeforeUnmount(() => clearTimeout(validationTimer));
defineExpose({ recieveMessage });
</script>

<template>
  <section class="migration-root" aria-label="Migration Settings">
    <PanelActionToolbar
      cancel-label=""
      cancel-title="Close"
      @cancel="vscode.postCommand({ command: 'cancel', params: {} })"
    >
      <template #left>
        <VsCodeButton
          appearance="secondary"
          :disabled="!!blockingReason"
          :title="blockingReason || 'Save migration SQL to reports/migration and open it beside this panel'"
          @click="exportMigration('exportSql')"
        >
          <fa icon="file-lines" />Export SQL
        </VsCodeButton>
        <VsCodeButton
          appearance="secondary"
          :disabled="!!blockingReason"
          :title="blockingReason || 'Save an editable migration notebook in reports/migration'"
          @click="exportMigration('saveNotebook')"
        >
          <fa icon="book" />Generate script
        </VsCodeButton>
        <VsCodeButton
          v-if="locked"
          appearance="secondary"
          :disabled="job?.state === 'stopping'"
          @click="simple('cancel')"
        >
          <fa icon="circle-xmark" />{{ job?.state === "stopping" ? "Stopping..." : "Stop" }}
        </VsCodeButton>
        <VsCodeButton
          v-else
          :disabled="!!blockingReason || noTablesToCreate"
          :title="
            blockingReason || (noTablesToCreate ? 'No tables to create.' : 'Review and start migration')
          "
          @click="reviewMigration"
        >
          <fa icon="circle-play" />Start migration...
        </VsCodeButton>
      </template>
    </PanelActionToolbar>
    <div
      v-if="state?.source && draft"
      class="settings-header"
      role="group"
      aria-label="Migration settings"
    >
      <div class="settings-row">
        <span class="setting-label">Migration From</span>
        <div class="setting-controls">
          <span class="source-name">
            <strong>{{ state.source.connection.name }}</strong> /
            {{ state.source.databaseName || "Default database" }}
          </span>
          <span v-if="state.source.connection.environment" class="badge">
            {{ state.source.connection.environment }}
          </span>
          <span class="source-note">
            <fa icon="circle-info" aria-hidden="true" />Migration writes use the target connection.
          </span>
        </div>
      </div>
      <div class="settings-row">
        <label for="migration-target-connection" class="setting-label">Migration To</label>
        <div class="target-controls">
          <select
            id="migration-target-connection"
            v-model="draft.targetConnectionName"
            :disabled="locked"
            @change="changeConnection"
          >
            <option value="">Select connection</option>
            <option
              v-for="c in state.connections"
              :key="c.name"
              :value="c.name"
              :disabled="!!c.issue"
              :title="c.issue?.message"
            >
              {{ connectionLabel(c.name, c.environment)
              }}{{ c.issue ? ` · ${issueLabels[c.issue.code] ?? "Unavailable"}` : "" }}
            </option>
          </select>
          <span aria-hidden="true">/</span>
          <select
            v-model="draft.targetSchema"
            :aria-label="target?.dbType === 'MySQL' ? 'Target database' : 'Target schema'"
            :disabled="locked || !target || state.loadingTarget"
            @change="edit"
          >
            <option value="">
              {{
                state.loadingTarget
                  ? "Loading metadata..."
                  : target?.dbType === "MySQL"
                  ? "Select database"
                  : "Select schema"
              }}
            </option>
            <option v-for="schema in state.targetSchemas" :key="schema.name" :value="schema.name">
              {{ schema.name }}
            </option>
          </select>
        </div>
      </div>
      <div class="settings-row">
        <span class="setting-label">Options</span>
        <div class="option-controls">
          <label class="field">
            <span>Content:</span>
            <select v-model="draft.content" :disabled="locked" @change="edit">
              <option value="structureAndData">Structure and data</option>
              <option value="dataOnly">Data only</option>
              <option value="structureOnly">Structure only</option>
            </select>
          </label>
          <VsCodeCheckbox
            class="option-checkbox"
            v-model="draft.createMissingTables"
            :disabled="locked || draft.content !== 'structureAndData'"
            @change="edit"
          >
            Create missing tables
          </VsCodeCheckbox>
          <label v-if="!draft.recreateExistingTables" class="field">
            <span>Existing data:</span>
            <select
              v-model="draft.existingData"
              :disabled="locked || draft.content === 'structureOnly'"
              @change="edit"
            >
              <option value="append">Append</option>
              <option value="replace">Replace all rows</option>
            </select>
          </label>
          <VsCodeCheckbox
            class="option-checkbox"
            v-model="draft.recreateExistingTables"
            :disabled="locked || draft.content === 'dataOnly'"
            @change="edit"
          >
            Recreate existing tables
          </VsCodeCheckbox>
        </div>
      </div>
      <div class="settings-row">
        <label for="migration-sql-literal-mode" class="setting-label">Export SQL</label>
        <div>
          <label class="field">
            <span>Strings:</span>
            <select
              id="migration-sql-literal-mode"
              v-model="draft.sqlLiteralMode"
              :disabled="locked || draft.content === 'structureOnly'"
              aria-describedby="migration-sql-literal-mode-description"
              @change="edit"
            >
              <option value="direct">Direct</option>
              <option value="readable">Readable (default)</option>
              <option value="encoded">Encoded</option>
            </select>
          </label>
          <p id="migration-sql-literal-mode-description" class="sql-export-note">
            {{ sqlLiteralModeDescription }} Applies only to string values in Export SQL.
          </p>
        </div>
      </div>
    </div>
    <div class="panel-messages" aria-live="polite" aria-label="Migration messages" role="region">
      <p v-if="statusMessage && statusMessage !== job?.result?.message">{{ statusMessage }}</p>
      <PerformanceTuningInsightCard
        v-for="group in messageGroups"
        :key="group.key"
        :tone="group.severity"
        :title="group.title"
        :summary="group.summary"
      >
        <VsCodeButton
          v-if="group.details.some((d) => d.code === 'DEPENDENCY_LOAD_FAILED')"
          appearance="secondary"
          :disabled="locked"
          @click="simple('retryDependencies')"
          >Retry</VsCodeButton
        >
        <template #details>
          <details class="message-details">
            <summary>Details (<span v-number-format="group.details.length" />)</summary>
            <ul>
              <li v-for="(d, i) in group.details" :key="i">
                <code>{{ d.code }}</code>
                <span v-if="d.tableId"> · {{ diagnosticTableLabel(d.tableId) }}</span>
                <p>{{ d.message }}</p>
                <p v-if="d.dependencies?.side === 'target'">
                  Review the required target tables and their mappings in Tables.
                </p>
              </li>
            </ul>
          </details>
        </template>
      </PerformanceTuningInsightCard>
    </div>
    <div v-if="state && draft" class="content panel-fieldsets">
      <template v-if="state.source">
        <fieldset>
          <legend>
            Tables
            <span class="selection-count">
              <span v-number-format="selected.length" /> /
              <span v-number-format="draft.tables.length" /> selected
            </span>
          </legend>
          <div class="table-tools">
            <input
              v-model="search"
              type="search"
              aria-label="Search source tables"
              placeholder="Search tables"
            />
            <label class="check"
              ><input
                v-model="draft.matchByName"
                type="checkbox"
                :disabled="locked"
                @change="edit"
              />
              Match tables by name</label
            >
            <VsCodeButton appearance="secondary" :disabled="locked" @click="checkFiltered(true)">{{
              search ? "Select filtered" : "Check all"
            }}</VsCodeButton>
            <VsCodeButton appearance="secondary" :disabled="locked" @click="checkFiltered(false)">{{
              search ? "Clear filtered" : "Clear"
            }}</VsCodeButton>
          </div>
          <p v-if="state.source.filtersApplied" class="muted">
            Explorer filters are applied.
            <button :disabled="locked" @click="simple('loadAllTables')">
              Include tables outside Explorer filters
            </button>
          </p>
          <p v-if="!draft.matchByName" class="muted">
            Choose an existing target or enter a new table name. Turning name matching back on
            resets manual names.
          </p>
          <VirtualList
            :items="filtered"
            :table="true"
            :item-key="(item: MigrationDraft['tables'][number]) => item.sourceTable"
            class="mapping-table"
          >
            <template #prepend
              ><thead>
                <tr>
                  <th scope="col" class="table-selection" aria-label="Select tables"></th>
                  <th>Source</th>
                  <th>Target</th>
                  <th
                    class="row-estimate"
                    title="Source database statistics. A dash means no estimate is available."
                  >
                    Estimated rows
                  </th>
                  <th title="・ is the source table. Each arrow points to a referenced table.">
                    Dependencies
                  </th>
                  <th class="table-action">Action</th>
                </tr>
              </thead></template
            >
            <template #default="{ item }">
              <tr :class="{ muted: !item.selected }">
                <td>
                  <input
                    v-model="item.selected"
                    type="checkbox"
                    :disabled="locked"
                    :aria-label="`Select ${item.sourceTable}`"
                    @change="edit"
                  />
                </td>
                <td :title="sourceTables.get(item.sourceTable)?.comment">
                  {{ item.sourceTable }}
                </td>
                <td>
                  <span v-if="draft.matchByName">{{ item.sourceTable }}</span
                  ><input
                    v-else
                    v-model="item.targetTable"
                    list="migration-target-tables"
                    :disabled="locked"
                    :aria-label="`Target for ${item.sourceTable}`"
                    @input="edit"
                  />
                </td>
                <td v-number-format="estimatedRows(item.sourceTable)" class="row-estimate" />
                <td class="dependencies">
                  <template v-if="rowDependencies">
                    <div class="dependency-actions">
                      <VsCodeButton
                        v-if="rowDependencies(item.sourceTable).toSelect.length"
                        appearance="icon"
                        title="Add required tables"
                        :aria-label="`Add required tables for ${item.sourceTable}`"
                        :disabled="locked"
                        @click="rowAction('addDependencies', item.sourceTable)"
                        ><fa icon="plus" aria-hidden="true"
                      /></VsCodeButton>
                      <VsCodeButton
                        v-if="rowDependencies(item.sourceTable).diagrams.length"
                        appearance="icon"
                        title="Show table dependencies"
                        :aria-label="`Show table dependencies for ${item.sourceTable}`"
                        @click="rowAction('showTableDependencies', item.sourceTable)"
                        ><fa icon="eye" aria-hidden="true"
                      /></VsCodeButton>
                    </div>
                    <div v-for="(line, i) in rowDependencies(item.sourceTable).lines" :key="i">
                      {{ line }}
                    </div>
                    <span v-if="!rowDependencies(item.sourceTable).lines.length">{{
                      state.dependencyLoadFailed
                        ? "Unavailable"
                        : state.inspectingDependencies
                        ? "…"
                        : "—"
                    }}</span>
                  </template>
                </td>
                <td>
                  {{ actionFor(item) }}
                  <button
                    v-if="draft.content === 'dataOnly'"
                    class="map-columns"
                    :disabled="locked || !item.selected || !draft.targetSchema || !item.targetTable || state.loadingTarget"
                    :aria-label="`Map columns for ${item.sourceTable}`"
                    @click="openMapping(item)"
                  >{{ item.columnMappings === undefined ? 'Map columns…' : 'Edit column mapping…' }}</button>
                </td>
              </tr>
            </template>
          </VirtualList>
          <datalist id="migration-target-tables">
            <option v-for="t in state.targetTables" :key="t.name" :value="t.name" />
          </datalist>
          <p v-if="!filtered.length" class="muted">
            {{
              draft.tables.length ? "No tables match the search." : "No eligible tables were found."
            }}
          </p>
        </fieldset>
      </template>
      <fieldset v-if="job" aria-live="polite">
        <legend class="result-heading">
          <span>
            {{ job.operation === "migrate" ? "Migration" : "SQL export" }} ·
            {{ job.result?.status || job.state }}
          </span>
          <VsCodeButton v-if="!locked" appearance="secondary" @click="simple('clearRecord')">{{
            job.state === "reviewRequired" ? "Acknowledge reviewed result" : "Dismiss result"
          }}</VsCodeButton>
        </legend>
        <template v-if="progress">
          <p>
            <span v-number-format="progress.tables.finished" /> /
            <span v-number-format="progress.tables.total" /> tables ·
            <span v-number-format="progress.rows.read" /> read ·
            <span v-number-format="progress.rows.written" /> written ·
            <span v-number-format="progress.rows.committed" /> committed ·
            <span v-number-format="progress.rows.rolledBack" /> rolled back
            <template v-if="job.operation === 'exportSql'">
              · <span v-number-format="progress.rows.exported" /> exported
            </template>
          </p>
          <p>
            Elapsed: {{ elapsed(progress.elapsedMs)
            }}<template v-if="progress.currentTable">
              · Current: {{ tableLabel(progress.currentTable.source) }}</template
            ><template v-if="progress.estimate && job.state !== 'stopping'">
              · Estimated time left for this table: ~{{
                elapsed(progress.estimate.remainingMs)
              }}</template
            >
          </p>
        </template>
        <template v-if="report">
          <p v-if="report.terminationReason">Termination: {{ report.terminationReason }}</p>
          <p>
            <template v-if="job.plan.recreateExistingTables">
              Dropped tables:
              <span
                v-number-format="report.ddlResults.filter((d) => d.state === 'dropped').length"
              />
              ·
            </template>
            Created DDL steps:
            <span v-number-format="report.ddlResults.filter((d) => d.state === 'created').length" />
            · Committed groups:
            <span
              v-number-format="report.groupResults.filter((g) => g.state === 'committed').length"
            />
            · Rolled-back groups:
            <span
              v-number-format="report.groupResults.filter((g) => g.state === 'rolledBack').length"
            />
          </p>
          <div class="result-scroll">
            <table class="results">
              <thead>
                <tr>
                  <th>Target table</th>
                  <th>State</th>
                  <th>Read</th>
                  <th>Written</th>
                  <th>Committed</th>
                  <th>Rolled back</th>
                  <th v-if="job.operation === 'exportSql'">Exported</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="r in report.tableResults" :key="r.tableId">
                  <td>
                    {{
                      job.plan.tables.find((t) => t.id === r.tableId)?.target.tableName ?? r.tableId
                    }}
                  </td>
                  <td>{{ r.state }} {{ r.errorCode || "" }}</td>
                  <td v-number-format="r.rowsRead" />
                  <td v-number-format="r.rowsWritten" />
                  <td v-number-format="r.rowsCommitted" />
                  <td v-number-format="r.rowsRolledBack" />
                  <td v-if="job.operation === 'exportSql'" v-number-format="r.rowsExported ?? 0" />
                </tr>
              </tbody>
            </table>
          </div>
          <details v-if="report.ddlResults.length">
            <summary>DDL outcomes</summary>
            <ul>
              <li v-for="(d, i) in report.ddlResults" :key="i">
                {{ job.plan.tables.find((t) => t.id === d.tableId)?.target.tableName }} · step
                <span v-number-format="(d.statementIndex ?? 0) + 1" /> ·
                {{ d.operation ?? "create" }} · {{ d.state }}
              </li>
            </ul>
          </details>
        </template>
      </fieldset>
    </div>
    <MigrationColumnMappingDialog
      v-if="mappingEditor"
      v-bind="mappingEditor"
      @close="mappingEditor = undefined"
      @preview="requestMapping(true, $event)"
      @save="applyMapping"
    />
    <dialog ref="dialog" class="confirmation-dialog" @cancel.prevent="closeConfirmation">
      <template v-if="confirmation">
        <h2>Confirm migration</h2>
        <p>
          {{ endpointLabel(confirmation.plan.source) }} →
          {{ endpointLabel(confirmation.plan.target) }}
        </p>
        <p>
          <span v-number-format="confirmation.plan.tables.length" /> tables ·
          <span
            v-number-format="
              confirmation.plan.tables.filter((t) => t.action !== 'useExisting').length
            "
          />
          to create/recreate · {{ confirmation.plan.content }} ·
          {{
            confirmation.plan.recreateExistingTables ? "recreate" : confirmation.plan.existingData
          }}
        </p>
        <ul class="confirmation-tables">
          <li v-for="t in confirmation.plan.tables" :key="t.id">
            {{ tableLabel(t.source) }} → {{ tableLabel(t.target) }} ({{ t.action }})
          </li>
        </ul>
        <p>
          Each independent dependency group commits or rolls back together. Created definitions and
          earlier commits can remain after cancellation or failure. Target ownership and grants are
          not copied.
        </p>
        <ul v-if="confirmation.plan.diagnostics.length">
          <li v-for="(d, i) in confirmation.plan.diagnostics" :key="i">{{ d.message }}</li>
        </ul>
        <label v-if="confirmation.plan.existingData === 'replace'" class="check">
          <input v-model="confirmReplace" type="checkbox" />
          {{
            confirmation.plan.recreateExistingTables
              ? "Drop and recreate the selected existing target tables. All existing data will be deleted."
              : "Replace all rows in the selected target tables. An empty source table will empty its target."
          }}
        </label>
        <div class="dialog-actions">
          <VsCodeButton appearance="secondary" @click="closeConfirmation">Back</VsCodeButton
          ><VsCodeButton
            :disabled="confirmation.plan.existingData === 'replace' && !confirmReplace"
            @click="startMigration"
            >Migrate</VsCodeButton
          >
        </div>
      </template>
    </dialog>
  </section>
</template>

<style scoped>
.migration-root {
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100vh;
  min-height: 0;
  overflow: hidden;
  padding: 8px 12px;
  color: var(--vscode-foreground);
}
.migration-root :deep(.tool-left) {
  min-width: 0;
  flex-wrap: wrap;
  row-gap: 3px;
}
.migration-root :deep(.tool-right) {
  align-self: flex-start;
}
.content {
  flex: 1;
  min-height: 0;
  overflow: auto;
  overflow-wrap: anywhere;
}
.confirmation-dialog h2 {
  margin: 0 0 16px;
  font-size: 1.35em;
}
p {
  line-height: 1.5;
  margin: 6px 0;
}
.settings-header {
  flex: 0 0 auto;
  margin: 4px 0 8px;
}
.settings-row {
  display: grid;
  grid-template-columns: 110px minmax(0, 1fr);
  align-items: center;
  gap: 8px;
  margin-bottom: 4px;
}
.setting-label {
  font-weight: 600;
}
.setting-controls {
  display: flex;
  align-items: center;
  gap: 6px 12px;
  flex-wrap: wrap;
  min-width: 0;
}
.option-controls {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, max-content));
  align-items: center;
  gap: 6px 12px;
}
.option-checkbox {
  grid-column: 2;
  justify-self: start;
  min-width: 0;
}
.target-controls {
  display: grid;
  grid-template-columns: minmax(0, 220px) max-content minmax(0, 220px);
  align-items: center;
  gap: 8px;
}
.source-name {
  overflow-wrap: anywhere;
}
.source-note {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: var(--vscode-descriptionForeground);
  font-size: 0.9em;
}
.sql-export-note {
  color: var(--vscode-descriptionForeground);
  font-size: 0.9em;
}
.selection-count {
  margin-left: 8px;
  color: var(--vscode-descriptionForeground);
  font-weight: normal;
}
.mapping-table .row-estimate {
  text-align: right;
  font-variant-numeric: tabular-nums;
}
.map-columns {
  display: block;
  padding: 2px 0;
}
.map-columns:disabled {
  color: var(--vscode-disabledForeground);
  cursor: default;
}
.badge {
  padding: 1px 6px;
  border: 1px solid var(--vscode-panel-border);
  border-radius: 3px;
  font-size: 0.9em;
}
.muted {
  color: var(--vscode-descriptionForeground);
}
.panel-messages {
  max-height: 25vh;
  overflow: auto;
  overflow-wrap: anywhere;
  font-size: 0.9em;
}
.panel-messages > p {
  margin: 0 0 6px;
}
.message-details {
  margin-top: 6px;
}
.message-details summary {
  color: var(--vscode-textLink-foreground);
  font-size: 0.9em;
}
.message-details ul {
  margin: 4px 0 2px;
  padding-left: 1.5em;
}
.message-details p {
  margin: 4px 0;
}
.field {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  max-width: 100%;
}
.field select {
  min-width: 0;
}
.check {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
input:not([type="checkbox"]),
select {
  box-sizing: border-box;
  color: var(--vscode-input-foreground, inherit);
  background: var(--vscode-input-background, #7772);
  border: 1px solid var(--vscode-input-border, #7776);
  padding: 3px 6px;
  min-height: 26px;
  max-width: 100%;
  font: inherit;
}
input:focus,
select:focus,
button:focus {
  outline: 1px solid var(--vscode-focusBorder);
}
input[type="checkbox"] {
  accent-color: var(--vscode-button-background);
}
.target-controls select {
  width: 100%;
}
.table-tools {
  display: flex;
  gap: 10px;
  align-items: center;
  flex-wrap: wrap;
  margin: 4px 0;
}
.table-tools input[type="search"] {
  flex: 1;
  min-width: 130px;
}
.mapping-table {
  max-height: 290px;
  border: 1px solid var(--vscode-panel-border, #7776);
  margin-top: 10px;
}
.dependency-actions {
  float: right;
  display: flex;
  gap: 2px;
}
.dependency-actions vscode-button {
  margin-inline-start: 4px;
}
.dependency-actions vscode-button:not([disabled]) svg {
  color: var(--vscode-textLink-foreground);
}
.dependency-actions vscode-button:not([disabled]):hover svg {
  color: var(--vscode-textLink-activeForeground, var(--vscode-textLink-foreground));
}
.mapping-table :deep(table),
.results {
  border-collapse: collapse;
  width: 100%;
  text-align: left;
}
.mapping-table :deep(table) {
  table-layout: fixed;
  min-width: 46em;
}
.mapping-table th.table-selection {
  width: 2em;
}
.mapping-table th.row-estimate {
  width: 8em;
}
.mapping-table th.table-action {
  width: 10em;
}
.mapping-table :deep(th),
.mapping-table :deep(td),
.results th,
.results td {
  padding: 5px 8px;
  border-bottom: 1px solid var(--vscode-panel-border, #7774);
  overflow-wrap: anywhere;
}
.mapping-table :deep(td) {
  padding: 3px 6px;
}
.mapping-table .muted input[list] {
  color: inherit;
}
.mapping-table :deep(th) {
  position: sticky;
  top: 0;
  white-space: nowrap;
  background: var(--vscode-editor-background, #222);
  z-index: 1;
}
button {
  color: var(--vscode-textLink-foreground);
  background: transparent;
  border: 0;
  cursor: pointer;
  font: inherit;
  padding: 3px;
}
summary {
  cursor: pointer;
}
.result-scroll {
  overflow: auto;
  max-height: 350px;
}
.result-heading {
  flex-wrap: wrap;
  gap: 8px 12px;
}
.confirmation-dialog {
  color: var(--vscode-foreground);
  background: var(--vscode-editor-background, #222);
  border: 1px solid var(--vscode-panel-border, #777);
  border-radius: 5px;
  padding: 24px;
  width: min(650px, 85vw);
  max-height: 85vh;
  overflow: auto;
}
.confirmation-dialog::backdrop {
  background: #0009;
}
.confirmation-tables {
  max-height: 160px;
  overflow: auto;
  padding-left: 24px;
  line-height: 1.7;
}
.dialog-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 20px;
}
@media (max-width: 650px) {
  .mapping-table :deep(th) {
    padding: 4px;
  }
}
@media (max-width: 500px) {
  .option-controls {
    grid-template-columns: minmax(0, 1fr);
  }
  .option-checkbox {
    grid-column: 1;
  }
}
</style>
