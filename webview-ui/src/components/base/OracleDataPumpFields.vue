<script setup lang="ts">
import type { OracleDataPumpDirectory, OracleDataPumpParams } from "@/utilities/vscode";

const props = defineProps<{
  modelValue: OracleDataPumpParams;
  executeInDocker: boolean;
  directories?: OracleDataPumpDirectory[];
}>();
const emit = defineEmits<{
  (event: "update:modelValue", value: OracleDataPumpParams): void;
  (event: "change"): void;
}>();

const fields = [
  { key: "connectIdentifier", label: "Connect identifier", placeholder: "host:1521/service" },
  { key: "directory", label: "Directory object", placeholder: "Enter a directory object name" },
  { key: "dumpFile", label: "Dump file name", placeholder: "backup.dmp" },
] as const;

function updateField(key: keyof OracleDataPumpParams, event: Event) {
  emit("update:modelValue", {
    ...props.modelValue,
    [key]: (event.target as HTMLInputElement | HTMLSelectElement).value,
  });
}
</script>

<template>
  <label v-for="field in fields" :key="field.key" class="data-pump-field">
    <span>{{ field.label }}</span>
    <select
      v-if="field.key === 'directory' && directories?.length"
      :id="field.key"
      :value="modelValue.directory"
      @change="
        updateField('directory', $event);
        emit('change');
      "
    >
      <option disabled value="">Select a directory</option>
      <option v-for="directory in directories" :key="directory.name" :value="directory.name">
        {{ directory.name }}{{ directory.path ? ` — ${directory.path}` : "" }}
      </option>
    </select>
    <input
      v-else
      :id="field.key"
      :value="modelValue[field.key]"
      :placeholder="field.placeholder"
      @input="updateField(field.key, $event)"
      @change="emit('change')"
    />
  </label>
  <div v-if="directories?.length === 0">
    <small
      >No directory with read and write access was found. Ask your database administrator for
      access.</small
    >
  </div>
  <div v-else-if="directories === undefined">
    <small>Enter a directory object that this Oracle user can read and write.</small>
  </div>
  <div v-if="executeInDocker">
    <small>
      For a local connect identifier, the command uses the container port when Docker maps the
      specified port to the selected container. Check the command preview.
    </small>
  </div>
  <small>Oracle stores dump and log files on the database server.</small>
</template>

<style scoped>
.data-pump-field {
  display: grid;
  grid-template-columns: 115px minmax(0, 1fr);
  align-items: center;
  gap: 6px;
  margin: 5px 0;
}
.data-pump-field input,
.data-pump-field select {
  min-width: 0;
  padding: 4px 6px;
  border: 1px solid var(--vscode-input-border, var(--vscode-panel-border));
  background: var(--vscode-input-background);
  color: var(--vscode-input-foreground);
  font: inherit;
}
</style>
