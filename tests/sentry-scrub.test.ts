import { describe, expect, it } from "vitest";
import type { StreamedSpanJSON } from "@sentry/core";
import type { Event } from "@sentry/nextjs";
import {
  getSentryPrivacyHooks,
  scrubHibpRangeUrl,
  scrubSentryBreadcrumb,
  scrubSentryEvent,
  scrubSentrySpan,
  scrubSensitiveUrl,
} from "@/lib/sentry-scrub";

const SECRET = "one-time-secret";
const HIBP_PREFIX = "A93D7";
const HIBP_URL = `https://api.pwnedpasswords.com/range/${HIBP_PREFIX}`;

describe("scrubSensitiveUrl", () => {
  it("去掉 URL 里的 token_hash、token 和 code，保留其他参数和无关 hash", () => {
    expect(
      scrubSensitiveUrl(
        `https://www.bingetrack.ing/auth/confirm?token_hash=${SECRET}&type=magiclink&next=%2Fmanage&code=${SECRET}&token=${SECRET}#done`,
      ),
    ).toBe("https://www.bingetrack.ing/auth/confirm?type=magiclink&next=%2Fmanage#done");
  });

  it("去掉 URL fragment 里的 token_hash、token 和 code", () => {
    expect(
      scrubSensitiveUrl(
        `https://www.bingetrack.ing/auth/confirm#token_hash=${SECRET}&type=magiclink&next=%2Fmanage&code=${SECRET}&token=${SECRET}`,
      ),
    ).toBe("https://www.bingetrack.ing/auth/confirm#type=magiclink&next=%2Fmanage");
    expect(scrubSensitiveUrl(`/auth/confirm#token_hash=${SECRET}`)).toBe("/auth/confirm");
    expect(scrubSensitiveUrl(`GET /auth/confirm?next=%2Fmanage#token_hash=${SECRET}&type=magiclink`)).toBe(
      "GET /auth/confirm?next=%2Fmanage#type=magiclink",
    );
  });

  it("相对路径只剩敏感参数时不再留下问号", () => {
    expect(scrubSensitiveUrl(`/auth/confirm?token_hash=${SECRET}`)).toBe("/auth/confirm");
    expect(scrubSensitiveUrl(`GET /auth/confirm?type=magiclink&token_hash=${SECRET}`)).toBe(
      "GET /auth/confirm?type=magiclink",
    );
  });

  it("单独的查询串按参数删除，不把普通句子改掉", () => {
    expect(scrubSensitiveUrl(`token_hash=${SECRET}&next=%2Fsettings`)).toBe("next=%2Fsettings");
    expect(scrubSensitiveUrl(`登录失败 token_hash=${SECRET}`)).toBe(`登录失败 token_hash=${SECRET}`);
    expect(scrubSensitiveUrl("/auth/confirm/token_hash/not-a-query")).toBe("/auth/confirm/token_hash/not-a-query");
  });

  it("参数名大小写不敏感，且不误伤带前缀的键", () => {
    expect(scrubSensitiveUrl("?Token_Hash=abc&mytoken=keep&code=drop")).toBe("?mytoken=keep");
  });

  it("打码 HIBP range 的 5 位 SHA-1 前缀，不保留原前缀", () => {
    expect(scrubHibpRangeUrl(HIBP_URL)).toBe("https://api.pwnedpasswords.com/range/[redacted]");
    expect(scrubSensitiveUrl(`GET ${HIBP_URL}`)).toBe("GET https://api.pwnedpasswords.com/range/[redacted]");
    expect(scrubSensitiveUrl(`http://api.pwnedpasswords.com/range/${HIBP_PREFIX.toLowerCase()}`)).toBe(
      "http://api.pwnedpasswords.com/range/[redacted]",
    );
    // undici 拆出的单独路径段
    expect(scrubHibpRangeUrl(`/range/${HIBP_PREFIX}`)).toBe("/range/[redacted]");
    expect(scrubSensitiveUrl(`/range/${HIBP_PREFIX}`)).toBe("/range/[redacted]");
    expect(scrubSensitiveUrl(HIBP_URL)).not.toContain(HIBP_PREFIX);
    expect(scrubSensitiveUrl(HIBP_URL)).not.toMatch(/\/range\/[0-9A-Fa-f]{5}\b/);
  });
});

describe("scrubSentryEvent", () => {
  it("清理请求、事务名、面包屑和 span 中的一次性凭证", () => {
    const event: Event = {
      request: {
        url: `https://www.bingetrack.ing/auth/confirm?token_hash=${SECRET}&type=magiclink`,
        query_string: `token_hash=${SECRET}&type=magiclink`,
        headers: {
          Referer: `https://www.bingetrack.ing/auth/confirm?token_hash=${SECRET}`,
          Authorization: "Bearer super-secret-jwt",
          Cookie: "sb-auth-token=secret-cookie",
          "X-Api-Key": "secret-api-key",
          "X-Supabase-Api-Key": "secret-key",
          "X-Vercel-Oidc-Token": "secret-oidc-token",
          "User-Agent": "vitest",
        },
      },
      transaction: `GET /auth/confirm?token_hash=${SECRET}&type=magiclink`,
      breadcrumbs: [
        { category: "navigation", data: { from: "/movies", to: `/auth/confirm?token_hash=${SECRET}&type=invite` } },
        {
          category: "fetch",
          data: {
            url: `https://www.bingetrack.ing/auth/confirm?code=${SECRET}`,
            "url.query": `code=${SECRET}&next=%2Fmanage`,
          },
        },
      ],
      spans: [
        {
          span_id: "span",
          trace_id: "trace",
          start_timestamp: 0,
          status: "ok",
          description: `GET https://www.bingetrack.ing/auth/confirm?token=${SECRET}`,
          data: {
            url: `/auth/confirm?token_hash=${SECRET}`,
            "url.full": `https://www.bingetrack.ing/auth/confirm?token_hash=${SECRET}&next=%2Fmanage`,
            "url.query": `token_hash=${SECRET}&next=%2Fmanage`,
            "http.status_code": 200,
            "url.list": [`/auth/confirm?token_hash=${SECRET}`, "/settings"],
          },
        },
      ],
    };

    expect(scrubSentryEvent(event)).toBe(event);
    expect(event.request?.url).toBe("https://www.bingetrack.ing/auth/confirm?type=magiclink");
    expect(event.request?.query_string).toBe("type=magiclink");
    expect(event.request?.headers?.Referer).toBe("https://www.bingetrack.ing/auth/confirm");
    expect(event.request?.headers?.Authorization).toBeUndefined();
    expect(event.request?.headers?.Cookie).toBeUndefined();
    expect(event.request?.headers?.["X-Api-Key"]).toBeUndefined();
    expect(event.request?.headers?.["X-Supabase-Api-Key"]).toBeUndefined();
    expect(event.request?.headers?.["X-Vercel-Oidc-Token"]).toBeUndefined();
    expect(event.request?.headers?.["User-Agent"]).toBe("vitest");
    expect(event.transaction).toBe("GET /auth/confirm?type=magiclink");
    expect(event.breadcrumbs?.[0]?.data?.to).toBe("/auth/confirm?type=invite");
    expect(event.breadcrumbs?.[1]?.data?.url).toBe("https://www.bingetrack.ing/auth/confirm");
    expect(event.breadcrumbs?.[1]?.data?.["url.query"]).toBe("next=%2Fmanage");
    expect(event.spans?.[0]?.description).toBe("GET https://www.bingetrack.ing/auth/confirm");
    expect(event.spans?.[0]?.data?.url).toBe("/auth/confirm");
    expect(event.spans?.[0]?.data?.["url.full"]).toBe("https://www.bingetrack.ing/auth/confirm?next=%2Fmanage");
    expect(event.spans?.[0]?.data?.["url.query"]).toBe("next=%2Fmanage");
    expect(event.spans?.[0]?.data?.["http.status_code"]).toBe(200);
    expect(event.spans?.[0]?.data?.["url.list"]).toEqual(["/auth/confirm", "/settings"]);
    expect(JSON.stringify(event)).not.toContain(SECRET);
  });

  it("对象和元组形式的 query_string 也删除敏感键", () => {
    const event: Event = {
      request: { query_string: { token_hash: SECRET, type: "magiclink", code: SECRET } },
    };
    scrubSentryEvent(event);
    expect(event.request?.query_string).toEqual({ type: "magiclink" });

    const tuples: Event = {
      request: {
        query_string: [
          ["token", SECRET],
          ["next", "/manage"],
        ],
      },
    };
    scrubSentryEvent(tuples);
    expect(tuples.request?.query_string).toEqual([["next", "/manage"]]);
  });

  it("清理事务根 span contexts.trace.data 里的 url.full 和 http.query", () => {
    const event: Event = {
      type: "transaction",
      contexts: {
        trace: {
          span_id: "root",
          trace_id: "trace",
          data: {
            "url.full": `https://www.bingetrack.ing/auth/confirm?token_hash=${SECRET}&type=magiclink`,
            "http.query": `token_hash=${SECRET}&type=magiclink`,
          },
        },
      },
    };
    scrubSentryEvent(event);
    expect(event.contexts?.trace?.data?.["url.full"]).toBe("https://www.bingetrack.ing/auth/confirm?type=magiclink");
    expect(event.contexts?.trace?.data?.["http.query"]).toBe("type=magiclink");
    expect(JSON.stringify(event)).not.toContain(SECRET);
  });

  it("面包屑可以单独清理", () => {
    const breadcrumb = scrubSentryBreadcrumb({
      category: "navigation",
      message: `https://www.bingetrack.ing/auth/confirm?token_hash=${SECRET}`,
      data: { from: `/auth/confirm?code=${SECRET}`, to: "/settings" },
    });
    expect(breadcrumb).not.toBeNull();
    expect(breadcrumb!.message).toBe("https://www.bingetrack.ing/auth/confirm");
    expect(breadcrumb!.data?.from).toBe("/auth/confirm");
    expect(breadcrumb!.data?.to).toBe("/settings");
  });

  it("HIBP fetch 面包屑直接丢弃；事件／span 中的 range 前缀被打码且不再出现", () => {
    expect(
      scrubSentryBreadcrumb({
        category: "fetch",
        data: { url: HIBP_URL, method: "GET", status_code: 200 },
      }),
    ).toBeNull();
    expect(
      scrubSentryBreadcrumb({
        category: "http",
        message: HIBP_URL,
      }),
    ).toBeNull();

    const event: Event = {
      breadcrumbs: [
        { category: "fetch", data: { url: HIBP_URL } },
        { category: "navigation", data: { to: "/settings" } },
      ],
      spans: [
        {
          span_id: "span",
          trace_id: "trace",
          start_timestamp: 0,
          status: "ok",
          description: `GET ${HIBP_URL}`,
          data: {
            url: HIBP_URL,
            "url.full": HIBP_URL,
            "http.url": HIBP_URL,
          },
        },
      ],
      contexts: {
        trace: {
          span_id: "root",
          trace_id: "trace",
          data: { "url.full": HIBP_URL, "http.url": HIBP_URL },
        },
      },
    };

    scrubSentryEvent(event);
    expect(event.breadcrumbs).toEqual([{ category: "navigation", data: { to: "/settings" } }]);
    expect(event.spans?.[0]?.description).toBe("GET https://api.pwnedpasswords.com/range/[redacted]");
    expect(event.spans?.[0]?.data?.url).toBe("https://api.pwnedpasswords.com/range/[redacted]");
    expect(event.spans?.[0]?.data?.["url.full"]).toBe("https://api.pwnedpasswords.com/range/[redacted]");
    expect(event.contexts?.trace?.data?.["url.full"]).toBe("https://api.pwnedpasswords.com/range/[redacted]");
    expect(JSON.stringify(event)).not.toContain(HIBP_PREFIX);
    expect(JSON.stringify(event)).not.toMatch(/\/range\/[0-9A-Fa-f]{5}\b/);
  });

  it("深度清理 event.extra／contexts 里拆开的 HIBP range 前缀", () => {
    const event: Event = {
      extra: {
        outbound: {
          "url.domain": "api.pwnedpasswords.com",
          "url.path": `/range/${HIBP_PREFIX}`,
          nested: { "http.target": `/range/${HIBP_PREFIX}` },
        },
      },
      contexts: {
        trace: {
          span_id: "root",
          trace_id: "trace",
          data: {
            "server.address": "api.pwnedpasswords.com",
            "url.path": `/range/${HIBP_PREFIX}`,
          },
        },
        response: {
          url: HIBP_URL,
          headers: { location: `/range/${HIBP_PREFIX}` },
        },
      },
    };

    scrubSentryEvent(event);
    expect(event.extra?.outbound).toMatchObject({
      "url.domain": "api.pwnedpasswords.com",
      "url.path": "/range/[redacted]",
      nested: { "http.target": "/range/[redacted]" },
    });
    expect(event.contexts?.trace?.data?.["url.path"]).toBe("/range/[redacted]");
    expect((event.contexts?.response as { headers?: { location?: string } })?.headers?.location).toBe(
      "/range/[redacted]",
    );
    expect(JSON.stringify(event)).not.toContain(HIBP_PREFIX);
    expect(JSON.stringify(event)).not.toMatch(/\/range\/[0-9A-Fa-f]{5}\b/);
  });
});

describe("scrubSentrySpan", () => {
  it("清理 streamed span 的 name 与 attributes 中的一次性凭证", () => {
    const span: StreamedSpanJSON = {
      trace_id: "trace",
      span_id: "span",
      name: `GET /auth/confirm?token_hash=${SECRET}&type=magiclink`,
      start_timestamp: 0,
      end_timestamp: 1,
      status: "ok",
      is_segment: true,
      attributes: {
        "sentry.op": "http.server",
        "url.full": `https://www.bingetrack.ing/auth/confirm?token_hash=${SECRET}&type=magiclink`,
        "http.query": `token_hash=${SECRET}&type=magiclink`,
        "url.list": [`/auth/confirm?token=${SECRET}`, "/settings"],
        "http.status_code": 200,
      },
    };

    expect(scrubSentrySpan(span)).toBe(span);
    expect(span.name).toBe("GET /auth/confirm?type=magiclink");
    expect(span.attributes["url.full"]).toBe("https://www.bingetrack.ing/auth/confirm?type=magiclink");
    expect(span.attributes["http.query"]).toBe("type=magiclink");
    expect(span.attributes["url.list"]).toEqual(["/auth/confirm", "/settings"]);
    expect(span.attributes["http.status_code"]).toBe(200);
    expect(span.attributes["sentry.op"]).toBe("http.server");
    expect(JSON.stringify(span)).not.toContain(SECRET);
  });

  it("streamed span 中的 HIBP range 前缀被打码", () => {
    const span: StreamedSpanJSON = {
      trace_id: "trace",
      span_id: "span",
      name: `GET ${HIBP_URL}`,
      start_timestamp: 0,
      end_timestamp: 1,
      status: "ok",
      is_segment: false,
      attributes: {
        "sentry.op": "http.client",
        "url.full": HIBP_URL,
        "http.url": HIBP_URL,
        url: HIBP_URL,
      },
    };

    scrubSentrySpan(span);
    expect(span.name).toBe("GET https://api.pwnedpasswords.com/range/[redacted]");
    expect(span.attributes["url.full"]).toBe("https://api.pwnedpasswords.com/range/[redacted]");
    expect(span.attributes["http.url"]).toBe("https://api.pwnedpasswords.com/range/[redacted]");
    expect(span.attributes.url).toBe("https://api.pwnedpasswords.com/range/[redacted]");
    expect(JSON.stringify(span)).not.toContain(HIBP_PREFIX);
    expect(JSON.stringify(span)).not.toMatch(/\/range\/[0-9A-Fa-f]{5}\b/);
  });

  it("undici 拆分属性：url.path／http.target 单独含前缀时也打码", () => {
    // @sentry/nextjs undici 探测常见形态：name 只有主机，前缀在 path／target
    const span: StreamedSpanJSON = {
      trace_id: "trace",
      span_id: "span",
      name: "GET api.pwnedpasswords.com",
      start_timestamp: 0,
      end_timestamp: 1,
      status: "ok",
      is_segment: false,
      attributes: {
        "sentry.op": "http.client",
        "url.full": HIBP_URL,
        "url.path": `/range/${HIBP_PREFIX}`,
        "http.target": `/range/${HIBP_PREFIX}`,
        "url.domain": "api.pwnedpasswords.com",
        "server.address": "api.pwnedpasswords.com",
        "http.status_code": 200,
      },
    };

    scrubSentrySpan(span);
    expect(span.name).toBe("GET api.pwnedpasswords.com");
    expect(span.attributes["url.full"]).toBe("https://api.pwnedpasswords.com/range/[redacted]");
    expect(span.attributes["url.path"]).toBe("/range/[redacted]");
    expect(span.attributes["http.target"]).toBe("/range/[redacted]");
    expect(span.attributes["url.domain"]).toBe("api.pwnedpasswords.com");
    expect(span.attributes["server.address"]).toBe("api.pwnedpasswords.com");
    expect(JSON.stringify(span)).not.toContain(HIBP_PREFIX);
    expect(JSON.stringify(span)).not.toMatch(/\/range\/[0-9A-Fa-f]{5}\b/);
  });

  it("子 span（非 segment）同样清理 name 与 attributes", () => {
    const span: StreamedSpanJSON = {
      trace_id: "trace",
      span_id: "child",
      parent_span_id: "root",
      name: `GET https://www.bingetrack.ing/auth/confirm?code=${SECRET}`,
      start_timestamp: 0,
      end_timestamp: 1,
      status: "ok",
      is_segment: false,
      attributes: {
        url: `/auth/confirm?token_hash=${SECRET}`,
      },
    };

    scrubSentrySpan(span);
    expect(span.name).toBe("GET https://www.bingetrack.ing/auth/confirm");
    expect(span.attributes.url).toBe("/auth/confirm");
  });
});

describe("scrubSentryEvent 57014", () => {
  it("读路径 Postgres 57014 降为 warning 并按路由统一 fingerprint", () => {
    const event = {
      type: undefined,
      level: "error",
      transaction: "GET /",
      tags: { "db.code": "57014" },
      exception: {
        values: [{ type: "MediaRepositoryError", value: "Media repository operation failed: fetch top media" }],
      },
    } as Event;

    scrubSentryEvent(event);
    expect(event.level).toBe("warning");
    expect(event.fingerprint).toEqual(["postgres-57014", "/"]);
  });

  it("写路径 Postgres 57014 保持／恢复为 error，仍统一 fingerprint", () => {
    const event = {
      type: undefined,
      // 模拟 reportHandledError 误设 warning 后进入 beforeSend 的情况。
      level: "warning",
      transaction: "POST /manage/media",
      request: { method: "POST", url: "https://bingetrack.ing/manage/media" },
      tags: { "db.code": "57014" },
      exception: {
        values: [{ type: "Error", value: "canceling statement due to statement timeout" }],
      },
    } as Event;

    scrubSentryEvent(event);
    expect(event.level).toBe("error");
    expect(event.fingerprint).toEqual(["postgres-57014", "/manage/media"]);
  });

  it("读路径显式 warning／info 不被 57014 降级覆盖", () => {
    for (const level of ["warning", "info"] as const) {
      const event = {
        type: undefined,
        level,
        transaction: "GET /",
        tags: { "db.code": "57014" },
        exception: {
          values: [{ type: "MediaRepositoryError", value: "statement timeout" }],
        },
      } as Event;

      scrubSentryEvent(event);
      expect(event.level).toBe(level);
      expect(event.fingerprint).toEqual(["postgres-57014", "/"]);
    }
  });
});

describe("getSentryPrivacyHooks", () => {
  it("暴露 beforeSend / beforeSendSpan / beforeBreadcrumb，且不含 beforeSendTransaction", () => {
    const hooks = getSentryPrivacyHooks();
    expect(Object.keys(hooks).sort()).toEqual(["beforeBreadcrumb", "beforeSend", "beforeSendSpan"]);
    expect("beforeSendTransaction" in hooks).toBe(false);

    const span: StreamedSpanJSON = {
      trace_id: "trace",
      span_id: "span",
      name: `/auth/confirm?token_hash=${SECRET}`,
      start_timestamp: 0,
      status: "ok",
      is_segment: true,
      attributes: {},
    };
    hooks.beforeSendSpan(span);
    expect(span.name).toBe("/auth/confirm");

    expect(hooks.beforeBreadcrumb({ category: "fetch", data: { url: HIBP_URL } })).toBeNull();
    const event = {
      type: undefined,
      breadcrumbs: [{ category: "http", data: { url: HIBP_URL } }],
    } as Parameters<typeof hooks.beforeSend>[0];
    hooks.beforeSend(event);
    expect(JSON.stringify(event)).not.toContain(HIBP_PREFIX);
  });
});
