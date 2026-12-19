import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { deriveDashboardStats } from "@/components/dashboard/dashboard-stats";
import MusicBookCategoryPanel from "@/components/dashboard/MusicBookCategoryPanel";
import DashboardIntro from "@/components/dashboard/DashboardIntro";
import { TABS, TAB_IDS } from "@/components/dashboard/dashboard-url";
import type { MediaCard, MediaDistributions, Summary } from "@/lib/types";
import { expectUn } from "./helpers/un-attrs";

vi.mock("@/components/AnimatedNumber", () => ({
  default: ({ value }: { value: number }) => <>{value}</>,
}));

vi.mock("@/components/LoadingSkeletons", () => ({
  PosterRowSkeleton: () => <div data-testid="poster-skeleton" />,
}));

function featuredCard(partial: Partial<MediaCard>): MediaCard {
  return {
    id: "x1",
    title: "作品",
    date: "2020-01-01",
    rating: 9,
    genres: [],
    languages: [],
    cover_url: "",
    ...partial,
  };
}

const emptyDistributions: MediaDistributions = { movies: {}, shows: {}, albums: {}, books: {} };

function statsFor(summary: Summary[] = [], year = "All Time", distributions = emptyDistributions) {
  return deriveDashboardStats(summary, year, distributions);
}

describe("MusicBookCategoryPanel", () => {
  it("shows the music empty state without zero-value charts", () => {
    render(
      <MusicBookCategoryPanel
        stats={statsFor()}
        kind="music"
        selectedYear="All Time"
        isTopMediaLoading={false}
        allTimeItems={[]}
        yearItems={[]}
      />,
    );

    expect(screen.getByRole("tabpanel")).toHaveAttribute("id", "dashboard-panel-music");
    expect(screen.getByRole("heading", { name: "暂无收听记录" })).toBeInTheDocument();
    expect(screen.queryByText("产地分布 Top 5")).not.toBeInTheDocument();
    expect(screen.queryByText("0%")).not.toBeInTheDocument();
  });

  it("shows the books empty state without distribution cards", () => {
    render(
      <MusicBookCategoryPanel
        stats={statsFor()}
        kind="books"
        selectedYear="2024"
        isTopMediaLoading={false}
        allTimeItems={[]}
        yearItems={[]}
      />,
    );

    expect(screen.getByRole("tabpanel")).toHaveAttribute("id", "dashboard-panel-books");
    expect(screen.getByRole("heading", { name: "暂无阅读记录" })).toBeInTheDocument();
    expect(screen.queryByText("主要语言 Top 5")).not.toBeInTheDocument();
  });

  it("renders album status counts, track progress, rating, and album distributions", async () => {
    const summary = [
      {
        release_year: "All Time",
        total_albums: 5,
        listened_albums: 2,
        want_albums: 3,
        total_tracks: 20,
        listened_tracks: 8,
        want_tracks: 4,
        album_avg_rating: 8.4,
      } as Summary,
    ];
    const distributions: MediaDistributions = {
      movies: {},
      shows: {},
      albums: {
        "All Time": {
          regions: [{ name: "英国", count: 2, percent: 40 }],
          languages: [{ name: "英语", count: 4, percent: 80 }],
          genres: [{ name: "摇滚", count: 3, percent: 60 }],
        },
      },
      books: {},
    };

    render(
      <MusicBookCategoryPanel
        stats={statsFor(summary, "All Time", distributions)}
        kind="music"
        selectedYear="All Time"
        isTopMediaLoading={false}
        allTimeItems={[]}
        yearItems={[]}
      />,
    );

    expect(screen.getByText("全时段 音乐 收听进度")).toBeInTheDocument();
    // 抬头「共 N 首」按曲目数，不按专辑数；精确值在 title／aria-label。
    expect(screen.getByText(/共/).parentElement).toHaveTextContent("共 20 首");
    expect(screen.getByText(/共/).parentElement).not.toHaveTextContent("5 张");
    expect(screen.getByLabelText("20")).toHaveAttribute("title", "20");
    expect(screen.getByText("已听")).toBeInTheDocument();
    expect(screen.getByText("想听")).toBeInTheDocument();
    expect(screen.getByRole("progressbar", { name: "已听 8 首，共 20 首" })).toBeInTheDocument();
    expect(screen.getByText("8.4")).toBeInTheDocument();
    expect(screen.getByText("/ 10")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /已听/ })).toHaveAttribute("href", "/search?type=album&status=watched");

    expect(await screen.findByText("产地分布 Top 5")).toBeInTheDocument();
    expect(screen.getByText("英国")).toBeInTheDocument();
    expect(screen.getByText("英语")).toBeInTheDocument();
    expect(screen.getByText("摇滚")).toBeInTheDocument();
    expect(screen.queryByText("影史精选")).not.toBeInTheDocument();
  });

  it("抬头计数上千时用千省略，title／aria-label 保留精确整数", () => {
    const summary = [
      {
        release_year: "All Time",
        total_albums: 2,
        listened_albums: 1,
        want_albums: 1,
        total_tracks: 1250,
        listened_tracks: 100,
        album_avg_rating: 8,
      } as Summary,
    ];

    render(
      <MusicBookCategoryPanel
        stats={statsFor(summary)}
        kind="music"
        selectedYear="All Time"
        isTopMediaLoading={false}
        allTimeItems={[]}
        yearItems={[]}
      />,
    );

    expect(screen.getByText(/共/).parentElement).toHaveTextContent("共 1.2千 首");
    const compact = screen.getByLabelText("1250");
    expect(compact).toHaveTextContent("1.2千");
    expect(compact).toHaveAttribute("title", "1250");
  });

  it("renders book statuses and shows 暂无评分 when rating is missing", async () => {
    const summary = [
      {
        release_year: "2024",
        total_books: 4,
        read_books: 1,
        reading_books: 1,
        want_books: 2,
        book_avg_rating: null,
      } as unknown as Summary,
    ];
    const distributions: MediaDistributions = {
      movies: {},
      shows: {},
      albums: {},
      books: {
        "2024": {
          regions: [{ name: "中国", count: 2, percent: 50 }],
          languages: [],
          genres: [{ name: "小说", count: 3, percent: 75 }],
        },
      },
    };

    render(
      <MusicBookCategoryPanel
        stats={statsFor(summary, "2024", distributions)}
        kind="books"
        selectedYear="2024"
        isTopMediaLoading={false}
        allTimeItems={[]}
        yearItems={[]}
      />,
    );

    expect(screen.getByText("2024 图书 阅读进度")).toBeInTheDocument();
    expect(screen.getByText("已读")).toBeInTheDocument();
    expect(screen.getByText("在读")).toBeInTheDocument();
    expect(screen.getByText("想读")).toBeInTheDocument();
    expect(screen.getByText("暂无评分")).toBeInTheDocument();
    expect(screen.queryByText("/ 10")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /在读/ })).toHaveAttribute(
      "href",
      "/search?type=book&status=in_progress&startYear=2024&endYear=2024",
    );
    expect(await screen.findByText("产地分布 Top 5")).toBeInTheDocument();
    expect(screen.getByText("中国")).toBeInTheDocument();
    expect(screen.getByText("小说")).toBeInTheDocument();
  });

  it("曲目总数为 0 时按空状态处理（抬头按曲目计）", () => {
    const summary = [
      {
        release_year: "All Time",
        total_albums: 2,
        listened_albums: 1,
        want_albums: 1,
        total_tracks: 0,
        listened_tracks: 0,
        album_avg_rating: 7,
      } as Summary,
    ];

    render(
      <MusicBookCategoryPanel
        stats={statsFor(summary)}
        kind="music"
        selectedYear="All Time"
        isTopMediaLoading={false}
        allTimeItems={[]}
        yearItems={[]}
      />,
    );

    expect(screen.getByRole("heading", { name: "暂无收听记录" })).toBeInTheDocument();
    expect(screen.queryByText("曲目收听进度")).not.toBeInTheDocument();
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
  });

  it("renders album featured row with view-all link and hides when empty", async () => {
    const summary = [
      {
        release_year: "All Time",
        total_albums: 2,
        listened_albums: 1,
        want_albums: 1,
        total_tracks: 10,
        listened_tracks: 4,
        album_avg_rating: 8,
      } as Summary,
    ];

    const { rerender } = render(
      <MusicBookCategoryPanel
        stats={statsFor(summary)}
        kind="music"
        selectedYear="All Time"
        isTopMediaLoading={false}
        allTimeItems={[
          featuredCard({ id: "a1", title: "夜色电台", type: "albums", dbType: "album", artists: ["林澄"] }),
        ]}
        yearItems={[]}
      />,
    );

    expect(await screen.findByRole("heading", { name: "专辑精选" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "查看全部 →" })).toHaveAttribute(
      "href",
      "/search?type=album&sort=rating_desc",
    );
    expect(screen.getByRole("heading", { name: "夜色电台" })).toBeInTheDocument();
    expect(screen.getByText("林澄")).toBeInTheDocument();

    rerender(
      <MusicBookCategoryPanel
        stats={statsFor(summary)}
        kind="music"
        selectedYear="2024"
        isTopMediaLoading={false}
        allTimeItems={[]}
        yearItems={[featuredCard({ id: "a2", title: "年度唱片", type: "albums", dbType: "album" })]}
      />,
    );
    expect(await screen.findByRole("heading", { name: "2024 年度精选" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "查看全部 →" })).toHaveAttribute(
      "href",
      "/search?type=album&sort=rating_desc&startYear=2024&endYear=2024",
    );

    rerender(
      <MusicBookCategoryPanel
        stats={statsFor(summary)}
        kind="music"
        selectedYear="All Time"
        isTopMediaLoading={false}
        allTimeItems={[]}
        yearItems={[]}
      />,
    );
    expect(screen.queryByRole("heading", { name: "专辑精选" })).not.toBeInTheDocument();
  });

  it("renders book featured row with authors and loading skeleton", async () => {
    const summary = [
      {
        release_year: "All Time",
        total_books: 3,
        read_books: 1,
        reading_books: 1,
        want_books: 1,
        book_avg_rating: 7,
      } as Summary,
    ];

    const { rerender } = render(
      <MusicBookCategoryPanel
        stats={statsFor(summary)}
        kind="books"
        selectedYear="All Time"
        isTopMediaLoading={false}
        allTimeItems={[
          featuredCard({
            id: "b1",
            title: "海边的卡夫卡",
            type: "books",
            dbType: "book",
            authors: ["村上春树", "柴田元幸"],
          }),
        ]}
        yearItems={[]}
      />,
    );

    expect(await screen.findByRole("heading", { name: "图书精选" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "查看全部 →" })).toHaveAttribute(
      "href",
      "/search?type=book&sort=rating_desc",
    );
    expect(screen.getByRole("heading", { name: "海边的卡夫卡" })).toBeInTheDocument();
    expect(screen.getByText("村上春树、柴田元幸")).toBeInTheDocument();

    rerender(
      <MusicBookCategoryPanel
        stats={statsFor(summary)}
        kind="books"
        selectedYear="2024"
        isTopMediaLoading
        allTimeItems={[]}
        yearItems={[]}
      />,
    );
    expect(screen.getByTestId("poster-skeleton")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "图书精选" })).not.toBeInTheDocument();
  });
});

describe("DashboardIntro tabs", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("exposes five tabs with keyboard switching and correct tab semantics", async () => {
    const user = userEvent.setup();
    const onSelectTab = vi.fn();

    render(
      <DashboardIntro
        selectedYear="All Time"
        totalMovies={1}
        totalSeries={1}
        totalTracks={12}
        totalBooks={1}
        completionPercent={10}
        tabs={TABS}
        tabIds={TAB_IDS}
        activeTab="总览"
        onSelectTab={onSelectTab}
        years={["All Time"]}
        onSelectYear={() => undefined}
      />,
    );

    const tabs = screen.getAllByRole("tab");
    expect(tabs).toHaveLength(5);
    expect(tabs.map((tab) => tab.textContent)).toEqual(["总览", "电影", "电视节目", "音乐", "图书"]);
    expect(screen.getByRole("tab", { name: "总览" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: "总览" })).toHaveAttribute("tabindex", "0");
    expect(screen.getByRole("tab", { name: "音乐" })).toHaveAttribute("tabindex", "-1");
    expect(screen.getByRole("tab", { name: "音乐" })).toHaveAttribute("aria-controls", "dashboard-panel-music");
    expect(screen.getByRole("tab", { name: "图书" })).toHaveAttribute("aria-controls", "dashboard-panel-books");
    for (const tab of tabs) {
      expect(tab.className).toMatch(/\bmax-sm:min-h-10\b/);
      expect(tab.className).not.toMatch(/(?:^|\s)min-h-10(?:\s|$)/);
      expect(tab.className).toMatch(/\bpx-3\b/);
    }
    const tabTrack = screen.getByRole("tablist", { name: "仪表板视图" }).querySelector("[un-flex]");
    expectUn(tabTrack, "un-flex", "wrap");
    // 页头「音乐」与音乐标签抬头均按曲目数；精确值在 aria-label。
    const musicStat = Array.from(document.querySelectorAll("dt")).find((dt) => dt.textContent === "音乐");
    expect(musicStat?.parentElement).toHaveTextContent("12");
    expect(screen.getByLabelText("12")).toHaveAttribute("title", "12");
    const completionLabel = screen.getByText("作品完成率");
    expect(completionLabel.parentElement).toHaveTextContent("10%");
    expect(screen.queryByText("完成进度")).not.toBeInTheDocument();

    screen.getByRole("tab", { name: "总览" }).focus();
    await user.keyboard("{ArrowRight}");
    expect(onSelectTab).toHaveBeenCalledWith("电影");
  });

  it("resizes the active tab highlight when the tab track or window size changes", () => {
    const observers: Array<{ callback: ResizeObserverCallback; observed: Element[] }> = [];
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observed: Element[] = [];
        callback: ResizeObserverCallback;
        constructor(callback: ResizeObserverCallback) {
          this.callback = callback;
          observers.push(this);
        }
        observe(node: Element) {
          this.observed.push(node);
        }
        disconnect() {
          this.observed = [];
        }
      },
    );

    render(
      <DashboardIntro
        selectedYear="All Time"
        totalMovies={1}
        totalSeries={1}
        totalTracks={12}
        totalBooks={1}
        completionPercent={10}
        tabs={TABS}
        tabIds={TAB_IDS}
        activeTab="图书"
        onSelectTab={() => undefined}
        years={["All Time"]}
        onSelectYear={() => undefined}
      />,
    );

    const book = screen.getByRole("tab", { name: "图书" });
    const tablist = screen.getByRole("tablist", { name: "仪表板视图" });
    Object.defineProperty(book, "offsetLeft", { configurable: true, get: () => 12 });
    Object.defineProperty(book, "offsetTop", { configurable: true, get: () => 0 });
    Object.defineProperty(book, "offsetWidth", { configurable: true, get: () => 64 });
    Object.defineProperty(book, "offsetHeight", { configurable: true, get: () => 40 });
    expect(observers.length).toBeGreaterThan(0);
    expect(observers[0]!.observed).toContain(tablist);
    expect(observers[0]!.observed).toContain(book);

    act(() => {
      observers[0]!.callback([], observers[0]! as unknown as ResizeObserver);
    });
    const pill = tablist.querySelector('[aria-hidden="true"]');
    expect(pill).toHaveStyle({ top: "0px", width: "64px", height: "40px" });
    const styleAfterFirst = (pill as HTMLElement).getAttribute("style");

    // 尺寸未变时跳过 setState，style 引用保持稳定。
    act(() => {
      window.dispatchEvent(new Event("resize"));
    });
    expect((pill as HTMLElement).getAttribute("style")).toBe(styleAfterFirst);

    Object.defineProperty(book, "offsetLeft", { configurable: true, get: () => 353 });
    Object.defineProperty(book, "offsetTop", { configurable: true, get: () => 420 });
    Object.defineProperty(book, "offsetWidth", { configurable: true, get: () => 72 });
    Object.defineProperty(book, "offsetHeight", { configurable: true, get: () => 36 });
    act(() => {
      window.dispatchEvent(new Event("resize"));
    });
    expect(pill).toHaveStyle({ top: "420px", width: "72px", height: "36px" });
  });

  it("页头计数用中文紧凑格式，精确值在 title／aria-label", () => {
    render(
      <DashboardIntro
        selectedYear="All Time"
        totalMovies={1250}
        totalSeries={12_000}
        totalTracks={999}
        totalBooks={100_000_000}
        completionPercent={22}
        tabs={TABS}
        tabIds={TAB_IDS}
        activeTab="总览"
        onSelectTab={() => undefined}
        years={["All Time"]}
        onSelectYear={() => undefined}
      />,
    );

    expect(screen.getByLabelText("1250")).toHaveTextContent("1.2千");
    expect(screen.getByLabelText("1250")).toHaveAttribute("title", "1250");
    expect(screen.getByLabelText("12000")).toHaveTextContent("1.2万");
    expect(screen.getByLabelText("999")).toHaveTextContent("999");
    expect(screen.getByLabelText("100000000")).toHaveTextContent("1亿");
  });
});
