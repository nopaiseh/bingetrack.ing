import { expect, test } from "vitest";
import {
  buildCategoryCountQuery,
  buildCategoryCountsOnlyQuery,
  buildMediaSearchQuery,
  hasOnlyKnownFilterValues,
  readFilters,
  writeFilters,
} from "@/lib/api/search-state";
import { parseMediaSearchParams } from "@/lib/api/media-params";
import { EMPTY_FILTERS } from "@/components/search/search-model";

test(
  "server and browser query conversion preserves all search categories",
  /* 验证服务端与浏览器共用的转换函数保留分类、人物角色、状态、属性、年份及分页条件。 */ () => {
    const query = buildMediaSearchQuery(
      new URLSearchParams({
        q: " 王家卫 ",
        type: "movie,tv_show,series",
        creditRole: "director,actor,author",
        status: "watched,want_to_watch,watching",
        genre: "剧情,喜剧",
        region: "香港",
        language: "粤语",
        startYear: "1990",
        endYear: "2025",
        sort: "rating_desc",
        page: "2",
      }),
    );
    expect(parseMediaSearchParams(new URLSearchParams(query))).toEqual({
      q: "王家卫",
      type: "movie,tv_show",
      creditRole: "director,actor,author",
      seriesOnly: true,
      seriesName: undefined,
      status: "watched,want_to_watch,watching",
      genre: "剧情,喜剧",
      region: "香港",
      language: "粤语",
      startYear: "1990",
      endYear: "2025",
      sort: "rating_desc",
      limit: 30,
      offset: 30,
      upcoming: false,
    });
  },
);

test(
  "seriesName is forwarded to the API query separately from series=true",
  /* 验证精确系列名进入 API，且不设置布尔 seriesOnly。 */ () => {
    const query = buildMediaSearchQuery(
      new URLSearchParams({
        seriesName: " 漫威电影宇宙 ",
        type: "movie",
        genre: "动作",
      }),
    );
    const params = new URLSearchParams(query);
    expect(params.get("seriesName")).toBe("漫威电影宇宙");
    expect(params.get("series")).toBeNull();
    expect(params.get("type")).toBe("movie");
    expect(parseMediaSearchParams(params)).toMatchObject({
      seriesName: "漫威电影宇宙",
      seriesOnly: false,
      type: "movie",
      genre: "动作",
    });

    expect(readFilters(new URLSearchParams({ seriesName: "漫威电影宇宙" })).seriesName).toEqual(["漫威电影宇宙"]);
    const rewritten = new URLSearchParams({ q: "x", seriesName: "旧系列" });
    writeFilters(rewritten, { ...EMPTY_FILTERS, type: ["movie"], seriesName: [] });
    expect(rewritten.get("seriesName")).toBeNull();
    expect(rewritten.get("type")).toBe("movie");
  },
);

test("buildCategoryCountQuery and counts-only keep seriesName", () => {
  const pageParams = new URLSearchParams(
    "seriesName=%E6%BC%AB%E5%A8%81%E7%94%B5%E5%BD%B1%E5%AE%87%E5%AE%99&type=movie&page=2",
  );
  const perType = parseMediaSearchParams(new URLSearchParams(buildCategoryCountQuery(pageParams, "tv_show")));
  expect(perType).toMatchObject({
    seriesName: "漫威电影宇宙",
    type: "tv_show",
    seriesOnly: false,
    limit: 1,
    offset: 0,
  });
  const countsOnly = new URLSearchParams(buildCategoryCountsOnlyQuery(pageParams));
  expect(countsOnly.get("seriesName")).toBe("漫威电影宇宙");
  expect(countsOnly.get("count")).toBe("only");
  expect(countsOnly.has("type")).toBe(false);
});

test(
  "readFilters and writeFilters round-trip creditRole independently of type",
  /* 验证人物角色写入 URL creditRole，并与分类参数可组合。 */ () => {
    const filters = {
      ...EMPTY_FILTERS,
      type: ["book", "music"],
      creditRole: ["author", "artist"],
      status: ["watched"],
    };
    const params = new URLSearchParams({ q: "周杰伦" });
    writeFilters(params, filters);
    expect(params.get("type")).toBe("book,music");
    expect(params.get("creditRole")).toBe("author,artist");
    expect(params.get("status")).toBe("watched");
    expect(params.get("q")).toBe("周杰伦");
    expect(readFilters(params)).toEqual(
      expect.objectContaining({
        type: ["book", "music"],
        creditRole: ["author", "artist"],
        status: ["watched"],
      }),
    );
    expect(readFilters(new URLSearchParams()).creditRole).toEqual([]);
  },
);

test(
  "empty creditRole means no person role limit in the API query",
  /* 「全部」人物不写 creditRole，只选人物时也不带 type。 */ () => {
    const withPerson = new URLSearchParams(
      buildMediaSearchQuery(new URLSearchParams({ q: "诺兰", creditRole: "director" })),
    );
    expect(withPerson.get("creditRole")).toBe("director");
    expect(withPerson.get("type")).toBeNull();

    const allPeople = new URLSearchParams(buildMediaSearchQuery(new URLSearchParams({ q: "诺兰" })));
    expect(allPeople.get("creditRole")).toBeNull();
  },
);

test(
  "the upcoming status option becomes a separate API flag",
  /* 验证“即将上映”状态选项转换为独立的 upcoming 参数，不混入观看状态。 */ () => {
    expect(hasOnlyKnownFilterValues(new URLSearchParams({ status: "upcoming,want_to_watch" }))).toBe(true);
    const params = parseMediaSearchParams(
      new URLSearchParams(buildMediaSearchQuery(new URLSearchParams({ status: "upcoming,want_to_watch" }))),
    );
    expect(params.status).toBe("want_to_watch");
    expect(params.upcoming).toBe(true);
  },
);

test("buildCategoryCountQuery keeps API upcoming/series flags and overrides type", () => {
  const query = buildCategoryCountQuery(
    new URLSearchParams("q=%E5%A4%9C&type=movie&series=true&status=watched&upcoming=true&page=2&count=only"),
    "album",
  );
  const params = parseMediaSearchParams(new URLSearchParams(query));
  expect(params).toMatchObject({
    q: "夜",
    type: "album",
    seriesOnly: false,
    status: "watched",
    upcoming: true,
    limit: 1,
    offset: 0,
  });
});

test("buildCategoryCountsOnlyQuery keeps filters and sets count=only without type", () => {
  const query = buildCategoryCountsOnlyQuery(
    new URLSearchParams("q=%E5%A4%9C&type=movie&series=true&status=watched&upcoming=true&page=2"),
  );
  const params = new URLSearchParams(query);
  expect(params.get("count")).toBe("only");
  expect(params.get("q")).toBe("夜");
  expect(params.get("status")).toBe("watched");
  expect(params.get("upcoming")).toBe("true");
  expect(params.has("type")).toBe(false);
  expect(params.has("series")).toBe(false);
  expect(params.has("page")).toBe(false);
  expect(params.has("limit")).toBe(false);
});

test.each(["-1", "NaN", "Infinity", "1.5"])(
  "invalid page %s uses the first page",
  /* 对每个非法页码验证 API 偏移量回退为零。 */ (page) => {
    expect(new URLSearchParams(buildMediaSearchQuery(new URLSearchParams({ page }))).get("offset")).toBe("0");
  },
);

test.each<Record<string, string>>([
  { type: "电影" },
  { type: "tv_series" },
  { type: "director" },
  { type: "actor" },
  { creditRole: "producer" },
  { status: "已看" },
  { sort: "评分" },
])(
  "unknown filter values %o are rejected",
  /* 验证分类、人物、状态和排序中的旧版中文值与未知值都判定为无效地址；type=director/actor 已迁出分类。 */ (params) => {
    expect(hasOnlyKnownFilterValues(new URLSearchParams(params))).toBe(false);
  },
);

test(
  "canonical filter values and free-text attributes are accepted",
  /* 验证规范值通过校验，类型、地区等属性的中文取值不受影响。 */ () => {
    expect(
      hasOnlyKnownFilterValues(
        new URLSearchParams({
          q: "王家卫",
          type: "movie,tv_show,series",
          creditRole: "director,lyricist,composer,author",
          status: "watched",
          sort: "rating_desc",
          genre: "剧情",
          region: "香港",
        }),
      ),
    ).toBe(true);
  },
);

test(
  "type=music is a known search filter and reaches the API query",
  /* 验证单曲可经 URL 筛选进入构建后的 API 参数。 */ () => {
    expect(hasOnlyKnownFilterValues(new URLSearchParams({ type: "music", status: "want_to_watch" }))).toBe(true);
    const query = buildMediaSearchQuery(
      new URLSearchParams({ type: "music", status: "watched", startYear: "2020", endYear: "2020" }),
    );
    expect(parseMediaSearchParams(new URLSearchParams(query))).toEqual(
      expect.objectContaining({
        type: "music",
        status: "watched",
        startYear: "2020",
        endYear: "2020",
      }),
    );
  },
);
