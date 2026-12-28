export type OracleDataPumpParams = {
  connectIdentifier: string;
  directory: string;
  dumpFile: string;
};

export type OracleDataPumpDirectory = {
  name: string;
  path: string;
};

export function isOracleDataPumpDirectoryName(name: string): boolean {
  return /^[a-z][\w$#]*$/i.test(name);
}

export function oracleDataPumpIssue(
  options: OracleDataPumpParams | undefined,
  userName: string | undefined
): string | undefined {
  if (!userName?.trim() || !options?.connectIdentifier.trim()) {
    return "Enter an Oracle user name and connect identifier";
  }
  if (!isOracleDataPumpDirectoryName(options.directory.trim())) {
    return "Choose or enter an Oracle directory object";
  }
  if (!/^[\p{L}\p{N}_][\p{L}\p{N}_.-]*$/u.test(options.dumpFile.trim())) {
    return "Enter a dump file name without spaces or a folder path";
  }
}
