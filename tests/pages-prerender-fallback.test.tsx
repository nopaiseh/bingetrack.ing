import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";

const connection = vi.hoisted(() => vi.fn(async () => undefined));
const reportHandledError = vi.hoisted(() => vi.fn());

vi.mock("next/server", () => ({
  connection: () => connection(),
}));
vi.mock("@/lib/report-error", () => ({
  reportHandledError: (...args: unknown[]) => reportHandledError(...args),
}));

vi.mock("@/lib/functions/media-repo", () => ({
  fetchStatsServer: vi.fn().mockRejectedValue(new Error("Supabase outage")),
  fetchMediaCardsServer: vi.fn().mockRejectedValue(new Error("Supabase outage")),
}));

vi.mock("@/lib/functions/cached-media", () => ({
  getCachedMovieStats: vi.fn().mockRejectedValue(new Error("Supabase outage")),
  getCachedShowStats: vi.fn().mockRejectedValue(new Error("Supabase outage")),
  getCachedReleaseYearStats: vi.fn().mockRejectedValue(new Error("Supabase outage")),
  getCachedTopMediaServer: vi.fn().mockRejectedValue(new Error("Supabase outage")),
  getCachedMediaDistributionsServer: vi.fn().mockRejectedValue(new Error("Supabase outage")),
  getCachedUpcomingReleasesServer: vi.fn().mockRejectedValue(new Error("Supabase outage")),
  getCachedHomeContinue: vi.fn().mockRejectedValue(new Error("Supabase outage")),
}));

// Mock catalog and dashboard components to inspect props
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

describe("Prerender graceful fallbacks", () => {
  beforeEach(() => {
    process.env.NEXT_PHASE = "phase-production-build";
    connection.mockClear();
    reportHandledError.mockClear();
  });
  afterEach(() => {
    delete process.env.NEXT_PHASE;
  });

  it("SeriesPage 在数据加载抛错时不抛出异常并返回降级内容", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const pageJsx = await SeriesPage();
      const { getByTestId } = render(pageJsx);
      const catalogEl = getByTestId("series-catalog");
      const props = JSON.parse(catalogEl.getAttribute("data-props") || "{}");
      expect(props.watched).toEqual([]);
      expect(props.watching).toEqual([]);
      expect(props.want).toEqual([]);
      expect(props.stats).toEqual({ total: 0, watched: 0, watching: 0, want: 0, upcoming: 0 });
    } finally {
      errorSpy.mockRestore();
    }
  });

  it("MoviesPage 在数据加载抛错时不抛出异常并返回降级内容", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const pageJsx = await MoviesPage();
      const { getByTestId } = render(pageJsx);
      const catalogEl = getByTestId("movies-catalog");
      const props = JSON.parse(catalogEl.getAttribute("data-props") || "{}");
      expect(props.watched).toEqual([]);
      expect(props.want).toEqual([]);
      expect(props.stats).toEqual({ total: 0, watched: 0, want: 0, upcoming: 0 });
    } finally {
      errorSpy.mockRestore();
    }
  });

  it("HomePage 在数据加载抛错时不抛出异常并返回降级内容", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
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
    } finally {
      errorSpy.mockRestore();
    }
  });
});

describe("Runtime section degradation", () => {
  // 运行期单块失败：降级该块并 connection() 退出 ISR 写入，整页仍可渲染。
  beforeEach(() => {
    delete process.env.NEXT_PHASE;
    connection.mockClear();
    reportHandledError.mockClear();
  });

  it.each([
    ["SeriesPage", SeriesPage],
    ["MoviesPage", MoviesPage],
    ["HomePage", HomePage],
  ])("%s 在运行期数据加载抛错时降级渲染且不向上抛出", async (_name, Page) => {
    const pageJsx = await Page();
    expect(pageJsx).toBeTruthy();
    expect(connection).toHaveBeenCalled();
    expect(reportHandledError).toHaveBeenCalled();
  });
});
