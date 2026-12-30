# Changelog

All notable changes to the "Database notebook" extension are documented in this file.

## [4.3.0] - 2026-12-30

### Added

- Added experimental table migration between saved MySQL, PostgreSQL, SQL Server, and Oracle connections, with SQLite supported as a source.
- Added column mapping, SQL export with selectable string-literal modes, and editable migration notebooks.
- Added table dependency diagrams in DB Explorer and dependency-aware table selection for ER diagrams and migrations.
- Added Oracle Data Pump export/import through the Dump database and Restore database panels, including execution inside Docker containers.

### Dependencies

- @l-v-yonsama/multi-platform-database-drivers: 3.3.0
- @l-v-yonsama/rdh: 2.0.0

## [4.2.0] - 2026-10-30

### Added

- Added gRPC connections to DB Explorer, with server reflection or local `.proto` definitions and inspection of services, methods, messages, and fields.
- Added the Invoke RPC panel and `rpc-json` notebook cells for unary, server-streaming, client-streaming, and bidirectional-streaming calls. Requests can include metadata, and responses can be inspected in the panel or notebook output.
- Added `rest-json` notebook cells for HTTP requests with JSON bodies, configurable headers and timeouts, and in-cell response views.
- Added shared-variable substitution in RPC cell request data and REST cell URLs, JSON bodies, and headers.
- Added RPC discovery and unary invocation through the AI tools, with support for creating RPC notebook cells.
- Added RPC and REST request and response details to notebook HTML reports.

### Changed

- Combined query and RPC entries in the Histories view. Stored RPC request data and metadata can be restored to the RPC panel or a notebook where the call type supports it.

### Dependencies

- @l-v-yonsama/multi-platform-database-drivers: 3.2.0
- @l-v-yonsama/rdh: 2.0.0

## [4.1.0] - 2026-10-15

### Added
- Added comparison of two SQL logs, with an Excel report showing SQL differences, WHERE clause comparison results, and links to the original log lines.

### Changed

- Improved log parsing diagnostics to show where field matching failed.

### Dependencies
- @l-v-yonsama/multi-platform-database-drivers: 3.1.0
- @l-v-yonsama/rdh: 2.0.0

## [4.0.0] - 2026-10-04

### Breaking Changes

- Removed business rule validation.

### Changed

- Updated `@l-v-yonsama/multi-platform-database-drivers` to 3.0.0 and `@l-v-yonsama/rdh` to 2.0.0.

## [3.0.0] - 2026-09-02

### Breaking Changes

- Removed the Chat2Query panel and the LM prompt creation panel. These features are no longer available in the extension.

### Added

- Added DynamoDB performance-tuning support, including query and scan diagnostics, index/access-path analysis, and capacity and throttling evidence.
- Added CloudWatch metrics dashboards and relational database dashboard views.
- Added a data-masking preview and findings viewer for AI-oriented workflows.
- Added PartiQL support in the DynamoDB query workflow, including projection handling, query history, and observed-read actions.

### Changed

- Updated `@l-v-yonsama/multi-platform-database-drivers` to 2.1.0 and `@l-v-yonsama/rdh` to 1.1.0.
- Expanded the Performance Tuning Guide with DynamoDB coverage; the guide is marked experimental.

## [2.0.2] - 2026-08-15

### Fixed

- Updated `@l-v-yonsama/multi-platform-database-drivers` to 2.0.1, which pins `sql.js` to the
  Marketplace-accepted 1.14.1 release after 1.14.2 was suspected of triggering a virus-scan false
  positive.
- Reduced the packaged `sql.js` distribution to the two runtime files used by the SQLite driver.

## [2.0.1] - 2026-08-15

### Fixed

- Excluded unused nested ZIP archives bundled with `sql.js` from the VSIX package to avoid a
  Marketplace virus-scan false positive.
- Excluded local Claude settings from the published extension package.

## [2.0.0] - 2026-08-15

### Breaking Changes

- Updated the extension to the major-version release of
  `@l-v-yonsama/multi-platform-database-drivers` 2.0.0 and migrated diagram generation to its new
  APIs. Integrations that depend on the previous driver API must be updated together with this
  release.
- Migrated the extension host to TypeScript 6 with NodeNext module resolution and the webview build
  to TypeScript 6 with Bundler module resolution.

### Added

- ER diagram settings now support selecting multiple tables and configuring the generated diagram
  in one operation.
- Shell notebook cells can now use variables shared by other notebook cells.
- Added configurable automatic expansion of scanned resources in the resource tree.
- Expanded the getting-started experience with a SQLite demo, environment information, and a
  rewritten README walkthrough.

### Changed

- Replaced local tarball references with the published `@l-v-yonsama/rdh` 1.0.0 and
  `@l-v-yonsama/multi-platform-database-drivers` 2.0.0 packages in both the extension host and
  webview projects.
- Split the notebook controller, HTML generators, chart utilities, and Excel workbook generation
  into smaller responsibility-focused modules to improve maintainability.
- Added an ESLint baseline for the Vue webview and aligned import/type-property naming rules with
  the TypeScript 6 module model.

### Fixed

- Removed import cycles introduced while splitting chart and HTML generation modules.
- Suppressed obsolete Sass API warnings and adjusted the webview chunk-size warning threshold for
  the current production bundle.

## [1.5.1] - 2026-08-12

### Changed

- ER diagram generation moved from this extension into `@l-v-yonsama/multi-platform-database-drivers`
  (its public API now covers both the Mermaid and draw.io output this extension already exposed);
  callers within this extension were switched over accordingly.
- CloudFormation and ER draw.io generation now use automatic layout
  ([ELK](https://www.npmjs.com/package/elkjs)) instead of a fixed grid/staircase layout, reducing
  overlapping nodes and crossing connectors on larger diagrams. Generation is now asynchronous and
  can take noticeably longer for a large diagram; if layout does not finish in time it falls back
  to a simpler grid placement automatically, with every resource and relationship still shown. See
  the [CloudFormation diagram guide](/docs/examples/cloudFormationDiagram.md)'s updated section 6.2
  for the user-facing summary.
- The CloudFormation diagram mode formerly named `MultiAzDeploymentDataPaths` in this extension's
  own UI/docs is now consistently named `MultiAzDeploymentTrafficPathsAndProtection`, matching the
  name `db-drivers` already used - this extension's code and docs had not been updated to follow
  that rename until now. The mode's behavior is unchanged.

## [1.5.0] - 2026-08-10

### Added

- CloudFormation diagram generation: a new settings panel generates a draw.io architecture diagram from a CloudFormation template/stack, with viewpoint controls including a new "MultiAzDeploymentDataPaths" mode. See [CloudFormation diagram guide](/docs/examples/cloudFormationDiagram.md).
- Drawio-based ER diagram generation, selectable as an output format in ER Diagram Settings alongside the existing options.
- SSM Parameter Store and Secrets Manager resource scanning in the resource tree. Scans list metadata only (name/type/rotation status) and never fetch the actual value; a dedicated "Copy real value" action (Scan Panel button and tree context menu) does a single on-demand fetch and writes straight to the clipboard, and no AI-facing tool can retrieve a real value. SQS queues that are a DLQ target are now flagged with a distinct icon.
- AWS session token support for Explicit-in-property AWS connections, stored via SecretStorage like password/clientSecret. SQS and SES, previously unreachable from the UI despite full driver support, are now selectable service types.
- MCP server setup support for Codex (OpenAI's CLI-based coding agent), alongside the existing Claude Code/Claude Desktop/Cursor setup flows. See updated [MCP Server Usage Guide](/docs/examples/mcpServerUsageGuide.md).

### Changed

- Connection settings form: AWS connections now filter scanned resources by resource name instead of the previous group/bucket filters.
- `@l-v-yonsama/multi-platform-database-drivers` dependency updated to the published `^1.3.0` (previously a local tarball reference).

### Fixed

- Connection settings form now re-fetches the saved connection (with decrypted secrets) after save instead of reusing the just-submitted, now-stripped payload, so password/clientSecret/sessionToken show masked instead of blank.
- Text input fields' max length raised from 128 to 4096 characters, since AWS session tokens routinely exceed 128 characters and were being silently truncated.

## [1.4.0] - 2026-08-04

### Added

- TypeScript notebook cells. They run on the same Node.js kernel as JavaScript cells (the cell is transpiled via the TypeScript compiler before running), so they get the same shared variables, database driver access, and completion/hover/signature-help support. Syntax errors are caught before execution and reported without starting Node; type errors are not checked (transpile-only, no semantic type-checking).
- Shell/batch script notebook cells (`shellscript`: bash/sh/zsh, `bat`: Windows). Output is captured as plain stdout/stderr; status is determined by the process's real exit code (not by stderr presence, since many CLI tools write informational text to stderr on success). Configurable via new `shell.*` settings (`Shell path`, `Windows shell path`, `encoding`). `bat` (Windows `cmd.exe`) support is experimental -- its interpreter-selection logic is unit-tested, but end-to-end execution has not been verified on Windows.
- Redis command notebook cells (`redis`). Each cell is a single raw Redis command (e.g. `GET mykey`, `HGETALL myhash`) dispatched via ioredis's generic command call, so any Redis command works. Like SQL/Memcached cells, the reply comes back as a tabular (RDH) result instead of plain text -- a single `value` column for the general case, with `HGETALL` specially reshaped into a `field`/`value` table. Requires a Redis connection (`connectionName`). See [Database Notebook Redis/Memcached command cell examples](/docs/examples/databaseNotebookRedisAndMemcached.md).

## [1.2.0] - 2026-07-27

### Added

- Oracle Database support (Thin mode, via `oracledb` -- no Oracle Instant Client required), covering notebook SQL cells, the DB Explorer schema tree (including DDL export via `DBMS_METADATA.GET_DDL`), and the existing AI tools/MCP server. Scoped to DQL/DML; PL/SQL blocks and stored procedure/package calls are not supported.

### Changed

- Connection settings form's command buttons are now sticky to the bottom of the panel, so they stay reachable while scrolling a long form.

### Fixed

- `#createDbNotebook`/`#editDbNotebook` tool descriptions now state that each SQL cell must contain exactly one statement and must never include `BEGIN`/`COMMIT`/`ROLLBACK`, since every cell runs on its own independent, auto-committing connection. Previously the AI would sometimes pack multiple statements plus a trailing `COMMIT` into one cell, which fails when the cell runs.
- Tools view's "Kill session" button now recognizes Oracle's SID column, not just MySQL/SQL Server's `session_id` and Postgres's `pid`.
- Tools view now clears its previous contents even when the connection setting can't be found, instead of leaving stale data displayed.

## [1.1.0] - 2026-07-25

### Added

- Standalone MCP server, reachable from external MCP clients (Claude Code, Claude Desktop, Cursor, etc.), exposing the same connection/schema/query tools as the Copilot Chat Language Model Tools. Start/stop it and inspect its connection info/token from the new "MCP Server" view in the activity bar. See [MCP Server Usage Guide](/docs/examples/mcpServerUsageGuide.md).
- `mcpServer.autoStart` and `mcpServer.port` settings to control whether the MCP server starts automatically and which port it listens on.
- `runDbQuery`/the `#runDbQuery` tool can now run PartiQL statements against AWS connections configured for DynamoDB, in addition to SQL statements against SQL connections.

## [1.0.2] - 2026-07-23

### Added

- Documented the multi-language flow (SQL → JavaScript → Markdown) with variable sharing between cells, including passing a SQL cell's result set into a later JavaScript cell. See [Database Notebook file examples](/docs/examples/databaseNotebook.md#3-multi-language-flow-sql--javascript--markdown).

### Changed

- Expanded the README to describe mixing SQL, JavaScript, and Markdown cells in a single notebook file with shared variables.

### Fixed

- Default database type in the connection setting form now defaults to MySQL.

## [1.0.1] - 2026-07-21

### Added

- `#createDbNotebook` and `#editDbNotebook` AI tools for GitHub Copilot Chat (Agent mode), letting the AI create and edit `.dbn` notebook files directly.

### Changed

- Expanded `docs/examples/lmToolsUsageGuide.md` with the new notebook-authoring tools and an AI tools flow demo.

## [1.0.0] - 2026-07-19

### Added

- AI tools for GitHub Copilot Chat (Agent mode): `#listDbConnections`, `#testDbConnection`, `#getDbSchema`, `#runDbQuery`, `#runDbTransaction`, `#scanDbResource`.
- Per-connection "Allow AI tools" opt-in flag -- connections are invisible to AI tools until explicitly enabled.

## [0.12.1] - 2026-07-14

### Added

- SQL Server: AAD Access Token (Interactive) authentication support.

## [0.11.6] - 2026-07-10

### Changed

- Upgraded syntax highlighting to Prism.js.

## [0.11.4] - 2026-07-09

### Added

- Unit tests with Vitest and a CI workflow.

---

Earlier release notes were not tracked; see `git log` for the full history prior to 0.11.4.
