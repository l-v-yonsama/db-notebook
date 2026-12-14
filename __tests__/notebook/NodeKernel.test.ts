import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { DBType } from "@l-v-yonsama/multi-platform-database-drivers";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { NotebookCell } from "vscode";
import { NodeKernel } from "../../src/notebook/NodeKernel";
import { initializeStorageTmpPath } from "../../src/utilities/fsUtil";

let scratchRoot: string;

beforeAll(async () => {
  scratchRoot = fs.mkdtempSync(path.join(os.tmpdir(), "NodeKernel-test-"));
  await initializeStorageTmpPath(scratchRoot);
});

afterAll(() => {
  fs.rmSync(scratchRoot, { recursive: true, force: true });
});

const makeCell = (
  text: string,
  languageId: "javascript" | "typescript" = "javascript"
): NotebookCell =>
  ({
    document: {
      languageId,
      getText: () => text,
    },
  } as unknown as NotebookCell);

describe("NodeKernel / variablesCell.replaceAllAt", () => {
  it("初回全置換: replaceAllAtFirst で _UpdateJSONCellValues に replaceAll:true のエントリが作られる", async () => {
    const kernel = await NodeKernel.create([]);
    const result = await kernel.run(makeCell("variablesCell.replaceAllAtFirst({ a: 1 });"));

    expect(result.stderr).not.toMatch(/ReferenceError/);
    expect(result.status).toBe("executed");
    expect(result.metadata?.updateJSONCellValues).toEqual([
      { cellIndex: 0, replaceAll: true, data: { a: 1 } },
    ]);
  }, 15000);

  it("既存の部分更新(setKeyValueAt)の後に全置換(replaceAllAt)すると内容が置き換わる", async () => {
    const kernel = await NodeKernel.create([]);
    const result = await kernel.run(
      makeCell("variablesCell.setKeyValueAt(0, 'x', 1); variablesCell.replaceAllAt(0, { b: 2 });")
    );

    expect(result.stderr).not.toMatch(/ReferenceError/);
    expect(result.status).toBe("executed");
    expect(result.metadata?.updateJSONCellValues).toEqual([
      { cellIndex: 0, replaceAll: true, data: { b: 2 } },
    ]);
  }, 15000);
});

describe("NodeKernel / typescript cells", () => {
  it("keeps the migration summary when SDK validation fails before connecting", async () => {
    const kernel = await NodeKernel.create([
      { name: "source", dbType: DBType.MySQL, database: "source" },
      { name: "target", dbType: DBType.MySQL, database: "target" },
    ]);
    const result = await kernel.run(
      makeCell(
        `const result = await DBDriverResolver.getInstance().migrate({
          source: { connection: getConnectionSettingByName('source') },
          target: { connection: getConnectionSettingByName('target') },
          tables: [],
        });
        writeResultSetData('Migration result summary', result.summary);
        if (!result.ok) console.error(result.message);`,
        "typescript"
      )
    );

    expect(result.status).toBe("error");
    expect(result.stderr.trim()).toBe("Choose at least one valid source table.");
    expect(result.metadata?.rdh?.meta.tableName).toBe("Migration result summary");
    expect(result.metadata?.rdh?.summary?.info).toContain("Migration · failed · 0 / 0 tables");
    expect(result.metadata?.rdh?.rows).toEqual([]);
  }, 15000);

  it("型注釈付きのTSコードがトランスパイルされて実行される", async () => {
    const kernel = await NodeKernel.create([]);
    const result = await kernel.run(
      makeCell(
        "interface Foo { a: number } const x: Foo = { a: 1 }; variablesCell.replaceAllAtFirst(x);",
        "typescript"
      )
    );

    expect(result.stderr).not.toMatch(/ReferenceError/);
    expect(result.status).toBe("executed");
    expect(result.metadata?.updateJSONCellValues).toEqual([
      { cellIndex: 0, replaceAll: true, data: { a: 1 } },
    ]);
  }, 15000);

  it("TSの構文エラーはtranspile段階でerrorとして返り、nodeは起動しない", async () => {
    const kernel = await NodeKernel.create([]);
    const result = await kernel.run(makeCell("const x: = ;", "typescript"));

    expect(result.status).toBe("error");
    expect(result.stderr.length).toBeGreaterThan(0);
  }, 15000);

  it("async/awaitを含むTSセルが実行できる", async () => {
    const kernel = await NodeKernel.create([]);
    const result = await kernel.run(
      makeCell(
        "async function wait(ms: number): Promise<number> { return Promise.resolve(ms); } const v = await wait(1); variablesCell.replaceAllAtFirst({ v });",
        "typescript"
      )
    );

    expect(result.stderr).not.toMatch(/ReferenceError/);
    expect(result.status).toBe("executed");
    expect(result.metadata?.updateJSONCellValues).toEqual([
      { cellIndex: 0, replaceAll: true, data: { v: 1 } },
    ]);
  }, 15000);

  it("rdh(ResultSetDataBuilder)をグローバル注入経由で使うTSセルが実行できる", async () => {
    const kernel = await NodeKernel.create([]);
    const result = await kernel.run(
      makeCell(
        "const rs = ResultSetDataBuilder.createEmpty().build(); const rowCount: number = rs.rows.length; variablesCell.replaceAllAtFirst({ rowCount });",
        "typescript"
      )
    );

    expect(result.stderr).not.toMatch(/ReferenceError/);
    expect(result.status).toBe("executed");
    expect(result.metadata?.updateJSONCellValues).toEqual([
      { cellIndex: 0, replaceAll: true, data: { rowCount: 0 } },
    ]);
  }, 15000);
});
