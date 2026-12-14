import { describe, expect, it, vi } from "vitest";
import ts from "typescript";
import type { MigrationPlan } from "@l-v-yonsama/multi-platform-database-drivers";
import { ResultSetDataBuilder } from "@l-v-yonsama/rdh";
import type { MigrationDraft } from "../../src/shared/MigrationParams";
import { migrationNotebookScript } from "../../src/utilities/migration/migrationNotebook";

describe("Migration notebook", () => {
  it("generates editable expressions for source columns, conversions and fixed values", async () => {
    const table = 'emp"\n';
    const plan = {
      source: { connectionName: "source", schemaName: "public" },
      target: { connectionName: "target", schemaName: "public" },
      content: "dataOnly",
      existingData: "replace",
      recreateExistingTables: false,
      tables: [
        {
          source: { tableName: table },
          target: { tableName: "employee" },
          allowEmptyReplacement: true,
          columnMappings: [
            {
              kind: "source",
              targetColumn: "sex",
              sourceColumn: "empno",
              conversion: { kind: "toNum" },
            },
            { kind: "fixed", targetColumn: "job", value: 'hunt"er' },
            { kind: "source", targetColumn: "sal", sourceColumn: "deptno" },
            {
              kind: "source",
              targetColumn: "label",
              sourceColumn: "label",
              conversion: { kind: "nvl", value: "missing" },
            },
            {
              kind: "source",
              targetColumn: "left_pad",
              sourceColumn: "code",
              conversion: { kind: "lpad", length: 3, fill: "0" },
            },
            {
              kind: "source",
              targetColumn: "right_pad",
              sourceColumn: "code",
              conversion: { kind: "rpad", length: 3, fill: "#" },
            },
            {
              kind: "source",
              targetColumn: "trimmed",
              sourceColumn: "text",
              conversion: { kind: "trim" },
            },
            {
              kind: "source",
              targetColumn: "enabled",
              sourceColumn: "flag",
              conversion: { kind: "toBoolean" },
            },
            {
              kind: "source",
              targetColumn: "day",
              sourceColumn: "date",
              conversion: { kind: "toDate", format: "YYYYMMDD" },
            },
            {
              kind: "source",
              targetColumn: "day_text",
              sourceColumn: "date",
              conversion: { kind: "formatDate", format: "YYYY-MM-DD" },
            },
            {
              kind: "source",
              targetColumn: "wave",
              sourceColumn: "text",
              conversion: { kind: "normalizeWaveDash", target: "cp932" },
            },
            { kind: "fixed", targetColumn: "__proto__", value: null },
            { kind: "default", targetColumn: "database_default" },
          ],
        },
        {
          source: { tableName: "dept" },
          target: { tableName: "department" },
          columnMappings: [{ kind: "fixed", targetColumn: "note", value: "department" }],
        },
      ],
    } as MigrationPlan;
    const script = migrationNotebookScript(plan, { createMissingTables: false } as MigrationDraft);
    expect(script).not.toMatch(/scriptColumns|\bpending\b|"conversion"|"sourceColumn"/);
    expect(script).toContain('sex: helper.toDecimal(sourceRow["empno"])');
    expect(script).toContain('sal: helper.copyColumn(sourceRow, "deptno", "sal")');
    const date = new Date("2025-02-28T00:00:00.000Z");
    const helpers = {
      copyColumn: vi.fn((row: Record<string, unknown>, source: string) => row[source]),
      nvl: vi.fn((value: unknown, fallback: string) => value ?? fallback),
      toDecimal: vi.fn((value: string) => value),
      lpad: vi.fn((value: string, length: number, fill: string) => value.padStart(length, fill)),
      rpad: vi.fn((value: string, length: number, fill: string) => value.padEnd(length, fill)),
      trim: vi.fn((value: string) => value.trim()),
      toBoolean: vi.fn(() => true),
      toDate: vi.fn(() => date),
      formatDate: vi.fn(() => "2025-02-28"),
      normalizeWaveDash: vi.fn(() => " ～ "),
    };
    const sourceRow = {
      empno: "9007199254740993.12000",
      deptno: 20,
      label: null,
      code: "7",
      text: " 〜 ",
      flag: "Y",
      date: "20250228",
    };
    const migrate = vi.fn(async (options, call) => {
      expect(options.tables[0].columnMappings).toEqual(
        plan.tables[0].columnMappings!.map(({ kind, targetColumn }) => ({
          kind: kind === "default" ? "default" : "script",
          targetColumn,
        }))
      );
      const rows = [{ id: 1 }, { id: 2 }];
      const result = await call.transformBatch(
        {
          sourceTable: table,
          rows,
          sourceRows: [sourceRow, { ...sourceRow, deptno: 30 }],
        },
        helpers
      );
      expect(result).toEqual(
        rows.map((row, i) => ({
          ...row,
          sex: sourceRow.empno,
          job: 'hunt"er',
          sal: i === 0 ? 20 : 30,
          label: "missing",
          left_pad: "007",
          right_pad: "7##",
          trimmed: "〜",
          enabled: true,
          day: date,
          day_text: "2025-02-28",
          wave: " ～ ",
          ["__proto__"]: null,
        }))
      );
      expect(helpers.copyColumn).toHaveBeenCalledWith(sourceRow, "deptno", "sal");
      expect(helpers.toBoolean).toHaveBeenCalledWith("Y");
      expect(helpers.toDate).toHaveBeenCalledWith("20250228", "YYYYMMDD");
      expect(helpers.formatDate).toHaveBeenCalledWith("20250228", "YYYY-MM-DD");
      expect(helpers.normalizeWaveDash).toHaveBeenCalledWith(" 〜 ", "cp932");
      expect(
        await call.transformBatch({ sourceTable: "dept", rows, sourceRows: [{}, {}] }, helpers)
      ).toEqual([
        { id: 1, note: "department" },
        { id: 2, note: "department" },
      ]);
      expect(await call.transformBatch({ sourceTable: "other", rows }, helpers)).toBe(rows);
      return { ok: true, summary: {} };
    });
    const run = (code: string) => {
      const { outputText } = ts.transpileModule(`const execution = (async () => {${code}})();`, {
        compilerOptions: { target: ts.ScriptTarget.ES2020 },
      });
      return new Function(
        "DBDriverResolver",
        "getConnectionSettingByName",
        "writeResultSetData",
        `${outputText}\nreturn execution;`
      )({ getInstance: () => ({ migrate }) }, (name: string) => ({ name }), vi.fn());
    };
    await run(script);
    expect(migrate).toHaveBeenCalledOnce();
  });
  it("writes the SDK summary on success and failure using named connections", async () => {
    const sourceName = 'source"\\\n日本語';
    const plan = {
      source: { connectionName: sourceName, schemaName: "Default", databaseName: "backup.db" },
      target: { connectionName: "target", schemaName: "public", databaseName: "testdb" },
      tables: [
        {
          source: { tableName: 'EMP"\n' },
          target: { tableName: "EMP_COPY" },
          allowEmptyReplacement: true,
        },
      ],
      content: "structureAndData",
      existingData: "replace",
      recreateExistingTables: true,
    } as MigrationPlan;
    const script = migrationNotebookScript(plan, { createMissingTables: true } as MigrationDraft);
    expect(script).toContain("const options: MigrationOptions");
    expect(script).not.toContain("import(");
    const { outputText, diagnostics } = ts.transpileModule(
      `const notebookExecution = (async () => {${script}})();`,
      {
        compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS },
        reportDiagnostics: true,
      }
    );
    expect(diagnostics).toEqual([]);
    const getConnection = vi.fn((name: string) => ({ name, password: "SECRET" }));
    const summary = ResultSetDataBuilder.createEmpty().build();
    const migrate = vi.fn(async (options, call) => {
      expect(options.source.connection.name).toBe(sourceName);
      expect(options.source.databaseName).toBe("backup.db");
      expect(options.target.schemaName).toBe("public");
      expect(options.tables).toEqual([
        { sourceTable: 'EMP"\n', targetTable: "EMP_COPY", allowEmptyReplacement: true },
      ]);
      expect(options.recreateExistingTables).toBe(true);
      expect(options.existingData).toBe("replace");
      const rows = [{ id: BigInt("9007199254740993"), bytes: Buffer.from([0, 255]) }];
      expect(await call.transformBatch({ sourceTable: "other", rows })).toBe(rows);
      return { ok: true, summary, message: "Migration completed." };
    });
    const writeResultSetData = vi.fn();
    const output = { log: vi.fn(), error: vi.fn() };
    const run = () =>
      new Function(
        "DBDriverResolver",
        "getConnectionSettingByName",
        "writeResultSetData",
        "console",
        `${outputText}\nreturn notebookExecution;`
      )({ getInstance: () => ({ migrate }) }, getConnection, writeResultSetData, output);
    expect(script).not.toContain("SECRET");
    await run();
    expect(migrate).toHaveBeenCalledTimes(1);
    expect(writeResultSetData).toHaveBeenNthCalledWith(1, "Migration result summary", summary);
    expect(output.error).not.toHaveBeenCalled();
    const failedSummary = ResultSetDataBuilder.createEmpty().build();
    migrate.mockResolvedValueOnce({
      ok: false,
      summary: failedSummary,
      message: "EMP: Duplicate key.\nDatabase detail",
    });
    await run();
    expect(writeResultSetData).toHaveBeenNthCalledWith(
      2,
      "Migration result summary",
      failedSummary
    );
    expect(output.error).toHaveBeenCalledWith("EMP: Duplicate key.\nDatabase detail");
    expect(output.log).not.toHaveBeenCalled();
  });
});
