# Back up and restore a database

In DB Explorer, **Dump database** and **Restore database** generate native commands. **Run Dump** and **Run Restore** run them in the VS Code terminal. The required tools depend on the database and where the command runs.

| Database | Dump tool | Restore tool |
| --- | --- | --- |
| MySQL | `mysqldump` | `mysql` |
| PostgreSQL | `pg_dump` | `psql` |
| SQLite | `sqlite3` | `sqlite3` |

Use your database's backup and restore tools for SQL Server or Oracle. For MySQL and PostgreSQL, the panels can also run the database client inside a selected Docker container.

## Create a backup

1. In DB Explorer, right-click the database you want to back up and choose **Dump database**. For a pre-migration backup, choose the migration's target database.
2. Under **Target scope**, choose **Database** to capture the database's tables. You can also choose **Table** to select specific tables, or **Schema** on PostgreSQL. For a pre-migration backup, include the affected tables and their dependencies, with both definitions and data.
3. Under **Output**, choose **File** and set the **Output file name prefix**. Choose **None (plain SQL file)** to create a `.sql` file. For gzip or zstd output, install the corresponding tool where the terminal runs.
4. Check the database, host, port, and destination path in **Preview command**, then select **Run Dump**. Check the terminal output for errors and confirm where the dump was saved. Relative output paths are resolved from the terminal's working directory.

## Restore a backup

1. Right-click the database to restore into and choose **Restore database**. Use a separate test database to verify a backup before you rely on it.
2. Under **Dump file**, choose **Select** and open the SQL dump. Check **Compression format** if the file is compressed.
3. Review the connection and **Restore command preview**, then select **Run Restore**. Check the terminal for errors and verify the restored tables and data. A dump can contain statements that drop or replace existing objects, so review it before restoring into an existing database.

Both panels also offer **Copy to clipboard** for running the command yourself. A copied command may include the connection password.
