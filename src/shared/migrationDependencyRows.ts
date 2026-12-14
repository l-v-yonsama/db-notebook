import type {
  MigrationDependencies,
  TableDependencyRef,
} from "@l-v-yonsama/multi-platform-database-drivers";
import type { MigrationPanelState } from "./MigrationParams";

type Keys = MigrationDependencies["foreignKeys"];
type RowDiagram = {
  side: MigrationDependencies["side"];
  root: TableDependencyRef;
  foreignKeys: Keys;
};
type RowDependencies = {
  lines: string[];
  toSelect: string[];
  loadFiltered: boolean;
  diagrams: RowDiagram[];
};
const refId = (ref: TableDependencyRef) => JSON.stringify([ref.schemaName, ref.tableName]);

/** Index the schema once. Only expand each table once per row, even in a diamond or a cycle. */
function dependencyPaths(
  side: RowDiagram["side"],
  schema: string,
  keys: Keys,
  includeChildren = false
) {
  const neighbors = new Map<string, Map<string, TableDependencyRef>>();
  const endpoints = new Map<string, TableDependencyRef>();
  function link(from: TableDependencyRef, to: TableDependencyRef) {
    if (from.schemaName !== schema) {
      return;
    }
    let refs = neighbors.get(from.tableName);
    if (!refs) {
      refs = new Map();
      neighbors.set(from.tableName, refs);
    }
    refs.set(refId(to), to);
  }
  for (const { child, parent } of keys) {
    if (child.schemaName === schema) {
      endpoints.set(child.tableName, child);
    }
    if (parent.schemaName === schema) {
      endpoints.set(parent.tableName, parent);
    }
    link(child, parent);
    if (includeChildren) {
      link(parent, child);
    }
  }
  return (name: string) => {
    const paths: string[] = [];
    const required = new Map<string, TableDependencyRef>();
    const expanded = new Set<string>();
    const root = { schemaName: schema, tableName: name };
    const stack: { ref: TableDependencyRef; path: string }[] = [{ ref: root, path: "・" }];
    while (stack.length) {
      const { ref, path } = stack.pop()!;
      const next = ref.schemaName === schema ? neighbors.get(ref.tableName) : undefined;
      if (!next?.size || expanded.has(ref.tableName)) {
        if (ref !== root) {
          paths.push(path);
        }
        continue;
      }
      expanded.add(ref.tableName);
      for (const parent of [...next.values()].reverse()) {
        const label =
          parent.schemaName === schema
            ? parent.tableName
            : [parent.schemaName, parent.tableName].join(".");
        required.set(refId(parent), parent);
        stack.push({ ref: parent, path: path + " → " + label });
      }
    }
    required.delete(refId(root));
    const endpoint = endpoints.get(name);
    return { paths, required, diagram: endpoint && { side, root: endpoint, foreignKeys: keys } };
  };
}

/** Both the cell and its host action resolve dependencies from the same row and draft mappings. */
export function migrationDependencyRows(state: MigrationPanelState, draft = state.draft) {
  const issue = state.diagnostics.find((d) => d.dependencies)?.dependencies;
  const sourceSchema = state.source?.schemaName ?? "";
  const sourcePaths = dependencyPaths("source", sourceSchema, [
    ...(state.sourceDependencies?.foreignKeys ?? []),
    ...(issue?.side === "source" ? issue.foreignKeys : []),
  ]);
  const targetPaths =
    issue?.side === "target"
      ? dependencyPaths(
          "target",
          draft.targetSchema,
          issue.foreignKeys,
          state.connections.find((c) => c.name === draft.targetConnectionName)?.dbType !== "MySQL"
        )
      : undefined;
  const missingTargets = new Set(issue?.side === "target" ? issue.missing.map(refId) : []);
  const rows = new Map(draft.tables.map((row) => [row.sourceTable, row]));
  const selected = new Set(
    draft.tables.filter((row) => row.selected).map((row) => row.sourceTable)
  );
  const targetMappings = new Map<string, string | undefined>();
  for (const row of draft.tables) {
    targetMappings.set(
      row.targetTable,
      targetMappings.has(row.targetTable) ? undefined : row.sourceTable
    );
  }
  const cache = new Map<string, RowDependencies>();
  return (sourceTable: string): RowDependencies => {
    const cached = cache.get(sourceTable);
    if (cached) {
      return cached;
    }
    const { paths, required, diagram } = sourcePaths(sourceTable);
    const diagrams = diagram ? [diagram] : [];
    const toSelect = new Set<string>();
    let loadFiltered = false;
    for (const ref of required.values()) {
      if (ref.schemaName !== sourceSchema || selected.has(ref.tableName)) {
        continue;
      }
      if (rows.has(ref.tableName) || state.source?.filtersApplied) {
        toSelect.add(ref.tableName);
        if (!rows.has(ref.tableName)) {
          loadFiltered = true;
        }
      }
    }
    const row = rows.get(sourceTable);
    const targetNames: string[] = [];
    if (targetPaths && row && selected.has(sourceTable)) {
      const target = targetPaths(row.targetTable);
      for (const [id, ref] of target.required) {
        if (!missingTargets.has(id)) {
          continue;
        }
        targetNames.push([ref.schemaName, ref.tableName].join("."));
        const mapped = targetMappings.get(ref.tableName);
        if (ref.schemaName === draft.targetSchema && mapped && !selected.has(mapped)) {
          toSelect.add(mapped);
        }
      }
      if (targetNames.length && target.diagram) {
        diagrams.push(target.diagram);
      }
    }
    if (targetNames.length) {
      paths.push(`Target: ${targetNames.join(", ")}`);
    }
    const result = { lines: paths, toSelect: [...toSelect], loadFiltered, diagrams };
    cache.set(sourceTable, result);
    return result;
  };
}
