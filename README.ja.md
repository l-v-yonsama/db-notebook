# Database Notebook

[English](README.md)

![logo](./media/logo128.png)

Database Notebook は、SQL・RPC リクエスト・JavaScript/TypeScript・Markdown・実行結果を一つのNotebookファイルにまとめる VS Code 拡張機能です。DB・ログ・クラウドリソースを横断した場当たり的な調査を、保存・共有・再実行できる形に残せます。

## 何に役立つか

- **DB・ログ・クラウドリソースを横断した障害調査** — 本番/ステージング環境のDB、CloudWatchログ、AWSリソース(S3, SQS, DynamoDB, Secrets Manager, SSM)を同じNotebookから調査できます。調査全体が一つの再利用可能なファイルにまとまります。
- **SQL・JavaScript・Markdown・実行結果を一つのファイルで管理** — SQL・JavaScript/TypeScript・シェル・Markdownセルを混在させ、セル間で変数を共有できます。結果はHTMLまたはExcelとして出力可能です。詳細は [Database Notebook file examples](/docs/examples/databaseNotebook.md) を参照してください。
- **gRPC をパネルまたはノートブックから呼び出す** — サービス定義を確認し、unary・ストリーミングのメソッドを実行できます。リクエストは RPC JSON セルに保存でき、結果は HTML に出力できます。詳細は [RPC 利用ガイド](/docs/examples/databaseNotebookRPC.ja.md) を参照してください。
- **接続間でテーブルを移行（Experimental / 実験的機能）** — テーブル定義・データのコピー、列のマッピング、SQLのエクスポート、編集可能な移行用Notebookの生成に対応します。詳細は [Migrate tables with Database Notebook](/docs/examples/tableMigration.md) を参照してください。
- **遅いSQLの診断と改善（Experimental / 実験的機能）** — 実行計画、テーブル統計、インデックス、物理状態のシグナルをまとめて収集し、ボトルネック調査の根拠として利用できます。詳細は [Performance Tuning Guide](/docs/examples/performanceTuning.md) を参照してください。
- **保存済み接続を GitHub Copilot Chat / MCP クライアントから利用** — DB Explorerで設定した接続を、Copilot Chat(Agent mode)のAIツールとして、また外部のMCPクライアント(Claude Code, Claude Desktop, Cursor, ...)向けのスタンドアロンMCPサーバー経由でも利用できます。詳細は [AI Tools Usage Guide](/docs/examples/lmToolsUsageGuide.md) を参照してください。

## 3〜5分で試す Quickstart

外部データベースは不要です。ローカルの小さなSQLiteファイルだけで完結します。

1. 拡張機能をインストールします。
2. コマンドパレットから **`Database Notebook: Create SQLite Demo`** を実行します。小さなローカルSQLiteデータベース、それを指す接続設定、そしてすぐ実行できる `.dbn` Notebookが一括で作成されます。
3. Notebookを **Run All** で実行します。
4. 生成されたグラフが下部パネルに自動で開きます。結果テーブルを確認するには、Notebook上部のツールバーで **Open ResultSets**（表アイコン）をクリックします。
5. **ResultSets** パネルのツールバーから、結果をHTMLまたはExcelファイルとして保存します。
6. 準備ができたら、DB Explorerサイドパネルから自分の接続を作成し、Notebookをそちらに向けます。

## 対応データベース・リソース

MySQL, PostgreSQL, SQL Server, SQLite, Oracle, Redis, Memcached, AWS, Keycloak, Auth0, MQTT, gRPC

## 詳細機能

- SQL・JavaScript/TypeScript (Node.js)・シェル/バッチスクリプト・Redis/Memcachedコマンド・Markdownセルを一つのNotebookファイルに混在させられる
  - シェルスクリプトセル(`shellscript`: bash/sh/zsh)は他のセルと同様に実行され、stdout/stderrをキャプチャします。Windowsバッチセル(`bat`)にも対応していますが実験的機能です(Windows上でのエンドツーエンド検証は未実施)
  - シェルスクリプト・バッチセルは、直前のセルまでの共有変数を `DB_NOTEBOOK_VAR_<name>` という環境変数として読み取れます(`$DB_NOTEBOOK_VAR_name` / `%DB_NOTEBOOK_VAR_name%`): [Use shared variables in shellscript/bat cells](/docs/examples/databaseNotebookVariableSharing.md#7-use-shared-variables-in-shellscript--bat-cells)
  - Redis/Memcachedコマンドセル(`redis`/`memcached`)は、保存済み接続に対して1セルにつき1つの生コマンドを実行し(例: `GET mykey`, `HGETALL myhash`)、SQLセルと同様にテーブル形式(RDH)の結果を返します(プレーンテキストではありません)
  - セル間で変数を共有でき、SQLセルの結果セットを後続のJavaScriptセルに渡してさらに処理することも可能
  - SQL → JavaScript → Markdown の一連の流れの完全な例: [Database Notebook file examples](/docs/examples/databaseNotebook.md#3-multi-language-flow-sql--javascript--markdown)
  - Redis/Memcachedコマンドセルの例: [Database Notebook Redis/Memcached command cell examples](/docs/examples/databaseNotebookRedisAndMemcached.md)
- Notebook・サイドパネル・パネルUIからデータベースへアクセス
- **ダッシュボード（Experimental / 実験的機能）**
  - DB Explorerから、MySQL・PostgreSQL・SQL Server・SQLite・Oracleの稼働統計、または対応するAWSリソースのCloudWatchメトリクスを確認できます。
  - データベース計測の開始・停止、CloudWatchメトリクスの更新、表示の切り替え、収集済みスナップショットの読み取り専用`.dbnr`レポート出力に対応します。
  - 本機能は実験的です。表示できるパネル・メトリクスは、データベースのバージョン、権限、接続先、AWSメトリクス設定により異なり、UIやレポート形式は今後変更される可能性があります。
  - [ダッシュボード利用ガイド](/docs/examples/dashboard.ja.md)
- SQL実行モード
  - クエリ実行(デフォルト)
  - EXPLAINプラン実行(クエリプランを生成)
  - EXPLAIN ANALYZE実行(実際の実行時間と統計情報を表示)
- クエリ・RPC の履歴をまとめた Histories ビュー
- Notebookセル間の変数共有
  - 共有変数を使った実践的なSQLの例(LIKE, IN, 完全一致): [Variable sharing – LIKE and IN examples](/docs/examples/databaseNotebookVariableSharing.md)
- ER図を[mermaid形式](https://mermaid.js.org/syntax/entityRelationshipDiagram.html)、または編集可能なdraw.io形式で生成
- CloudFormationスタックからMermaidまたは編集可能なdraw.io形式の図を生成
  - [CloudFormation Diagram Guide](/docs/examples/cloudFormationDiagram.md)
- スキーマ内の全テーブルの件数をカウント
- データベースのリソース名・コメントによるIntelliSense
- 結果セットの直感的な可視化
  - 比較キー(主キーまたはユニークキー)を使った差分表示
  - コードラベルリゾルバーによるラベル表示
  - 結果セットがルールに準拠しているかを検証
  - Excelファイル形式での出力
  - 記述統計量の生成
  - グラフ表示
- 変更を取り消すSQL文の作成・実行
- Notebookのエクスポート(HTMLファイル)
- ファイルプレビュー
  - CSVファイルプレビュー
  - Harファイルプレビュー
- MQTTクライアント
  - 直感的なpublish/subscribeインターフェース
  - Notebookから直接、購読したペイロードをSQLiteでクエリ
- SQLログの解析

### スクリーンショット

- 接続設定のセットアップ、サイドパネル経由でのMySQLへのアクセス

  - ![](https://raw.githubusercontent.com/l-v-yonsama/db-notebook/main/docs/images/01_setup.gif)

- Notebook経由でのMySQLへのアクセス( `Create a new blank Database Notebook` )

  - ![](https://raw.githubusercontent.com/l-v-yonsama/db-notebook/main/docs/images/02_notebook.gif)

- Notebookセル間の変数共有

  - ![](https://raw.githubusercontent.com/l-v-yonsama/db-notebook/main/docs/images/03_variable_sharing.gif)

- Notebookのエクスポート(HTMLファイル)

  - ![](https://raw.githubusercontent.com/l-v-yonsama/db-notebook/main/docs/images/16_html_report.gif)

- ER図作成

  - ![](https://raw.githubusercontent.com/l-v-yonsama/db-notebook/main/docs/images/04_er_diagram.gif)

- SQL実行モード

  - クエリ実行(デフォルト)
  - EXPLAINプラン実行(クエリプランを生成)
  - EXPLAIN ANALYZE実行(実際の実行時間と統計情報を表示)
  - ![](https://raw.githubusercontent.com/l-v-yonsama/db-notebook/main/docs/images/13_sql_mode.gif)

- SQL文のフォーマット

  - ![](https://raw.githubusercontent.com/l-v-yonsama/db-notebook/main/docs/images/12_format.gif)

- スキーマ内の全テーブルの件数をカウント

  - ![](https://raw.githubusercontent.com/l-v-yonsama/db-notebook/main/docs/images/15_count_for_all_tables.gif)

- sqlファイルからDB Notebookを作成

  - ![](https://raw.githubusercontent.com/l-v-yonsama/db-notebook/main/docs/images/17_sql_to_dbn.gif)

- Notebook経由でのAWS(DynamoDB)へのアクセス

  - DB Notebook上でLIMIT句の件数を指定
  - ![](./docs/images/18_dynamoDB.png)

- MQTTクライアント
  - ![](https://raw.githubusercontent.com/l-v-yonsama/db-notebook/main/docs/images/21_mqtt.gif)
  - [Database Notebook file MQTT examples](/docs/examples/databaseNotebookMQTT.md)

<details>

<summary>スクリーンショット(結果セットの直感的な可視化)(クリックして表示)</summary>

<div>

#### 比較キー(主キーまたはユニークキー)を使った差分表示

- 変更を取り消すSQL文の作成・実行

- ![](https://raw.githubusercontent.com/l-v-yonsama/db-notebook/main/docs/images/05_diff.gif)

#### コードラベルリゾルバーによるラベル表示( `Create a new blank Code label resolver` )

- ![](https://raw.githubusercontent.com/l-v-yonsama/db-notebook/main/docs/images/06_label_display.gif)

#### 記述統計量の生成

- ![](https://raw.githubusercontent.com/l-v-yonsama/db-notebook/main/docs/images/14_describe.gif)

</div>

</details>

<details>

<summary>スクリーンショット(サイドパネルからのKeycloakへのアクセス)(クリックして表示)</summary>

<div>

#### サイドパネルからKeycloakにアクセスし、ユーザー情報の変更を表示

- ![](https://raw.githubusercontent.com/l-v-yonsama/db-notebook/main/docs/images/08_keycloak.gif)

#### カラム内のJSON項目を展開して表示

- ![](https://raw.githubusercontent.com/l-v-yonsama/db-notebook/main/docs/images/09_json_expansion.gif)

</div>

</details>

<details>

<summary>スクリーンショット(ファイルビューア)(クリックして表示)</summary>

<div>

#### CSVファイルビューア

- CSVファイルをプレビューすると、内容に応じて記述統計量が表示されます

- ![](https://raw.githubusercontent.com/l-v-yonsama/db-notebook/main/docs/images/10_csv_viewer.gif)

#### Harファイルビューア

- ![](https://raw.githubusercontent.com/l-v-yonsama/db-notebook/main/docs/images/11_har_viewer.gif)

</div>

</details>

### SQLログ解析・比較機能

Log Parse機能は、アプリケーションログを解析し、構造化されたSQL実行データを抽出します。
SQL Log Comparison機能は、2つのログから抽出したSQLを比較し、差分と元ログの行をExcelレポートに出力します。

- [Log Parser Usage Guide](/docs/examples/log_parser_usage_guide.md)
- [SQL Log Comparison Usage Guide](/docs/examples/sql_log_comparison_usage_guide.md)

## AI / MCP

- Database Notebookの接続設定を、GitHub Copilot Chat(Agent mode)のAIツールとして利用
  - 接続の一覧・テスト、スキーマの調査、クエリ・トランザクションの実行、非SQLリソース(Redis, Memcache, MQTT, Keycloak, Auth0, AWS)のスキャン、`.dbn` Notebookの作成・編集まで — 既に保存済みの認証情報をそのまま再利用できます
  - [AI Tools Usage Guide](/docs/examples/lmToolsUsageGuide.md)
- スタンドアロンMCPサーバーを起動し、対応する外部MCPクライアント(Claude Code, Claude Desktop, Cursor, ...)からVS Code外でも同じ接続を利用可能
  - [MCP Server Usage Guide](/docs/examples/mcpServerUsageGuide.md)
  - ローカルMCPサーバーはChatGPT **Work** および Codex での動作を確認済みです。ChatGPTの通常の **Chat** モードでは、検証した環境ではこれらのツールが公開されません。クライアントごとの制限についてはUsage Guideを参照してください。

## リファレンス・サンプル

- [Database Notebook file examples](/docs/examples/databaseNotebook.md)
- [Migrate tables with Database Notebook（Experimental / 実験的機能）](/docs/examples/tableMigration.md)
- [RPC 利用ガイド](/docs/examples/databaseNotebookRPC.ja.md)
- [Database Notebook file chart examples](/docs/examples/databaseNotebookChart.md)
- [Database Notebook file Javascript cell examples](/docs/examples/databaseNotebookJs.md)
- [Database Notebook file MQTT examples](/docs/examples/databaseNotebookMQTT.md)
- [ダッシュボード利用ガイド（Experimental / 実験的機能）](/docs/examples/dashboard.ja.md)
- [Database Notebook file Variable sharing – SQL examples (LIKE / IN / exact match)](/docs/examples/databaseNotebookVariableSharing.md)
- [Performance Tuning Guide（Experimental / 実験的機能）](/docs/examples/performanceTuning.md)
- [Log Parser Usage Guide](/docs/examples/log_parser_usage_guide.md)
- [SQL Log Comparison Usage Guide](/docs/examples/sql_log_comparison_usage_guide.md)
- [Connecting to SQL Server with Entra ID (Azure AD) authentication](/docs/examples/entraIdAuthentication.md)
- [Using Database Notebook's AI Tools from GitHub Copilot Chat](/docs/examples/lmToolsUsageGuide.md)
- [Using Database Notebook's AI Tools via a Standalone MCP Server](/docs/examples/mcpServerUsageGuide.md)

### Tips

1. VS Code標準の `Copy Cell` や `+ Code` / `Add Code Cell` の代わりに、`Duplicate Cell with Metadata` の使用をおすすめします。
   このアクションはセルの内容だけでなく、データベース接続設定やResultSetの装飾オプションといった関連メタデータもコピーするため、これらを再設定することなく新しいセルを追加できます。
   - ![](./docs/images/tips/00_duplicate_cell.png)
1. Notebookに新しいSQLセルを追加するたびに使われる、デフォルトの接続定義を指定できます
   - ![](./docs/images/tips/01_default_connection.png)

## キーボードショートカット

このエディタは、メニューの Code > Settings > Keyboard Shortcuts、または Preferences: Open Keyboard Shortcuts コマンド(⌘K ⌘S)から開けます。

| コマンド                   | キーバインド | 条件(When)                                                                                              | ソース            |
| :------------------------ | :---------: | :------------------------------------------------------------------------------------------------ | :---------------- |
| セルをスキップとしてマーク/解除  | ctrl+alt+s  | notebookType == 'database-notebook-type' && notebookCellListFocused && notebookCellType == 'code' | Database notebook |
| 使用する接続を指定 | ctrl+alt+c  | notebookType == 'database-notebook-type' && notebookCellListFocused && cellLangId == 'sql'        | Database notebook |
| Notebook: セル実行  | ctrl+enter  | -                                                                                                 | System (default)  |

## 必要要件

- node.js >= 18

## 推奨拡張機能

ER図をMermaid形式で生成した場合(もう一方の選択肢は編集可能なdraw.io形式です)、プレビュー用Notebook内に表示されます。
これを可視化するには、"[Markdown Preview Mermaid Support](https://marketplace.visualstudio.com/items?itemName=bierner.markdown-mermaid)" 拡張機能を併用することをおすすめします。

## 🎁 Donate

<a href="https://www.buymeacoffee.com/lvyoshiokaI">
  <img src="https://cdn.buymeacoffee.com/buttons/default-orange.png" alt="Buy Me A Coffee" height="41" width="174">
</a>
