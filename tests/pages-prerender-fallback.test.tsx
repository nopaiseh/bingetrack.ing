import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";

const connection = vi.hoisted(() => vi.fn(async () => undefined));
const reportHandledError = vi.hoisted(() => vi.fn());
const getCachedMovieStats = vi.hoisted(() => vi.fn());
const getCachedMovieRows = vi.hoisted(() => vi.fn());
const getCachedShowStats = vi.hoisted(() => vi.fn());
const fetchMediaCardsServer = vi.hoisted(() => vi.fn());
const getCachedReleaseYearStats = vi.hoisted(() => vi.fn());
const getCachedHomeTopMediaServer = vi.hoisted(() => vi.fn());
const getCachedMediaDistributionsServer = vi.hoisted(() => vi.fn());
const getCachedUpcomingReleasesServer = vi.hoisted(() => vi.fn());
const getCachedHomeContinue = vi.hoisted(() => vi.fn());
const getCachedListenedSongStats = vi.hoisted(() => vi.fn());
const getCachedReadBookStats = vi.hoisted(() => vi.fn());

vi.mock("next/server", () => ({
  connection: () => connection(),
}));
vi.mock("@/lib/report-error", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/report-error")>();
  return {
    ...actual,
    reportHandledError: (...args: unknown[]) => reportHandledError(...args),
  };
});

vi.mock("@/lib/functions/media-repo", () => ({
  fetchStatsServer: vi.fn().mockRejectedValue({ code: "PGRST205", message: "Could not find the table" }),
  fetchMediaCardsServer: (...args: unknown[]) => fetchMediaCardsServer(...args),
}));

vi.mock("@/lib/functions/cached-media", () => ({
  getCachedMovieStats: (...args: unknown[]) => getCachedMovieStats(...args),
  getCachedMovieRows: (...args: unknown[]) => getCachedMovieRows(...args),
  getCachedShowStats: (...args: unknown[]) => getCachedShowStats(...args),
  getCachedReleaseYearStats: (...args: unknown[]) => getCachedReleaseYearStats(...args),
  getCachedHomeTopMediaServer: (...args: unknown[]) => getCachedHomeTopMediaServer(...args),
  getCachedMediaDistributionsServer: (...args: unknown[]) => getCachedMediaDistributionsServer(...args),
  getCachedUpcomingReleasesServer: (...args: unknown[]) => getCachedUpcomingReleasesServer(...args),
  getCachedHomeContinue: (...args: unknown[]) => getCachedHomeContinue(...args),
}));

vi.mock("@/lib/functions/dashboard-supplement-repo", () => ({
  getCachedListenedSongStats,
  getCachedReadBookStats,
}));

vi.mock("@/app/shows/ShowsCatalog", () => ({
  default: (props: unknown) => <div data-testid="series-catalog" data-props={JSON.stringify(props)} />,
}));

vi.mock("@/app/movies/MoviesCatalog", () => ({
  default: (props: unknown) => <div data-testid="movies-catalog" data-props={JSON.stringify(props)} />,
}));

vi.mock("@/app/HomeDashboard", () => ({
  default: (props: unknown) => <div data-testid="home-dashboard" data-props={JSON.stringify(props)} />,
}));

import SeriesPage from "@/app/shows/page";
import MoviesPage from "@/app/movies/page";
import HomePage from "@/app/page";

/** 构建期对缺 schema／语句超时／通用库错误降级；运行期仍作失败。 */
const schemaMissing = {
  code: "PGRST205",
  message: "Could not find the table 'public.v_media_cards' in the schema cache",
};
const statementTimeout = {
  code: "57014",
  message: "canceling statement due to statement timeout",
};
const genericDbError = {
  code: "08006",
  message: "connection_failure",
};
const runtimeOutage = new Error("Supabase outage");

function rejectAll(error: unknown = runtimeOutage) {
  getCachedMovieStats.mockRejectedValue(error);
  getCachedMovieRows.mockRejectedValue(error);
  getCachedShowStats.mockRejectedValue(error);
  fetchMediaCardsServer.mockRejectedValue(error);
  getCachedReleaseYearStats.mockRejectedValue(error);
  getCachedHomeTopMediaServer.mockRejectedValue(error);
  getCachedMediaDistributionsServer.mockRejectedValue(error);
  getCachedUpcomingReleasesServer.mockRejectedValue(error);
  getCachedHomeContinue.mockRejectedValue(error);
  getCachedListenedSongStats.mockRejectedValue(error);
  getCachedReadBookStats.mockRejectedValue(error);
}

async function expectDegradedHomePage(warnSpy: ReturnType<typeof vi.spyOn>) {
  const pageJsx = await HomePage();
  const { getByTestId, container } = render(pageJsx);
  const jsonLd = JSON.parse(container.querySelector('script[type="application/ld+json"]')?.textContent ?? "");
  expect(jsonLd["@type"]).toBe("WebSite");
  expect(jsonLd.potentialAction.target.urlTemplate).toContain("/search?q={search_term_string}");
  const dashboardEl = getByTestId("home-dashboard");
  const props = JSON.parse(dashboardEl.getAttribute("data-props") || "{}");
  expect(props.summary).toEqual([]);
  expect(props.topMovies).toEqual([]);
  expect(props.topSeries).toEqual([]);
  expect(props.topAlbums).toEqual([]);
  expect(props.topBooks).toEqual([]);
  expect(props.upcoming).toEqual([]);
  expect(props.continueWatching).toEqual([]);
  expect(props.continueListening).toEqual([]);
  expect(props.distributions).toBeDefined();
  expect(warnSpy).toHaveBeenCalled();
  expect(connection).toHaveBeenCalled();
}

describe("Prerender graceful fallbacks", () => {
  beforeEach(() => {
    process.env.NEXT_PHASE = "phase-production-build";
    connection.mockClear();
    reportHandledError.mockClear();
    rejectAll(schemaMissing);
  });
  afterEach(() => {
    delete process.env.NEXT_PHASE;
  });

  it("SeriesPage 在 schema cache 缺失时不抛出异常并返回降级内容", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const pageJsx = await SeriesPage();
      const { getByTestId } = render(pageJsx);
      const catalogEl = getByTestId("series-catalog");
      const props = JSON.parse(catalogEl.getAttribute("data-props") || "{}");
      expect(props.watched).toEqual([]);
      expect(props.watching).toEqual([]);
      expect(props.want).toEqual([]);
      expect(props.stats).toBeNull();
      expect(warnSpy).toHaveBeenCalled();
      expect(connection).toHaveBeenCalled();
    } finally {
      warnSpy.mockRestore();
    }
  });

  it("MoviesPage 在 schema cache 缺失时不抛出异常并返回降级内容", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const pageJsx = await MoviesPage();
      const { getByTestId } = render(pageJsx);
      const catalogEl = getByTestId("movies-catalog");
      const props = JSON.parse(catalogEl.getAttribute("data-props") || "{}");
      expect(props.watched).toEqual([]);
      expect(props.want).toEqual([]);
      expect(props.movieRows).toEqual({ next: [], top: [], genres: [] });
      expect(props.stats).toBeNull();
      expect(warnSpy).toHaveBeenCalled();
      expect(connection).toHaveBeenCalled();
    } finally {
      warnSpy.mockRestore();
    }
  });

  it("HomePage 在 schema cache 缺失时不抛出异常并返回降级内容", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      await expectDegradedHomePage(warnSpy);
    } finally {
      warnSpy.mockRestore();
    }
  });

  it("HomePage 在 Postgres 57014 时不抛出异常并返回降级内容", async () => {
    rejectAll(statementTimeout);
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      await expectDegradedHomePage(warnSpy);
    } finally {
      warnSpy.mockRestore();
    }
  });

  it("HomePage 在通用数据库错误时不抛出异常并返回降级内容", async () => {
    rejectAll(genericDbError);
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      await expectDegradedHomePage(warnSpy);
    } finally {
      warnSpy.mockRestore();
    }
  });

  it("MoviesPage／SeriesPage 在 57014 时同样降级而不阻断构建", async () => {
    rejectAll(statementTimeout);
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      await expect(MoviesPage()).resolves.toBeTruthy();
      await expect(SeriesPage()).resolves.toBeTruthy();
      expect(connection).toHaveBeenCalled();
      expect(warnSpy).toHaveBeenCalled();
    } finally {
      warnSpy.mockRestore();
    }
  });
});

describe("Runtime section degradation", () => {
  beforeEach(() => {
    delete process.env.NEXT_PHASE;
    connection.mockClear();
    reportHandledError.mockClear();
  });

  it("全部区块失败时抛出，保留 ISR 旧页", async () => {
    rejectAll();
    await expect(MoviesPage()).rejects.toThrow("Supabase outage");
    await expect(SeriesPage()).rejects.toThrow("Supabase outage");
    await expect(HomePage()).rejects.toThrow("Supabase outage");
    expect(connection).not.toHaveBeenCalled();
  });

  it("歌曲补充统计失败时保留首页年度统计和图书页数，而非误报零", async () => {
    getCachedReleaseYearStats.mockResolvedValue([{ release_year: "All Time", listened_tracks: 2, read_books: 1 }]);
    getCachedHomeTopMediaServer.mockResolvedValue({ movie: [], tv_show: [], album: [], book: [] });
    getCachedMediaDistributionsServer.mockResolvedValue({ movies: {}, shows: {}, albums: {}, books: {} });
    getCachedUpcomingReleasesServer.mockResolvedValue([]);
    getCachedHomeContinue.mockResolvedValue({ watching: [], listening: [], reading: [] });
    getCachedListenedSongStats.mockRejectedValue(new Error("songs timeout"));
    getCachedReadBookStats.mockResolvedValue({ "All Time": { read_book_pages: 416, known_book_pages: 1 } });
    const { getByTestId } = render(await HomePage());
    const props = JSON.parse(getByTestId("home-dashboard").getAttribute("data-props") || "{}");
    expect(props.summary).toEqual([
      { release_year: "All Time", listened_tracks: 2, read_books: 1, read_book_pages: 416, known_book_pages: 1 },
    ]);
    expect(connection).toHaveBeenCalled();
    expect(reportHandledError).toHaveBeenCalled();
  });

  it("仅统计失败时降级渲染且 stats 为 null", async () => {
    getCachedMovieStats.mockRejectedValue(new Error("stats timeout"));
    getCachedMovieRows.mockResolvedValue({ next: [], top: [], genres: [] });
    fetchMediaCardsServer.mockResolvedValue([]);
    const pageJsx = await MoviesPage();
    const { getByTestId } = render(pageJsx);
    const props = JSON.parse(getByTestId("movies-catalog").getAttribute("data-props") || "{}");
    expect(props.stats).toBeNull();
    expect(props.watched).toEqual([]);
    expect(connection).toHaveBeenCalled();
    expect(reportHandledError).toHaveBeenCalled();
  });

  it("仅电影横滑行失败时降级为空行且仍调用统计缓存", async () => {
    getCachedMovieStats.mockResolvedValue({ total: 1, watched: 1, watching: 0, want: 0, upcoming: 0 });
    getCachedMovieRows.mockRejectedValue(new Error("movie rows timeout"));
    fetchMediaCardsServer.mockResolvedValue([]);
    const pageJsx = await MoviesPage();
    const { getByTestId } = render(pageJsx);
    const props = JSON.parse(getByTestId("movies-catalog").getAttribute("data-props") || "{}");
    expect(props.movieRows).toEqual({ next: [], top: [], genres: [] });
    expect(props.stats).toEqual({ total: 1, watched: 1, want: 0, upcoming: 0 });
    expect(getCachedMovieStats).toHaveBeenCalled();
    expect(connection).toHaveBeenCalled();
    expect(reportHandledError).toHaveBeenCalled();
  });
});
