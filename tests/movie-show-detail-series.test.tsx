import { render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { MediaCard } from "@/lib/types";

vi.mock("next/image", () => ({
  default: ({ alt, ...props }: { alt: string }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img alt={alt} {...props} />
  ),
}));
vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: { href: string; children: ReactNode }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/lib/functions/cached-media", () => ({
  getCachedMediaById: vi.fn(),
  getCachedSeasonsBySeriesId: vi.fn(),
}));
vi.mock("@/lib/functions/media-repo", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/functions/media-repo")>();
  return {
    ...actual,
    getRelatedBySeries: vi.fn(),
  };
});

import { RelatedMovies } from "@/app/movies/[id]/page";
import { RelatedSeries } from "@/app/shows/[id]/page";
import { getRelatedBySeries } from "@/lib/functions/media-repo";

const movieId = "1343ecc9-a87d-45c1-a9df-31431387948c";
const siblingMovieId = "2343ecc9-a87d-45c1-a9df-31431387948c";
const showId = "3343ecc9-a87d-45c1-a9df-31431387948c";
const siblingShowId = "4343ecc9-a87d-45c1-a9df-31431387948c";

function movieCard(overrides: Partial<MediaCard> = {}): MediaCard {
  return {
    id: siblingMovieId,
    title: "钢铁侠2",
    date: "2010-05-07",
    release_year: "2010",
    rating: null,
    genres: [],
    languages: [],
    cover_url: "https://image.tmdb.org/t/p/w342/movie.jpg",
    type: "movies",
    dbType: "movie",
    ...overrides,
  };
}

function showCard(overrides: Partial<MediaCard> = {}): MediaCard {
  return {
    id: siblingShowId,
    title: "第一季续篇",
    date: "2020-01-01",
    release_year: "2020",
    rating: null,
    genres: [],
    languages: [],
    cover_url: "https://image.tmdb.org/t/p/w342/show.jpg",
    type: "shows",
    dbType: "tv_show",
    ...overrides,
  };
}

describe("电影／剧集详情页系列行 showSeriesPosition", () => {
  beforeEach(() => {
    vi.mocked(getRelatedBySeries).mockReset();
  });

  it("电影系列行开启角标：有 seriesPosition 显示「第 N 部」", async () => {
    vi.mocked(getRelatedBySeries).mockResolvedValue([movieCard({ seriesPosition: 2 })]);

    render(await RelatedMovies({ seriesNames: ["钢铁侠"], currentId: movieId }));

    expect(screen.getByRole("heading", { name: "《钢铁侠》系列" })).toBeInTheDocument();
    const badge = screen.getByTestId("media-card-series-position");
    expect(badge).toHaveTextContent("第2部");
    expect(badge).toHaveAttribute("aria-label", "系列第2部");
    expect(screen.getByRole("link", { name: /钢铁侠2/ })).toHaveAttribute("href", `/movies/${siblingMovieId}`);
    expect(getRelatedBySeries).toHaveBeenCalledWith("钢铁侠", movieId);
  });

  it("剧集系列行开启角标：有 seriesPosition 显示「第 N 部」", async () => {
    vi.mocked(getRelatedBySeries).mockResolvedValue([showCard({ seriesPosition: 3, title: "第三部" })]);

    render(await RelatedSeries({ seriesNames: ["某系列"], currentId: showId }));

    expect(screen.getByRole("heading", { name: "《某系列》系列" })).toBeInTheDocument();
    const badge = screen.getByTestId("media-card-series-position");
    expect(badge).toHaveTextContent("第3部");
    expect(badge).toHaveAttribute("aria-label", "系列第3部");
    expect(screen.getByRole("link", { name: /第三部/ })).toHaveAttribute("href", `/shows/${siblingShowId}`);
  });

  it("缺 seriesPosition 时仍渲染系列行，但不显示角标、不编造序号", async () => {
    vi.mocked(getRelatedBySeries).mockResolvedValue([
      movieCard({ id: "a", title: "甲", seriesPosition: null }),
      movieCard({ id: "b", title: "乙" }),
    ]);

    render(await RelatedMovies({ seriesNames: ["漫威"], currentId: movieId }));

    expect(screen.getByRole("heading", { name: "《漫威》系列" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /甲/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /乙/ })).toBeInTheDocument();
    expect(screen.queryByTestId("media-card-series-position")).not.toBeInTheDocument();
    expect(screen.queryByText(/第\d+部/)).not.toBeInTheDocument();
  });

  it("系列无其他条目时不渲染", async () => {
    vi.mocked(getRelatedBySeries).mockResolvedValue([]);

    const { container } = render(await RelatedSeries({ seriesNames: ["空系列"], currentId: showId }));

    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByRole("heading", { name: /系列/ })).not.toBeInTheDocument();
  });

  it("混合序位：只给有 position 的卡片显示角标", async () => {
    vi.mocked(getRelatedBySeries).mockResolvedValue([
      movieCard({ id: "p2", title: "第二部", seriesPosition: 2 }),
      movieCard({ id: "pnull", title: "无序位", seriesPosition: null }),
      movieCard({ id: "p5", title: "第五部", seriesPosition: 5 }),
    ]);

    render(await RelatedMovies({ seriesNames: ["系列"], currentId: movieId }));

    const badges = screen.getAllByTestId("media-card-series-position");
    expect(badges.map((node) => node.textContent)).toEqual(["第2部", "第5部"]);
    expect(
      within(screen.getByRole("link", { name: /无序位/ })).queryByTestId("media-card-series-position"),
    ).toBeNull();
    expect(screen.queryByText("第1部")).not.toBeInTheDocument();
    expect(screen.queryByText("第3部")).not.toBeInTheDocument();
  });
});
