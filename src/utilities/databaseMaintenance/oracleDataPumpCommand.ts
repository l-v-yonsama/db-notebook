import {
  DBDriverResolver,
  OracleConnectionType,
} from "@l-v-yonsama/multi-platform-database-drivers";
import type {
  ConnectionSetting,
  RDSBaseDriver,
} from "@l-v-yonsama/multi-platform-database-drivers";
import {
  isOracleDataPumpDirectoryName,
  oracleDataPumpIssue,
} from "../../shared/OracleDataPumpParams";
import type {
  OracleDataPumpDirectory,
  OracleDataPumpParams,
} from "../../shared/OracleDataPumpParams";
import type { DockerContainerSummary } from "../../types/Docker";

export function createOracleDataPumpParams(
  connection: ConnectionSetting,
  dumpFile: string
): OracleDataPumpParams {
  const connectIdentifier =
    connection.oracle?.connectionType === OracleConnectionType.useConnectString
      ? connection.oracle.connectString ?? ""
      : `${connection.host || "127.0.0.1"}:${connection.port || 1521}/${connection.database ?? ""}`;
  return { connectIdentifier, directory: "", dumpFile };
}

export async function initializeOracleDataPumpDirectories(
  connection: ConnectionSetting,
  params: OracleDataPumpParams | undefined
): Promise<OracleDataPumpDirectory[] | undefined> {
  if (!params) {
    return;
  }

  const { ok, result } = await DBDriverResolver.getInstance().workflow<
    RDSBaseDriver,
    OracleDataPumpDirectory[]
  >(connection, async (driver) => {
    const { rows } = await driver.requestSql({
      sql: `
        SELECT d.directory_name, d.directory_path
        FROM sys.all_directories d
        WHERE EXISTS (
          SELECT 1
          FROM sys.all_tab_privs p
          WHERE p.table_schema = d.owner
            AND p.table_name = d.directory_name
            AND p.type = 'DIRECTORY'
            AND p.privilege IN ('READ', 'WRITE')
            AND (p.grantee IN (USER, 'PUBLIC') OR p.grantee IN (SELECT role FROM sys.session_roles))
          GROUP BY p.table_name
          HAVING COUNT(DISTINCT p.privilege) = 2
        )
        ORDER BY d.directory_name`,
      conditions: { rawQueries: true },
    });
    return rows
      .map(({ values }) => ({
        name: String(values.DIRECTORY_NAME ?? ""),
        path: String(values.DIRECTORY_PATH ?? ""),
      }))
      .filter(({ name }) => isOracleDataPumpDirectoryName(name));
  });
  if (!ok || !result) {
    return;
  }
  if (result.length === 1) {
    params.directory = result[0].name;
  }
  return result;
}

export function oracleDataPumpConnectionChanged(
  current: { userName?: string; oracleDataPump?: OracleDataPumpParams },
  update: { userName?: string; oracleDataPump?: OracleDataPumpParams }
): boolean {
  return (
    (update.userName !== undefined && update.userName.trim() !== current.userName?.trim()) ||
    (update.oracleDataPump !== undefined &&
      update.oracleDataPump.connectIdentifier.trim() !==
        current.oracleDataPump?.connectIdentifier.trim())
  );
}

export function oracleDataPumpIdentifier(name: string): string {
  return /^[A-Z][A-Z0-9_$#]*$/.test(name) ? name : `"${name}"`;
}

const shellQuote = (value: string): string => `'${value.replace(/'/g, "'\\''")}'`;

function resolveDockerConnectIdentifier(identifier: string, ports: string): string {
  const address = /^(\/\/)?(localhost|127\.0\.0\.1|\[::1\]):(\d+)(\/.*)$/i.exec(identifier);
  if (!address) {
    return identifier;
  }

  const [, prefix = "", host, port, service] = address;
  const isLocalhost = host.toLowerCase() === "localhost";
  const isIpv6Host = host === "[::1]";
  const listenerPorts = new Set<string>();
  for (const entry of ports.split(",")) {
    const mapping = /^(0\.0\.0\.0|127\.0\.0\.1|\[::\]|\[::1\]|::):(\d+)->(\d+)\/tcp$/.exec(
      entry.trim()
    );
    if (mapping?.[2] === port) {
      const [, binding, , listenerPort] = mapping;
      const isIpv6Binding = binding.includes(":");
      if (isLocalhost || isIpv6Host === isIpv6Binding) {
        listenerPorts.add(listenerPort);
      }
    }
  }

  const [listenerPort] = listenerPorts;
  return listenerPorts.size === 1 ? `${prefix}${host}:${listenerPort}${service}` : identifier;
}

export function buildOracleDataPumpCommand(
  tool: "expdp" | "impdp",
  credentials: {
    oracleDataPump?: OracleDataPumpParams;
    userName?: string;
    password?: string;
  },
  maskSensitive: boolean,
  args: string[],
  container?: string,
  dockerContainers: readonly DockerContainerSummary[] = []
): string {
  const { oracleDataPump: params, userName, password } = credentials;
  if (!params || !userName || oracleDataPumpIssue(params, userName) || container === "") {
    return "";
  }
  const passwordPart = password ? `/"${maskSensitive ? "*****" : password}"` : "";
  const dumpFile = params.dumpFile.trim();
  const selectedContainer = dockerContainers.find(({ name }) => name === container);
  const identifier = params.connectIdentifier.trim();
  const connectIdentifier = selectedContainer?.ports
    ? resolveDockerConnectIdentifier(identifier, selectedContainer.ports)
    : identifier;
  const command = [
    tool,
    ...[
      `${userName.trim()}${passwordPart}@${connectIdentifier}`,
      `DIRECTORY=${params.directory.trim()}`,
      `DUMPFILE=${dumpFile}`,
      `LOGFILE=${dumpFile.replace(/\.dmp$/i, "")}-${tool}.log`,
      ...args,
    ].map(shellQuote),
  ].join(" ");
  return container ? `docker exec -it ${shellQuote(container)} ${command}` : command;
}
