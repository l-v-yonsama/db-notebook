import {
  AwsDatabase,
  AwsDriver,
  AwsServiceType,
  BaseSQLSupportDriver,
  DbCfnStack,
  DbConnection,
  DbDatabase,
  DbDynamoTable,
  DbResource,
  DbSchema,
  DbSecretsManagerSecret,
  DbSsmParameter,
  DbSubscription,
  DbTable,
  DBType,
  isRDSType,
  MqttDatabase,
  RDSBaseDriver,
  RdsDatabase,
  RedisDriver,
  RpcMethod,
  ResourceType,
  SchemaAndTableName,
  createColumnNames,
  createErDiagram,
  createFullSchemaERDiagramParams,
  createSimpleERDiagramParams,
  createTableDependencyDiagram,
  TableDependencyGraph,
  resolveLastOrderByColumn,
  buildRpcRequestTemplate,
  getRpcCallKind,
} from "@l-v-yonsama/multi-platform-database-drivers";
import {
  ExtensionContext,
  NotebookCellData,
  NotebookCellKind,
  ProgressLocation,
  TreeItem,
  TreeView,
  commands,
  window
} from "vscode";
import {
  ADD_RPC_NOTEBOOK_CELL,
  ADD_RPC_NOTEBOOK_CELL_FROM_RESOURCE,
  ADD_SUBSCRIPTION,
  CLEAR_DEFAULT_CON_FOR_SQL_CELL,
  CONNECT,
  COPY_QUALIFIED_TABLE_NAME,
  COPY_AWS_SECRET_VALUE,
  COPY_COLUMN_NAMES,
  COPY_RESOURCE_NAME,
  ADD_RESOURCE_FAVORITE,
  CONNECTION_SETTING_FORM_VIEWID,
  COUNT_FOR_ALL_TABLES,
  CREATE_CFN_DIAGRAM,
  CREATE_CONNECTION_SETTING,
  CREATE_ER_DIAGRAM,
  CREATE_ER_DIAGRAM_WITH_SETTINGS,
  CREATE_INSERT_SCRIPT_WITH_SETTINGS,
  CREATE_NEW_NOTEBOOK,
  DELETE_CONNECTION_SETTING,
  DISCONNECT,
  DUMP_DATABASE,
  DUPLICATE_CONNECTION_SETTING,
  EDIT_CONNECTION_SETTING,
  EDIT_SUBSCRIPTION,
  FLUSH_DB,
  GET_LOCKS,
  GET_SESSIONS,
  LOAD_DB_SCHEMA,
  OPEN_COUNT_FOR_ALL_TABLES_VIEWER,
  OPEN_DB_NOTEBOOK,
  OPEN_TABLE_SELECT_NOTEBOOK,
  OPEN_MDH_VIEWER,
  OPEN_TOOLS_VIEWER,
  QUICK_OPEN_RESOURCE,
  REFRESH_RESOURCES,
  REMOVE_RESOURCE_FAVORITE,
  REMOVE_SUBSCRIPTION,
  RESTORE_DATABASE,
  SCAN_ITEMS,
  SHOW_CONNECTION_SETTING,
  SHOW_CLOUDWATCH_METRICS,
  SHOW_CLOUDWATCH_METRICS_OVERVIEW,
  SHOW_RDB_DASHBOARD,
  SHOW_DYNAMO_QUERY_PANEL,
  SHOW_PUBLISH_EDITOR_PANEL,
  SHOW_RPC_INVOKE_PANEL,
  SHOW_QUERY_STATISTICS,
  SHOW_RESOURCE_PROPERTIES,
  SHOW_TABLE_DEPENDENCIES,
  MIGRATE_TO,
  SHOW_RESOURCE_FAVORITES,
  SHOW_SCAN_PANEL,
  SPECIFY_DEFAULT_CON_FOR_SQL_CELL,
  SUBSCRIBE,
  UNSUBSCRIBE,
  VIEW_DATA,
  VIEW_LAST_ROWS,
  VIEW_TOP_ROWS,
  WRITE_ER_DIAGRAM_TO_CLIPBOARD,
} from "../../constant";
import { SQLConfigurationViewProvider } from "../../form";
import { MqttDriverManager } from "../../mqtt/MqttDriverManager";
import { CfnDiagramSettingsPanel } from "../../panels/CfnDiagramSettingsPanel";
import { CloudWatchMetricsPanel } from "../../panels/CloudWatchMetricsPanel";
import { RdbDashboardPanel } from "../../panels/RdbDashboardPanel";
import { CreateInsertScriptSettingsPanel } from "../../panels/CreateInsertScriptSettingsPanel";
import { DBDumpSettingsPanel } from "../../panels/DBDumpSettingsPanel";
import { DBRestoreSettingsPanel } from "../../panels/DBRestoreSettingsPanel";
import { DynamoQueryPanel } from "../../panels/DynamoQueryPanel";
import { ERDiagramSettingsPanel } from "../../panels/ERDiagramSettingsPanel";
import { MigrationSettingsPanel } from "../../panels/MigrationSettingsPanel";
import { PublishEditorPanel } from "../../panels/PublishEditorPanel";
import { RpcInvokePanel } from "../../panels/RpcInvokePanel";
import { rpcRequestTemplateBody } from "../../notebook/rpcCell";
import { ScanPanel } from "../../panels/ScanPanel";
import { SubscriptionSettingPanel } from "../../panels/SubscriptionSettingPanel";
import { ViewConditionPanel } from "../../panels/ViewConditionPanel";
import { CellMeta } from "../../types/Notebook";
import { ResourceTreeAutoExpandTo } from "../../types/Config";
import { MdhViewParams } from "../../types/views";
import { showWindowErrorMessage } from "../../utilities/alertUtil";
import { copyAwsSecretValueToClipboard } from "../../utilities/awsSecretValueUtil";
import { copyToClipboard } from "../../utilities/clipboardUtil";
import { getDatabaseConfig } from "../../utilities/configUtil";
import { workflow } from "../../utilities/driverResolver";
import { log } from "../../utilities/logger";
import { ResourceFavorite, sameResourceFavorite, StateStorage } from "../../utilities/StateStorage";
import { ToolsViewParams } from "../../views/ToolsViewProvider";
import { LoadedResourceMatch, ResourceTreeProvider } from "./ResourceTreeProvider";
import { createTableSqlShortcut } from "./tableSqlShortcut";

type ResourceTreeParams = {
  context: ExtensionContext;
  stateStorage: StateStorage;
  dbResourceTree: ResourceTreeProvider;
  dbResourceTreeView: TreeView<TreeItem>;
  connectionSettingViewProvider: SQLConfigurationViewProvider;
};

export const registerResourceTreeCommand = (params: ResourceTreeParams) => {
  registerConnectionSettingCommand(params);
  registerDbResourceCommand(params);
};

const RESOURCE_TREE_EXPAND_LEVELS = {
  database: 1,
  schema: 2,
  table: 3,
} as const;

const resolveResourceTreeExpandLevel = (
  value: ResourceTreeAutoExpandTo
): 1 | 2 | 3 | undefined => {
  if (value === "none") {
    return undefined;
  }
  return RESOURCE_TREE_EXPAND_LEVELS[value];
};

const revealConnectionAfterResourceLoad = async (
  dbResourceTreeView: TreeView<TreeItem>,
  conRes: DbConnection
): Promise<void> => {
  const { resourceTreeAutoExpandTo } = getDatabaseConfig();
  const expand = resolveResourceTreeExpandLevel(resourceTreeAutoExpandTo);
  if (expand === undefined) {
    return;
  }

  await dbResourceTreeView.reveal(conRes, {
    select: false,
    focus: false,
    expand,
  });
};

const registerConnectionSettingCommand = (params: ResourceTreeParams) => {
  const { context, stateStorage, dbResourceTree, connectionSettingViewProvider } = params;

  commands.registerCommand(CREATE_CONNECTION_SETTING, async () => {
    // This can be invoked from outside the DB Notebook sidebar (Command Palette, the Getting
    // Started walkthrough, ...), where the connection form's own view may not be visible yet.
    // Reveal it first so the now-open form is actually where the user is looking.
    await commands.executeCommand(`${CONNECTION_SETTING_FORM_VIEWID}.focus`);
    connectionSettingViewProvider.setForm("create");
  });
  commands.registerCommand(SHOW_CONNECTION_SETTING, async (conRes: DbConnection) => {
    connectionSettingViewProvider.setForm("show", conRes);
  });
  commands.registerCommand(EDIT_CONNECTION_SETTING, async (conRes: DbConnection) => {
    connectionSettingViewProvider.setForm("update", conRes);
  });
  commands.registerCommand(DUPLICATE_CONNECTION_SETTING, async (conRes: DbConnection) => {
    connectionSettingViewProvider.setForm("duplicate", conRes);
  });
  commands.registerCommand(DELETE_CONNECTION_SETTING, async (conRes: DbConnection) => {
    const answer = await window.showInformationMessage(
      `Are you sure to delete '${conRes.name}' setting?`,
      "YES",
      "NO"
    );
    if (answer === "YES") {
      await stateStorage.deleteConnectionSetting(conRes.name);
      dbResourceTree.refresh(true);
    }
  });
  commands.registerCommand(SHOW_RESOURCE_PROPERTIES, async (res: DbResource) => {
    connectionSettingViewProvider.setForm("show", res);
    if (res.resourceType === ResourceType.Subscription) {
      const subscriptionRes = res as DbSubscription;
      const { conName } = subscriptionRes.meta;
      const setting = await stateStorage.getConnectionSettingByName(conName);
      if (!setting) {
        return;
      }
      MqttDriverManager.getInstance(setting).showSubscriptionView(subscriptionRes);
    }
  });
};

const registerDbResourceCommand = (params: ResourceTreeParams) => {
  const { context, stateStorage, dbResourceTree, dbResourceTreeView } = params;

  context.subscriptions.push(commands.registerCommand(SHOW_RPC_INVOKE_PANEL, async (method: RpcMethod) => {
    if (!(method instanceof RpcMethod)) {
      return;
    }
    const current = dbResourceTree.getLoadedRpcMethodContext(method);
    if (!current) {
      await window.showInformationMessage("The RPC schema has changed. Reload the tree and select the method again.");
      return;
    }
    RpcInvokePanel.render(
      context.extensionUri,
      stateStorage,
      dbResourceTree,
      method,
      current.service,
      current.connection.name
    );
  }));
  context.subscriptions.push(commands.registerCommand(
    ADD_RPC_NOTEBOOK_CELL_FROM_RESOURCE,
    async (method: RpcMethod) => {
      if (!(method instanceof RpcMethod)) {
        return;
      }
      const current = dbResourceTree.getLoadedRpcMethodContext(method);
      if (!current) {
        await window.showInformationMessage("The RPC schema has changed. Reload the tree and select the method again.");
        return;
      }
      const template = buildRpcRequestTemplate(method, current.database.messageDefinitions);
      await commands.executeCommand(ADD_RPC_NOTEBOOK_CELL, {
        connectionName: current.connection.name,
        service: current.service.fullName,
        method: method.name,
        path: method.path,
        callKind: getRpcCallKind(method),
        dataJson: rpcRequestTemplateBody(template.data, method.requestStream),
      });
    }
  ));

  const favoriteFromMatch = (match: LoadedResourceMatch, connectionId: string): ResourceFavorite => ({
    connectionId,
    connectionName: match.connection.name,
    path: match.resourcePath,
  });

  const toggleFavorite = async (resource: DbResource, enabled: boolean): Promise<void> => {
    const match = dbResourceTree.getLoadedResourceMatches().find((it) => it.resource === resource);
    if (!match) {
      await window.showInformationMessage("This object is no longer loaded. Search or reload it first.");
      return;
    }
    const connectionId = await stateStorage.getOrCreateConnectionSettingId(match.connection.name);
    if (!connectionId) {
      await window.showInformationMessage("The connection setting could not be found.");
      return;
    }
    await stateStorage.setResourceFavorite(favoriteFromMatch(match, connectionId), enabled);
    dbResourceTree.changeDbResourceTreeData(resource);
  };

  commands.registerCommand(ADD_RESOURCE_FAVORITE, async (resource: DbResource) => {
    try {
      await toggleFavorite(resource, true);
    } catch (e) {
      showWindowErrorMessage(e);
    }
  });
  commands.registerCommand(REMOVE_RESOURCE_FAVORITE, async (resource: DbResource) => {
    try {
      await toggleFavorite(resource, false);
    } catch (e) {
      showWindowErrorMessage(e);
    }
  });
  commands.registerCommand(SHOW_RESOURCE_FAVORITES, async () => {
    const favorites = stateStorage.getResourceFavorites();
    if (!favorites.length) {
      await window.showInformationMessage("No favorite objects yet. Add one from an object's context menu.");
      return;
    }
    const settings = stateStorage.getPasswordlessConnectionSettingList();
    const loaded = dbResourceTree.getLoadedResourceMatches();
    const items = favorites.map((favorite) => {
      const setting = settings.find((it) => it.id === favorite.connectionId);
      const match = setting && loaded.find((it) =>
        it.connection.name === setting.name &&
        sameResourceFavorite(favoriteFromMatch(it, setting.id!), favorite)
      );
      const status = !setting
        ? "Connection setting is missing"
        : stateStorage.getResourceByName(setting.name) === undefined
          ? "Schema is not loaded"
          : !match
            ? "Object is unavailable (filtered, removed, or load failed)"
            : match.resource.comment;
      return {
        label: favorite.path[favorite.path.length - 1].name,
        description: `${favorite.path[favorite.path.length - 1].type} · ${setting?.name ?? favorite.connectionName} / ${favorite.path.map((part) => part.name).join(" / ")}`,
        detail: status,
        favorite,
      };
    });
    const selected = await window.showQuickPick(items, {
      title: "Favorite Database Objects",
      placeHolder: "Choose a saved object (loaded objects can be revealed)",
      matchOnDescription: true,
      matchOnDetail: true,
    });
    if (!selected) {
      return;
    }
    const setting = stateStorage.getPasswordlessConnectionSettingList().find(
      (it) => it.id === selected.favorite.connectionId
    );
    if (!setting) {
      await window.showInformationMessage("This favorite's connection setting is missing.");
      return;
    }
    const match = dbResourceTree.getLoadedResourceMatches().find((it) =>
      it.connection.name === setting.name &&
      sameResourceFavorite(favoriteFromMatch(it, setting.id!), selected.favorite)
    );
    if (!match) {
      await window.showInformationMessage("This object is not available in the loaded schema. Reload its connection if needed.");
      return;
    }
    try {
      await dbResourceTreeView.reveal(match.resource, { select: true, focus: true });
    } catch (e) {
      showWindowErrorMessage(e);
    }
  });

  commands.registerCommand(COPY_RESOURCE_NAME, async (res: DbResource | DbConnection) => {
    try {
      let target = res;
      if (!target) {
        const selection = dbResourceTreeView.selection;
        if (!selection || selection.length === 0) {
          return;
        }
        target = selection[0] as DbResource | DbConnection;
      }
      if (!target) {
        return;
      }

      const text = target.name;
      await copyToClipboard(text);
    } catch (e) {
      showWindowErrorMessage(e);
    }
  });
  const getTableShortcut = async (table: DbTable) => {
    if (!(table instanceof DbTable)) {
      throw new Error("Select a relational table.");
    }
    const conName = table.meta?.conName;
    const setting = conName ? await stateStorage.getConnectionSettingByName(conName) : undefined;
    if (!setting || !isRDSType(setting.dbType)) {
      throw new Error("The relational connection setting could not be found.");
    }
    return { conName, ...createTableSqlShortcut(setting, table, getDatabaseConfig().limitRows) };
  };
  commands.registerCommand(COPY_QUALIFIED_TABLE_NAME, async (table: DbTable) => {
    try {
      const { qualifiedName } = await getTableShortcut(table);
      await copyToClipboard(qualifiedName);
    } catch (e) {
      showWindowErrorMessage(e);
    }
  });
  commands.registerCommand(OPEN_TABLE_SELECT_NOTEBOOK, async (table: DbTable) => {
    try {
      const { conName, selectSql } = await getTableShortcut(table);
      const cell = new NotebookCellData(NotebookCellKind.Code, selectSql, "sql");
      const metadata: CellMeta = { connectionName: conName };
      cell.metadata = metadata;
      await commands.executeCommand(CREATE_NEW_NOTEBOOK, [cell]);
    } catch (e) {
      showWindowErrorMessage(e);
    }
  });
  commands.registerCommand(SHOW_CLOUDWATCH_METRICS, async (res: DbResource) => {
    if (!res) {
      return;
    }
    CloudWatchMetricsPanel.render(context.extensionUri, res);
  });
  commands.registerCommand(SHOW_CLOUDWATCH_METRICS_OVERVIEW, async (res: DbResource) => {
    if (!res) {
      return;
    }
    CloudWatchMetricsPanel.renderOverview(context.extensionUri, res);
  });
  commands.registerCommand(SHOW_RDB_DASHBOARD, async (res: DbResource) => {
    if (!res) {
      return;
    }
    RdbDashboardPanel.render(context.extensionUri, res);
  });

  commands.registerCommand(COPY_COLUMN_NAMES, async (tableRes: DbTable) => {
    try {
      let target = tableRes;
      if (!target) {
        const selection = dbResourceTreeView.selection;
        if (!selection || selection.length === 0) {
          return;
        }
        target = selection[0] as DbTable;
      }
      if (!target) {
        return;
      }

      const text = createColumnNames(target);
      await copyToClipboard(text);
    } catch (e) {
      showWindowErrorMessage(e);
    }
  });

  commands.registerCommand(REFRESH_RESOURCES, () => {
    dbResourceTree.refresh(true);
  });

  commands.registerCommand(QUICK_OPEN_RESOURCE, async (connection?: DbConnection) => {
    const scope = connection instanceof DbConnection ? connection : undefined;
    const matches = dbResourceTree.getLoadedResourceMatches(scope);
    if (!matches.length) {
      await window.showInformationMessage(
        "No loaded objects to search. Use 'Load or Reload Database Schema' on a connection first."
      );
      return;
    }
    const items = matches.map((match) => ({
      label: match.resource.name,
      description: `${match.resource.resourceType} · ${match.path.join(" / ")}`,
      detail: match.resource.comment,
      match,
    }));
    const selected = await window.showQuickPick(items, {
      title: "Quick Open Database Object",
      placeHolder: "Search loaded object names, comments, and paths",
      matchOnDescription: true,
      matchOnDetail: true,
    });
    if (!selected) {
      return;
    }
    // A connection may have been refreshed while Quick Pick was open.
    const current = dbResourceTree.getLoadedResourceMatches(scope).some(
      (it) => it.connection === selected.match.connection && it.resource === selected.match.resource
    );
    if (!current) {
      await window.showInformationMessage("The selected object was reloaded. Search again to locate it.");
      return;
    }
    try {
      await dbResourceTreeView.reveal(selected.match.resource, { select: true, focus: true });
    } catch (e) {
      showWindowErrorMessage(e);
    }
  });

  commands.registerCommand(OPEN_DB_NOTEBOOK, async (conRes: DbConnection) => {
    if (conRes.dbType === DBType.RPC) {
      await window.showInformationMessage("RPC methods cannot run in SQL notebook cells.");
      return;
    }
    const cell = new NotebookCellData(NotebookCellKind.Code, "", "sql");
    const metadata: CellMeta = {
      connectionName: conRes.name,
    };
    cell.metadata = metadata;
    commands.executeCommand(CREATE_NEW_NOTEBOOK, [cell]);
  });

  commands.registerCommand(LOAD_DB_SCHEMA, async (conRes: DbConnection) => {
    let loaded = false;
    try {
      conRes.isInProgress = true;
      dbResourceTree.changeConnectionTreeData(conRes);

      const { ok, message, result } = await stateStorage.loadResource(conRes.name, true, true);
      conRes.isInProgress = false;
      dbResourceTree.forgetResourceTree(conRes.children);
      conRes.clearChildren();
      if (ok && result?.db) {
        result.db.forEach((dbRes) => conRes.addChild(dbRes));
        loaded = true;
      } else {
        showWindowErrorMessage(message);
      }
    } catch (e) {
      showWindowErrorMessage(e);
    }
    dbResourceTree.changeConnectionTreeData(conRes);
    if (loaded) {
      await revealConnectionAfterResourceLoad(dbResourceTreeView, conRes);
    }
  });

  commands.registerCommand(CONNECT, async (conRes: DbConnection) => {
    let loaded = false;
    try {
      conRes.isInProgress = true;
      dbResourceTree.changeConnectionTreeData(conRes);
      const setting = await stateStorage.getConnectionSettingByName(conRes.name);
      if (!setting) {
        return;
      }
      const manager = MqttDriverManager.getInstance(setting);
      log(`Connect to ${conRes.host}`);
      const message = await manager.connect();
      conRes.isInProgress = false;
      if (message) {
        dbResourceTree.changeConnectionTreeData(conRes);
        showWindowErrorMessage(message);
        return;
      }
      log(`Connect ok`);
      const dbRes = await manager.getInfomationSchemas();
      if (dbRes) {
        for (const db of dbRes) {
          db.meta = {
            conName: conRes.name,
          };
          db.children.forEach((subscriptionRes) => {
            subscriptionRes.meta = {
              conName: conRes.name,
              numOfPayloads: 0,
              parentRes: db,
            };
          });
        }
        dbResourceTree.forgetResourceTree(stateStorage.getResourceByName(conRes.name));
        stateStorage.resetResource(conRes.name, dbRes);
        loaded = true;
      }
      conRes.isConnected = true;
    } catch (e) {
      dbResourceTree.changeConnectionTreeData(conRes);
      showWindowErrorMessage(e);
      conRes.isInProgress = false;
    }
    dbResourceTree.changeConnectionTreeData(conRes);
    if (loaded) {
      await revealConnectionAfterResourceLoad(dbResourceTreeView, conRes);
    }
  });

  commands.registerCommand(DISCONNECT, async (conRes: DbConnection) => {
    try {
      log(`Disconnect ${conRes.name}`);
      conRes.isInProgress = true;
      dbResourceTree.changeConnectionTreeData(conRes);
      const setting = await stateStorage.getConnectionSettingByName(conRes.name);
      if (!setting) {
        return;
      }
      const message = await MqttDriverManager.end(setting);
      conRes.isConnected = false;
      if (message) {
        showWindowErrorMessage(message);
        return;
      }
      dbResourceTree.forgetResourceTree(stateStorage.getResourceByName(conRes.name));
      stateStorage.resetResource(conRes.name, []);
      conRes.isInProgress = false;
    } catch (e) {
      console.error(e);
      showWindowErrorMessage(e);
      conRes.isInProgress = false;
    }
    dbResourceTree.changeConnectionTreeData(conRes);
  });

  commands.registerCommand(ADD_SUBSCRIPTION, async (dbRes: MqttDatabase) => {
    SubscriptionSettingPanel.render(context.extensionUri, {
      isNew: true,
      dbRes,
    });
  });

  commands.registerCommand(EDIT_SUBSCRIPTION, async (subscriptionRes: DbSubscription) => {
    const { parentRes } = subscriptionRes.meta;
    SubscriptionSettingPanel.render(context.extensionUri, {
      isNew: false,
      subscriptionRes,
      dbRes: parentRes,
    });
  });

  commands.registerCommand(REMOVE_SUBSCRIPTION, async (subscriptionRes: DbSubscription) => {
    try {
      const { conName, parentRes } = subscriptionRes.meta;
      const setting = await stateStorage.getConnectionSettingByName(conName);
      if (!setting || !setting.mqttSetting || !setting.mqttSetting.subscriptionList) {
        return;
      }
      const answer = await window.showInformationMessage(
        `Are you sure to delete subscription(${subscriptionRes.name})?`,
        "YES",
        "NO"
      );
      if (answer !== "YES") {
        return;
      }

      const manager = MqttDriverManager.getInstance(setting);

      const idx = setting.mqttSetting.subscriptionList.findIndex(
        (it) => it.name === subscriptionRes.name
      );
      if (idx >= 0) {
        setting.mqttSetting.subscriptionList.splice(idx, 1);
      }
      await stateStorage.editConnectionSetting(setting);
      await manager.removeSubscription(parentRes, subscriptionRes);
    } catch (e) {
      showWindowErrorMessage(e);
      return;
    }
  });

  commands.registerCommand(SUBSCRIBE, async (subscriptionRes: DbSubscription) => {
    const { conName } = subscriptionRes.meta;
    const setting = await stateStorage.getConnectionSettingByName(conName);
    if (!setting) {
      return;
    }
    const manager = MqttDriverManager.getInstance(setting);
    await manager.subscribe(subscriptionRes);
  });

  commands.registerCommand(UNSUBSCRIBE, async (subscriptionRes: DbSubscription) => {
    const { conName } = subscriptionRes.meta;
    const setting = await stateStorage.getConnectionSettingByName(conName);
    if (!setting) {
      return;
    }
    const manager = MqttDriverManager.getInstance(setting);
    await manager.unsubscribe(subscriptionRes);
  });

  // Show publish editor panel
  context.subscriptions.push(
    commands.registerCommand(SHOW_PUBLISH_EDITOR_PANEL, async (subscriptionRes: DbSubscription) => {
      PublishEditorPanel.render(context.extensionUri, subscriptionRes);
    })
  );

  commands.registerCommand(SPECIFY_DEFAULT_CON_FOR_SQL_CELL, async (conRes: DbConnection) => {
    if (conRes.dbType === DBType.RPC) {
      await window.showInformationMessage("RPC connections cannot be the default for SQL cells.");
      return;
    }
    stateStorage.setDefaultConnectionName(conRes.name);
    dbResourceTree.changeConnectionTreeData(conRes);
  });

  commands.registerCommand(CLEAR_DEFAULT_CON_FOR_SQL_CELL, async (conRes: DbConnection) => {
    stateStorage.setDefaultConnectionName("");
    dbResourceTree.changeConnectionTreeData(conRes);
  });

  context.subscriptions.push(
    commands.registerCommand(GET_LOCKS, async (dbRes: DbDatabase) => {
      const { conName } = dbRes.meta;
      const commandParam: ToolsViewParams = { viewMode: "locks", conName, res: dbRes };
      commands.executeCommand(OPEN_TOOLS_VIEWER, commandParam);
    })
  );

  context.subscriptions.push(
    commands.registerCommand(GET_SESSIONS, async (dbRes: DbDatabase) => {
      const { conName } = dbRes.meta;
      const commandParam: ToolsViewParams = { viewMode: "sessions", conName, res: dbRes };
      commands.executeCommand(OPEN_TOOLS_VIEWER, commandParam);
    })
  );

  // The "showQueryStatistics" contextValue (ResourceTreeProvider.ts) already
  // restricts this menu entry to the 4 RDS vendors with static
  // getStatementStatistics() support, same as GET_SESSIONS/GET_LOCKS above -
  // but that's only the menu-visibility signal. ToolsViewProvider still
  // calls supportsGetStatementStatistics() itself before searching (§10
  // Phase 5: "menu条件だけを信頼せず、Provider側でも...必ず確認する").
  context.subscriptions.push(
    commands.registerCommand(SHOW_QUERY_STATISTICS, async (dbRes: RdsDatabase) => {
      const { conName } = dbRes.meta;
      const commandParam: ToolsViewParams = { viewMode: "queryStatistics", conName, res: dbRes };
      commands.executeCommand(OPEN_TOOLS_VIEWER, commandParam);
    })
  );

  context.subscriptions.push(
    commands.registerCommand(COUNT_FOR_ALL_TABLES, async (schemaRes: DbSchema) => {
      commands.executeCommand(OPEN_COUNT_FOR_ALL_TABLES_VIEWER, schemaRes);
    })
  );

  context.subscriptions.push(
    commands.registerCommand(VIEW_DATA, async (tableRes: DbTable | DbDynamoTable) => {
      const { conName, schemaName } = tableRes.meta;
      const setting = await stateStorage.getConnectionSettingByName(conName);
      if (!setting) {
        return;
      }
      const { ok, message, result } =
        await workflow<BaseSQLSupportDriver>(
          setting,
          async (driver) => {
            return await driver.count({
              table: tableRes.name,
              schema: driver.isSchemaSpecificationSvailable() ? schemaName : undefined,
            });
          },
          true
        );

      if (ok && result !== undefined) {
        ViewConditionPanel.render(context.extensionUri, tableRes, result);
      } else {
        showWindowErrorMessage(message);
      }
    })
  );

  context.subscriptions.push(
    commands.registerCommand(VIEW_TOP_ROWS, async (tableRes: DbTable) => {
      viewRows(stateStorage, tableRes, "top");
    })
  );

  context.subscriptions.push(
    commands.registerCommand(VIEW_LAST_ROWS, async (tableRes: DbTable) => {
      viewRows(stateStorage, tableRes, "last");
    })
  );

  context.subscriptions.push(
    commands.registerCommand(SCAN_ITEMS, async (tableRes: DbDynamoTable) => {
      await scanItems(stateStorage, tableRes);
    })
  );

  context.subscriptions.push(
    commands.registerCommand(FLUSH_DB, async (conRes: DbConnection) => {
      await workflow<RedisDriver>(conRes, async (driver) => {
        const answer = await window.showInformationMessage(
          `Are you sure to delete all the keys of the currently selected DB?`,
          "YES",
          "NO"
        );
        if (answer !== "YES") {
          return;
        }
        await driver.flushDb();
        commands.executeCommand(LOAD_DB_SCHEMA, conRes);
      }, true);
    })
  );

  commands.registerCommand(DUMP_DATABASE, async (dbRes: DbDatabase) => {
    try {
      const { conName, schemaName } = dbRes.meta;
      const rdb = stateStorage.getFirstRdsDatabaseByName(conName);
      const schema = rdb?.getSchema({ isDefault: true });
      DBDumpSettingsPanel.render(context.extensionUri, dbRes);
    } catch (e) {
      showWindowErrorMessage(e);
    }
  });

  commands.registerCommand(RESTORE_DATABASE, async (dbRes: DbDatabase) => {
    try {
      const { conName, schemaName } = dbRes.meta;
      const rdb = stateStorage.getFirstRdsDatabaseByName(conName);
      const schema = rdb?.getSchema({ isDefault: true });
      DBRestoreSettingsPanel.render(context.extensionUri, dbRes);
    } catch (e) {
      showWindowErrorMessage(e);
    }
  });

  // Show scan panel
  context.subscriptions.push(
    commands.registerCommand(SHOW_SCAN_PANEL, async (target: DbResource) => {
      ScanPanel.render(context.extensionUri, target);
    })
  );

  // Show dynamo query panel
  context.subscriptions.push(
    commands.registerCommand(SHOW_DYNAMO_QUERY_PANEL, async (target: DbDynamoTable) => {
      DynamoQueryPanel.render(context.extensionUri, target);
    })
  );

  // Copy the real value of an SSM parameter / Secrets Manager secret directly
  // from the tree, without needing to open the Scan Panel first.
  context.subscriptions.push(
    commands.registerCommand(
      COPY_AWS_SECRET_VALUE,
      async (res: DbSsmParameter | DbSecretsManagerSecret) => {
        try {
          let target = res;
          if (!target) {
            const selection = dbResourceTreeView.selection;
            if (!selection || selection.length === 0) {
              return;
            }
            target = selection[0] as DbSsmParameter | DbSecretsManagerSecret;
          }
          if (!target) {
            return;
          }
          const { conName } = target.meta;
          const serviceType =
            target.resourceType === ResourceType.SsmParameter
              ? AwsServiceType.SSM
              : AwsServiceType.SecretsManager;
          await copyAwsSecretValueToClipboard(stateStorage, conName, serviceType, target.name);
        } catch (e) {
          showWindowErrorMessage(e);
        }
      }
    )
  );

  // CloudFormation diagram - opens CfnDiagramSettingsPanel rather than
  // generating straight away. generateDiagram() ended up with enough
  // parameters (which stacks and diagram mode, including MultiAzDeploymentTrafficPathsAndProtection,
  // viewpoint, auxiliaryTreatment) that a single inline button press can't
  // reasonably choose them all well - same shape as CREATE_ER_DIAGRAM_WITH_SETTINGS
  // below. The panel always lists every stack under the connection; only the
  // *initial* checkbox state differs by entry point (every stack, from the
  // CloudFormation service node itself; just the selected stack(s), from a
  // stack row).
  context.subscriptions.push(
    commands.registerCommand(
      CREATE_CFN_DIAGRAM,
      async (target: DbCfnStack | AwsDatabase, selected?: DbResource[]) => {
        try {
          const conName =
            target.resourceType === ResourceType.AwsDatabase
              ? (target as AwsDatabase).meta.conName
              : (target as DbCfnStack).meta.conName;

          const cfnDatabase = stateStorage.getCloudFormationDatabase(conName);
          const allStacks = (cfnDatabase?.children ?? []).filter(
            (it): it is DbCfnStack => it.resourceType === ResourceType.CfnStack
          );
          if (allStacks.length === 0) {
            window.showWarningMessage("No CloudFormation stacks to diagram.");
            return;
          }

          let initialSelectedStackNames: string[];
          if (target.resourceType === ResourceType.AwsDatabase) {
            initialSelectedStackNames = allStacks.map((it) => it.name);
          } else {
            const selectedStacks = (selected ?? []).filter(
              (it): it is DbCfnStack => it.resourceType === ResourceType.CfnStack
            );
            const stacks = selectedStacks.length > 1 ? selectedStacks : [target as DbCfnStack];
            initialSelectedStackNames = stacks.map((it) => it.name);
          }

          CfnDiagramSettingsPanel.render(context.extensionUri, {
            conName,
            stacks: allStacks.map((it) => ({ name: it.name, status: it.attr.stackStatus })),
            initialSelectedStackNames,
          });
        } catch (e) {
          showWindowErrorMessage(e);
        }
      }
    )
  );

  context.subscriptions.push(commands.registerCommand(SHOW_TABLE_DEPENDENCIES, async (table: DbTable) => {
    try {
      const target = table ?? (dbResourceTreeView.selection[0] as DbTable | undefined);
      if (!target || target.resourceType !== ResourceType.Table) {
        await window.showInformationMessage("Select a relational table first.");
        return;
      }
      const { conName, schemaName } = target.meta;
      const setting = await stateStorage.getConnectionSettingByName(conName);
      if (!setting || !isRDSType(setting.dbType)) {
        return;
      }
      let cancelled = false;
      const result = await window.withProgress({
        location: ProgressLocation.Notification,
        title: "Loading table dependencies...",
        cancellable: true,
      }, async (progress, token) => {
        const controller = new AbortController();
        const listener = token.onCancellationRequested(() => {
          cancelled = true;
          controller.abort();
          progress.report({ message: "Cancellation requested. Waiting for metadata collection to finish..." });
        });
        try {
          if (token.isCancellationRequested) {
            cancelled = true;
            return { ok: false as const, message: "Dependency analysis was cancelled.", result: undefined };
          }
          progress.report({ message: "Reading visible foreign keys..." });
          return await workflow<RDSBaseDriver, TableDependencyGraph>({ ...setting, readOnly: true }, async (driver) => {
            const dependencies = await driver.getTableDependencyGraph({ schemaName, tableName: target.name }, {
              signal: controller.signal,
            });
            if (!dependencies.ok || !dependencies.result) {
              throw new Error(dependencies.message);
            }
            return dependencies.result;
          }, true);
        } finally {
          listener.dispose();
        }
      });
      if (cancelled) {
        return;
      }
      if (!result.ok || !result.result) {
        showWindowErrorMessage(result.message);
        return;
      }
      const content = createTableDependencyDiagram(result.result)
        + `\n\nConnection: ${JSON.stringify(setting.name)} (${setting.environment ?? "unspecified"})`
        + `\n\nCollected: ${new Date().toISOString()}`;
      await commands.executeCommand(CREATE_NEW_NOTEBOOK, [
        new NotebookCellData(NotebookCellKind.Markup, content, "markdown"),
      ]);
    } catch (error) {
      showWindowErrorMessage(error);
    }
  }));

  context.subscriptions.push(commands.registerCommand(MIGRATE_TO, async (resource?: DbSchema | DbTable) => {
    if (!resource && MigrationSettingsPanel.canReopen()) {
      await MigrationSettingsPanel.render(context.extensionUri); return;
    }
    const target = resource ?? dbResourceTreeView.selection[0] as DbSchema | DbTable | undefined;
    if (target && target.resourceType !== ResourceType.Schema && target.resourceType !== ResourceType.Table) {
      await window.showInformationMessage("Select a schema or table first."); return;
    }
    await MigrationSettingsPanel.render(context.extensionUri, target as DbSchema | DbTable | undefined);
  }));

  // ER diagram
  // Both commands accept either a table row (part-of-schema diagram seeded from that one
  // table's relations) or a schema row (whole-schema diagram, every table). Same shape as
  // CREATE_CFN_DIAGRAM's AwsDatabase/DbCfnStack dispatch above - the resource actually
  // right-clicked decides scope, not a boolean flag.
  commands.registerCommand(CREATE_ER_DIAGRAM, async (res: DbTable | DbSchema) => {
    try {
      let content: string;
      if (res.resourceType === ResourceType.Schema) {
        content = createErDiagram(createFullSchemaERDiagramParams(res as DbSchema));
      } else {
        const tableRes = res as DbTable;
        const { conName, schemaName } = tableRes.meta;
        const dbs = stateStorage.getResourceByName(conName);
        let schema: DbSchema | undefined = undefined;
        if (dbs && dbs[0] instanceof RdsDatabase) {
          schema = (dbs[0] as RdsDatabase).getSchema({ name: schemaName });
        }
        content = createErDiagram(createSimpleERDiagramParams(schema, tableRes));
      }
      const cell = new NotebookCellData(NotebookCellKind.Markup, content, "markdown");
      commands.executeCommand(CREATE_NEW_NOTEBOOK, [cell]);
    } catch (e) {
      showWindowErrorMessage(e);
    }
  });
  commands.registerCommand(CREATE_ER_DIAGRAM_WITH_SETTINGS, async (res: DbTable | DbSchema) => {
    try {
      if (res.resourceType === ResourceType.Schema) {
        const schemaRes = res as DbSchema;
        ERDiagramSettingsPanel.render(context.extensionUri, {
          title: schemaRes.comment || schemaRes.name,
          tables: schemaRes.children,
          selectedTableNames: schemaRes.children.map((it) => it.name),
        });
      } else {
        const tableRes = res as DbTable;
        const { conName, schemaName } = tableRes.meta;
        const rdb = stateStorage.getFirstRdsDatabaseByName(conName);
        const schema = rdb?.getSchema({ name: schemaName });
        ERDiagramSettingsPanel.render(context.extensionUri, {
          title: tableRes.comment || tableRes.name,
          tables: schema?.children ?? [],
          selectedTableNames: [tableRes.name],
        });
      }
    } catch (e) {
      showWindowErrorMessage(e);
    }
  });
  commands.registerCommand(WRITE_ER_DIAGRAM_TO_CLIPBOARD, async (tableRes: DbTable) => {
    try {
      const { conName, schemaName } = tableRes.meta;
      const rdb = stateStorage.getFirstRdsDatabaseByName(conName);
      const schema = rdb?.getSchema({ name: schemaName });
      const params = createSimpleERDiagramParams(schema, tableRes);
      const content = createErDiagram(params);
      copyToClipboard(content);
    } catch (e) {
      showWindowErrorMessage(e);
    }
  });

  // scripts
  commands.registerCommand(CREATE_INSERT_SCRIPT_WITH_SETTINGS, async (tableRes: DbTable) => {
    try {
      const { conName, schemaName } = tableRes.meta;
      const rdb = stateStorage.getFirstRdsDatabaseByName(conName);
      const schema = rdb?.getSchema({ name: schemaName });
      if (!schema) {
        return;
      }
      let title = tableRes.comment ?? "";
      if (!title) {
        title = tableRes.name;
      }
      CreateInsertScriptSettingsPanel.render(context.extensionUri, schema.name, tableRes);
    } catch (e) {
      showWindowErrorMessage(e);
    }
  });
};

async function viewRows(stateStorage: StateStorage, tableRes: DbTable, limitMode: "top" | "last") {
  const { conName, schemaName } = tableRes.meta;
  const setting = await stateStorage.getConnectionSettingByName(conName);
  if (!setting) {
    return;
  }
  const { ok, message, result } = await workflow<RDSBaseDriver>(
    setting,
    async (driver) => {
      const schemaAndName: SchemaAndTableName = {
        schema: driver.isSchemaSpecificationSvailable() ? schemaName : undefined,
        table: tableRes.name,
      };

      let limitLastColumn: string | undefined = undefined;
      if (limitMode === "last") {
        limitLastColumn = resolveLastOrderByColumn(tableRes);
      }
      return await driver.viewRows({
        schemaAndName,
        limitMode,
        limit: 100,
        limitLastColumn,
      });
    },
    true
  );

  if (ok && result !== undefined) {
    const commandParam: MdhViewParams = {
      title: tableRes.name,
      list: [result],
    };
    commands.executeCommand(OPEN_MDH_VIEWER, commandParam);
  } else {
    showWindowErrorMessage(message);
  }
}

async function scanItems(stateStorage: StateStorage, tableRes: DbDynamoTable) {
  const { conName } = tableRes.meta;
  const setting = await stateStorage.getConnectionSettingByName(conName);
  if (!setting) {
    return;
  }

  const { ok, message, result } = await workflow<AwsDriver>(
    setting,
    async (driver) => {
      if (!driver.dynamoClient) {
        throw new Error("DynamoDB is not configured for this connection.");
      }
      return await driver.dynamoClient.scanItemsAtClient({
        TableName: tableRes.name,
        Limit: 100,
      });
    },
    true
  );

  if (ok && result !== undefined) {
    const commandParam: MdhViewParams = {
      title: tableRes.name,
      list: [result],
    };
    commands.executeCommand(OPEN_MDH_VIEWER, commandParam);
  } else {
    showWindowErrorMessage(message);
  }
}
