import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import MoviesCatalog from "@/app/movies/MoviesCatalog";
import type { MediaCard } from "@/lib/types";
import type { MovieRowsData } from "@/lib/functions/media-repo/types";

vi.mock("next/image", () => ({
  default: ({ alt, ...props }: { alt: string }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img alt={alt} {...props} />
  ),
}));

function movie(partial: Partial<MediaCard> & Pick<MediaCard, "id" | "title">): MediaCard {
  return {
    date: "2020-01-01",
    release_year: "2020",
    rating: 8.5,
    genres: ["动作"],
    languages: [],
    cover_url: "",
    type: "movies",
    dbType: "movie",
    status: "watched",
    ...partial,
  };
}

const baseStats = { total: 5, watched: 3, want: 2, upcoming: 0 };

describe("MoviesCatalog 电影横滑行", () => {
  it("空行不渲染标题；有数据的行按约定顺序出现", () => {
    const movieRows: MovieRowsData = {
      next: [movie({ id: "n1", title: "下一部", seriesPosition: 2, status: "want_to_watch" })],
      top: [],
      genres: [{ name: "动作", items: [movie({ id: "g1", title: "动作片" })] }],
    };

    render(
      <MoviesCatalog
        watched={[movie({ id: "w1", title: "已看片" })]}
        want={[movie({ id: "t1", title: "想看片", status: "want_to_watch" })]}
        stats={baseStats}
        movieRows={movieRows}
      />,
    );

    expect(screen.getByRole("heading", { name: "继续看下一部" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "我已看" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "我想看" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "我的高分片" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "动作" })).toBeInTheDocument();

    const rowTitles = ["继续看下一部", "我已看", "我想看", "动作"];
    const headings = screen
      .getAllByRole("heading", { level: 2 })
      .map((node) => node.textContent)
      .filter((text) => rowTitles.includes(text ?? ""));
    expect(headings).toEqual(rowTitles);
  });

  it("三行皆空时不出现新行标题，仍保留已看／想看", () => {
    render(
      <MoviesCatalog
        watched={[movie({ id: "w1", title: "已看片" })]}
        want={[]}
        stats={baseStats}
        movieRows={{ next: [], top: [], genres: [] }}
      />,
    );

    expect(screen.queryByRole("heading", { name: "继续看下一部" })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "我的高分片" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "我已看" })).toBeInTheDocument();
  });

  it("高分行与类型行带正确的查看全部链接；继续看下一部无查看全部", () => {
    const movieRows: MovieRowsData = {
      next: [movie({ id: "n1", title: "下一部", seriesPosition: 1, status: "want_to_watch" })],
      top: [movie({ id: "top1", title: "高分", rating: 9.2 })],
      genres: [{ name: "科幻/奇幻", items: [movie({ id: "g1", title: "科幻片", genres: ["科幻/奇幻"] })] }],
    };

    render(
      <MoviesCatalog
        watched={[movie({ id: "w1", title: "已看片" })]}
        want={[]}
        stats={baseStats}
        movieRows={movieRows}
      />,
    );

    const viewAll = screen.getAllByRole("link", { name: /查看全部/ }).map((link) => link.getAttribute("href"));
    expect(viewAll).toEqual([
      "/search?type=movie&status=watched",
      "/search?type=movie&status=watched&sort=rating_desc",
      `/search?type=movie&genre=${encodeURIComponent("科幻/奇幻")}`,
    ]);
    expect(screen.getByTestId("media-card-series-position")).toHaveTextContent("第1部");
  });
});
