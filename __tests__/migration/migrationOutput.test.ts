import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Uri, ViewColumn, commands, window, workspace } from "vscode";
import type {
  MigrationPlan,
  MigrationReport,
  MigrationSqlOutput,
} from "@l-v-yonsama/multi-platform-database-drivers";
import { MigrationSettingsPanel } from "../../src/panels/MigrationSettingsPanel";
import type { MigrationJobRecord } from "../../src/shared/MigrationParams";
import type { MigrationSession } from "../../src/utilities/migration/MigrationSession";
import { existsUri, writeBytesToResource } from "../../src/utilities/fsUtil";

vi.mock("../../src/panels/BasePanel", () => ({ BasePanel: class {} }));
vi.mock("../../src/utilities/driverResolver", () => ({ resolveConnectionSetting: vi.fn() }));
vi.mock("../../src/utilities/fsUtil", () => ({
  existsUri: vi.fn(),
  writeBytesToResource: vi.fn(),
}));

const plan = () =>
  ({
    id: "plan",
    source: { connectionName: "dev", schemaName: "orders" },
    target: { connectionName: "test", schemaName: "archive" },
  } as MigrationPlan);

function exportedJob(output: MigrationReport["output"]): MigrationJobRecord {
  return { result: { result: { output } } } as MigrationJobRecord;
}

function fixture(approved = plan()) {
  const state = {
    sessionId: "session",
    draft: { createMissingTables: false },
    notice: undefined as string | undefined,
    job: undefined as MigrationJobRecord | undefined,
  };
  const session = {
    state,
    active: false,
    dispose: vi.fn(),
    reserve: vi.fn(() => approved as MigrationPlan | undefined),
    releaseReservation: vi.fn(),
    subscribe: vi.fn(() => vi.fn()),
    execute: vi.fn(
      async (
        _plan: MigrationPlan,
        _operation: "migrate" | "exportSql",
        output?: MigrationSqlOutput
      ) => {
        if (output && "filePath" in output) {
          state.job = exportedJob({
            filePath: output.filePath,
            complete: true,
            bytesWritten: 42,
          });
        }
      }
    ),
    notify: vi.fn(),
  };
  MigrationSettingsPanel["session"] = session as unknown as MigrationSession;
  const panel = Object.create(MigrationSettingsPanel.prototype) as MigrationSettingsPanel;
  MigrationSettingsPanel.currentPanel = panel;
  const send = (type: "exportSql" | "saveNotebook" = "exportSql") =>
    panel["recieveMessageFromWebview"]({
      command: "migration",
      params: { type, sessionId: "session", revision: 1, planId: "plan" },
    });
  return { session, panel, send, approved };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 10, 26, 9, 7));
  workspace.workspaceFolders = [{ uri: Uri.file("/workspace"), name: "project", index: 0 }];
  vi.mocked(existsUri).mockReset().mockResolvedValue(false);
  vi.mocked(workspace.fs.createDirectory).mockReset().mockResolvedValue(undefined);
  vi.mocked(commands.executeCommand).mockReset().mockResolvedValue(undefined);
});

afterEach(() => {
  MigrationSettingsPanel["session"] = undefined;
  MigrationSettingsPanel.currentPanel = undefined;
  workspace.workspaceFolders = undefined;
  vi.useRealTimers();
});

describe("Migration notebook automatic output", () => {
  it("saves and opens a numbered .dbn when the timestamped name is taken", async () => {
    const directory = Uri.file("/workspace/reports/migration");
    const document = {
      uri: Uri.joinPath(directory, "dev-orders-to-test-archive-2-20261126-0907.dbn"),
    };
    vi.mocked(existsUri).mockResolvedValueOnce(true);
    vi.mocked(workspace.openNotebookDocument).mockResolvedValueOnce(document as never);
    const approved = {
      ...plan(),
      diagnostics: [],
      tables: [],
      content: "dataOnly",
    } as MigrationPlan;
    const { session, send } = fixture(approved);
    await send("saveNotebook");

    expect(workspace.fs.createDirectory).toHaveBeenCalledWith(directory);
    expect(existsUri).toHaveBeenNthCalledWith(
      1,
      Uri.joinPath(directory, "dev-orders-to-test-archive-20261126-0907.dbn")
    );
    expect(writeBytesToResource).toHaveBeenCalledOnce();
    const [uri, bytes] = vi.mocked(writeBytesToResource).mock.calls[0];
    expect(uri).toEqual(document.uri);
    expect(JSON.parse(Buffer.from(bytes).toString("utf8")).cells).toEqual([
      expect.objectContaining({
        language: "markdown",
        value: expect.stringContaining("# Migration"),
      }),
      expect.objectContaining({
        language: "typescript",
        value: expect.stringContaining('getConnectionSettingByName("dev")'),
      }),
    ]);
    expect(workspace.openNotebookDocument).toHaveBeenCalledWith(document.uri);
    expect(window.showNotebookDocument).toHaveBeenCalledWith(document, {
      viewColumn: ViewColumn.Two,
    });
    expect(session.execute).not.toHaveBeenCalled();
    expect(session.releaseReservation).toHaveBeenCalledWith(approved);
  });
});

describe("Migration SQL automatic output", () => {
  it("exports directly to reports/migration with a local minute timestamp and exclusive publication", async () => {
    const { session, send, approved } = fixture();
    await send();
    expect(workspace.fs.createDirectory).toHaveBeenCalledWith(
      Uri.file("/workspace/reports/migration")
    );
    expect(window.showSaveDialog).not.toHaveBeenCalled();
    expect(session.execute).toHaveBeenCalledWith(approved, "exportSql", {
      filePath: "/workspace/reports/migration/dev-orders-to-test-archive-20261126-0907.sql",
    });
    expect(commands.executeCommand).toHaveBeenCalledWith(
      "vscode.open",
      Uri.file("/workspace/reports/migration/dev-orders-to-test-archive-20261126-0907.sql"),
      { viewColumn: ViewColumn.Two, preview: false }
    );
    expect(window.showTextDocument).not.toHaveBeenCalled();
    expect(window.withProgress).toHaveBeenCalledWith(
      expect.objectContaining({ title: expect.stringContaining("[Open panel](command:") }),
      expect.any(Function)
    );
    expect(session.releaseReservation).toHaveBeenCalledWith(approved);
  });

  it("uses a short, safe name in the output directory and skips an existing file", async () => {
    const approved = plan();
    const schema = "orders".repeat(20);
    approved.source.connectionName = "../dev/source";
    approved.source.schemaName = `../../${schema}`;
    approved.target.connectionName = "test:server";
    approved.target.schemaName = "archive\\old";
    vi.mocked(existsUri).mockResolvedValueOnce(true);
    const { session, send } = fixture(approved);
    await send();
    expect(session.execute).toHaveBeenCalledWith(approved, "exportSql", {
      filePath: `/workspace/reports/migration/dev_source-${"orders".repeat(
        7
      )}-to-test_server-archive_old-2-20261126-0907.sql`,
    });
  });

  it.each([false, true])(
    "requires a local workspace before starting the SDK (remote=%s)",
    async (remote) => {
      workspace.workspaceFolders = remote
        ? [{ uri: { scheme: "vscode-remote" } as Uri, name: "remote", index: 0 }]
        : undefined;
      const { session, send, approved } = fixture();
      await send();
      expect(window.showErrorMessage).toHaveBeenCalledWith(
        "Open a local workspace folder to export migration SQL."
      );
      expect(workspace.fs.createDirectory).not.toHaveBeenCalled();
      expect(session.execute).not.toHaveBeenCalled();
      expect(commands.executeCommand).not.toHaveBeenCalled();
      expect(session.releaseReservation).toHaveBeenCalledWith(approved);
    }
  );

  it("releases the reservation and reports a failed directory creation without running the SDK", async () => {
    vi.mocked(workspace.fs.createDirectory).mockRejectedValueOnce(new Error("Permission denied"));
    const { session, send, approved } = fixture();
    await send();
    expect(session.execute).not.toHaveBeenCalled();
    expect(session.releaseReservation).toHaveBeenCalledWith(approved);
    expect(session.state.notice).toContain("could not be completed");
    expect(session.notify).toHaveBeenCalled();
  });

  it("does not open incomplete SQL after a cancelled or failed export", async () => {
    const { session, send, approved } = fixture();
    session.execute.mockImplementationOnce(async () => {
      session.state.job = exportedJob({
        complete: false,
        bytesWritten: 15,
        partialPath: "/workspace/incomplete.sql.partial",
      });
    });
    await send();
    expect(commands.executeCommand).not.toHaveBeenCalled();
    expect(session.releaseReservation).toHaveBeenCalledWith(approved);
  });

  it("retains a running session on close and discards it after the result panel closes", () => {
    const { session, panel } = fixture();
    session.active = true;
    panel["preDispose"]();
    expect(MigrationSettingsPanel.canReopen()).toBe(true);
    expect(session.dispose).not.toHaveBeenCalled();
    session.active = false;
    expect(MigrationSettingsPanel.canReopen()).toBe(true);
    const reopened = Object.create(MigrationSettingsPanel.prototype) as MigrationSettingsPanel;
    MigrationSettingsPanel.currentPanel = reopened;
    panel["preDispose"]();
    expect(MigrationSettingsPanel.canReopen()).toBe(true);
    reopened["preDispose"]();
    expect(MigrationSettingsPanel.canReopen()).toBe(false);
    expect(session.dispose).toHaveBeenCalledTimes(1);
  });
});
