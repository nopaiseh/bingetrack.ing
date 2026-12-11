import type { StreamedSpanJSON } from "@sentry/core";
import type { Breadcrumb, ErrorEvent, Event } from "@sentry/nextjs";
import { isWritePathForTimeout, POSTGRES_57014_FINGERPRINT, routeKeyForFingerprint } from "@/lib/report-error";

/** 一次性登录凭证和常见 OAuth 查询参数，不能进入 Sentry。 */
const SENSITIVE_QUERY_KEYS = new Set(["token_hash", "token", "code"]);

/** 即使已关闭 cookies 采集，仍在 beforeSend 纵深移除含凭证的请求头。 */
const SENSITIVE_HEADER_KEYS = new Set([
  "authorization",
  "proxy-authorization",
  "cookie",
  "set-cookie",
  "apikey",
  "x-api-key",
  "x-supabase-api-key",
  "x-vercel-oidc-token",
]);

/**
 * HIBP range URL 中的 5 位 SHA-1 前缀是密码派生数据，不得进入 Sentry
 * （breadcrumb / span / event）。打码为固定占位，不保留原前缀。
 *
 * undici 探测会把 URL 拆成 url.full / url.path / http.target 等；
 * 主机名与 `/range/{prefix}` 可能不在同一字符串里，故两套正则都要跑。
 */
const HIBP_RANGE_HOST_PATH_RE = /((?:https?:\/\/)?(?:www\.)?api\.pwnedpasswords\.com\/range\/)[0-9A-Fa-f]{5}\b/gi;

/** 单独出现的路径段（如 url.path=`/range/A93D7`、http.target）。 */
const HIBP_RANGE_PATH_ONLY_RE = /(\/range\/)[0-9A-Fa-f]{5}\b/gi;

const HIBP_HOST_RE = /api\.pwnedpasswords\.com/i;

function isSensitiveKey(key: string): boolean {
  let decoded = key;
  try {
    decoded = decodeURIComponent(key.replace(/\+/g, " "));
  } catch {
    decoded = key;
  }
  return SENSITIVE_QUERY_KEYS.has(decoded.toLowerCase());
}

/** 去掉查询串里的敏感参数，其余参数保持原样。 */
function stripQuery(query: string): string {
  const kept: string[] = [];
  let changed = false;
  for (const part of query.split("&")) {
    if (!part) {
      kept.push(part);
      continue;
    }
    const eq = part.indexOf("=");
    const rawKey = eq === -1 ? part : part.slice(0, eq);
    if (isSensitiveKey(rawKey)) {
      changed = true;
      continue;
    }
    kept.push(part);
  }
  return changed ? kept.join("&") : query;
}

function looksLikeBareQuery(value: string): boolean {
  return !value.includes("://") && !value.includes("/") && value.includes("=");
}

/** 将 HIBP range 路径中的 5 位前缀打码（含主机+路径与单独 /range/…）。 */
export function scrubHibpRangeUrl(value: string): string {
  return value.replace(HIBP_RANGE_HOST_PATH_RE, "$1[redacted]").replace(HIBP_RANGE_PATH_ONLY_RE, "$1[redacted]");
}

export function mentionsHibpHost(value: unknown): boolean {
  if (typeof value === "string") return HIBP_HOST_RE.test(value);
  if (Array.isArray(value)) return value.some((item) => mentionsHibpHost(item));
  if (value && typeof value === "object") {
    return Object.values(value as Record<string, unknown>).some((item) => mentionsHibpHost(item));
  }
  return false;
}

/**
 * 从 URL、带查询串的路径、# fragment，或单独的查询串中去掉 token_hash、token 和 code；
 * 同时打码 HIBP range 的 SHA-1 前缀。没有这些内容时原样返回。
 */
export function scrubSensitiveUrl(value: string): string {
  const withHibp = scrubHibpRangeUrl(value);
  const hashIdx = withHibp.indexOf("#");
  const beforeHash = hashIdx === -1 ? withHibp : withHibp.slice(0, hashIdx);
  const rawFragment = hashIdx === -1 ? null : withHibp.slice(hashIdx + 1);

  let base = beforeHash;
  const question = base.indexOf("?");
  if (question === -1) {
    if (looksLikeBareQuery(base)) base = stripQuery(base);
  } else {
    const query = base.slice(question + 1);
    const stripped = stripQuery(query);
    base = `${base.slice(0, question)}${stripped ? `?${stripped}` : ""}`;
  }

  if (rawFragment === null) return base;
  const strippedFragment = stripQuery(rawFragment);
  if (!strippedFragment) return base;
  return `${base}#${strippedFragment}`;
}

function scrubQueryValue(
  value: NonNullable<Event["request"]>["query_string"],
): NonNullable<Event["request"]>["query_string"] {
  if (typeof value === "string") return scrubSensitiveUrl(value);
  if (Array.isArray(value)) return value.filter(([key]) => !isSensitiveKey(key));
  if (value && typeof value === "object") {
    for (const key of Object.keys(value)) {
      if (isSensitiveKey(key)) delete value[key];
    }
  }
  return value;
}

/**
 * 深度清理字符串里的敏感 URL／HIBP 前缀。
 * 叶子字符串一律走 scrubSensitiveUrl（含 range 打码），覆盖同对象内拆开的 url.path／http.target。
 */
function scrubDeepValue(value: unknown): unknown {
  if (typeof value === "string") return scrubSensitiveUrl(value);
  if (Array.isArray(value)) {
    return value.map((item) => scrubDeepValue(item));
  }
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    for (const key of Object.keys(record)) {
      record[key] = scrubDeepValue(record[key]);
    }
    return record;
  }
  return value;
}

function scrubDeepRecord(data: { [key: string]: unknown }): void {
  for (const key of Object.keys(data)) {
    data[key] = scrubDeepValue(data[key]);
  }
}

/** HTTP／fetch 面包屑若指向 HIBP，整条丢弃（URL 含 5 位前缀）。 */
export function shouldDropHibpBreadcrumb(breadcrumb: Breadcrumb): boolean {
  if (typeof breadcrumb.message === "string" && mentionsHibpHost(breadcrumb.message)) return true;
  if (breadcrumb.data && mentionsHibpHost(breadcrumb.data)) return true;
  return false;
}

/** 面包屑里的导航和请求地址可能带上确认页的一次性凭证或 HIBP 前缀。 */
export function scrubSentryBreadcrumb<T extends Breadcrumb>(breadcrumb: T): T | null {
  if (shouldDropHibpBreadcrumb(breadcrumb)) return null;
  if (typeof breadcrumb.message === "string") breadcrumb.message = scrubSensitiveUrl(breadcrumb.message);
  if (breadcrumb.data) scrubDeepRecord(breadcrumb.data as { [key: string]: unknown });
  return breadcrumb;
}

/** span.data、streamed span.attributes 与根 span contexts.trace.data 共用同一套属性清理。 */
function scrubSpanData(data: { [key: string]: unknown }): void {
  scrubDeepRecord(data);
}

function scrubStaticSpan(span: NonNullable<Event["spans"]>[number]): void {
  if (typeof span.description === "string") span.description = scrubSensitiveUrl(span.description);
  const named = span as { name?: unknown };
  if (typeof named.name === "string") named.name = scrubSensitiveUrl(named.name);
  if (span.data) scrubSpanData(span.data);
}

/**
 * stream 模式下 beforeSendSpan 收到的 StreamedSpanJSON：清理 name 与 attributes 中的一次性凭证／HIBP 前缀。
 * 替代已失效的 beforeSendTransaction（traceLifecycle 默认为 stream 时会被 SDK 忽略）。
 */
export function scrubSentrySpan<T extends StreamedSpanJSON>(span: T): T {
  if (typeof span.name === "string") span.name = scrubSensitiveUrl(span.name);
  if (span.attributes) scrubSpanData(span.attributes as { [key: string]: unknown });
  return span;
}

/** 事件或其异常链是否带 Postgres 57014（statement_timeout）。 */
function eventHasPostgres57014(event: Event): boolean {
  const tagCode = event.tags?.["db.code"];
  if (tagCode === "57014") return true;
  const contextCode = (event.contexts as { postgrest?: { code?: string } } | undefined)?.postgrest?.code;
  if (contextCode === "57014") return true;
  for (const exception of event.exception?.values ?? []) {
    if (exception.type === "57014") return true;
    const value = exception.value ?? "";
    if (/\b57014\b/.test(value) || /statement timeout/i.test(value)) return true;
  }
  return false;
}

/** 错误事件：请求 URL、事务名、面包屑、嵌套 span、extra／contexts 里的凭证／HIBP 前缀都去掉。 */
export function scrubSentryEvent<T extends Event>(event: T): T {
  if (event.request) {
    if (typeof event.request.url === "string") event.request.url = scrubSensitiveUrl(event.request.url);
    if (event.request.query_string !== undefined)
      event.request.query_string = scrubQueryValue(event.request.query_string);
    if (event.request.headers) {
      for (const key of Object.keys(event.request.headers)) {
        if (SENSITIVE_HEADER_KEYS.has(key.toLowerCase())) {
          delete event.request.headers[key];
          continue;
        }
        const value = event.request.headers[key];
        if (typeof value === "string") event.request.headers[key] = scrubSensitiveUrl(value);
      }
    }
  }
  if (typeof event.transaction === "string") event.transaction = scrubSensitiveUrl(event.transaction);
  if (event.breadcrumbs) {
    event.breadcrumbs = event.breadcrumbs.flatMap((breadcrumb) => {
      const scrubbed = scrubSentryBreadcrumb(breadcrumb);
      return scrubbed ? [scrubbed] : [];
    });
  }
  if (event.spans) {
    for (const span of event.spans) scrubStaticSpan(span);
  }
  if (event.contexts) {
    scrubDeepRecord(event.contexts as { [key: string]: unknown });
  }
  if (event.extra) {
    scrubDeepRecord(event.extra as { [key: string]: unknown });
  }

  // 57014：统一 fingerprint；仅读路径在 level 未设／为 error 时降为 warning。
  // 不覆盖调用方显式传入的 warning／info 等；写路径强制保持／恢复为 error。
  if (eventHasPostgres57014(event)) {
    const transaction = typeof event.transaction === "string" ? event.transaction : null;
    const requestUrl = typeof event.request?.url === "string" ? event.request.url : null;
    const method = typeof event.request?.method === "string" ? event.request.method : null;
    const route = routeKeyForFingerprint(transaction, requestUrl);
    event.fingerprint = [POSTGRES_57014_FINGERPRINT, route];
    if (isWritePathForTimeout(transaction, requestUrl, method)) {
      event.level = "error";
    } else if (event.level == null || event.level === "error") {
      event.level = "warning";
    }
  }

  return event;
}

/** client / server / edge 三处 Sentry.init 共用的隐私钩子。 */
export function getSentryPrivacyHooks() {
  return {
    beforeSend(event: ErrorEvent): ErrorEvent {
      return scrubSentryEvent(event);
    },
    beforeSendSpan(span: StreamedSpanJSON): StreamedSpanJSON {
      return scrubSentrySpan(span);
    },
    beforeBreadcrumb(breadcrumb: Breadcrumb): Breadcrumb | null {
      return scrubSentryBreadcrumb(breadcrumb);
    },
  };
}
