import { describe, expect, it, vi } from "vitest";
import { pickGenreRows, pickNextInSeries, pickTopRated } from "@/lib/functions/media-repo/movie-rows";
import type { MovieSeriesMembership } from "@/lib/functions/media-repo/types";
import type { MediaCard } from "@/lib/types";

vi.mock("server-only", () => ({}));

const TODAY = "2024-06-15";

function movie(partial: Partial<MediaCard> & Pick<MediaCard, "id" | "title">): MediaCard {
  return {
    date: "2020-01-01",
    release_year: "2020",
    rating: null,
    genres: [],
    languages: [],
    cover_url: "",
    type: "movies",
    dbType: "movie",
    status: "watched",
    ...partial,
  };
}

function membership(
  partial: Partial<MovieSeriesMembership> & Pick<MovieSeriesMembership, "seriesId" | "mediaItemId">,
): MovieSeriesMembership {
  return {
    seriesName: partial.seriesName ?? `系列-${partial.seriesId}`,
    position: partial.position ?? null,
    ...partial,
  };
}

describe("pickNextInSeries", () => {
  it("positions 乱序或 null 时仍按发行日挑选，并原样带上 seriesPosition", () => {
    const cards = [
      movie({ id: "a", title: "第一部", date: "2010-01-01", status: "watched" }),
      movie({ id: "b", title: "第三部", date: "2014-01-01", status: "want_to_watch" }),
      movie({ id: "c", title: "第二部", date: "2012-01-01", status: "want_to_watch" }),
    ];
    const memberships = [
      membership({ seriesId: "s1", mediaItemId: "a", position: 7 }),
      membership({ seriesId: "s1", mediaItemId: "c", position: null }),
      membership({ seriesId: "s1", mediaItemId: "b", position: 2 }),
    ];

    const next = pickNextInSeries(cards, memberships, TODAY);
    expect(next).toHaveLength(1);
    expect(next[0]).toMatchObject({ id: "c", seriesPosition: null });
  });

  it("过滤未上映的想看（sort_date > today）", () => {
    const cards = [
      movie({ id: "w", title: "已看", date: "2020-01-01", status: "watched" }),
      movie({ id: "future", title: "未映", date: "2025-01-01", status: "want_to_watch" }),
      movie({ id: "ready", title: "已映想看", date: "2021-01-01", status: "want_to_watch" }),
    ];
    const memberships = [
      membership({ seriesId: "s1", mediaItemId: "w", position: 1 }),
      membership({ seriesId: "s1", mediaItemId: "ready", position: 2 }),
      membership({ seriesId: "s1", mediaItemId: "future", position: 3 }),
    ];

    expect(pickNextInSeries(cards, memberships, TODAY).map((card) => card.id)).toEqual(["ready"]);
  });

  it("想看发行日等于 today 纳入，today+1 排除", () => {
    const cards = [
      movie({ id: "w", title: "已看", date: "2020-01-01", status: "watched" }),
      movie({ id: "today", title: "今日上映", date: TODAY, status: "want_to_watch" }),
      movie({ id: "tomorrow", title: "明日上映", date: "2024-06-16", status: "want_to_watch" }),
    ];
    const memberships = [
      membership({ seriesId: "s1", mediaItemId: "w", position: 1 }),
      membership({ seriesId: "s1", mediaItemId: "today", position: 2 }),
      membership({ seriesId: "s1", mediaItemId: "tomorrow", position: 3 }),
    ];

    expect(pickNextInSeries(cards, memberships, TODAY).map((card) => card.id)).toEqual(["today"]);
  });

  it("已看无发行日不参与 firstW；全无日期则跳过系列", () => {
    const datedWatched = [
      movie({ id: "w-empty", title: "无日期已看", date: "", status: "watched" }),
      movie({ id: "w-dated", title: "有日期已看", date: "2015-01-01", status: "watched" }),
      movie({ id: "want", title: "想看", date: "2016-01-01", status: "want_to_watch" }),
    ];
    const datedMemberships = [
      membership({ seriesId: "s1", mediaItemId: "w-empty", position: 1 }),
      membership({ seriesId: "s1", mediaItemId: "w-dated", position: 2 }),
      membership({ seriesId: "s1", mediaItemId: "want", position: 3 }),
    ];
    expect(pickNextInSeries(datedWatched, datedMemberships, TODAY).map((card) => card.id)).toEqual(["want"]);

    const undatedOnly = [
      movie({ id: "w1", title: "空日期", date: "", status: "watched" }),
      movie({ id: "w2", title: "空白日期", date: "   ", status: "watched" }),
      movie({ id: "want2", title: "想看", date: "2018-01-01", status: "want_to_watch" }),
    ];
    const undatedMemberships = [
      membership({ seriesId: "s2", mediaItemId: "w1", position: 1 }),
      membership({ seriesId: "s2", mediaItemId: "w2", position: 2 }),
      membership({ seriesId: "s2", mediaItemId: "want2", position: 3 }),
    ];
    expect(pickNextInSeries(undatedOnly, undatedMemberships, TODAY)).toEqual([]);
  });

  it("混合类型系列只考虑电影成员", () => {
    const cards = [
      movie({ id: "m1", title: "电影1", date: "2010-01-01", status: "watched" }),
      movie({ id: "m2", title: "电影2", date: "2012-01-01", status: "want_to_watch" }),
      {
        id: "show1",
        title: "剧集",
        date: "2011-01-01",
        release_year: "2011",
        rating: null,
        genres: [],
        languages: [],
        cover_url: "",
        type: "shows" as const,
        dbType: "tv_show",
        status: "want_to_watch",
      },
    ];
    const memberships = [
      membership({ seriesId: "s1", mediaItemId: "m1", position: 1 }),
      membership({ seriesId: "s1", mediaItemId: "show1", position: 2 }),
      membership({ seriesId: "s1", mediaItemId: "m2", position: 3 }),
    ];

    expect(pickNextInSeries(cards, memberships, TODAY).map((card) => card.id)).toEqual(["m2"]);
  });

  it("跨系列按电影 id 去重，保留已看数更多的系列候选", () => {
    const cards = [
      movie({ id: "w1", title: "甲已看", date: "2010-01-01", status: "watched" }),
      movie({ id: "w2a", title: "乙已看甲", date: "2008-01-01", status: "watched" }),
      movie({ id: "w2b", title: "乙已看乙", date: "2009-01-01", status: "watched" }),
      movie({ id: "dup", title: "共用想看", date: "2015-01-01", status: "want_to_watch" }),
    ];
    const memberships = [
      membership({ seriesId: "low", mediaItemId: "w1", position: 1 }),
      membership({ seriesId: "low", mediaItemId: "dup", position: 2 }),
      membership({ seriesId: "high", mediaItemId: "w2a", position: 1 }),
      membership({ seriesId: "high", mediaItemId: "w2b", position: 2 }),
      membership({ seriesId: "high", mediaItemId: "dup", position: 3 }),
    ];

    const next = pickNextInSeries(cards, memberships, TODAY);
    expect(next).toHaveLength(1);
    expect(next[0]).toMatchObject({ id: "dup", seriesPosition: 3 });
  });

  it("没有任何已看成员的系列跳过", () => {
    const cards = [
      movie({ id: "a", title: "想看甲", date: "2010-01-01", status: "want_to_watch" }),
      movie({ id: "b", title: "想看乙", date: "2012-01-01", status: "want_to_watch" }),
    ];
    const memberships = [
      membership({ seriesId: "s1", mediaItemId: "a", position: 1 }),
      membership({ seriesId: "s1", mediaItemId: "b", position: 2 }),
    ];

    expect(pickNextInSeries(cards, memberships, TODAY)).toEqual([]);
  });

  it("空输入时返回空数组", () => {
    expect(pickNextInSeries([], [], TODAY)).toEqual([]);
  });
});

describe("pickTopRated", () => {
  it("评分边界：7.9 排除、8.0 纳入，并按评分／日期／id 排序", () => {
    const cards = [
      movie({ id: "a", title: "7.9", rating: 7.9, date: "2020-01-01", status: "watched" }),
      movie({ id: "b", title: "8.0 早", rating: 8.0, date: "2019-01-01", status: "watched" }),
      movie({ id: "c", title: "8.0 晚", rating: 8.0, date: "2021-01-01", status: "watched" }),
      movie({ id: "d", title: "9.0", rating: 9.0, date: "2018-01-01", status: "watched" }),
      movie({ id: "e", title: "想看高分", rating: 9.5, date: "2022-01-01", status: "want_to_watch" }),
    ];

    expect(pickTopRated(cards, { min: 8, limit: 20 }).map((card) => card.id)).toEqual(["d", "c", "b"]);
  });

  it("空输入时返回空数组", () => {
    expect(pickTopRated([], { min: 8, limit: 20 })).toEqual([]);
  });
});

describe("pickGenreRows", () => {
  it("门槛与上限：已看≥3 且总量≥4，最多 6 行，行内想看在前", () => {
    const action = Array.from({ length: 5 }, (_, index) =>
      movie({
        id: `action-w-${index}`,
        title: `动作已看${index}`,
        status: "watched",
        rating: 8 - index * 0.1,
        genres: ["动作"],
        date: `201${index}-01-01`,
      }),
    );
    const dramaWatched = Array.from({ length: 3 }, (_, index) =>
      movie({
        id: `drama-w-${index}`,
        title: `剧情已看${index}`,
        status: "watched",
        rating: 7 + index,
        genres: ["剧情"],
      }),
    );
    const dramaWant = movie({
      id: "drama-want",
      title: "剧情想看",
      status: "want_to_watch",
      date: "2023-05-01",
      genres: ["剧情"],
    });
    const comedy = Array.from({ length: 2 }, (_, index) =>
      movie({
        id: `comedy-${index}`,
        title: `喜剧${index}`,
        status: "watched",
        genres: ["喜剧"],
      }),
    );
    // 总量够但已看不够
    const scifi = [
      ...Array.from({ length: 2 }, (_, index) =>
        movie({
          id: `scifi-w-${index}`,
          title: `科幻已看${index}`,
          status: "watched",
          genres: ["科幻"],
        }),
      ),
      ...Array.from({ length: 3 }, (_, index) =>
        movie({
          id: `scifi-t-${index}`,
          title: `科幻想看${index}`,
          status: "want_to_watch",
          genres: ["科幻"],
        }),
      ),
    ];

    const rows = pickGenreRows([...action, ...dramaWatched, dramaWant, ...comedy, ...scifi], {
      maxRows: 6,
      minWatched: 3,
      minTotal: 4,
      limit: 20,
    });

    expect(rows.map((row) => row.name)).toEqual(["动作", "剧情"]);
    expect(rows[1].items.map((card) => card.id)[0]).toBe("drama-want");
    expect(rows[1].items.filter((card) => card.status === "watched").map((card) => card.id)).toEqual([
      "drama-w-2",
      "drama-w-1",
      "drama-w-0",
    ]);
  });

  it("超过 maxRows 时按已看数截断", () => {
    const cards: MediaCard[] = [];
    for (let genreIndex = 0; genreIndex < 8; genreIndex += 1) {
      const name = `类型${genreIndex}`;
      const watchedCount = genreIndex + 3; // 3..10，已看数拉开差距
      for (let i = 0; i < watchedCount; i += 1) {
        cards.push(
          movie({
            id: `${name}-w-${i}`,
            title: `${name}-w-${i}`,
            status: "watched",
            genres: [name],
            rating: genreIndex,
          }),
        );
      }
      cards.push(
        movie({
          id: `${name}-t`,
          title: `${name}-t`,
          status: "want_to_watch",
          genres: [name],
        }),
      );
    }

    const rows = pickGenreRows(cards, { maxRows: 6, minWatched: 3, minTotal: 4, limit: 20 });
    expect(rows).toHaveLength(6);
    expect(rows.map((row) => row.name)).toEqual(["类型7", "类型6", "类型5", "类型4", "类型3", "类型2"]);
  });

  it("空输入时返回空数组", () => {
    expect(pickGenreRows([], { maxRows: 6, minWatched: 3, minTotal: 4, limit: 20 })).toEqual([]);
  });
});

describe("三行全空", () => {
  it("无卡片与无成员时 next／top／genres 皆为空", () => {
    expect(pickNextInSeries([], [], TODAY)).toEqual([]);
    expect(pickTopRated([])).toEqual([]);
    expect(pickGenreRows([])).toEqual([]);
  });
});
