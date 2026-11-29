import { pathToFileURL } from "node:url";

/** 仅允许回环主机；防止 LOCAL_DB_URL 误连生产／远端。 */
export const ALLOWED_LOCAL_DB_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

export const DEFAULT_LOCAL_DB_URL = "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

/**
 * 解析连接串主机名；非法 URL 抛出带原因的 Error。
 * @param {string} url
 */
export function localDbHostname(url) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error(`LOCAL_DB_URL is not a valid URL: ${url}`);
  }
  const host = parsed.hostname;
  if (!host) {
    throw new Error(`LOCAL_DB_URL is missing a hostname: ${url}`);
  }
  return host;
}

/**
 * 主机是否为本机回环（含 IPv6 带括号形式）。
 * @param {string} hostname
 */
export function isAllowedLocalDbHost(hostname) {
  return ALLOWED_LOCAL_DB_HOSTS.has(hostname);
}

/**
 * 校验 LOCAL_DB_URL 仅指向本机；否则抛出清晰错误（fail-fast）。
 * @param {string} url
 * @returns {string} 原样返回通过校验的 URL
 */
export function assertLocalDbUrl(url) {
  const hostname = localDbHostname(url);
  if (!isAllowedLocalDbHost(hostname)) {
    throw new Error(
      `LOCAL_DB_URL host must be local (localhost, 127.0.0.1, or ::1); got "${hostname}". Refusing to connect.`,
    );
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
 * CLI：打印通过校验的 URL；失败时写 stderr 并以 1 退出。
 * @param {Record<string, string | undefined>} [env]
 * @param {{ error: (...args: unknown[]) => void; log: (...args: unknown[]) => void }} [io]
 */
export function runLocalDbUrlCheck(env = process.env, io = console) {
  try {
    io.log(resolveLocalDbUrl(env));
    return 0;
  } catch (error) {
    io.error(error instanceof Error ? error.message : String(error));
    return 1;
  }
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  process.exit(runLocalDbUrlCheck());
}
