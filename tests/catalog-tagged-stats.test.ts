import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

/** 目录页必须在渲染路径上调用带 media:lists 的统计缓存，保存后才能随标签失效。 */
describe("目录页挂接带标签的统计缓存", () => {
  const root = resolve(import.meta.dirname, "..");

  it.each([
    ["movies", "getCachedMovieStats"],
    ["shows", "getCachedShowStats"],
    ["albums", "getCachedAlbumStats"],
    ["books", "getCachedBookStats"],
  ] as const)("%s 页面调用 %s", (segment, helper) => {
    const source = readFileSync(resolve(root, `app/${segment}/page.tsx`), "utf8");
    expect(source).toContain(helper);
    expect(source).toContain(`from "@/lib/functions/cached-media"`);
  });
});
