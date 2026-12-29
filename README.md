# Database Notebook

[日本語](README.ja.md)

![logo](./media/logo128.png)

Database Notebook brings SQL, RPC requests, JavaScript/TypeScript, Markdown, and execution results together in one notebook file, so you can turn ad-hoc investigations across databases, logs, and cloud resources into something you can save, share, and re-run.

## What it's for

- **Investigate incidents across databases, logs, and cloud resources** — Query production and staging databases, inspect CloudWatch logs, and scan AWS resources (S3, SQS, DynamoDB, Secrets Manager, SSM) — all from the same notebook, so the whole investigation stays in one reusable file.
- **Keep SQL, JavaScript, Markdown, and results in one reusable file** — Mix SQL, JavaScript/TypeScript, shell, and Markdown cells with variables shared between them, then export the results as HTML or Excel. See [Database Notebook file examples](/docs/examples/databaseNotebook.md).
- **Call gRPC services from a panel or notebook** — Inspect service definitions, invoke unary or streaming methods, save requests as RPC JSON cells, and export the results as HTML. See the [RPC usage guide](/docs/examples/databaseNotebookRPC.md).
- **Migrate tables across connections (Experimental)** — Copy table definitions and rows, map columns, export SQL, or generate an editable migration notebook. See [Migrate tables with Database Notebook](/docs/examples/tableMigration.md).
- **Diagnose and improve slow SQL (Experimental)** — Collect execution plans, table statistics, indexes, and physical-health signals together, then use the evidence to investigate bottlenecks — and compare a saved report from before your change against the current one to see exactly what moved. See the [Performance Tuning Guide](/docs/examples/performanceTuning.md).
- **Reuse your saved connections from GitHub Copilot Chat / MCP clients** — The same connections you set up in the DB Explorer are available as AI tools in Copilot Chat (Agent mode), and via a standalone MCP server for other MCP clients (Claude Code, Claude Desktop, Cursor, ...). See [AI Tools Usage Guide](/docs/examples/lmToolsUsageGuide.md).

## Quickstart (3–5 min)

No external database needed — this uses a small local SQLite file.

1. Install the extension.
2. Open the Command Palette and run **`Database Notebook: Create SQLite Demo`**. This creates a small local SQLite database, a connection pointing at it, and a ready-to-run `.dbn` notebook.
3. Run the notebook with **Run All**.
4. The generated chart opens automatically in the bottom panel. To view the result tables, click **Open ResultSets** (table icon) in the notebook's top toolbar.
5. Save the result as an HTML or Excel file from the **ResultSets** panel's toolbar.
6. When you're ready, create your own connection from the DB Explorer side panel and point your notebooks at it.

## Supported databases & resources

MySQL, PostgreSQL, SQL Server, SQLite, Oracle, Redis, Memcached, AWS, Keycloak, Auth0, MQTT, gRPC

## Detailed features

- Mix SQL, JavaScript/TypeScript (Node.js), shell/batch script, Redis/Memcached command, and Markdown cells in a single notebook file
  - Shell script cells (`shellscript`: bash/sh/zsh) run and capture stdout/stderr like any other cell; Windows batch cells (`bat`) are also supported but experimental (not verified end-to-end on Windows)
  - Shell script and batch cells can read shared variables from preceding cells as `DB_NOTEBOOK_VAR_<name>` environment variables (`$DB_NOTEBOOK_VAR_name` / `%DB_NOTEBOOK_VAR_name%`): [Use shared variables in shellscript/bat cells](/docs/examples/databaseNotebookVariableSharing.md#7-use-shared-variables-in-shellscript--bat-cells)
  - Redis/Memcached command cells (`redis`/`memcached`) run one raw command per cell (e.g. `GET mykey`, `HGETALL myhash`) against a saved connection and return a tabular (RDH) result, the same as SQL cells, instead of plain text
  - Share variables between cells, including passing a SQL cell's result set into a later JavaScript cell for further processing
  - See a full SQL → JavaScript → Markdown walkthrough: [Database Notebook file examples](/docs/examples/databaseNotebook.md#3-multi-language-flow-sql--javascript--markdown)
  - See Redis/Memcached command cell examples: [Database Notebook Redis/Memcached command cell examples](/docs/examples/databaseNotebookRedisAndMemcached.md)
- Access databases through Notebooks, Sidebars, and panel UIs
- **Dashboards (Experimental)**
  - Inspect live database statistics for MySQL, PostgreSQL, SQL Server, SQLite, and Oracle, or CloudWatch metrics for supported AWS resources, directly from the DB Explorer.
  - Start/stop database sampling, refresh CloudWatch metrics, switch dashboard views, and export the collected snapshot to a read-only `.dbnr` report.
  - This feature is experimental: available panels and metrics depend on the database version, permissions, endpoint, and AWS metric configuration, and the UI/report format may change.
  - [Dashboard Guide](/docs/examples/dashboard.md)
- Execute SQL mode
  - Execute query (Default)
  - Execute explain plan (Generates a query plan).
  - Execute explain analyze (Displays actual execution time and statistics)
- Query and RPC history management in one Histories view
- Variable sharing between notebook cells
  - See practical SQL examples using shared variables (LIKE, IN, exact match):
    [Variable sharing – LIKE and IN examples](/docs/examples/databaseNotebookVariableSharing.md)
- Generate ER diagrams in [mermaid format](https://mermaid.js.org/syntax/entityRelationshipDiagram.html) or as an editable draw.io diagram
- Generate Mermaid or editable draw.io diagrams from CloudFormation stacks
  - [CloudFormation Diagram Guide](/docs/examples/cloudFormationDiagram.md)
- Count all tables in the schema
- Provide IntelliSense with database resource names and comments
- Intuitive visualization of result sets
  - Difference display using comparison key (Primary or Unique key)
  - Label display using code label resolver
  - Verify result sets comply with a rule.
  - Output in Excel file format
  - Generate descriptive statistics
  - Support graphs
- Create and execute SQL statements to undo changes
- Export notebook as an HTML file
- File preview
  - CSV file preview
  - Har file preview
- MQTT Client
  - Intuitive publish/subscribe interface
  - Query subscribed payloads using SQLite directly from the notebook
- Parse SQL log

### Screenshots

- Setup connection settings, access to Mysql through the Side-panel

  - ![](https://raw.githubusercontent.com/l-v-yonsama/db-notebook/main/docs/images/01_setup.gif)

- Access to Mysql through the Notebook ( `Create a new blank Database Notebook` )

  - ![](https://raw.githubusercontent.com/l-v-yonsama/db-notebook/main/docs/images/02_notebook.gif)

- Variable sharing between notebook cells

  - ![](https://raw.githubusercontent.com/l-v-yonsama/db-notebook/main/docs/images/03_variable_sharing.gif)

- Export notebook as an HTML file

  - ![](https://raw.githubusercontent.com/l-v-yonsama/db-notebook/main/docs/images/16_html_report.gif)

- ER diagram creation

  - ![](https://raw.githubusercontent.com/l-v-yonsama/db-notebook/main/docs/images/04_er_diagram.gif)

- Execute SQL mode

  - Execute query (Default)
  - Execute explain plan (Generates a query plan).
  - Execute explain analyze (Displays actual
  - ![](https://raw.githubusercontent.com/l-v-yonsama/db-notebook/main/docs/images/13_sql_mode.gif)

- Format SQL statement

  - ![](https://raw.githubusercontent.com/l-v-yonsama/db-notebook/main/docs/images/12_format.gif)

- Count all tables in the schema

  - ![](https://raw.githubusercontent.com/l-v-yonsama/db-notebook/main/docs/images/15_count_for_all_tables.gif)

- Create DB Notebook from an sql file

  - ![](https://raw.githubusercontent.com/l-v-yonsama/db-notebook/main/docs/images/17_sql_to_dbn.gif)

- Access to Aws( DynamoDB ) through the Notebook

  - On the DB Notebook, specify the number of counts in the LIMIT clause
  - ![](./docs/images/18_dynamoDB.png)

- MQTT Client
  - ![](https://raw.githubusercontent.com/l-v-yonsama/db-notebook/main/docs/images/21_mqtt.gif)
  - [Database Notebook file MQTT examples](/docs/examples/databaseNotebookMQTT.md)

<details>

<summary>Screenshots ( Intuitive visualization of result sets ) ( Click here )</summary>

<div>

#### Difference display using comparison key (Primary or Unique key)

- Create and execute SQL statements to undo changes

- ![](https://raw.githubusercontent.com/l-v-yonsama/db-notebook/main/docs/images/05_diff.gif)

#### Label display using code label resolver ( `Create a new blank Code label resolver` )

- ![](https://raw.githubusercontent.com/l-v-yonsama/db-notebook/main/docs/images/06_label_display.gif)

#### Generate descriptive statistics

- ![](https://raw.githubusercontent.com/l-v-yonsama/db-notebook/main/docs/images/14_describe.gif)

</div>

</details>

<details>

<summary>Screenshots ( Access to the Keycloak from the side panel ) ( Click here )</summary>

<div>

#### Access to the Keycloak from the side panel to display changes in user information.

- ![](https://raw.githubusercontent.com/l-v-yonsama/db-notebook/main/docs/images/08_keycloak.gif)

#### Expand and display JSON items in columns.

- ![](https://raw.githubusercontent.com/l-v-yonsama/db-notebook/main/docs/images/09_json_expansion.gif)

</div>

</details>

<details>

<summary>Screenshots ( File viewer ) ( Click here )</summary>

<div>

#### Csv file viewer

- After previewing the CSV file, descriptive statistics were displayed according to its content.

- ![](https://raw.githubusercontent.com/l-v-yonsama/db-notebook/main/docs/images/10_csv_viewer.gif)

#### Har file viewer

- ![](https://raw.githubusercontent.com/l-v-yonsama/db-notebook/main/docs/images/11_har_viewer.gif)

</div>

</details>

### SQL Log Parse and Comparison

The Log Parse feature analyzes application logs and extracts structured SQL execution data.
SQL Log Comparison compares SQL from two logs and exports an Excel report with differences and source lines.

- [Log Parser Usage Guide](/docs/examples/log_parser_usage_guide.md)
- [SQL Log Comparison Usage Guide](/docs/examples/sql_log_comparison_usage_guide.md)

## AI / MCP

- Use Database Notebook's connections as AI tools in GitHub Copilot Chat (Agent mode)
  - List/test connections, inspect schema, run queries & transactions, scan non-SQL resources (Redis, Memcache, MQTT, Keycloak, Auth0, AWS), and create/edit `.dbn` notebooks — all reusing the credentials you've already saved
  - [AI Tools Usage Guide](/docs/examples/lmToolsUsageGuide.md)
- Run a standalone MCP server so supported external MCP clients (Claude Code, Claude Desktop, Cursor, ...) can use the same connections outside VS Code
  - [MCP Server Usage Guide](/docs/examples/mcpServerUsageGuide.md)
  - The local MCP server has been verified with ChatGPT **Work** and Codex. ChatGPT's regular **Chat** mode does not expose these tools in the tested setup; see the usage guide for client-specific limitations.

## Reference & samples

- [Database Notebook file examples](/docs/examples/databaseNotebook.md)
- [Migrate tables with Database Notebook (Experimental)](/docs/examples/tableMigration.md)
- [Back up and restore a database](/docs/examples/databaseBackupRestore.md)
- [RPC usage guide](/docs/examples/databaseNotebookRPC.md)
- [Database Notebook file chart examples](/docs/examples/databaseNotebookChart.md)
- [Database Notebook file Javascript cell examples](/docs/examples/databaseNotebookJs.md)
- [Database Notebook file MQTT examples](/docs/examples/databaseNotebookMQTT.md)
- [Dashboard Guide (Experimental)](/docs/examples/dashboard.md)
- [Database Notebook file Variable sharing – SQL examples (LIKE / IN / exact match)](/docs/examples/databaseNotebookVariableSharing.md)
- [Performance Tuning Guide (Experimental)](/docs/examples/performanceTuning.md)
- [Log Parser Usage Guide](/docs/examples/log_parser_usage_guide.md)
- [SQL Log Comparison Usage Guide](/docs/examples/sql_log_comparison_usage_guide.md)
- [Connecting to SQL Server with Entra ID (Azure AD) authentication](/docs/examples/entraIdAuthentication.md)
- [Using Database Notebook's AI Tools from GitHub Copilot Chat](/docs/examples/lmToolsUsageGuide.md)
- [Using Database Notebook's AI Tools via a Standalone MCP Server](/docs/examples/mcpServerUsageGuide.md)

### Tips

1. Instead of using VS Code's built-in `Copy Cell` or `+ Code` / `Add Code Cell`, I recommend using `Duplicate Cell with Metadata`.
   This action copies not only the cell content, but also all associated metadata—such as database connection settings and ResultSet decoration options—so you can add a new cell without reconfiguring these settings.
   - ![](./docs/images/tips/00_duplicate_cell.png)
1. You can specify a default connection definition each time you add a new SQL cell to the notebook
   - ![](./docs/images/tips/01_default_connection.png)

## Keyboard shortcuts

You can open this editor by going to the menu under Code > Settings > Keyboard Shortcuts or by using the Preferences: Open Keyboard Shortcuts command (⌘K ⌘S).

| Command                   | Keybindings | When                                                                                              | Source            |
| :------------------------ | :---------: | :------------------------------------------------------------------------------------------------ | :---------------- |
| Mark cell as skip or not  | ctrl+alt+s  | notebookType == 'database-notebook-type' && notebookCellListFocused && notebookCellType == 'code' | Database notebook |
| Specify connection to use | ctrl+alt+c  | notebookType == 'database-notebook-type' && notebookCellListFocused && cellLangId == 'sql'        | Database notebook |
| Notebook: cell execution  | ctrl+enter  | -                                                                                                 | System (default)  |

## Requirements

- node.js >= 18

## Recommended Extensions

When you generate an ER diagram in Mermaid format (the alternative is an editable draw.io diagram), it's rendered inside a preview notebook.
It is recommended to use the "[Markdown Preview Mermaid Support](https://marketplace.visualstudio.com/items?itemName=bierner.markdown-mermaid)" extension together to visualize it.

## 🎁 Donate

<a href="https://www.buymeacoffee.com/lvyoshiokaI">
  <img src="https://cdn.buymeacoffee.com/buttons/default-orange.png" alt="Buy Me A Coffee" height="41" width="174">
</a>
