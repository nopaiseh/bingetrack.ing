// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@sentry/nextjs", () => ({
  captureException: vi.fn(),
}));

import * as Sentry from "@sentry/nextjs";
import { MediaRepositoryError } from "@/lib/functions/media-repo";
import { isTransientError } from "@/lib/functions/retry";
import {
  attachDbErrorStatus,
  findDbErrorFields,
  normalizeDbErrorCause,
  pickDbErrorFields,
  reportHandledError,
  routeKeyForFingerprint,
} from "@/lib/report-error";

describe("routeKeyForFingerprint", () => {
  it("去掉方法前缀、查询串与 UUID，收成低基数路由", () => {
    expect(routeKeyForFingerprint("GET /index.segments/_tree.segment.rsc")).toBe("/");
    expect(
      routeKeyForFingerprint(
        null,
        "https://www.bingetrack.ing/shows/50000000-0000-4000-8000-000000000002/seasons/50000000-0000-4000-8000-000000000003?page=2",
      ),
    ).toBe("/shows/[id]/seasons/[id]");
  });
});

describe("normalizeDbErrorCause / pickDbErrorFields", () => {
  it("把 PostgREST 对象收成带 code／message／details／hint／httpStatus 的 Error", () => {
    const raw = {
      code: "42703",
      message: 'column "authors" does not exist',
      details: null,
      hint: "Perhaps you meant authors_json.",
      httpStatus: 400,
    };
    const cause = normalizeDbErrorCause(raw);
    expect(cause).toBeInstanceOf(Error);
    expect(cause).toMatchObject(raw);
    expect((cause as Error).name).toBe("42703");
    expect(pickDbErrorFields(cause)).toEqual({
      code: "42703",
      message: 'column "authors" does not exist',
      details: null,
      hint: "Perhaps you meant authors_json.",
      httpStatus: 400,
    });
    expect(cause).not.toHaveProperty("status");
  });

  it("已是 Error 或不含数据库字段时原样返回", () => {
    const err = new Error("boom");
    expect(normalizeDbErrorCause(err)).toBe(err);
    expect(normalizeDbErrorCause({ message: "only message" })).toEqual({ message: "only message" });
    expect(pickDbErrorFields({ message: "only message" })).toBeNull();
  });

  it("空／空白 message 视为无内容；message／details／hint 截断到 300 字符", () => {
    expect(pickDbErrorFields({ code: "42703", message: "   " })).toEqual({
      code: "42703",
      message: undefined,
      details: undefined,
      hint: undefined,
      httpStatus: undefined,
    });
    const long = "x".repeat(400);
    const clipped = pickDbErrorFields({ code: "42703", message: long, details: long, hint: long });
    expect(clipped?.message).toHaveLength(300);
    expect(clipped?.details).toHaveLength(300);
    expect(clipped?.hint).toHaveLength(300);
    const cause = normalizeDbErrorCause({ code: "42703", message: "  " });
    expect(cause).toBeInstanceOf(Error);
    expect((cause as Error).message).toBe("42703");
  });

  it("attachDbErrorStatus 只合并可诊断字段与 httpStatus（不含 .status）", () => {
    expect(
      attachDbErrorStatus(
        {
          code: "42703",
          message: 'column "authors" does not exist',
          details: null,
          hint: "Review the view definition.",
          cookie: "secret",
        },
        400,
      ),
    ).toEqual({
      code: "42703",
      message: 'column "authors" does not exist',
      details: null,
      hint: "Review the view definition.",
      httpStatus: 400,
    });
    expect(attachDbErrorStatus({ message: "" }, 500)).toEqual({ httpStatus: 500 });
    expect(attachDbErrorStatus({ message: "   " }, 500)).toEqual({ httpStatus: 500 });
    expect(attachDbErrorStatus(null, 503)).toEqual({ httpStatus: 503 });
    expect(attachDbErrorStatus(null, 0)).toEqual({ httpStatus: 0 });
    expect(attachDbErrorStatus({ message: "" }, 504)).not.toHaveProperty("status");
  });
});

describe("findDbErrorFields", () => {
  it("从 MediaRepositoryError.cause 链取出 PostgREST 字段", () => {
    const wrapped = new MediaRepositoryError("fetch media list", {
      code: "PGRST116",
      message: "Results contain 0 rows",
      details: "The result contains 0 rows",
      hint: null,
      httpStatus: 406,
    });
    expect(findDbErrorFields(wrapped)).toEqual({
      code: "PGRST116",
      message: "Results contain 0 rows",
      details: "The result contains 0 rows",
      hint: null,
      httpStatus: 406,
    });
    expect(wrapped).toMatchObject({
      operation: "fetch media list",
      code: "PGRST116",
      dbMessage: "Results contain 0 rows",
      details: "The result contains 0 rows",
      hint: null,
      httpStatus: 406,
    });
    expect(wrapped).not.toHaveProperty("status");
    expect(wrapped.cause).toBeInstanceOf(Error);
    expect(wrapped.cause).not.toHaveProperty("status");
    // 包装文案不进入 Sentry 的 db.message
    expect(wrapped.message).toBe("Media repository operation failed: fetch media list");
  });
});

describe("httpStatus 不触发 isTransientError 重试", () => {
  it.each([429, 503, 504])("仅有 httpStatus=%s 且空 message 时不视为瞬时错误", (httpStatus) => {
    const cause = attachDbErrorStatus({ message: "" }, httpStatus);
    const wrapped = new MediaRepositoryError("count media", cause);
    expect(isTransientError(wrapped)).toBe(false);
    expect(isTransientError(cause)).toBe(false);
    expect(wrapped.httpStatus).toBe(httpStatus);
    expect(wrapped).not.toHaveProperty("status");
    expect(wrapped.cause).not.toHaveProperty("status");
  });
});

describe("reportHandledError", () => {
  beforeEach(() => {
    vi.mocked(Sentry.captureException).mockClear();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("上报 Sentry 时带上 db code／http_status／message／details／hint 与失败查询名", () => {
    const db = {
      code: "57014",
      message: "canceling statement due to statement timeout",
      details: "Query cancelled",
      hint: "Increase statement_timeout",
      httpStatus: 500,
    };
    const error = new MediaRepositoryError("fetch media list", db);

    reportHandledError("Media API request failed:", error);

    expect(Sentry.captureException).toHaveBeenCalledOnce();
    const [, options] = vi.mocked(Sentry.captureException).mock.calls[0]!;
    expect(options).toMatchObject({
      // 57014 的 warning 降级留给 beforeSend（有请求 method／URL）；此处只打 fingerprint。
      fingerprint: ["postgres-57014", "unknown"],
      extra: {
        message: "Media API request failed:",
        query: "fetch media list",
        db,
      },
      tags: {
        "db.code": "57014",
        "db.http_status": "500",
        "db.query": "fetch media list",
      },
      contexts: {
        postgrest: {
          code: "57014",
          message: "canceling statement due to statement timeout",
          details: "Query cancelled",
          hint: "Increase statement_timeout",
          http_status: 500,
          query: "fetch media list",
        },
      },
    });
    expect(options).not.toHaveProperty("level", "warning");
    // 不上报请求体或用户字段；message 在 extra／context，不进高基数 tag
    const tags = (options as { tags?: Record<string, string> } | undefined)?.tags ?? {};
    expect(JSON.stringify(tags)).not.toContain("canceling statement");
    expect(JSON.stringify(tags)).not.toContain("db.status");
    expect(JSON.stringify(options)).not.toContain("cookie");
    expect(JSON.stringify(options)).not.toContain("Authorization");
  });

  it("嵌套在 cause 链中的 MediaRepositoryError 仍通过 operation 写出 db.query", () => {
    const inner = new MediaRepositoryError("fetch album tracks", {
      code: "57014",
      message: "canceling statement due to statement timeout",
      details: null,
      hint: null,
    });
    const outer = new Error("wrapper", { cause: inner });

    reportHandledError("Album detail failed:", outer);

    expect(vi.mocked(Sentry.captureException).mock.calls[0]![1]).toMatchObject({
      extra: { query: "fetch album tracks" },
      tags: {
        "db.code": "57014",
        "db.query": "fetch album tracks",
      },
      contexts: {
        postgrest: {
          query: "fetch album tracks",
        },
      },
    });
  });

  it("直接传入 PostgREST 错误对象时同样写入 context", () => {
    reportHandledError("Failed to fetch ownership:", {
      code: "42501",
      message: "permission denied",
      details: null,
      hint: null,
    });
    expect(vi.mocked(Sentry.captureException).mock.calls[0]![1]).toMatchObject({
      tags: { "db.code": "42501" },
      contexts: {
        postgrest: {
          code: "42501",
          message: "permission denied",
          details: null,
          hint: null,
          query: null,
        },
      },
    });
  });
});
