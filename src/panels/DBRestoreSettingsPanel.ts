import {
  AllSubDbResource,
  ConnectionSetting,
  DBType,
  DbResource,
  ERDiagramSettingParams,
} from "@l-v-yonsama/multi-platform-database-drivers";
import { Uri, ViewColumn, WebviewPanel, window } from "vscode";
import { ActionCommand, WriteToClipboardParams } from "../shared/ActionParams";
import { ComponentName } from "../shared/ComponentName";
import { DBRestoreInputParams, DBRestoreSettingsUIParams } from "../shared/DBRestoreParams";
import { DBRestoreSettingsPanelEventData } from "../shared/MessageEventData";
import { DockerContainerSummary } from "../types/Docker";
import { showWindowErrorMessage } from "../utilities/alertUtil";
import { copyToClipboard } from "../utilities/clipboardUtil";
import {
  buildDockerContainerItems,
  listRunningDockerContainers,
} from "../utilities/databaseMaintenance/dockerContainerUtil";
import {
  createOracleDataPumpParams,
  initializeOracleDataPumpDirectories,
  oracleDataPumpConnectionChanged,
} from "../utilities/databaseMaintenance/oracleDataPumpCommand";
import { log } from "../utilities/logger";
import { buildRestoreCommand } from "../utilities/databaseMaintenance/restoreCommandBuilder";
import { StateStorage } from "../utilities/StateStorage";
import { createPreferredTerminal } from "../utilities/databaseMaintenance/terminalUtil";
import { BasePanel } from "./BasePanel";

const PREFIX = "[DBRestoreSettingsPanel]";

export class DBRestoreSettingsPanel extends BasePanel {
  public static currentPanel: DBRestoreSettingsPanel | undefined;
  private static stateStorage?: StateStorage;
  private dbRes: DbResource | undefined;
  private variables: DBRestoreInputParams | undefined;
  private uiParams: DBRestoreSettingsUIParams = {
    dockerContainerItems: [],
    previewCommand: "",
    scrollPos: 0,
  };
  private dockerContainers: DockerContainerSummary[] = [];

  private constructor(panel: WebviewPanel, extensionUri: Uri) {
    super(panel, extensionUri);
  }

  public static revive(panel: WebviewPanel, extensionUri: Uri) {
    DBRestoreSettingsPanel.currentPanel = new DBRestoreSettingsPanel(panel, extensionUri);
  }

  static setStateStorage(storage: StateStorage) {
    DBRestoreSettingsPanel.stateStorage = storage;
  }

  getComponentName(): ComponentName {
    return "DBRestoreSettingsPanel";
  }

  public static render(extensionUri: Uri, dbRes: DbResource) {
    log(`${PREFIX} render`);
    if (DBRestoreSettingsPanel.currentPanel) {
      DBRestoreSettingsPanel.currentPanel.getWebviewPanel().reveal(ViewColumn.Two);
    } else {
      // If a webview panel does not already exist create and show a new one
      const panel = window.createWebviewPanel(
        "DBRestoreSettingsType",
        "DB Restore Settings",
        ViewColumn.Two,
        {
          enableScripts: true,
          retainContextWhenHidden: true,
          localResourceRoots: [
            Uri.joinPath(extensionUri, "out"),
            Uri.joinPath(extensionUri, "webview-ui/build"),
          ],
        }
      );
      DBRestoreSettingsPanel.currentPanel = new DBRestoreSettingsPanel(panel, extensionUri);
    }
    DBRestoreSettingsPanel.currentPanel.dbRes = dbRes;
    DBRestoreSettingsPanel.currentPanel.renderSub();
  }

  private resetPreviewCommand() {
    if (!this.variables) {
      return;
    }

    // preview 用 → マスクあり
    this.uiParams.previewCommand = buildRestoreCommand(this.variables, true, this.dockerContainers);
  }

  private createInputParams(
    dbRes: DbResource<AllSubDbResource>,
    con: ConnectionSetting
  ): DBRestoreInputParams {
    return {
      dbName: dbRes.name,
      dbType: con.dbType,
      executeRestoreInDockerContainer: false,
      dockerContainerName: "",
      userName: con.user ?? "",
      password: con.password ?? "",
      inputFilePath: "",
      fileCompression: "none",
      oracleDataPump: con.dbType === DBType.Oracle ? createOracleDataPumpParams(con, "") : undefined,
      advanced: {
        showProgress: false,
        verbose: false,
      },
    };
  }

  async renderSub() {
    const dbRes = this.dbRes;
    const storage = DBRestoreSettingsPanel.stateStorage;
    if (!dbRes || !storage) {
      return;
    }

    const con = await storage.getConnectionSettingByName(dbRes.meta.conName);
    if (dbRes !== this.dbRes || !con) {
      return;
    }
    const variables = this.createInputParams(dbRes, con);
    const directories = await initializeOracleDataPumpDirectories(con, variables.oracleDataPump);
    if (dbRes !== this.dbRes) {
      return;
    }
    this.variables = variables;
    this.uiParams.oracleDataPumpDirectories = directories;
    await this.resetDockerParams();
    this.resetPreviewCommand();

    const msg: DBRestoreSettingsPanelEventData = {
      command: "initialize",
      componentName: "DBRestoreSettingsPanel",
      value: {
        initialize: {
          params: this.variables,
          uiParams: this.uiParams,
        },
      },
    };

    this.getWebviewPanel().webview.postMessage(msg);
  }

  protected preDispose(): void {
    DBRestoreSettingsPanel.currentPanel = undefined;
  }

  protected async recieveMessageFromWebview(message: ActionCommand): Promise<void> {
    const { command, params } = message;
    switch (command) {
      case "cancel":
        this.dispose();
        return;
      case "writeToClipboard":
        this.writeToClipboard(params);
        return;
      case "inputChange":
        this.handleChange(params);
        return;
      case "selectFileActionCommand":
        {
          if (this.variables?.dbType === DBType.Oracle) {
            return;
          }
          const { targetAttribute, ...others } = params;
          const r = await window.showOpenDialog({
            ...others,
          });

          if (r && r.length && this.variables) {
            const filePath = r[0].fsPath;
            this.variables.inputFilePath = filePath;
            if (filePath.endsWith(".gz") || filePath.endsWith(".gzip")) {
              this.variables.fileCompression = "gzip";
            } else if (filePath.endsWith(".zstd") || filePath.endsWith(".zst")) {
              this.variables.fileCompression = "zstd";
            } else if (filePath.endsWith(".sql")) {
              this.variables.fileCompression = "none";
            }
          }
          await this.resetDockerParams();
          this.resetPreviewCommand();
          const msg: DBRestoreSettingsPanelEventData = {
            command: "initialize",
            componentName: "DBRestoreSettingsPanel",
            value: {
              initialize: {
                params: this.variables!,
                uiParams: this.uiParams,
              },
            },
          };

          this.getWebviewPanel().webview.postMessage(msg);
        }
        break;
      case "ok":
        this.dumpOnTerminal();
        return;
    }
  }

  private async dumpOnTerminal(): Promise<void> {
    if (!this.variables) {
      return;
    }

    const command = buildRestoreCommand(this.variables, false, this.dockerContainers);
    const inputFileName = this.variables.oracleDataPump?.dumpFile ?? this.variables.inputFilePath;

    if (!command) {
      showWindowErrorMessage("Restore command is empty.");
      return;
    }

    try {
      // 既存の同名ターミナルがあれば再利用
      const terminalName = "DB Restore";
      let terminal = window.terminals.find((t) => t.name === terminalName);

      if (!terminal) {
        terminal = createPreferredTerminal(terminalName);
      }

      // ターミナルを前面に表示
      terminal.show(true);

      // 視認性向上用のコメント（shell によっては無視される）
      terminal.sendText(`echo "===== DB Restore Started: ${inputFileName} ====="`, true);

      // 実際の dump コマンド送信
      terminal.sendText(command, true);
    } catch (e) {
      showWindowErrorMessage(e);
    }
  }

  private async handleChange(params: Partial<DBRestoreInputParams>) {
    if (!this.variables) {
      return;
    }

    if (
      this.uiParams.oracleDataPumpDirectories &&
      params.oracleDataPump &&
      oracleDataPumpConnectionChanged(this.variables, params)
    ) {
      this.uiParams.oracleDataPumpDirectories = undefined;
      params.oracleDataPump.directory = "";
    }
    this.variables.inputFilePath = params.inputFilePath!;
    this.variables.fileCompression = params.fileCompression!;
    this.variables.userName = params.userName!;
    this.variables.password = params.password!;
    this.variables.host = params.host;
    this.variables.port = params.port;
    this.variables.advanced = params.advanced!;
    this.variables.sqliteOption = {
      ...params.sqliteOption!,
    };

    if (this.variables.dbType !== "SQLite") {
      this.variables.executeRestoreInDockerContainer = params.executeRestoreInDockerContainer!;
      this.variables.dockerContainerName = params.dockerContainerName!;
    }
    if (this.variables.dbType === DBType.Oracle) {
      this.variables.oracleDataPump = params.oracleDataPump;
      this.variables.replaceExistingOracleTables = params.replaceExistingOracleTables === true;
    }

    this.uiParams.scrollPos = (params as any).scrollPos;

    await this.resetDockerParams();
    this.resetPreviewCommand();
    const msg: DBRestoreSettingsPanelEventData = {
      command: "initialize",
      componentName: "DBRestoreSettingsPanel",
      value: {
        initialize: {
          params: this.variables,
          uiParams: this.uiParams,
        },
      },
    };

    this.getWebviewPanel().webview.postMessage(msg);
  }

  private async writeToClipboard(params: WriteToClipboardParams<ERDiagramSettingParams>) {
    if (!this.variables) {
      return;
    }

    const command = buildRestoreCommand(this.variables, false, this.dockerContainers);

    if (!command) {
      showWindowErrorMessage("Restore command is empty.");
      return;
    }
    copyToClipboard(command);
  }

  private async resetDockerParams(): Promise<void> {
    if (!this.variables) {
      return;
    }

    const { dbType, executeRestoreInDockerContainer } = this.variables;
    // ★ SQLite では Docker は無効
    if (dbType === "SQLite") {
      this.variables.executeRestoreInDockerContainer = false;
      this.variables.dockerContainerName = "";
      this.uiParams.dockerContainerItems = [];
      return;
    }

    if (!executeRestoreInDockerContainer) {
      return;
    }

    if (this.dockerContainers.length === 0) {
      try {
        this.dockerContainers = await listRunningDockerContainers();
      } catch (e) {
        showWindowErrorMessage(e);
        return;
      }
    }

    this.uiParams.dockerContainerItems = buildDockerContainerItems(this.dockerContainers, dbType);
  }
}
