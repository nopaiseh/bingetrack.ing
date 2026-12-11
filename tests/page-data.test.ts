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
  it("覆盖缺 schema、57014、通用库错误、仓库包装与不可达网络错误", () => {
    expect(isBuildTimePageDataError({ code: "PGRST205", message: "missing" })).toBe(true);
    expect(isBuildTimePageDataError({ code: "57014", message: "canceling statement due to statement timeout" })).toBe(
      true,
    );
    expect(isBuildTimePageDataError({ code: "08006", message: "connection_failure" })).toBe(true);
    expect(
      isBuildTimePageDataError(new MediaRepositoryError("fetch home top media", { code: "XX000", message: "boom" })),
    ).toBe(true);
    expect(isBuildTimePageDataError(Object.assign(new Error("fetch failed"), { code: "ECONNREFUSED" }))).toBe(true);
    expect(isBuildTimePageDataError(new Error("programming bug"))).toBe(false);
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
      "Database error while fetching sitemap during build, falling back to empty content:",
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
      "Database error while fetching home during build, falling back to empty content:",
      error,
    );
    expect(connection).toHaveBeenCalledTimes(1);
  });

  it("构建期对通用库错误只 warn 并降级，不阻断构建", async () => {
    vi.stubEnv("NEXT_PHASE", "phase-production-build");
    const error = new MediaRepositoryError("fetch home top media", {
      code: "XX000",
      message: "database error",
    });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    await expect(handlePageDataError("home", error)).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalled();
    expect(connection).toHaveBeenCalledTimes(1);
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
    warn.mockRestore();
  });

  it("构建期通用库错误单块失败时降级，并 connection 退出 Full Route Cache", async () => {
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
