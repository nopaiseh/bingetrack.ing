import { realpathSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

/** 仅允许回环主机；防止 LOCAL_DB_URL 误连生产／远端。 */
export const ALLOWED_LOCAL_DB_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

export const DEFAULT_LOCAL_DB_URL = "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

/** libpq 可通过查询串覆盖连接主机；参数名大小写不敏感。 */
const HOST_OVERRIDE_QUERY_KEYS = new Set(["host", "hostaddr"]);

/**
 * 打码连接串：去掉用户名／密码，只保留协议、主机、端口与路径。
 * 非 postgres URL 或无法解析时返回占位文案（绝不回显原文，避免泄露密码）。
 * @param {string} url
 */
export function redactLocalDbUrl(url) {
  try {
    const parsed = new URL(url);
    const protocol = parsed.protocol.toLowerCase();
    if (protocol !== "postgres:" && protocol !== "postgresql:") {
      return "[unparseable LOCAL_DB_URL]";
    }
    if (!parsed.hostname) {
      return "[unparseable LOCAL_DB_URL]";
    }
    const port = parsed.port ? `:${parsed.port}` : "";
    const path = parsed.pathname || "";
    return `${protocol}//${parsed.hostname}${port}${path}`;
  } catch {
    return "[unparseable LOCAL_DB_URL]";
  }
}

/**
 * 规范化主机名后再比对白名单（大小写折叠；IPv6 括号形式保留）。
 * @param {string} hostname
 */
export function normalizeLocalDbHostname(hostname) {
  return hostname.trim().toLowerCase();
}

/**
 * 主机是否为本机回环（含 IPv6 带括号形式）；比较前小写折叠。
 * @param {string} hostname
 */
export function isAllowedLocalDbHost(hostname) {
  return ALLOWED_LOCAL_DB_HOSTS.has(normalizeLocalDbHostname(hostname));
}

/**
 * 从查询串收集 host／hostaddr 覆盖值（键名大小写不敏感）。
 * @param {URLSearchParams} searchParams
 * @returns {{ key: string, value: string }[]}
 */
export function collectHostOverrideParams(searchParams) {
  /** @type {{ key: string, value: string }[]} */
  const found = [];
  for (const [rawKey, value] of searchParams.entries()) {
    const key = rawKey.toLowerCase();
    if (HOST_OVERRIDE_QUERY_KEYS.has(key) && value.trim() !== "") {
      found.push({ key, value: value.trim() });
    }
  }
  return found;
}

/**
 * 解析连接串主机名；非法 URL 抛出不含原文的错误。
 * @param {string} url
 */
export function localDbHostname(url) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error("LOCAL_DB_URL is not a valid URL.");
  }
  const host = parsed.hostname;
  if (!host) {
    throw new Error("LOCAL_DB_URL is missing a hostname.");
  }
  return host;
}

/**
 * 校验 LOCAL_DB_URL 仅指向本机；否则抛出清晰错误（fail-fast）。
 * 报错只含主机名或打码 URL，不含用户名／密码／完整原文。
 * @param {string} url
 * @returns {string} 原样返回通过校验的 URL
 */
export function assertLocalDbUrl(url) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error("LOCAL_DB_URL is not a valid URL.");
  }

  const hostname = parsed.hostname;
  if (!hostname) {
    throw new Error("LOCAL_DB_URL is missing a hostname.");
  }
  if (!isAllowedLocalDbHost(hostname)) {
    throw new Error(
      `LOCAL_DB_URL host must be local (localhost, 127.0.0.1, or ::1); got "${normalizeLocalDbHostname(hostname)}". Refusing to connect.`,
    );
  }

  for (const { key, value } of collectHostOverrideParams(parsed.searchParams)) {
    if (!isAllowedLocalDbHost(value)) {
      throw new Error(
        `LOCAL_DB_URL query parameter "${key}" must be local (localhost, 127.0.0.1, or ::1); got "${normalizeLocalDbHostname(value)}". Refusing to connect.`,
      );
    }
  }

  return url;
}

/**
 * 读取环境中的 LOCAL_DB_URL（缺省为本地 Supabase），并拒绝非本机主机。
 * @param {Record<string, string | undefined>} [env]
 */
export function resolveLocalDbUrl(env = process.env) {
  const raw = env.LOCAL_DB_URL?.trim() || DEFAULT_LOCAL_DB_URL;
  return assertLocalDbUrl(raw);
}

/**
 * CLI：默认打印通过校验的完整 URL（供 shell 赋值）；`--redact` 打印打码形式（供错误提示）。
 * @param {Record<string, string | undefined>} [env]
 * @param {{ error: (...args: unknown[]) => void; log: (...args: unknown[]) => void }} [io]
 * @param {string[]} [argv]
 */
export function runLocalDbUrlCheck(env = process.env, io = console, argv = process.argv.slice(2)) {
  const redactOnly = argv.includes("--redact");
  try {
    const resolved = resolveLocalDbUrl(env);
    io.log(redactOnly ? redactLocalDbUrl(resolved) : resolved);
    return 0;
  } catch (error) {
    io.error(error instanceof Error ? error.message : String(error));
    return 1;
  }
}

/**
 * 判断当前进程是否以本文件为入口（经 realpath 对齐，避免 symlink／逻辑路径导致 isMain 误判为 false）。
 * @param {string | undefined} argvPath
 * @param {string} [moduleUrl]
 */
export function isCliEntrypoint(argvPath = process.argv[1], moduleUrl = import.meta.url) {
  if (!argvPath) return false;
  try {
    return realpathSync(fileURLToPath(moduleUrl)) === realpathSync(argvPath);
  } catch {
    try {
      return moduleUrl === pathToFileURL(argvPath).href;
    } catch {
      return false;
    }
  }
}

if (isCliEntrypoint()) {
  process.exit(runLocalDbUrlCheck());
}
