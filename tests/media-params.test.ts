import assert from "node:assert/strict";
import { test } from "vitest";
import {
  ApiValidationError,
  parseCountMode,
  parseMediaSearchParams,
  parseTopMediaParams,
} from "../lib/api/media-params.ts";

test(
  "parses and clamps valid media search parameters",
  /* 验证合法查询参数正确解析，分页数值按允许范围截断。 */ () => {
    const params = parseMediaSearchParams(
      new URLSearchParams({
        q: "科幻",
        type: "movie,tv_show",
        status: "watched,watching",
        sort: "rating_desc",
        startYear: "2020",
        endYear: "2024",
        limit: "999",
        offset: "-1",
      }),
    );

    assert.equal(params.q, "科幻");
    assert.equal(params.type, "movie,tv_show");
    assert.equal(params.limit, 100);
    assert.equal(params.offset, 0);
  },
);

test(
  "rejects invalid filter values and reversed year ranges",
  /* 验证未知分类和倒置年份范围抛出参数校验错误。 */ () => {
    assert.throws(
      /** 传入不支持的媒体分类以触发校验错误。 */
      () => parseMediaSearchParams(new URLSearchParams({ type: "documentary" })),
      ApiValidationError,
    );
    assert.throws(
      /** 传入起始年份晚于结束年份的范围以触发校验错误。 */
      () => parseMediaSearchParams(new URLSearchParams({ startYear: "2025", endYear: "2024" })),
      /Start year/,
    );
  },
);

test(
  "validates top-media type and year and ignores the requested limit",
  /* 验证榜单类型、有效年份解析、条数固定，以及非法年份拒绝行为。 */ () => {
    assert.deepEqual(parseTopMediaParams(new URLSearchParams({ type: "tv_show", year: "2024", limit: "20" })), {
      type: "tv_show",
      year: "2024",
      limit: 10,
    });
    assert.deepEqual(parseTopMediaParams(new URLSearchParams({ type: "album", year: "2023" })), {
      type: "album",
      year: "2023",
      limit: 10,
    });
    assert.deepEqual(parseTopMediaParams(new URLSearchParams({ type: "book", limit: "99" })), {
      type: "book",
      year: null,
      limit: 10,
    });
    assert.throws(
      /** 传入非年份文本以验证榜单参数拒绝该值。 */
      () => parseTopMediaParams(new URLSearchParams({ type: "movie", year: "all" })),
      ApiValidationError,
    );
    assert.throws(
      /** 传入低于支持范围的年份以验证校验失败。 */
      () => parseTopMediaParams(new URLSearchParams({ type: "tv_show", year: "0000" })),
      ApiValidationError,
    );
    assert.throws(
      /** 传入超过当前年份六年的值以验证上界限制。 */
      () =>
        parseTopMediaParams(
          new URLSearchParams({
            type: "tv_show",
            year: String(new Date().getUTCFullYear() + 6),
          }),
        ),
      ApiValidationError,
    );
  },
);

test("accepts only a single whitelisted sort and statuses the view produces", () => {
  assert.equal(parseMediaSearchParams(new URLSearchParams({ sort: "date_asc" })).sort, "date_asc");
  assert.throws(() => parseMediaSearchParams(new URLSearchParams({ sort: "date_asc,rating_desc" })), /Invalid sort/);
  assert.throws(() => parseMediaSearchParams(new URLSearchParams({ status: "unwatched" })), /Invalid status/);
});

test("accepts type=music for singles search without enabling top-media", () => {
  assert.equal(parseMediaSearchParams(new URLSearchParams({ type: "music" })).type, "music");
  assert.throws(() => parseTopMediaParams(new URLSearchParams({ type: "music" })), /Invalid media type/);
  assert.throws(() => parseTopMediaParams(new URLSearchParams({ type: "documentary" })), /Invalid media type/);
});

test("accepts book and music person credit roles including lyricist and composer", () => {
  assert.equal(
    parseMediaSearchParams(new URLSearchParams({ creditRole: "author,artist,lyricist,composer" })).creditRole,
    "author,artist,lyricist,composer",
  );
  assert.throws(() => parseMediaSearchParams(new URLSearchParams({ creditRole: "producer" })), ApiValidationError);
});

test("parseCountMode accepts only or absent", () => {
  assert.equal(parseCountMode(new URLSearchParams()), false);
  assert.equal(parseCountMode(new URLSearchParams({ q: "夜" })), false);
  assert.equal(parseCountMode(new URLSearchParams({ count: "only" })), true);
  assert.throws(() => parseCountMode(new URLSearchParams({ count: "true" })), ApiValidationError);
  assert.throws(() => parseCountMode(new URLSearchParams({ count: "" })), ApiValidationError);
});

test("rejects invalid integers without reflecting raw input", () => {
  assert.throws(
    () => parseMediaSearchParams(new URLSearchParams({ limit: "<script>alert(1)</script>" })),
    (err: unknown) => err instanceof ApiValidationError && err.message === "Invalid integer",
  );
});

test("parses seriesName separately from series=true and rejects overlong names", () => {
  assert.equal(
    parseMediaSearchParams(new URLSearchParams({ seriesName: " 漫威电影宇宙 ", series: "true" })).seriesName,
    "漫威电影宇宙",
  );
  assert.equal(
    parseMediaSearchParams(new URLSearchParams({ seriesName: " 漫威电影宇宙 ", series: "true" })).seriesOnly,
    true,
  );
  assert.equal(parseMediaSearchParams(new URLSearchParams({ seriesName: "   " })).seriesName, undefined);
  assert.throws(
    () => parseMediaSearchParams(new URLSearchParams({ seriesName: "x".repeat(201) })),
    (err: unknown) => err instanceof ApiValidationError && err.message === "seriesName is too long",
  );
});
