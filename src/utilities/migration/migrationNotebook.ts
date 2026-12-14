import type {
  MigrationColumnMapping,
  MigrationPlan,
} from "@l-v-yonsama/multi-platform-database-drivers";
import type { MigrationDraft } from "../../shared/MigrationParams";

type ValueMapping = Extract<MigrationColumnMapping, { kind: "source" | "fixed" }>;

const propertyName = (name: string): string =>
  /^[a-zA-Z_$][\w$]*$/.test(name) && name !== "__proto__" ? name : `[${JSON.stringify(name)}]`;

function valueExpression(mapping: ValueMapping): string {
  if (mapping.kind === "fixed") {
    return JSON.stringify(mapping.value);
  }
  const source = JSON.stringify(mapping.sourceColumn);
  const input = `sourceRow[${source}]`;
  const copy = `helper.copyColumn(sourceRow, ${source}, ${JSON.stringify(mapping.targetColumn)})`;
  const conversion = mapping.conversion;
  switch (conversion?.kind) {
    case undefined:
      return copy;
    case "nvl":
      return `helper.nvl(${copy}, ${JSON.stringify(conversion.value)})`;
    case "lpad":
    case "rpad":
      return `helper.${conversion.kind}(${input}, ${conversion.length}, ${JSON.stringify(
        conversion.fill
      )})`;
    case "toNum":
      return `helper.toDecimal(${input})`;
    case "toBoolean":
    case "trim":
      return `helper.${conversion.kind}(${input})`;
    case "toDate":
    case "formatDate":
      return `helper.${conversion.kind}(${input}, ${JSON.stringify(conversion.format)})`;
    case "normalizeWaveDash":
      return `helper.normalizeWaveDash(${input}, ${JSON.stringify(conversion.target)})`;
  }
}

function transformScript(plan: MigrationPlan): string {
  const cases = plan.tables.flatMap((table) => {
    const mappings = (table.columnMappings ?? []).filter(
      (mapping): mapping is ValueMapping => mapping.kind === "source" || mapping.kind === "fixed"
    );
    if (mappings.length === 0) {
      return [];
    }
    const tableName = JSON.stringify(table.source.tableName);
    const assignments = mappings.map(
      (mapping) => `            ${propertyName(mapping.targetColumn)}: ${valueExpression(mapping)},`
    );
    return [
      `      case ${tableName}:`,
      `        if (!sourceRows) throw new Error("Missing original source rows for " + sourceTable);`,
      `        return rows.map((row, index) => {`,
      `          const sourceRow = sourceRows[index];`,
      `          return {`,
      `            ...row,`,
      ...assignments,
      `          };`,
      `        });`,
    ];
  });
  if (cases.length > 0) {
    return `  transformBatch: async ({ sourceTable, rows, sourceRows }, helper) => {
    switch (sourceTable) {
${cases.join("\n")}
      default:
        return rows;
    }
  },`;
  }
  return `  transformBatch: async ({ sourceTable, rows }, helper) => {
    // Keep the planned column names and row count.
    // if (sourceTable === "EMP") {
    //   return rows.map(row => ({ ...row, ENAME: helper.nvl(row.ENAME, "Unknown").trim() }));
    // }
    return rows;
  },`;
}

/** Generate editable code from display/plan fields, never from authenticated settings. */
export function migrationNotebookScript(plan: MigrationPlan, draft: MigrationDraft): string {
  const endpoint = (value: MigrationPlan["source"]): string => `{
    connection: getConnectionSettingByName(${JSON.stringify(value.connectionName)}),
    schemaName: ${JSON.stringify(value.schemaName)},${
    value.databaseName ? `\n    databaseName: ${JSON.stringify(value.databaseName)},` : ""
  }
  }`;
  const settings = JSON.stringify(
    {
      tables: plan.tables.map((table) => ({
        sourceTable: table.source.tableName,
        targetTable: table.target.tableName,
        allowEmptyReplacement: table.allowEmptyReplacement,
        // Declare only the columns supplied by the callback and those left to the target default.
        columnMappings: table.columnMappings?.map(({ kind, targetColumn }) => ({
          kind: kind === "default" ? "default" : "script",
          targetColumn,
        })),
      })),
      content: plan.content,
      createMissingTables: draft.createMissingTables,
      recreateExistingTables: plan.recreateExistingTables,
      existingData: plan.existingData,
    },
    null,
    2
  );
  const mappingNote = plan.tables.some((table) => table.columnMappings?.length)
    ? '\n// A column marked "script" receives its value from transformBatch.'
    : "";
  return `// Reads source data when this cell runs. Edit transformBatch to change values.
// Each dependency group commits together; an error rolls back its data changes.${mappingNote}
const options: MigrationOptions = {
  source: ${endpoint(plan.source)},
  target: ${endpoint(plan.target)},${settings.slice(1, -1)}
};

const result = await DBDriverResolver.getInstance().migrate(options, {
${transformScript(plan)}
});

writeResultSetData('Migration result summary', result.summary);
// console.log(JSON.stringify(result.result, null, 2));
if (!result.ok) {
  console.error(result.message);
}
`;
}
