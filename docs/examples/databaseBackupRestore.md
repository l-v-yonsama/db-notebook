# Back up and restore a database

In DB Explorer, **Dump database** and **Restore database** generate native commands. **Run Dump** and **Run Restore** run them in the VS Code terminal. The required tools depend on the database and where the command runs.

| Database | Dump tool | Restore tool |
| --- | --- | --- |
| MySQL | `mysqldump` | `mysql` |
| PostgreSQL | `pg_dump` | `psql` |
| SQLite | `sqlite3` | `sqlite3` |
| Oracle | `expdp` | `impdp` |

Use your database's backup and restore tools for SQL Server. For MySQL, PostgreSQL, and Oracle, the panels can also run the database client inside a selected Docker container.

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

## Choose the host and port for MySQL or PostgreSQL

In both panels, set **Host** and **Port** based on where the command runs.

- **Inside the container that runs the database.** Select that container and leave **Host** and **Port** blank. The client usually connects through the container's local Unix socket.
- **Inside a container that connects to another server.** Use the address and port reachable from the selected container. For two services on the same Docker Compose network, use the database service name and its container port.
- **From your machine to a database in Docker.** Use the Docker host address and published port. For example, if local Docker publishes MySQL's port `3306` as `6001`, use `127.0.0.1` and `6001`.

## Back up and restore Oracle schemas or tables

1. In DB Explorer, choose **Dump database** on the Oracle database. Under **Target scope**, choose **Schema** or **Table** and select what to dump.
2. Under **Data Pump**, check the **Connect identifier**, choose a **Directory object**, and enter the **Dump file name**. Review the connection settings and choose **Run Dump**.
3. To import the dump, open **Restore database** on the destination and choose the directory object and file name there. The Oracle server reads and writes these files. If you restore to a different server, place the dump in the destination server's directory first.
4. Review the preview, then choose **Run Restore**. Data Pump imports into the schema names recorded in the dump. Existing tables are skipped by default. Select **Replace existing tables** to drop and reload matching tables from the dump.

When either panel opens, it lists directory objects that the saved Oracle user has `READ` and `WRITE` privileges on, along with their server paths. A single match is selected automatically. If there are several, choose where to write the dump or where to find the file to restore. If you change the user or connect identifier, enter a directory object available to the new connection. If the list is unavailable, you can also enter the name manually.

Oracle requires a **Connect identifier**. When running Data Pump inside Docker, you can keep the prefilled local identifier if its published port maps to the selected container. For example, if Docker maps port `6012` to port `1521`, the command preview uses `127.0.0.1:1521/FREEPDB1` for a connect identifier of `127.0.0.1:6012/FREEPDB1`. If there is no matching mapping, enter the address and listener port reachable from the selected container.

### Fix an Oracle directory error

If Data Pump reports `ORA-39087` or `ORA-39070`, ask your database administrator to check that the directory object exists in the connected pluggable database (PDB), that your account has `READ` and `WRITE` on it, and that Oracle can access the underlying folder. `DATA_PUMP_DIR` is Oracle's default directory object and can require an explicit grant. [Oracle Data Pump directory objects](https://docs.oracle.com/en/database/oracle/oracle-database/26/sutil/oracle-data-pump-overview.html)

To set up a dedicated directory, the administrator can run the following in the connected PDB. Replace the path with an existing folder that Oracle can read and write on the database server, and replace `APP_USER` with the account that will run Dump or Restore.

```sql
CREATE DIRECTORY APP_DATA_PUMP AS '/path/to/app-dumps';
GRANT READ, WRITE ON DIRECTORY APP_DATA_PUMP TO APP_USER;
```

Enter `APP_DATA_PUMP` in **Directory object**, then run the command again.
