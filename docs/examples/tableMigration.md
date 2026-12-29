# Migrate tables with Database Notebook (Experimental)

> **Experimental feature:** The migration UI, supported conversions, and generated SQL/notebook format may change.

Use **Migrate to...** in DB Explorer to copy tables between saved connections for MySQL, PostgreSQL, SQL Server, and Oracle. You can also use a consistent SQLite backup as the source. Open a local workspace folder to save SQL or a migration notebook.

## Back up the target before migrating

Back up the existing **target** tables and any related tables the migration may affect. This is especially important when using **Replace all rows** or **Recreate existing tables**. Keep a copy of both the table definitions and the data, and verify that you can restore it before you start the migration, run a generated notebook, or execute exported migration SQL.

In DB Explorer, use **Dump database** on the target database for MySQL, PostgreSQL, or Oracle. For SQL Server, use your database's backup tools. [Back up and restore a database](databaseBackupRestore.md)

## Copy tables

1. In DB Explorer, right-click a source schema or table and select **Migrate to...**. The schema starts with its visible tables selected. A table starts with only that table selected.
2. Under **Migration To**, select the target connection and database or schema. Review the selected tables in **Tables**. Clear **Match tables by name** to choose a different target name.
3. Under **Options**, choose what to copy.

   | Content | Use it to |
   | --- | --- |
   | **Structure and data** | Create missing tables and copy rows. |
   | **Data only** | Copy rows into existing tables, with optional column mappings. |
   | **Structure only** | Create table definitions without copying rows. |

4. Review the **Action** column and any validation messages. Use **Show table dependencies** to see related tables, or **Add required tables** to select missing dependencies.
5. Select **Start migration...** and review the plan. Select **Migrate** to run it. The result shows elapsed time and how many rows were read, written, committed, or rolled back for each table.

**Append** adds rows and applies the target's constraints. **Replace all rows** deletes the existing target rows before copying, including when the source table is empty. On MySQL, foreign-key actions can also delete or update related rows in unselected tables. **Recreate existing tables** drops the selected target definitions and creates them again. Review the target names and warnings before confirming either option.

Use **Stop** to request cancellation. The current dependency group rolls back when the operation can safely stop. Earlier commits and completed table creation or drops can remain. Review the result and the target before retrying. If you close the panel during a run, use **Open panel** in the progress notification to reopen it.

## Copy into a table with different columns

Choose **Data only**, select an existing target table, and open **Map columns…** from its row. Use **Edit column mapping…** to revisit an applied mapping. Each row in the dialog is a target column. **Auto** uses a same-name source column when available. You can also choose a source column, a fixed value, or the target default. To write SQL `NULL` explicitly, choose **Fixed value** and check **NULL**.

For example, to load `employee_import` into an existing `employee` table, set these mappings for the target columns.

| Target column | Value | Conversion |
| --- | --- | --- |
| `employee_id` | Source column `employee_no_text` | **Convert to number** |
| `name` | Source column `full_name` | **Trim spaces** |
| `source_system` | Fixed value `legacy_hr` | |
| `created_at` | Target default | |

Select **Preview** to check up to five actual source rows. If a sampled `employee_no_text` contains `SaLes`, the preview shows the input value, the conversion, the target column, and the error. After reviewing the sample, select **Apply mapping**. The target database applies its constraints when the full data is written.

## Export SQL or edit a migration script

Both actions save a file under `reports/migration/` in the first workspace folder and open it in the editor.

- **Export SQL** saves the statements that apply the migration to the target. It includes table definitions, row inserts, or both according to **Content**. Review the file and run it in one target session. For SQL Server, submit the complete file as one batch.
- **Generate script** saves a `.dbn` with an editable TypeScript cell. The cell looks up your saved connections and reads the source data when you run it. For explicit column mappings, the generated `transformBatch` contains editable expressions for the source columns, conversions, and fixed values. Keep the planned output columns and row count when editing. After execution, **Migration result summary** appears in the cell output.

**Export SQL → Strings** controls how string values appear in exported INSERT statements:

| Setting | Output |
| --- | --- |
| **Direct** | Embeds text, line breaks and tabs directly, with the SQL quoting required by the target. Editors and SQL clients may change line endings or other characters. |
| **Readable (default)** | Keeps ordinary text, including Japanese and emoji, readable; control and invisible characters use target-specific functions or escapes. |
| **Encoded** | Uses target-specific Unicode or hexadecimal expressions to prioritize data preservation and resilience to the execution environment. |

This setting affects only string values in **Export SQL**. It does not change **Start migration**, **Generate script**, numeric values, dates, NULL or binary values. Save SQL files as UTF-8 and use a client and connection character set that preserve their contents. Target column and transfer-size limits still apply; values that cannot be represented without loss stop export or SQL execution with an error. PostgreSQL cannot store NUL in character columns. Oracle treats empty strings as NULL, and CLOB/NCLOB/BLOB table columns remain unsupported.

For example, to trim and lowercase a name, edit the generated expression for `name` inside `transformBatch`.

```typescript
name: helper.trim(sourceRow["full_name"])?.toLowerCase() ?? null,
```

## Copy wave dashes to a legacy MySQL character set

Use a `utf8mb4` target column when you need to retain both `〜` (U+301C) and `～` (U+FF5E). For an existing `sjis` or `cp932` target column, use **Data only → Map columns… → Source column → Normalize wave dash** when the two forms can be merged.

| Target character set | Conversion choice |
| --- | --- |
| `sjis` | **Shift_JIS · 〜 (U+301C)** |
| `cp932` | **CP932 · ～ (U+FF5E)** |

The conversion changes the two wave-dash variants in the selected column and preserves `ー` (U+30FC). Use **Preview**, then **Apply mapping** before starting the migration or exporting SQL. Save edited SQL files as UTF-8.
