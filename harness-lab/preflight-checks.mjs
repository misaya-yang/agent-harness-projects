import { accessSync, constants, readFileSync, statSync } from "node:fs";
import { delimiter, join, resolve } from "node:path";

const ROOT_PACKAGE_JSON = resolve(import.meta.dirname, "../package.json");

/**
 * Read the engines.node constraint from root package.json (e.g. ">=22").
 */
export function readNodeEngineRequirement(packageJsonPath = ROOT_PACKAGE_JSON) {
  const pkg = JSON.parse(readFileSync(packageJsonPath, "utf8"));
  const range = pkg?.engines?.node ?? ">=22";
  const match = />=\s*(\d+)(?:\.(\d+))?(?:\.(\d+))?/.exec(range);
  return {
    range,
    minMajor: match ? Number(match[1]) : 22,
    minMinor: match && match[2] ? Number(match[2]) : 0,
    minPatch: match && match[3] ? Number(match[3]) : 0,
  };
}

/**
 * Validate the current Node.js runtime against package.json engines.node.
 */
export function checkNodeVersion(options = {}) {
  const requirement = readNodeEngineRequirement(options.packageJsonPath);
  const actual = String(options.nodeVersion ?? process.versions.node).replace(/^v/, "");
  const [major = 0, minor = 0, patch = 0] = actual.split(".").map(Number);

  const ok =
    major > requirement.minMajor ||
    (major === requirement.minMajor && minor > requirement.minMinor) ||
    (major === requirement.minMajor && minor === requirement.minMinor && patch >= requirement.minPatch);

  return {
    id: "node",
    label: `Node.js ${requirement.range}`,
    ok,
    actual: `v${actual}`,
    required: requirement.range,
    hint: ok
      ? null
      : `Upgrade Node.js to ${requirement.range} (e.g., \`nvm install ${requirement.minMajor} && nvm use ${requirement.minMajor}\`).`,
  };
}

/**
 * Locate an executable binary on PATH using Node built-in fs checks.
 */
export function findBinaryOnPath(binary, options = {}) {
  if (!binary || typeof binary !== "string") {
    return null;
  }

  const env = options.env ?? process.env;
  const pathValue = options.pathEnv ?? env.PATH ?? env.Path ?? "";
  const dirs = pathValue.split(delimiter).filter(Boolean);
  const exts = process.platform === "win32"
    ? (env.PATHEXT ?? ".EXE;.CMD;.BAT;.COM").split(";").filter(Boolean)
    : [""];

  const isExecutable = candidate => {
    try {
      const info = statSync(candidate);
      if (!info.isFile()) return false;
      accessSync(candidate, constants.X_OK);
      return true;
    } catch {
      return false;
    }
  };

  if (binary.includes("/") || binary.includes("\\")) {
    const resolved = resolve(binary);
    return isExecutable(resolved) ? resolved : null;
  }

  for (const dir of dirs) {
    for (const ext of exts) {
      const candidate = join(dir, binary + ext);
      if (isExecutable(candidate)) {
        return candidate;
      }
    }
  }
  return null;
}

/**
 * Check whether a target CLI binary is available on PATH.
 */
export function checkBinary(binary, options = {}) {
  const resolvedPath = findBinaryOnPath(binary, options);
  const ok = Boolean(resolvedPath);
  return {
    id: `binary:${binary}`,
    label: `CLI binary "${binary}"`,
    binary,
    ok,
    resolvedPath,
    hint: ok
      ? null
      : options.installHint ??
        `Install "${binary}" and ensure it is on PATH, or run offline with \`--adapter mock\` or \`--adapter replay\`.`,
  };
}

/**
 * Verify required API key environment variables are present without EVER exposing their values.
 * Supports:
 * - requiredEnv: all named variables must be non-empty
 * - requiredEnvAny: at least one named variable must be non-empty
 */
export function checkCredentials({ requiredEnv = [], requiredEnvAny = [] } = {}, options = {}) {
  const env = options.env ?? process.env;
  const checks = [];

  for (const varName of requiredEnv) {
    const present = typeof env[varName] === "string" && env[varName].trim().length > 0;
    checks.push({
      id: `env:${varName}`,
      label: `Credential ${varName}`,
      variable: varName,
      ok: present,
      status: present ? "present" : "missing",
      hint: present
        ? null
        : `Set ${varName} in your environment (e.g., \`export ${varName}=<your-key>\`), or use \`--adapter mock\` / \`--adapter replay\` offline.`,
    });
  }

  if (requiredEnvAny.length > 0) {
    const presentVars = requiredEnvAny.filter(
      varName => typeof env[varName] === "string" && env[varName].trim().length > 0,
    );
    const ok = presentVars.length > 0;
    checks.push({
      id: `env-any:${requiredEnvAny.join("|")}`,
      label: `Credential (any of ${requiredEnvAny.join(", ")})`,
      variables: [...requiredEnvAny],
      presentVariables: presentVars,
      ok,
      status: ok ? "present" : "missing",
      hint: ok
        ? null
        : `Set at least one provider API key (${requiredEnvAny.join(", ")}), or use \`--adapter mock\` / \`--adapter replay\` offline.`,
    });
  }

  return checks;
}

/**
 * Run standard preflight checks for an adapter and return a normalized report.
 */
export function buildPreflightReport(adapter, checks) {
  const ok = checks.every(check => check.ok);
  const hints = checks.filter(check => !check.ok && check.hint).map(check => check.hint);
  return {
    adapter: adapter.slug,
    mode: adapter.mode,
    isLive: adapter.isLive,
    ok,
    checks,
    hints,
  };
}
