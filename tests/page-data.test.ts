import { afterEach, describe, expect, it, vi } from "vitest";
import { MediaRepositoryError } from "@/lib/functions/media-repo/shared";

const connection = vi.hoisted(() => vi.fn(async () => undefined));
const reportHandledError = vi.hoisted(() => vi.fn());

vi.mock("next/server", () => ({
  connection: () => connection(),
}));
vi.mock("@/lib/report-error", async () => {
  const actual = await vi.importActual<typeof import("@/lib/report-error")>("@/lib/report-error");
  return {
    ...actual,
    reportHandledError: (...args: unknown[]) => reportHandledError(...args),
  };
});

const {
  handlePageDataError,
  isBuildTimePageDataError,
  isMissingSchemaCacheError,
  loadSettledSections,
  mapWithConcurrency,
} = await import("@/lib/functions/page-data");

describe("isMissingSchemaCacheError", () => {
  it("识别假夹具上的 PGRST205／PGRST202（含 MediaRepositoryError.cause）", () => {
    expect(isMissingSchemaCacheError({ code: "PGRST205", message: "Could not find the table" })).toBe(true);
    expect(isMissingSchemaCacheError({ code: "PGRST202", message: "Could not find the function" })).toBe(true);
    expect(
      isMissingSchemaCacheError(
        new MediaRepositoryError("fetch media list", {
          code: "PGRST205",
          message: "Could not find the table 'public.v_media_cards' in the schema cache",
        }),
      ),
    ).toBe(true);
    expect(isMissingSchemaCacheError({ code: "57014", message: "canceling statement due to statement timeout" })).toBe(
      false,
    );
    expect(isMissingSchemaCacheError(new Error("db down"))).toBe(false);
  });
});

describe("isBuildTimePageDataError", () => {
  it("白名单：57014、08xxx／53xxx／57P0x、PGRST000–003／202／205、无 code 的 HTTP 0／429／5xx、传输层", () => {
    expect(isBuildTimePageDataError({ code: "PGRST205", message: "missing" })).toBe(true);
    expect(isBuildTimePageDataError({ code: "PGRST000", message: "connection" })).toBe(true);
    expect(isBuildTimePageDataError({ code: "57014", message: "canceling statement due to statement timeout" })).toBe(
      true,
    );
    expect(isBuildTimePageDataError({ code: "08006", message: "connection_failure" })).toBe(true);
    expect(isBuildTimePageDataError({ code: "53100", message: "disk_full" })).toBe(true);
    expect(isBuildTimePageDataError({ code: "57P03", message: "cannot_connect_now" })).toBe(true);
    expect(isBuildTimePageDataError({ httpStatus: 0, message: "fetch incomplete" })).toBe(true);
    expect(isBuildTimePageDataError({ httpStatus: 503, message: "unavailable" })).toBe(true);
    expect(isBuildTimePageDataError({ httpStatus: 429, message: "rate limited" })).toBe(true);
    expect(isBuildTimePageDataError(Object.assign(new Error("fetch failed"), { code: "ECONNREFUSED" }))).toBe(true);
    expect(isBuildTimePageDataError(new TypeError("fetch failed"))).toBe(true);
  });

  it("MediaRepositoryError 仅当 cause 命中白名单时降级", () => {
    expect(
      isBuildTimePageDataError(
        new MediaRepositoryError("fetch home top media", { code: "08006", message: "connection_failure" }),
      ),
    ).toBe(true);
    expect(
      isBuildTimePageDataError(new MediaRepositoryError("fetch home top media", { code: "XX000", message: "boom" })),
    ).toBe(false);
    expect(isBuildTimePageDataError(new MediaRepositoryError("fetch home top media", new Error("bug")))).toBe(false);
  });

  it("非白名单（含 42703／XX000+HTTP 500）与裸 network 文案不降级", () => {
    expect(isBuildTimePageDataError({ code: "42703", message: 'column "nope" does not exist' })).toBe(false);
    expect(isBuildTimePageDataError({ code: "23505", message: "unique_violation" })).toBe(false);
    // PostgREST 常把内部错误映射成 500；有明确 SQLSTATE 时 5xx 不能绕过 code 白名单。
    expect(isBuildTimePageDataError({ code: "XX000", message: "internal error", httpStatus: 500 })).toBe(false);
    expect(isBuildTimePageDataError({ code: "42P17", message: "infinite recursion", httpStatus: 500 })).toBe(false);
    expect(
      isBuildTimePageDataError(
        new MediaRepositoryError("fetch media list", { code: "XX000", message: "boom", httpStatus: 500 }),
      ),
    ).toBe(false);
    expect(isBuildTimePageDataError(new Error("programming bug"))).toBe(false);
    expect(isBuildTimePageDataError(new Error("network unreachable somehow"))).toBe(false);
  });

  it("链上任一层非白名单库侧／PostgREST code 都不降级（含 cause／嵌套 error）", () => {
    // 外层白名单、内层 42703 → 构建必须失败。
    expect(
      isBuildTimePageDataError({
        code: "57014",
        message: "timeout",
        cause: { code: "42703", message: 'column "nope" does not exist' },
      }),
    ).toBe(false);
    expect(
      isBuildTimePageDataError({
        code: "PGRST000",
        error: { code: "XX000", message: "internal", httpStatus: 500 },
      }),
    ).toBe(false);
    // MediaRepositoryError 会把纯对象 cause 收成 Error；用 Error 链保留嵌套 code。
    expect(
      isBuildTimePageDataError(
        new MediaRepositoryError(
          "fetch home top media",
          Object.assign(new Error("connection_failure"), {
            code: "08006",
            cause: { code: "42P17", message: "infinite recursion" },
          }),
        ),
      ),
    ).toBe(false);
    // 传输文案不能盖过嵌套的非白名单 SQLSTATE。
    expect(
      isBuildTimePageDataError({
        message: "fetch failed",
        cause: { code: "42703", message: 'column "nope" does not exist' },
      }),
    ).toBe(false);
  });

  it("传输层仅在整条链没有任何库侧／PostgREST code 时生效", () => {
    expect(isBuildTimePageDataError(new TypeError("fetch failed"))).toBe(true);
    expect(isBuildTimePageDataError(Object.assign(new Error("fetch failed"), { code: "ECONNREFUSED" }))).toBe(true);
    expect(
      isBuildTimePageDataError({
        message: "TypeError: fetch failed",
        cause: Object.assign(new Error("connect"), { code: "ECONNREFUSED" }),
      }),
    ).toBe(true);
    // 5 字符 Node errno（EPERM／EINTR／E2BIG）不是 SQLSTATE；不应阻断传输降级。
    expect(
      isBuildTimePageDataError({
        message: "fetch failed",
        cause: Object.assign(new Error("operation not permitted"), { code: "EPERM" }),
      }),
    ).toBe(true);
    expect(
      isBuildTimePageDataError({
        message: "fetch failed",
        cause: Object.assign(new Error("interrupted"), { code: "EINTR" }),
      }),
    ).toBe(true);
    expect(
      isBuildTimePageDataError({
        message: "fetch failed",
        cause: Object.assign(new Error("arg list too long"), { code: "E2BIG" }),
      }),
    ).toBe(true);
    // 链上已有库侧 code（哪怕也在白名单）时仍按 code 判定，不再走「仅传输」捷径；
    // 白名单码仍可降级，非白名单码必须失败（见上一用例）。
    expect(
      isBuildTimePageDataError({
        message: "fetch failed",
        cause: { code: "57014", message: "canceling statement due to statement timeout" },
      }),
    ).toBe(true);
    expect(
      isBuildTimePageDataError({
        message: "fetch failed",
        cause: { code: "23505", message: "unique_violation" },
      }),
    ).toBe(false);
  });

  it("08xxx／53xxx／57P0x 前缀只匹配恰好 5 字符的 SQLSTATE", () => {
    expect(isBuildTimePageDataError({ code: "08006", message: "connection_failure" })).toBe(true);
    expect(isBuildTimePageDataError({ code: "53100", message: "disk_full" })).toBe(true);
    expect(isBuildTimePageDataError({ code: "57P01", message: "admin_shutdown" })).toBe(true);
    expect(isBuildTimePageDataError({ code: "57P03", message: "cannot_connect_now" })).toBe(true);
    // 过短／过长／后缀噪声不得因前缀命中而降级。
    expect(isBuildTimePageDataError({ code: "08", message: "too short" })).toBe(false);
    expect(isBuildTimePageDataError({ code: "0800", message: "four chars" })).toBe(false);
    expect(isBuildTimePageDataError({ code: "080061", message: "six chars" })).toBe(false);
    expect(isBuildTimePageDataError({ code: "08FOOBAR", message: "too long" })).toBe(false);
    expect(isBuildTimePageDataError({ code: "531001", message: "six chars" })).toBe(false);
    expect(isBuildTimePageDataError({ code: "57P03X", message: "six chars" })).toBe(false);
    expect(isBuildTimePageDataError({ code: "57P0", message: "four chars" })).toBe(false);
  });
});

describe("页面数据加载失败", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    connection.mockClear();
    reportHandledError.mockClear();
  });

  it("运行期重新抛出，让 ISR 继续提供上一次成功的页面", async () => {
    const error = new Error("db down");
    await expect(handlePageDataError("home", error)).rejects.toBe(error);
    expect(connection).not.toHaveBeenCalled();
  });

  it("构建期对 PGRST205 只 warn 并降级，不阻断构建", async () => {
    vi.stubEnv("NEXT_PHASE", "phase-production-build");
    const error = { code: "PGRST205", message: "Could not find the table 'public.v_media_cards' in the schema cache" };
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    await expect(handlePageDataError("sitemap", error)).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalledWith(
      "[build-degrade] Database error while fetching sitemap during build, falling back to empty content:",
      error,
    );
    expect(connection).toHaveBeenCalledTimes(1);
  });

  it("构建期对 57014 只 warn 并降级，不阻断构建", async () => {
    vi.stubEnv("NEXT_PHASE", "phase-production-build");
    const error = { code: "57014", message: "canceling statement due to statement timeout" };
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    await expect(handlePageDataError("home", error)).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalledWith(
      "[build-degrade] Database error while fetching home during build, falling back to empty content:",
      error,
    );
    expect(connection).toHaveBeenCalledTimes(1);
  });

  it("构建期对白名单连接错误只 warn 并降级，不阻断构建", async () => {
    vi.stubEnv("NEXT_PHASE", "phase-production-build");
    const error = new MediaRepositoryError("fetch home top media", {
      code: "08006",
      message: "connection_failure",
    });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    await expect(handlePageDataError("home", error)).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalled();
    expect(String(warn.mock.calls[0]?.[0])).toContain("[build-degrade]");
    expect(connection).toHaveBeenCalledTimes(1);
  });

  it("构建期 42703 仍抛出，不吞掉编程缺陷", async () => {
    vi.stubEnv("NEXT_PHASE", "phase-production-build");
    const error = { code: "42703", message: 'column "missing_col" does not exist' };
    await expect(handlePageDataError("home", error)).rejects.toBe(error);
    expect(connection).not.toHaveBeenCalled();
  });

  it("构建期非数据库错误仍抛出，不吞掉", async () => {
    vi.stubEnv("NEXT_PHASE", "phase-production-build");
    const error = new Error("programming bug");
    await expect(handlePageDataError("home", error)).rejects.toBe(error);
    expect(connection).not.toHaveBeenCalled();
  });
});

describe("mapWithConcurrency", () => {
  it("限制同时运行的任务数并保持结果顺序", async () => {
    let inflight = 0;
    let maxInflight = 0;
    const started: number[] = [];
    const values = await mapWithConcurrency([1, 2, 3, 4, 5], 2, async (item, index) => {
      started.push(index);
      inflight += 1;
      maxInflight = Math.max(maxInflight, inflight);
      await new Promise((resolve) => setTimeout(resolve, 20));
      inflight -= 1;
      return item * 10;
    });
    expect(values).toEqual([10, 20, 30, 40, 50]);
    expect(maxInflight).toBeLessThanOrEqual(2);
    expect(started).toEqual([0, 1, 2, 3, 4]);
  });
});

describe("loadSettledSections", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    connection.mockClear();
    reportHandledError.mockClear();
  });

  it("全部成功时原样返回，不调用 connection", async () => {
    const values = await loadSettledSections("home", [
      { label: "a", load: async () => 1, fallback: 0 },
      { label: "b", load: async () => "ok", fallback: "" },
    ]);
    expect(values).toEqual([1, "ok"]);
    expect(connection).not.toHaveBeenCalled();
    expect(reportHandledError).not.toHaveBeenCalled();
  });

  it("运行期单块失败时用 fallback 降级，并 connection 退出 Full Route Cache", async () => {
    const boom = new Error("timeout");
    const values = await loadSettledSections("movies page", [
      { label: "stats", load: async () => ({ total: 3 }), fallback: null },
      {
        label: "watched cards",
        load: async () => {
          throw boom;
        },
        fallback: [],
      },
    ]);
    expect(values).toEqual([{ total: 3 }, []]);
    expect(reportHandledError).toHaveBeenCalledWith("Failed to fetch movies page watched cards:", boom);
    expect(connection).toHaveBeenCalledTimes(1);
  });

  it("运行期全部失败时先 reportHandledError 一次再抛出，保留 ISR 旧页", async () => {
    const boom = new Error("all down");
    await expect(
      loadSettledSections("home", [
        {
          label: "a",
          load: async () => {
            throw boom;
          },
          fallback: 0,
        },
        {
          label: "b",
          load: async () => {
            throw new Error("also down");
          },
          fallback: "",
        },
      ]),
    ).rejects.toBe(boom);
    expect(reportHandledError).toHaveBeenCalledTimes(1);
    expect(reportHandledError).toHaveBeenCalledWith("Failed to fetch home:", boom);
    expect(connection).not.toHaveBeenCalled();
  });

  it("构建期 PGRST205 单块失败时用 fallback + warn，并 connection 退出 Full Route Cache", async () => {
    vi.stubEnv("NEXT_PHASE", "phase-production-build");
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const missing = { code: "PGRST205", message: "Could not find the table" };
    const values = await loadSettledSections("series page", [
      {
        label: "stats",
        load: async () => {
          throw new MediaRepositoryError("fetch media stats", missing);
        },
        fallback: null,
      },
      { label: "cards", load: async () => ["a"], fallback: [] },
    ]);
    expect(values).toEqual([null, ["a"]]);
    expect(connection).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalled();
    expect(String(warn.mock.calls[0]?.[0])).toContain("[build-degrade]");
    warn.mockRestore();
  });

  it("构建期 57014 全部失败时用 fallback + warn，并 connection 退出 Full Route Cache", async () => {
    vi.stubEnv("NEXT_PHASE", "phase-production-build");
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const timeout = { code: "57014", message: "canceling statement due to statement timeout" };
    const values = await loadSettledSections("home", [
      {
        label: "release year stats",
        load: async () => {
          throw new MediaRepositoryError("fetch release year stats", timeout);
        },
        fallback: [],
      },
      {
        label: "top media",
        load: async () => {
          throw new MediaRepositoryError("fetch home top media", timeout);
        },
        fallback: { movie: [], tv_show: [], album: [], book: [] },
      },
    ]);
    expect(values).toEqual([[], { movie: [], tv_show: [], album: [], book: [] }]);
    expect(connection).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalled();
    expect(String(warn.mock.calls[0]?.[0])).toContain("[build-degrade]");
    warn.mockRestore();
  });

  it("构建期连接类库错误单块失败时降级，并 connection 退出 Full Route Cache", async () => {
    vi.stubEnv("NEXT_PHASE", "phase-production-build");
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const boom = { code: "08006", message: "connection_failure" };
    const values = await loadSettledSections("series page", [
      {
        label: "stats",
        load: async () => {
          throw boom;
        },
        fallback: null,
      },
      { label: "cards", load: async () => ["a"], fallback: [] },
    ]);
    expect(values).toEqual([null, ["a"]]);
    expect(connection).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it("构建期 42703 仍抛出，不降级", async () => {
    vi.stubEnv("NEXT_PHASE", "phase-production-build");
    const boom = { code: "42703", message: 'column "missing_col" does not exist' };
    await expect(
      loadSettledSections("series page", [
        {
          label: "stats",
          load: async () => {
            throw boom;
          },
          fallback: null,
        },
        { label: "cards", load: async () => ["a"], fallback: [] },
      ]),
    ).rejects.toBe(boom);
    expect(connection).not.toHaveBeenCalled();
  });

  it("构建期非数据库错误仍抛出", async () => {
    vi.stubEnv("NEXT_PHASE", "phase-production-build");
    const boom = new Error("programming bug");
    await expect(
      loadSettledSections("series page", [
        {
          label: "stats",
          load: async () => {
            throw boom;
          },
          fallback: null,
        },
        { label: "cards", load: async () => ["a"], fallback: [] },
      ]),
    ).rejects.toBe(boom);
  });

  it("默认并发上限约 3：五个区块不会同时起跑", async () => {
    let inflight = 0;
    let maxInflight = 0;
    const section = (label: string) => ({
      label,
      load: async () => {
        inflight += 1;
        maxInflight = Math.max(maxInflight, inflight);
        await new Promise((resolve) => setTimeout(resolve, 30));
        inflight -= 1;
        return label;
      },
      fallback: "x",
    });
    const values = await loadSettledSections("home", [
      section("a"),
      section("b"),
      section("c"),
      section("d"),
      section("e"),
    ]);
    expect(values).toEqual(["a", "b", "c", "d", "e"]);
    expect(maxInflight).toBeLessThanOrEqual(3);
  });
});
