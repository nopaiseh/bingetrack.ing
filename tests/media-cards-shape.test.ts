import { describe, expect, it } from "vitest";
import { mapViewRowToMediaCard } from "@/lib/functions/media-mapper";
import { MEDIA_CARD_COLUMNS, MEDIA_CARD_VIEW } from "@/lib/functions/media-repo/shared";
import type { ViewAllMediaRow } from "@/lib/types";

/** 模拟 v_media_cards 行：仅含列表／卡片列（无 summary／casts 等详情字段）。 */
function slimCardFixture(overrides: Partial<ViewAllMediaRow> = {}): ViewAllMediaRow {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    type: "movie",
    title: "卡片电影",
    cover_url: "https://example.com/cover.jpg",
    sort_date: "2024-06-01",
    first_air_date: "2024-06-01",
    last_air_date: "2024-06-01",
    release_year: "2024",
    rating: 8.2,
    status: "watched",
    genres: ["科幻", "剧情"],
    languages: ["汉语"],
    regions: ["中国"],
    artists: null,
    ...overrides,
  };
}

describe("v_media_cards shape mapping", () => {
  it("exposes the catalog card view name used by list queries", () => {
    expect(MEDIA_CARD_VIEW).toBe("v_media_cards");
  });

  it("MEDIA_CARD_COLUMNS only request slim card fields", () => {
    expect(MEDIA_CARD_COLUMNS).not.toMatch(/summary|casts|directors|runtime|authors|alternate_title|\*/);
    for (const col of [
      "id",
      "type",
      "title",
      "sort_date",
      "first_air_date",
      "last_air_date",
      "release_year",
      "rating",
      "genres",
      "languages",
      "cover_url",
      "status",
      "artists",
    ]) {
      expect(MEDIA_CARD_COLUMNS.split(",")).toContain(col);
    }
  });

  it("maps slim movie fixture rows to MediaCard without detail fields", () => {
    const card = mapViewRowToMediaCard(slimCardFixture());
    expect(card).toMatchObject({
      id: "11111111-1111-4111-8111-111111111111",
      title: "卡片电影",
      type: "movies",
      dbType: "movie",
      release_year: "2024",
      rating: 8.2,
      status: "watched",
      cover_url: "https://example.com/cover.jpg",
      genres: ["剧情", "科幻"],
      languages: ["汉语"],
      artists: [],
      authors: [],
    });
    expect(card).not.toHaveProperty("summary");
    expect(card).not.toHaveProperty("casts");
    expect(card).not.toHaveProperty("directors");
  });

  it("maps slim album／music／book fixtures with type-specific public routes", () => {
    expect(mapViewRowToMediaCard(slimCardFixture({ type: "album", title: "专辑", artists: ["艺人甲"] }))).toMatchObject(
      {
        type: "albums",
        dbType: "album",
        artists: ["艺人甲"],
      },
    );
    expect(mapViewRowToMediaCard(slimCardFixture({ type: "music", title: "单曲", artists: ["主唱"] }))).toMatchObject({
      type: "music",
      dbType: "music",
      artists: ["主唱"],
    });
    expect(
      mapViewRowToMediaCard(slimCardFixture({ type: "book", title: "图书", status: "in_progress" })),
    ).toMatchObject({
      type: "books",
      dbType: "book",
      status: "in_progress",
    });
    expect(mapViewRowToMediaCard(slimCardFixture({ type: "tv_show", title: "剧集" }))).toMatchObject({
      type: "shows",
      dbType: "tv_show",
    });
  });

  it("treats missing slim optional arrays as empty card fields", () => {
    const card = mapViewRowToMediaCard(
      slimCardFixture({
        genres: null,
        languages: undefined,
        artists: undefined,
        status: null,
        rating: null,
      }),
    );
    expect(card.genres).toEqual([]);
    expect(card.languages).toEqual([]);
    expect(card.artists).toEqual([]);
    expect(card.status).toBeUndefined();
    expect(card.rating).toBeNull();
  });
});
