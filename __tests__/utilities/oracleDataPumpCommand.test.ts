import { DBType } from "@l-v-yonsama/multi-platform-database-drivers";
import { describe, expect, it } from "vitest";
import type { DBDumpInputParams } from "../../src/shared/DBDumpParams";
import type { DBRestoreInputParams } from "../../src/shared/DBRestoreParams";
import { buildDumpCommand } from "../../src/utilities/databaseMaintenance/dumpCommandBuilder";
import { buildRestoreCommand } from "../../src/utilities/databaseMaintenance/restoreCommandBuilder";

const connection = {
  dbType: DBType.Oracle,
  dbName: "FREEPDB1",
  userName: "HR",
  password: "saved-password",
  oracleDataPump: {
    connectIdentifier: "localhost:1521/FREEPDB1",
    directory: "DATA_PUMP_DIR",
    dumpFile: "target-backup.dmp",
  },
};
const dump: DBDumpInputParams = {
  ...connection,
  targetScope: "tables",
  selectedSchemas: ["HR"],
  selectedTables: ['HR."MixedCase"'],
  outputTarget: "file",
  outputFilePrefix: "target-backup",
  executeDumpInDockerContainer: false,
  dockerContainerName: "",
  options: [],
};
const restore: DBRestoreInputParams = {
  ...connection,
  inputFilePath: "",
  fileCompression: "none",
  executeRestoreInDockerContainer: false,
  advanced: { showProgress: false, verbose: false },
};
const dockerContainers = [
  { id: "1", name: "oracle-test", image: "oracle", status: "Up", ports: "0.0.0.0:6012->1521/tcp" },
  { id: "2", name: "oracle-other", image: "oracle", status: "Up", ports: "0.0.0.0:6013->1521/tcp" },
];

describe("Oracle Data Pump commands", () => {
  it("exports selected tables or schemas and masks the password in the preview", () => {
    const command = buildDumpCommand(dump, true);
    expect(command).toContain(`expdp 'HR/"*****"@localhost:1521/FREEPDB1'`);
    expect(command).toContain("'DIRECTORY=DATA_PUMP_DIR' 'DUMPFILE=target-backup.dmp'");
    expect(command).not.toContain(connection.password);
    expect(buildDumpCommand(dump, false)).toContain(`HR/"saved-password"@localhost:1521/FREEPDB1`);
    expect(command).toContain(`'TABLES=HR."MixedCase"'`);
    expect(buildDumpCommand({ ...dump, targetScope: "schemas" }, true)).toContain("'SCHEMAS=HR'");
    expect(buildDumpCommand({ ...dump, selectedTables: [] }, true)).toBe("");
  });

  it("skips existing tables by default and supports explicit replacement in Docker", () => {
    expect(buildRestoreCommand(restore, true)).toContain("'TABLE_EXISTS_ACTION=SKIP'");
    const command = buildRestoreCommand(
      {
        ...restore,
        executeRestoreInDockerContainer: true,
        dockerContainerName: "oracle-test",
        replaceExistingOracleTables: true,
        oracleDataPump: {
          ...connection.oracleDataPump,
          connectIdentifier: "127.0.0.1:6012/FREEPDB1",
        },
      },
      false,
      dockerContainers
    );
    expect(command).toContain("docker exec -it 'oracle-test' impdp");
    expect(command).toContain("'TABLE_EXISTS_ACTION=REPLACE'");
    expect(command).toContain(`HR/"saved-password"@127.0.0.1:1521/FREEPDB1`);
  });

  it("rewrites the published port only when the selected container maps a loopback connection", () => {
    const params = {
      ...dump,
      oracleDataPump: {
        ...connection.oracleDataPump,
        connectIdentifier: "//localhost:6012/FREEPDB1",
      },
      dockerContainerName: "oracle-test",
    };
    expect(buildDumpCommand(params, true, dockerContainers)).toContain(
      "@//localhost:6012/FREEPDB1"
    );

    const dockerDump = { ...params, executeDumpInDockerContainer: true };
    expect(buildDumpCommand(dockerDump, true, dockerContainers)).toContain(
      "@//localhost:1521/FREEPDB1"
    );
    expect(
      buildDumpCommand(
        { ...dockerDump, dockerContainerName: "oracle-other" },
        true,
        dockerContainers
      )
    ).toContain("@//localhost:6012/FREEPDB1");

    const remoteDump = {
      ...dockerDump,
      oracleDataPump: {
        ...params.oracleDataPump,
        connectIdentifier: "db.example.com:6012/FREEPDB1",
      },
    };
    expect(buildDumpCommand(remoteDump, true, dockerContainers)).toContain(
      "@db.example.com:6012/FREEPDB1"
    );
  });

  it("requires a directory object and a server-side file name before creating a command", () => {
    expect(
      buildDumpCommand(
        {
          ...dump,
          oracleDataPump: { ...connection.oracleDataPump, directory: "/tmp" },
        },
        true
      )
    ).toBe("");
    expect(
      buildRestoreCommand(
        {
          ...restore,
          oracleDataPump: { ...connection.oracleDataPump, dumpFile: "/tmp/backup.dmp" },
        },
        false
      )
    ).toBe("");
  });
});
