import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import BookInformation from "@/components/BookInformation";
import type { Media } from "@/lib/types";

vi.mock("next/image", () => ({
  default: ({ alt, ...props }: { alt: string }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img alt={alt} {...props} />
  ),
}));

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
}));

const base: Media = {
  id: "book-1",
  title: "测试图书",
  date: "2020-05-01",
  release_year: 2020,
  rating: 8.5,
  genres: ["小说"],
  languages: ["中文"],
  cover_url: "",
  type: "books",
  status: "in_progress",
  authors: ["作者甲"],
  summary: "一段简介。",
};

describe("BookInformation", () => {
  it("显示三态阅读状态与作者／出版社／页数", () => {
    render(<BookInformation media={base} publisher="测试出版社" pageCount={320} />);

    expect(screen.getByRole("heading", { name: "测试图书" })).toBeInTheDocument();
    expect(document.querySelector("[data-poster]")).toHaveAttribute("data-shape", "portrait");
    expect(screen.getByText("8.5").closest(".detail-rating")).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "阅读状态" })).toBeInTheDocument();
    expect(screen.getByText("想读")).toBeInTheDocument();
    expect(screen.getByText("在读")).toBeInTheDocument();
    expect(screen.getByText("读过")).toBeInTheDocument();
    expect(screen.getAllByText("作者甲").length).toBeGreaterThan(0);
    expect(screen.getAllByRole("link", { name: "作者甲" })[0]).toHaveAttribute(
      "href",
      "/search?q=%E4%BD%9C%E8%80%85%E7%94%B2&creditRole=author",
    );
    expect(screen.getAllByText("测试出版社").length).toBeGreaterThan(0);
    expect(screen.getAllByText(/320/).length).toBeGreaterThan(0);
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
  });

  it("字段为空时不显示出版社与页数", () => {
    render(<BookInformation media={{ ...base, authors: [] }} publisher={null} pageCount={null} />);
    expect(screen.queryByText("出版社")).not.toBeInTheDocument();
    expect(screen.queryByText("页数")).not.toBeInTheDocument();
  });

  it("显示系列标签，且无评分时写未评分", () => {
    render(
      <BookInformation
        media={{
          ...base,
          rating: null,
          status: "want_to_watch",
          series: ["马尔克斯作品"],
          genres: [],
          languages: [],
          alternate_title: null,
          cover_url: "https://image.tmdb.org/t/p/w500/book.jpg",
        }}
        publisher="  "
        pageCount={0}
      />,
    );
    expect(screen.getByText("马尔克斯作品")).toBeInTheDocument();
    expect(screen.getByText("未评分")).toBeInTheDocument();
    expect(document.querySelector("[data-poster] img")).toBeTruthy();
    expect(screen.queryByText("出版社")).not.toBeInTheDocument();
    expect(screen.queryByText("页数")).not.toBeInTheDocument();
  });

  it("可渲染 relatedContent 相关作品区块", () => {
    render(
      <BookInformation media={base} relatedContent={<div data-testid="related-books">《马尔克斯作品》系列</div>} />,
    );
    expect(screen.getByTestId("related-books")).toHaveTextContent("《马尔克斯作品》系列");
  });

  it("简介 Option A：fullWidth + 移动四行／桌面十行", () => {
    render(<BookInformation media={base} publisher="测试出版社" pageCount={320} />);
    const copy = screen.getByText("一段简介。");
    expect(copy).toHaveClass("min-w-0", "clamped-copy-n", "clamped-copy-n--lg");
    expect(copy).not.toHaveClass("max-w-[70ch]", "line-clamp-4");
    expect(copy.style.getPropertyValue("--clamp-lines")).toBe("4");
    expect(copy.style.getPropertyValue("--clamp-lines-lg")).toBe("10");
  });
});
