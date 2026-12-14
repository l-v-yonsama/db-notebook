<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import type {
  MigrationColumnConversion,
  MigrationColumnMapping,
  MigrationMappingInspection,
  MigrationWaveDashTarget,
} from "@l-v-yonsama/multi-platform-database-drivers";
import VsCodeButton from "./base/VsCodeButton.vue";

type MappingRow = {
  kind: "auto" | Exclude<MigrationColumnMapping["kind"], "script">;
  source: string;
  conversion: "none" | MigrationColumnConversion["kind"];
  value: string;
  isNull: boolean;
  format: string;
  length: number;
  fill: string;
  waveDashTarget: "" | MigrationWaveDashTarget;
};
const props = defineProps<{
  sourceConnection: string;
  targetConnection: string;
  sourceTable: string;
  targetTable: string;
  initial?: MigrationColumnMapping[];
  inspection?: MigrationMappingInspection;
  busy: boolean;
  error?: string;
}>();
const emit = defineEmits<{
  (event: "close"): void;
  (event: "save" | "preview", mappings: MigrationColumnMapping[]): void;
}>();
const dialog = ref<HTMLDialogElement>();
const rows = ref<MappingRow[]>([]);
const previewKey = ref("");
let initialized = false;
watch(
  () => props.inspection,
  (inspection) => {
    if (!inspection || initialized) return;
    initialized = true;
    rows.value = inspection.targetColumns.map((column) => {
      const saved = props.initial?.find((entry) => entry.targetColumn === column.name);
      const prior = saved?.kind === "script" ? undefined : saved;
      const conversion = prior?.kind === "source" ? prior.conversion : undefined;
      const value =
        prior?.kind === "fixed" ? prior.value : conversion?.kind === "nvl" ? conversion.value : "";
      return {
        kind: prior?.kind ?? "auto",
        source: prior?.kind === "source" ? prior.sourceColumn : column.defaultSource ?? "",
        conversion: conversion?.kind ?? "none",
        value: value == null ? "" : String(value),
        isNull: value === null,
        format: conversion && "format" in conversion ? conversion.format : "YYYY-MM-DD",
        length: conversion && "length" in conversion ? conversion.length : 6,
        fill: conversion && "fill" in conversion ? conversion.fill : "0",
        waveDashTarget: conversion?.kind === "normalizeWaveDash" ? conversion.target : "",
      };
    });
  },
  { immediate: true }
);
onMounted(() => dialog.value?.showModal());

const issue = (row: MappingRow, i: number): string => {
  const column = props.inspection!.targetColumns[i];
  if (
    ((row.kind === "auto" && !column.defaultSource) ||
      row.kind === "default" ||
      (row.kind === "fixed" && row.isNull)) &&
    !column.nullable &&
    !column.hasDefault
  ) {
    return "Choose a value for this required column.";
  }
  if (row.kind === "fixed" && row.isNull && !column.nullable)
    return "This column does not accept NULL.";
  if (row.kind !== "source") return "";
  if (!props.inspection!.sourceColumns.some(({ name }) => name === row.source))
    return "Choose a source column.";
  if (
    ["lpad", "rpad"].includes(row.conversion) &&
    (!Number.isInteger(row.length) || row.length < 1 || row.length > 65536 || !row.fill)
  ) {
    return "Enter a length from 1 to 65536 and a fill string.";
  }
  if (["toDate", "formatDate"].includes(row.conversion) && !row.format.trim())
    return "Enter a date format.";
  if (row.conversion === "normalizeWaveDash" && !row.waveDashTarget)
    return "Choose a wave dash form.";
  return "";
};
const invalid = computed(() => rows.value.some((row, i) => !!issue(row, i)));
const nothingToInsert = computed(
  () =>
    rows.value.length > 0 &&
    rows.value.every(
      (row, i) =>
        row.kind === "default" ||
        (row.kind === "auto" && !props.inspection!.targetColumns[i].defaultSource)
    )
);
const rowKey = computed(() => JSON.stringify(rows.value));
const preview = computed(() =>
  previewKey.value === rowKey.value ? props.inspection?.preview : undefined
);
const previewError = computed(() =>
  previewKey.value === rowKey.value ? props.inspection?.previewError : undefined
);
const sampleColumns = computed(() => {
  const sample = preview.value?.[0];
  return sample
    ? { source: Object.keys(sample.source), target: Object.keys(sample.target) }
    : undefined;
});
const labels: Record<MigrationColumnConversion["kind"], string> = {
  nvl: "Replace NULL",
  lpad: "Pad left",
  rpad: "Pad right",
  trim: "Trim spaces",
  toNum: "Convert to number",
  toBoolean: "Convert to boolean",
  toDate: "Parse date",
  formatDate: "Format date as text",
  normalizeWaveDash: "Normalize wave dash",
};

function submit(event: "preview" | "save"): void {
  if (!props.inspection || invalid.value || nothingToInsert.value || props.busy) return;
  const mappings: MigrationColumnMapping[] = [];
  rows.value.forEach((row, index) => {
    const targetColumn = props.inspection!.targetColumns[index].name;
    switch (row.kind) {
      case "default":
        mappings.push({ kind: row.kind, targetColumn });
        break;
      case "fixed":
        mappings.push({ kind: row.kind, targetColumn, value: row.isNull ? null : row.value });
        break;
      case "source": {
        const kind = row.conversion;
        let conversion: MigrationColumnConversion | undefined;
        if (kind === "nvl") conversion = { kind, value: row.value };
        if (kind === "lpad" || kind === "rpad")
          conversion = { kind, length: row.length, fill: row.fill };
        if (kind === "toDate" || kind === "formatDate") conversion = { kind, format: row.format };
        if (kind === "normalizeWaveDash" && row.waveDashTarget) {
          conversion = { kind, target: row.waveDashTarget };
        }
        if (kind === "toNum" || kind === "toBoolean" || kind === "trim") conversion = { kind };
        mappings.push({ kind: "source", targetColumn, sourceColumn: row.source, conversion });
        break;
      }
    }
  });
  if (event === "preview") previewKey.value = rowKey.value;
  emit(event, mappings);
}
</script>

<template>
  <dialog
    ref="dialog"
    aria-labelledby="column-mapping-heading"
    aria-describedby="column-mapping-direction"
    @cancel.prevent="emit('close')"
  >
    <header class="mapping-header">
      <h2 id="column-mapping-heading">Map columns</h2>
      <span id="column-mapping-direction" class="mapping-direction">
        {{ sourceConnection }} / {{ sourceTable }} → {{ targetConnection }} / {{ targetTable }}
      </span>
    </header>
    <p v-if="busy" role="status">{{ inspection ? "Reading sample rows…" : "Loading columns…" }}</p>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <div v-if="previewError" class="preview-error" role="alert">
      <strong class="error"
        >Preview conversion failed on sample row {{ previewError.sampleRow }}</strong
      >
      <dl>
        <dt>Source value</dt>
        <dd>
          <code>{{ previewError.sourceColumn }}</code>
          <code class="input-value">{{
            previewError.input === null ? "NULL" : JSON.stringify(previewError.input)
          }}</code>
        </dd>
        <dt>Conversion</dt>
        <dd>
          {{ previewError.conversion ? labels[previewError.conversion] : "As is" }}
          → <code>{{ previewError.targetColumn }}</code>
        </dd>
        <dt>Error</dt>
        <dd>{{ previewError.message }}</dd>
      </dl>
    </div>
    <fieldset v-if="inspection" :disabled="busy">
      <legend>Target columns</legend>
      <div class="scroll">
        <table class="column-table">
          <thead>
            <tr>
              <th class="column-heading">Column</th>
              <th class="value-heading">Value</th>
              <th>Conversion</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, i) in rows" :key="inspection.targetColumns[i].name">
              <td>
                <div class="column-details">
                  <strong>{{ inspection.targetColumns[i].name }}</strong>
                  <span class="column-type" :title="inspection.targetColumns[i].type">
                    {{ inspection.targetColumns[i].type }}
                  </span>
                  <small
                    v-if="
                      !inspection.targetColumns[i].nullable &&
                      !inspection.targetColumns[i].hasDefault
                    "
                    >Required</small
                  >
                </div>
              </td>
              <td>
                <div class="mapping-controls">
                  <select
                    v-model="row.kind"
                    :aria-label="`Value for ${inspection.targetColumns[i].name}`"
                  >
                    <option value="auto">
                      {{
                        inspection.targetColumns[i].defaultSource
                          ? `Auto · ${inspection.targetColumns[i].defaultSource}`
                          : "Auto"
                      }}
                    </option>
                    <option value="source">Source column</option>
                    <option value="fixed">Fixed value</option>
                    <option
                      value="default"
                      :disabled="
                        !inspection.targetColumns[i].hasDefault &&
                        !inspection.targetColumns[i].nullable
                      "
                    >
                      {{
                        inspection.targetColumns[i].hasDefault
                          ? "Target default"
                          : "Omit column (NULL)"
                      }}
                    </option>
                  </select>
                  <select
                    v-if="row.kind === 'source'"
                    v-model="row.source"
                    :aria-label="`Source for ${inspection.targetColumns[i].name}`"
                  >
                    <option value="">Select a source column</option>
                    <option
                      v-for="column in inspection.sourceColumns"
                      :key="column.name"
                      :value="column.name"
                    >
                      {{ column.name }} ({{ column.type }})
                    </option>
                  </select>
                  <template v-if="row.kind === 'fixed'">
                    <input
                      v-model="row.value"
                      :disabled="row.isNull"
                      :aria-label="`Fixed value for ${inspection.targetColumns[i].name}`"
                    />
                    <label class="null-option"
                      ><input v-model="row.isNull" type="checkbox" /> NULL</label
                    >
                  </template>
                </div>
                <small v-if="issue(row, i)" class="field-error error">{{ issue(row, i) }}</small>
              </td>
              <td>
                <div v-if="row.kind === 'source'" class="mapping-controls">
                  <select
                    v-model="row.conversion"
                    :aria-label="`Conversion for ${inspection.targetColumns[i].name}`"
                  >
                    <option value="none">As is</option>
                    <option v-for="(label, kind) in labels" :key="kind" :value="kind">
                      {{ label }}
                    </option>
                  </select>
                  <select
                    v-if="row.conversion === 'normalizeWaveDash'"
                    v-model="row.waveDashTarget"
                    :aria-label="`Wave dash form for ${inspection.targetColumns[i].name}`"
                  >
                    <option value="">Choose wave dash form</option>
                    <option value="sjis">Shift_JIS · 〜 (U+301C)</option>
                    <option value="cp932">CP932 · ～ (U+FF5E)</option>
                  </select>
                  <label v-if="row.conversion === 'nvl'"
                    >Fallback <input v-model="row.value"
                  /></label>
                  <template v-if="row.conversion === 'lpad' || row.conversion === 'rpad'">
                    <label
                      >Length
                      <input
                        v-model.number="row.length"
                        class="length-input"
                        type="number"
                        min="1"
                        max="65536"
                    /></label>
                    <label>Fill <input v-model="row.fill" class="fill-input" /></label>
                  </template>
                  <label v-if="row.conversion === 'toDate' || row.conversion === 'formatDate'">
                    {{ row.conversion === "toDate" ? "Input format" : "Output format" }}
                    <input v-model="row.format" placeholder="YYYY-MM-DD" maxlength="100" />
                  </label>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </fieldset>
    <p v-if="nothingToInsert" class="error">Map at least one target column to insert.</p>
    <template v-if="preview">
      <p v-if="!sampleColumns">The source table is empty.</p>
      <template v-else>
        <p>Sample rows in source key order. Omitted columns are filled by the target database.</p>
        <div v-for="side in (['source', 'target'] as const)" :key="side" class="scroll sample">
          <table>
            <caption>
              {{
                side === "source" ? "Source values" : "Values to insert"
              }}
            </caption>
            <thead>
              <tr>
                <th v-for="column in sampleColumns[side]" :key="column">{{ column }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(row, i) in preview" :key="i">
                <td v-for="column in sampleColumns[side]" :key="column">
                  {{ row[side][column] ?? "NULL" }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </template>
    </template>
    <div class="actions">
      <VsCodeButton appearance="secondary" @click="emit('close')">Cancel</VsCodeButton>
      <VsCodeButton
        appearance="secondary"
        :disabled="busy || !inspection || invalid || nothingToInsert"
        @click="submit('preview')"
        >Preview</VsCodeButton
      >
      <VsCodeButton
        :disabled="busy || !inspection || invalid || nothingToInsert"
        @click="submit('save')"
        >Apply mapping</VsCodeButton
      >
    </div>
  </dialog>
</template>

<style scoped>
dialog {
  box-sizing: border-box;
  width: 90vw;
  max-width: 90vw;
  max-height: 90vh;
  padding: 12px 16px;
  color: var(--vscode-foreground);
  background: var(--vscode-editor-background, #222);
  border: 1px solid var(--vscode-panel-border, #777);
  border-radius: 5px;
}
dialog::backdrop {
  background: #0009;
}
h2 {
  margin: 0;
  font-size: 1.35em;
}
.mapping-header {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 12px;
  margin-bottom: 8px;
}
.mapping-direction {
  color: var(--vscode-descriptionForeground);
  font-size: 0.85em;
  overflow-wrap: anywhere;
}
fieldset {
  min-width: 0;
  margin: 0;
  padding: 4px 8px 6px;
  border: 1px solid var(--vscode-panel-border, #7776);
}
.scroll {
  overflow: auto;
  max-height: 44vh;
}
.sample {
  margin: 8px 0;
}
table {
  width: 100%;
  border-collapse: collapse;
}
caption,
th {
  text-align: left;
  font-weight: 600;
}
th,
td {
  padding: 5px 8px;
  border-bottom: 1px solid var(--vscode-panel-border, #7776);
  vertical-align: top;
}
.sample td {
  overflow-wrap: anywhere;
}
.column-table {
  table-layout: fixed;
}
.column-heading {
  width: 25%;
}
.value-heading {
  width: 40%;
}
.column-table td {
  padding-block: 3px;
  vertical-align: middle;
}
.column-details,
.mapping-controls {
  display: flex;
  gap: 3px 8px;
}
.column-details {
  align-items: baseline;
  overflow-wrap: anywhere;
}
.column-details small {
  flex: none;
  color: var(--vscode-descriptionForeground);
}
.column-type {
  flex: 1 1 0;
  min-width: 0;
  max-width: 16ch;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--vscode-descriptionForeground);
  font-size: smaller;
}
.mapping-controls {
  align-items: center;
  flex-wrap: wrap;
}
.mapping-controls > select,
.mapping-controls > input {
  flex: 1 1 8em;
  width: 0;
}
.mapping-controls > label {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
  max-width: 100%;
  font-size: 0.9em;
}
.mapping-controls label > input:not([type="checkbox"]) {
  width: 8em;
}
.mapping-controls label > .length-input[type="number"] {
  width: 5em;
}
.mapping-controls label > .fill-input {
  width: 3em;
}
.null-option {
  white-space: nowrap;
}
.field-error {
  display: block;
  margin-top: 3px;
}
input:not([type="checkbox"]),
select {
  box-sizing: border-box;
  min-width: 0;
  max-width: 100%;
  min-height: 24px;
  padding: 3px 6px;
  font: inherit;
  color: var(--vscode-input-foreground, inherit);
  background: var(--vscode-input-background, #7772);
  border: 1px solid var(--vscode-input-border, #7776);
}
.error {
  color: var(--vscode-errorForeground);
}
.preview-error {
  padding: 8px 10px;
  margin: 8px 0;
  border: 1px solid var(--vscode-inputValidation-errorBorder, var(--vscode-panel-border));
}
.preview-error dl {
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr);
  gap: 4px 12px;
  margin: 6px 0 0;
}
.preview-error dd {
  margin: 0;
  overflow-wrap: anywhere;
}
.input-value {
  margin-inline-start: 6px;
  white-space: pre-wrap;
}
.actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 8px;
}
@media (max-width: 650px) {
  .column-heading {
    width: 34%;
  }
  .value-heading {
    width: 36%;
  }
}
</style>
