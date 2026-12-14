import * as path from "path";
export const mediaDir = path.join(__filename, "..", "..", "media");

export const EXTENSION_NAME = "database-notebook";

//---------------------------------------------------
// VIEWIDS
//---------------------------------------------------
export const CONNECTION_SETTING_FORM_VIEWID = `${EXTENSION_NAME}.connectionForm`;
export const BOTTOM_MDH_VIEWID = `${EXTENSION_NAME}.view.bottom.mdh`;
export const BOTTOM_DIFF_MDH_VIEWID = `${EXTENSION_NAME}.view.bottom.diff-mdh`;
export const BOTTOM_CHARTS_VIEWID = `${EXTENSION_NAME}.view.bottom.charts`;
export const BOTTOM_COUNT_FOR_ALL_TABLES_VIEWID = `${EXTENSION_NAME}.view.bottom.count-for-all-tables`;
export const BOTTOM_TOOLS_VIEWID = `${EXTENSION_NAME}.view.bottom.tools`;
export const BOTTOM_TOPIC_PAYLOADS_VIEWID = `${EXTENSION_NAME}.view.bottom.subscription-payloads`;
export const BOTTOM_LOG_PARSE_RESULT_VIEWID = `${EXTENSION_NAME}.view.bottom.log-parse-result`;

//---------------------------------------------------
// RESOURCE TREE
//---------------------------------------------------
export const CONNECT = `${EXTENSION_NAME}.connect`;
export const DISCONNECT = `${EXTENSION_NAME}.disconnect`;
export const SUBSCRIBE = `${EXTENSION_NAME}.subscribe`;
export const UNSUBSCRIBE = `${EXTENSION_NAME}.unsubscribe`;
export const ADD_SUBSCRIPTION = `${EXTENSION_NAME}.add-subscription`;
export const EDIT_SUBSCRIPTION = `${EXTENSION_NAME}.edit-subscription`;
export const REMOVE_SUBSCRIPTION = `${EXTENSION_NAME}.remove-subscription`;

export const REFRESH_RESOURCES = `${EXTENSION_NAME}.refresh-resources`;
export const LOAD_DB_SCHEMA = `${EXTENSION_NAME}.load-database-schema`;
export const QUICK_OPEN_RESOURCE = `${EXTENSION_NAME}.quick-open-resource`;
export const SHOW_RESOURCE_FAVORITES = `${EXTENSION_NAME}.show-resource-favorites`;
export const ADD_RESOURCE_FAVORITE = `${EXTENSION_NAME}.add-resource-favorite`;
export const REMOVE_RESOURCE_FAVORITE = `${EXTENSION_NAME}.remove-resource-favorite`;
export const OPEN_DB_NOTEBOOK = `${EXTENSION_NAME}.open-db-notebook`;
export const SPECIFY_DEFAULT_CON_FOR_SQL_CELL = `${EXTENSION_NAME}.specify-default-connection-for-sql-cell`;
export const CLEAR_DEFAULT_CON_FOR_SQL_CELL = `${EXTENSION_NAME}.clear-default-connection-for-sql-cell`;
export const GET_LOCKS = `${EXTENSION_NAME}.get-locks`;
export const GET_SESSIONS = `${EXTENSION_NAME}.get-sessions`;
export const SHOW_QUERY_STATISTICS = `${EXTENSION_NAME}.show-query-statistics`;
export const SHOW_CLOUDWATCH_METRICS = `${EXTENSION_NAME}.show-cloudwatch-metrics`;
export const SHOW_CLOUDWATCH_METRICS_OVERVIEW = `${EXTENSION_NAME}.show-cloudwatch-metrics-overview`;
export const SHOW_RDB_DASHBOARD = `${EXTENSION_NAME}.show-rdb-dashboard`;
export const COUNT_FOR_ALL_TABLES = `${EXTENSION_NAME}.count-for-all-tables`;
export const VIEW_DATA = `${EXTENSION_NAME}.view-data`;
export const VIEW_TOP_ROWS = `${EXTENSION_NAME}.view-top-rows`;
export const VIEW_LAST_ROWS = `${EXTENSION_NAME}.view-last-rows`;
export const SCAN_ITEMS = `${EXTENSION_NAME}.scan-items`;
export const FLUSH_DB = `${EXTENSION_NAME}.flush-db`;
export const CREATE_CONNECTION_SETTING = `${EXTENSION_NAME}.create-connection-setting`;
export const SHOW_CONNECTION_SETTING = `${EXTENSION_NAME}.show-connection-setting`;
export const EDIT_CONNECTION_SETTING = `${EXTENSION_NAME}.edit-connection-setting`;
export const DUPLICATE_CONNECTION_SETTING = `${EXTENSION_NAME}.duplicate-connection-setting`;
export const DELETE_CONNECTION_SETTING = `${EXTENSION_NAME}.delete-connection-setting`;

export const SHOW_SCAN_PANEL = `${EXTENSION_NAME}.show-scan-panel`;
export const SHOW_DYNAMO_QUERY_PANEL = `${EXTENSION_NAME}.show-dynamo-query-panel`;
export const COPY_AWS_SECRET_VALUE = `${EXTENSION_NAME}.copy-aws-secret-value`;
export const SHOW_PUBLISH_EDITOR_PANEL = `${EXTENSION_NAME}.show-publish-editor-panel`;
export const SHOW_RPC_INVOKE_PANEL = `${EXTENSION_NAME}.show-rpc-invoke-panel`;
export const SHOW_METADATA_RDH = `${EXTENSION_NAME}.show-metadata-rdh`;
export const SHOW_RESOURCE_PROPERTIES = `${EXTENSION_NAME}.show-resource-properties`;
export const CREATE_ER_DIAGRAM = `${EXTENSION_NAME}.create-er-diagram`;
export const CREATE_ER_DIAGRAM_WITH_SETTINGS = `${EXTENSION_NAME}.create-er-diagram-with-settings`;
export const SHOW_TABLE_DEPENDENCIES = `${EXTENSION_NAME}.show-table-dependencies`;
export const MIGRATE_TO = `${EXTENSION_NAME}.migrate-to`;
export const DUMP_DATABASE = `${EXTENSION_NAME}.dump-database`;
export const RESTORE_DATABASE = `${EXTENSION_NAME}.restore-database`;
export const WRITE_ER_DIAGRAM_TO_CLIPBOARD = `${EXTENSION_NAME}.write-er-diagram-to-clipboard`;
export const CREATE_CFN_DIAGRAM = `${EXTENSION_NAME}.create-cfn-diagram`;

export const CREATE_INSERT_SCRIPT_WITH_SETTINGS = `${EXTENSION_NAME}.create-insert-script-with-settings`;

export const COPY_RESOURCE_NAME = `${EXTENSION_NAME}.copy-resource-name`;
export const COPY_QUALIFIED_TABLE_NAME = `${EXTENSION_NAME}.copy-qualified-table-name`;
export const OPEN_TABLE_SELECT_NOTEBOOK = `${EXTENSION_NAME}.open-table-select-notebook`;
export const COPY_COLUMN_NAMES = `${EXTENSION_NAME}.copy-column-names`;

//---------------------------------------------------
// QUERY HISTORIES TREE
//---------------------------------------------------
export const QUERY_HISTORY_LABEL_MAX_LENGTH = 70;
export const REFRESH_QUERY_HISTORIES = `${EXTENSION_NAME}.refresh-query-histories`;
export const DELETE_ALL_QUERY_HISTORY = `${EXTENSION_NAME}.delete-all-query-histories`;
export const DELETE_ALL_HISTORIES = `${EXTENSION_NAME}.delete-all-histories`;
export const EXECUTE_QUERY_HISTORY = `${EXTENSION_NAME}.histories.execute`;
export const OPEN_DYNAMO_QUERY_PANEL_FROM_HISTORY = `${EXTENSION_NAME}.histories.openDynamoQueryPanel`;
export const START_PERFORMANCE_TUNING_FROM_HISTORY = `${EXTENSION_NAME}.histories.startPerformanceTuning`;
export const DELETE_QUERY_HISTORY = `${EXTENSION_NAME}.histories.delete`;
export const RESET_QUERY_HISTORY_PERFORMANCE = `${EXTENSION_NAME}.histories.resetPerformance`;
export const OPEN_QUERY_HISTORIES_AS_NOTEBOOK = `${EXTENSION_NAME}.histories.openAsNotebook`;
export const APPEND_QUERY_HISTORIES_TO_ACTIVE_NOTEBOOK = `${EXTENSION_NAME}.histories.appendToActiveNotebook`;
export const FILTER_QUERY_HISTORIES_BY_CONNECTION = `${EXTENSION_NAME}.histories.filterByConnection`;
export const CLEAR_QUERY_HISTORIES_CONNECTION_FILTER = `${EXTENSION_NAME}.histories.clearConnectionFilter`;
export const FOCUS_QUERY_HISTORIES_FILTER = `${EXTENSION_NAME}.histories.focusFilter`;
export const SORT_QUERY_HISTORIES_BY_DURATION = `${EXTENSION_NAME}.histories.sortByDuration`;
export const SORT_QUERY_HISTORIES_BY_RECENT = `${EXTENSION_NAME}.histories.sortByRecent`;
export const HISTORY_VIEW_ID = `${EXTENSION_NAME}-histories`;
export const REFRESH_RPC_HISTORIES = `${EXTENSION_NAME}.refresh-rpc-histories`;
export const DELETE_RPC_HISTORY = `${EXTENSION_NAME}.rpc-histories.delete`;
export const DELETE_ALL_RPC_HISTORY = `${EXTENSION_NAME}.delete-all-rpc-histories`;
export const OPEN_RPC_HISTORY_IN_INVOKE_PANEL = `${EXTENSION_NAME}.rpc-histories.openInInvokePanel`;
export const OPEN_RPC_HISTORY_AS_NOTEBOOK = `${EXTENSION_NAME}.rpc-histories.openAsNotebook`;
export const APPEND_RPC_HISTORY_TO_ACTIVE_NOTEBOOK = `${EXTENSION_NAME}.rpc-histories.appendToActiveNotebook`;
export const EXECUTE_RPC_HISTORY = `${EXTENSION_NAME}.rpc-histories.execute`;

//---------------------------------------------------
// OPEN VIEWERS
//---------------------------------------------------
export const SHOW_CSV = `${EXTENSION_NAME}.show-csv-file`;
export const SHOW_LOG = `${EXTENSION_NAME}.show-log-file`;
export const COMPARE_SQL_LOGS = `${EXTENSION_NAME}.compare-sql-logs`;
export const SHOW_HAR = `${EXTENSION_NAME}.show-har-file`;
export const OPEN_MDH_VIEWER = `${EXTENSION_NAME}.open-mdh-viewer`;
export const OPEN_DIFF_MDH_VIEWER = `${EXTENSION_NAME}.open-diff-mdh-viewer`;
export const OPEN_CHARTS_VIEWER = `${EXTENSION_NAME}.open-diff-charts`;
export const OPEN_COUNT_FOR_ALL_TABLES_VIEWER = `${EXTENSION_NAME}.open-count-for-all-tables-viewer`;
export const OPEN_TOOLS_VIEWER = `${EXTENSION_NAME}.open-tools-viewer`;
export const OPEN_SUBSCRIPTION_PAYLOADS_VIEWER = `${EXTENSION_NAME}.open-subscription-payloads-viewer`;
export const SET_SUBSCRIPTION_PAYLOADS_VIEWER = `${EXTENSION_NAME}.set-subscription-payloads-viewer`;
export const CLOSE_SUBSCRIPTION_PAYLOADS_VIEWER = `${EXTENSION_NAME}.close-subscription-payloads-viewer`;
export const UPDATE_SUBSCRIPTION_RES_AT_PAYLOADS_VIEWER = `${EXTENSION_NAME}.update-subscription-res-at-payloads-viewer`;
export const OPEN_LOG_PARSE_RESULT_VIEWER = `${EXTENSION_NAME}.open-log-parse-result-viewer`;

//---------------------------------------------------
// LOG
//---------------------------------------------------
export const OPEN_OUTPUT_CHANNEL = `${EXTENSION_NAME}.open-output-channel`;
export const SHOW_GETTING_STARTED = `${EXTENSION_NAME}.show-getting-started`;

//---------------------------------------------------
// NOTE BOOK
//---------------------------------------------------
export const CREATE_NEW_NOTEBOOK = `${EXTENSION_NAME}.create-blank-notebook`;
export const ADD_RPC_NOTEBOOK_CELL = `${EXTENSION_NAME}.add-rpc-notebook-cell`;
export const ADD_RPC_NOTEBOOK_CELL_FROM_RESOURCE = `${EXTENSION_NAME}.add-rpc-notebook-cell-from-resource`;
export const CELL_SELECT_RPC_METHOD = `${EXTENSION_NAME}.cell.select-rpc-method`;
export const CELL_SHOW_RPC_INVOKE_SETTINGS = `${EXTENSION_NAME}.cell.show-rpc-invoke-settings`;
export const CELL_SELECT_REST_METHOD = `${EXTENSION_NAME}.cell.select-rest-method`;
export const CELL_EDIT_REST_URL = `${EXTENSION_NAME}.cell.edit-rest-url`;
export const CELL_SHOW_REST_SETTINGS = `${EXTENSION_NAME}.cell.show-rest-settings`;
export const CREATE_NOTEBOOK_FROM_SQL = `${EXTENSION_NAME}.create-dbn-from-sql`;
export const CREATE_SQLITE_DEMO = `${EXTENSION_NAME}.create-sqlite-demo`;
export const RESET_SQLITE_DEMO = `${EXTENSION_NAME}.reset-sqlite-demo`;
export const NOTEBOOK_TYPE = `${EXTENSION_NAME}-type`;
export const NOTEBOOK_REPORT_TYPE = `${EXTENSION_NAME}-report-type`;

// JS cell IntelliSense: URI scheme for the in-memory (prelude + cell body) document
// forwarded to the built-in TypeScript language service. Never written to disk.
export const JS_VIRTUAL_DOC_SCHEME = "db-notebook-virtual-js";

// NOTEBOOK TOOL-BAR COMMANDS
export const SHOW_NOTEBOOK_ALL_VARIABLES = `${EXTENSION_NAME}.toolbar.show-all-variables`;
export const SHOW_NOTEBOOK_ALL_RDH = `${EXTENSION_NAME}.toolbar.show-all-rdh`;
export const SHOW_REPORT_ALL_CHARTS = `${EXTENSION_NAME}.toolbar.show-report-all-charts`;
export const SPECIFY_CONNECTION_TO_ALL_CELLS = `${EXTENSION_NAME}.toolbar.specify-connection-all`;
export const SPECIFY_USING_DB_TO_ALL_CELLS = `${EXTENSION_NAME}.toolbar.specify-using-database-all`;
export const EXPORT_IN_HTML = `${EXTENSION_NAME}.toolbar.export-in-html`;

// NOTEBOOK CELL STATUS-BAR COMMANDS
export const CELL_MARK_CELL_AS_SKIP = `${EXTENSION_NAME}.cell.mark-cell-as-skip`;
export const CELL_SHOW_METADATA_SETTINGS = `${EXTENSION_NAME}.cell.show-metadata-setting`;
export const CELL_SPECIFY_CONNECTION_TO_USE = `${EXTENSION_NAME}.cell.specify-connection-to-use`;
export const CELL_SPECIFY_LOG_GROUP_TO_USE = `${EXTENSION_NAME}.cell.specify-log-group-to-use`;
export const CELL_SPECIFY_LOG_GROUP_START_TIME_OFFSET_TO_USE = `${EXTENSION_NAME}.cell.specify-log-group-starttime-offset-to-use`;
// A short, user-set label shown in the notebook's TOC/HTML report in place
// of a generic "json"+"Not executed" tag pair for a code cell whose content
// isn't self-describing (e.g. a raw JSON payload) - see performanceTuningAiNotebook.ts
// for the first consumer (its Full Context JSON / AI analysis JSON cells).
export const CELL_SPECIFY_LABEL = `${EXTENSION_NAME}.cell.specify-label`;
export const CELL_OPEN_MDH = `${EXTENSION_NAME}.cell.open-mdh`;
export const CELL_OPEN_REPORT_CHART = `${EXTENSION_NAME}.cell.open-report-chart`;
export const CELL_OPEN_HTTP_RESPONSE = `${EXTENSION_NAME}.cell.open-http-response`;
export const CELL_MARK_CELL_AS_PRE_EXECUTION = `${EXTENSION_NAME}.cell.mark-cell-as-pre-execution`;

export const CELL_MARK_CELL_AS_MQTT = `${EXTENSION_NAME}.cell.mark-cell-as-mqtt`;
export const CELL_SPECIFY_MQTT_QOS_TO_USE = `${EXTENSION_NAME}.cell.specify-mqtt-qos-to-use`;
export const CELL_SPECIFY_MQTT_TOPIC_TO_USE = `${EXTENSION_NAME}.cell.specify-mqtt-subscription-to-use`;
export const CELL_SPECIFY_MQTT_RETAIN_TO_USE = `${EXTENSION_NAME}.cell.specify-mqtt-retain-to-use`;
export const CELL_SPECIFY_MQTT_EXPAND_JSON_COLUMN = `${EXTENSION_NAME}.cell.specify-mqtt-expand-json-column`;

// NOTEBOOK CELL EXECUTE
export const CELL_EXECUTE_QUERY = `${EXTENSION_NAME}.cell-execute-query`;
export const CELL_EXECUTE_EXPLAIN = `${EXTENSION_NAME}.cell-execute-explain`;
export const CELL_EXECUTE_EXPLAIN_ANALYZE = `${EXTENSION_NAME}.cell-execute-explain-analyze`;

// NOTEBOOK CELL TITLE (CELL TOOLBAR-ACTION)
export const CELL_TOOLBAR_PERFORMANCE_TUNING = `${EXTENSION_NAME}.cell-toolbar-performance-tuning`;
export const CELL_TOOLBAR_FORMAT = `${EXTENSION_NAME}.cell-toolbar-format`;
export const CELL_TOOLBAR_DUPLICATE_WITH_METADATA = `${EXTENSION_NAME}.cell-toolbar-duplicate-with-metadata`;

//---------------------------------------------------

//---------------------------------------------------
// CODE RESOLVER EDITOR
//---------------------------------------------------
export const CREATE_CODE_RESOLVER = `${EXTENSION_NAME}.create-blank-code-resolver`;
export const CODE_RESOLVER_TYPE = `${EXTENSION_NAME}.codeResolverEditor`;

//---------------------------------------------------
// TOOL ACTIVITY TREE (LM Tools / MCP Server)
//---------------------------------------------------
// Deliberately not added to package.json's `contributes.commands` -- invoked only via
// TreeItem.command, same as OPEN_OUTPUT_CHANNEL above.
export const SHOW_INVOCATION_LOG = `${EXTENSION_NAME}.tool-activity.show-invocation-log`;
export const CLEAR_TOOL_ACTIVITY_HISTORY = `${EXTENSION_NAME}.tool-activity.clear-history`;
