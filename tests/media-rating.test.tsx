import { render, screen, within } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import MediaCardMeta from "@/components/MediaCardMeta";
import MediaInformation from "@/components/MediaInformation";
import MediaRow from "@/components/MediaRow";
import { SearchMediaCard } from "@/components/SearchMediaCard";
import type { Media } from "@/lib/types";

vi.mock(
  "next/navigation",
  /* 详情返回入口使用无筛选的测试地址。 */ () => ({ useSearchParams: () => new URLSearchParams() }),
);

const media: Media = {
  id: "test",
  title: "测试作品",
  date: "2026-01-01",
  rating: 0,
  genres: [],
  languages: [],
  cover_url: "",
  type: "movies",
};

const card = { ...media, dbType: "movie" as const };

test("a zero rating remains visible across all three public views", () => {
  const item = { ...card, rating: 0 };
  render(
    <>
      <MediaInformation media={{ ...media, rating: 0 }} seasons={null} />
      <SearchMediaCard item={item} returnHref="/search" />
      <MediaRow title="电影" items={[item]} type="movie" />
    </>,
  );
  expect(screen.getAllByText("0.0")).toHaveLength(3);
  expect(screen.queryByText("未评分")).not.toBeInTheDocument();
});

test("an unrated item shows 未评分 only on the detail page", () => {
  const item = { ...card, rating: null };
  render(
    <>
      <div data-testid="detail">
        <MediaInformation media={{ ...media, rating: null }} seasons={null} />
      </div>
      <div data-testid="search-card">
        <SearchMediaCard item={item} returnHref="/search" />
      </div>
      <div data-testid="media-row">
        <MediaRow title="电影" items={[item]} type="movie" />
      </div>
    </>,
  );
  expect(within(screen.getByTestId("detail")).getByText("未评分")).toBeInTheDocument();
  expect(within(screen.getByTestId("search-card")).queryByText("未评分")).not.toBeInTheDocument();
  expect(within(screen.getByTestId("media-row")).queryByText("未评分")).not.toBeInTheDocument();
  expect(screen.getAllByText("未评分")).toHaveLength(1);
  expect(screen.queryByText("0.0")).not.toBeInTheDocument();
});

test.each([
  [9.5, "神作"],
  [8.5, "佳作"],
  [7.5, "良作"],
  [6.5, "尚可"],
  [5.5, "及格"],
  [4.5, "平庸"],
  [3.5, "较差"],
  [2.5, "烂片"],
  [1.5, "灾难"],
  [0.5, "神烂"],
])("rating %s corresponds to tier %s across views", (rating, expectedTier) => {
  const item = { ...card, rating };
  render(
    <>
      <MediaInformation media={{ ...media, rating }} seasons={null} />
      <SearchMediaCard item={item} returnHref="/search" />
      <MediaRow title="电影" items={[item]} type="movie" />
    </>,
  );
  expect(screen.getAllByText(expectedTier)).toHaveLength(3);
  expect(screen.getAllByText(Number(rating).toFixed(1))).toHaveLength(3);
});

test("跨年元信息保留完整年份和高分、零分的紧凑评级", () => {
  const { container, rerender } = render(<MediaCardMeta year="1999–2026" rating={10} tags={[]} />);
  expect(container.querySelector(".media-card-meta .media-card-year")).toHaveTextContent("1999–2026");
  expect(container.querySelector(".media-card-meta .media-card-rating")).toHaveAttribute("title", "10.0 分 · 神作");
  expect(screen.getByText("10.0")).toBeInTheDocument();
  rerender(<MediaCardMeta year="2023–2024" rating={0} tags={[]} />);
  expect(screen.getByText("0.0")).toBeInTheDocument();
  expect(container.querySelector(".media-card-rating")).toHaveAttribute("title", "0.0 分 · 神烂");
});
