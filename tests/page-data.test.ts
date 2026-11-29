import { afterEach, describe, expect, it, vi } from "vitest";

const connection = vi.hoisted(() => vi.fn(async () => undefined));
const reportHandledError = vi.hoisted(() => vi.fn());

vi.mock("next/server", () => ({
  connection: () => connection(),
}));
vi.mock("@/lib/report-error", () => ({
  reportHandledError: (...args: unknown[]) => reportHandledError(...args),
}));

const { handlePageDataError, loadSettledSections } = await import("@/lib/functions/page-data");

describe("页面数据加载失败", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    connection.mockClear();
    reportHandledError.mockClear();
  });

  it("运行期重新抛出，让 ISR 继续提供上一次成功的页面", () => {
    const error = new Error("db down");
    expect(() => handlePageDataError("home", error)).toThrow(error);
  });

  it("构建期只记录并降级，避免数据库不可用阻断构建", () => {
    vi.stubEnv("NEXT_PHASE", "phase-production-build");
    const error = new Error("db down");
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => handlePageDataError("home", error)).not.toThrow();
    expect(log).toHaveBeenCalledWith("Failed to fetch home data during build, falling back to empty content:", error);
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

  it("构建期单块失败时用 fallback，不抛出、不 connection", async () => {
    vi.stubEnv("NEXT_PHASE", "phase-production-build");
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const values = await loadSettledSections("series page", [
      {
        label: "stats",
        load: async () => {
          throw new Error("outage");
        },
        fallback: null,
      },
      { label: "cards", load: async () => ["a"], fallback: [] },
    ]);
    expect(values).toEqual([null, ["a"]]);
    expect(connection).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });
});
